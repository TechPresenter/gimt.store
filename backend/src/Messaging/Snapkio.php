<?php
declare(strict_types=1);

namespace Gimt\Messaging;

use Gimt\Core\Config;
use Gimt\Core\Http;
use RuntimeException;

/** The part of Snapkio's API the shop uses. The facts it relies on are in docs/INTEGRATIONS.md. */
final class Snapkio
{
    private const TIMEOUT = 15;
    private const PAGE = 100;
    private const MAX_PAGES = 5;

    public function __construct(#[\SensitiveParameter] private readonly string $apiKey)
    {
    }

    /**
     * Sends an approved template. The same $idempotencyKey never sends twice within 24 hours.
     *
     * @param list<string> $body values of {{1}}, {{2}} …
     * @return ?string Snapkio's id of the message
     * @throws SnapkioException
     */
    public function send(string $phoneNumberId, string $to, string $template, string $language, array $body, string $idempotencyKey): ?string
    {
        $answer = $this->call('POST', '/whatsapp/messages', [
            'phoneNumberId' => $phoneNumberId,
            'to' => $to,
            'type' => 'template',
            'name' => $template,
            'language' => $language,
        ] + ($body === [] ? [] : ['params' => ['body' => $body]]), $idempotencyKey);
        return is_string($answer['id'] ?? null) ? mb_substr($answer['id'], 0, 64) : null;
    }

    /** Creates a contact with a note of their consent. */
    public function createContact(string $phone, ?string $name, string $source): void
    {
        $this->call('POST', '/contacts', ['phoneE164' => $phone] + ($name === null ? [] : ['name' => $name]) + ['optIn' => ['status' => 'opted_in', 'source' => $source]]);
    }

    /**
     * The message templates of the account. Snapkio documents the list, but not the fields of an entry: name and
     * language are the ones sending needs, the rest is used only when it is there.
     *
     * @return list<array{name: string, language: string, status: ?string, category: ?string, body: ?string}>
     */
    public function templates(): array
    {
        $templates = [];
        $cursor = null;
        for ($page = 0; $page < self::MAX_PAGES; $page++) {
            $answer = $this->call('GET', '/whatsapp/templates?' . http_build_query(['limit' => self::PAGE] + ($cursor === null ? [] : ['cursor' => $cursor])));
            foreach ((array) ($answer['items'] ?? []) as $item) {
                if (is_string($item['name'] ?? null) && is_string($item['language'] ?? null)) {
                    $text = static fn (string $key): ?string => is_string($item[$key] ?? null) ? $item[$key] : null;
                    $templates[] = ['name' => $item['name'], 'language' => $item['language'], 'status' => $text('status'), 'category' => $text('category'), 'body' => self::bodyText($item)];
                }
            }
            $cursor = $answer['nextCursor'] ?? null;
            if (!is_string($cursor) || $cursor === '') {
                break;
            }
        }
        usort($templates, static fn (array $a, array $b): int => [$a['name'], $a['language']] <=> [$b['name'], $b['language']]);
        return $templates;
    }

    /** @return array{ok: bool, message: string} reads one template and changes nothing */
    public function check(): array
    {
        try {
            $this->call('GET', '/whatsapp/templates?limit=1');
        } catch (SnapkioException $e) {
            return ['ok' => false, 'message' => $e->getMessage()];
        }
        return str_starts_with($this->apiKey, 'sk_test_')
            ? ['ok' => false, 'message' => 'Snapkio knows this key, but it is a test key (sk_test_…): it can read and never sends. Create a live key (sk_live_…).']
            : ['ok' => true, 'message' => 'Snapkio accepts this key. Send yourself a test message to see that the sending number works too.'];
    }

    /** Template text in the form Meta uses: components: [{type: "BODY", text: "Hi {{1}}"}]. */
    private static function bodyText(array $item): ?string
    {
        foreach ((array) ($item['components'] ?? []) as $component) {
            if (is_array($component) && strtoupper((string) ($component['type'] ?? '')) === 'BODY' && is_string($component['text'] ?? null)) {
                return $component['text'];
            }
        }
        return is_string($item['body'] ?? null) ? $item['body'] : null;
    }

    /** @throws SnapkioException */
    private function call(string $method, string $path, ?array $body = null, ?string $idempotencyKey = null): array
    {
        $headers = ['Authorization' => "Bearer $this->apiKey"] + ($idempotencyKey === null ? [] : ['Idempotency-Key' => $idempotencyKey]);
        try {
            $response = Http::request($method, Config::str('snapkio.api') . $path, $body, $headers, self::TIMEOUT);
        } catch (RuntimeException) {
            throw new SnapkioException('Snapkio did not answer.', 'account', wasRefused: false);
        }
        if ($response['status'] >= 200 && $response['status'] < 300) {
            return is_array($response['json']) ? $response['json'] : [];
        }
        throw self::problem($response);
    }

    private static function problem(array $response): SnapkioException
    {
        $status = $response['status'];
        $error = is_array($response['json']['error'] ?? null) ? $response['json']['error'] : [];
        $code = (string) ($error['code'] ?? '');
        $details = is_array($error['details'] ?? null) ? $error['details'] : [];
        $reason = (string) ($details['reason'] ?? '');
        $words = self::words($error, $details);
        if ($status === 429) {
            $wait = (int) ($response['headers']['retry-after'] ?? $details['retryAfterSec'] ?? 60);
            return new SnapkioException($reason === 'daily_quota' ? 'The daily limit of your Snapkio plan is used up.' : 'Snapkio asked us to slow down.', 'busy', retryAfter: max(1, min($wait, 86400)));
        }
        return match (true) {
            $status >= 500 || $status === 0 => new SnapkioException("Snapkio has a problem (code $status). $words", 'temporary', wasRefused: false),
            $status === 409 && $reason === 'idempotency_in_progress' => new SnapkioException('Snapkio is still working on this message.', 'temporary', wasRefused: false),
            $status === 401 => new SnapkioException('Snapkio does not accept the key. It may have been revoked or has expired. Create a new one and enter it here.', 'account'),
            $code === 'INSUFFICIENT_BALANCE' => new SnapkioException('The balance in your Snapkio wallet is too low. Top it up, then waiting messages go out by themselves.', 'account'),
            $status === 402 => new SnapkioException("Your Snapkio plan does not allow this. $words", 'account'),
            $reason === 'sandbox_read_only' => new SnapkioException('This is a test key (sk_test_…): it can read and never sends. Create a live key (sk_live_…).', 'account'),
            $reason === 'ip_not_allowed' => new SnapkioException('The Snapkio key is limited to other IP addresses. Add the address of this server to the key.', 'account'),
            $status === 403 => new SnapkioException('The Snapkio key may not do this' . (isset($details['missing']) ? ': it lacks the scope ' . implode(', ', (array) $details['missing']) . '.' : ". $words"), 'account'),
            default => new SnapkioException("Snapkio refused this message. $words", 'refused'),
        };
    }

    /** Their explanation, without anything that looks like a key. */
    private static function words(array $error, array $details): string
    {
        $parts = [(string) ($error['message'] ?? '')];
        foreach (array_is_list($details) ? $details : [] as $detail) {
            if (is_array($detail) && is_string($detail['message'] ?? null)) {
                $parts[] = trim(($detail['path'] ?? '') . ': ' . $detail['message'], ': ');
            }
        }
        return mb_substr(preg_replace('/\b(sk|whsec)_\w+/', '[key]', implode('. ', array_filter($parts))), 0, 220);
    }
}
