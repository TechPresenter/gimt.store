<?php
declare(strict_types=1);

namespace Gimt\Courier\Partners;

use Gimt\Core\Config;
use Gimt\Core\Crypto;
use Gimt\Core\FileCache;
use Gimt\Core\Http;
use Gimt\Core\Logger;
use Gimt\Courier\CourierException;
use RuntimeException;

/** Login, requests and errors of Shiprocket. The facts it relies on are in docs/INTEGRATIONS.md. */
final class ShiprocketApi
{
    public const READING = 20;
    public const WRITING = 40;
    /** The token itself lives 10 days. */
    private const TOKEN_SECONDS = 8 * 86400;
    /** Three wrong tries within 30 minutes close the login for this server, so a refused login rests that long. */
    private const REFUSED_SECONDS = 1800;
    private const TOKEN_CONTEXT = 'shiprocket-token';

    public function __construct(private readonly string $email, #[\SensitiveParameter] private readonly string $password)
    {
    }

    /**
     * Sends a request with the login. HTTP 200 is no success at Shiprocket: whoever asks looks into the answer and calls
     * problem() when it does not hold what was asked for.
     *
     * @param bool $isBooking without an answer the parcel may be booked all the same
     * @return array{call: string, status: int, json: ?array, headers: array<string, string>}
     * @throws CourierException when the login fails or nothing answers
     */
    public function send(string $method, string $path, ?array $body = null, int $timeout = self::READING, bool $isBooking = false): array
    {
        $answer = $this->request($method, $path, $body, $this->token(), $timeout, $isBooking);
        // The token was ended early. One new login, never more: a loop would lock the account.
        return $answer['status'] === 401 ? $this->request($method, $path, $body, $this->logIn(), $timeout, $isBooking) : $answer;
    }

    /**
     * @return array the JSON of a GET request
     * @throws CourierException
     */
    public function read(string $path): array
    {
        $answer = $this->send('GET', $path);
        return $answer['status'] === 200 && $answer['json'] !== null ? $answer['json'] : throw $this->problem($answer);
    }

    /** What went wrong, for an answer of send() without the expected fields. */
    public function problem(array $answer, bool $isBooking = false): CourierException
    {
        $status = $answer['status'];
        $words = $this->words($answer);
        Logger::warning('Shiprocket refused a request', ['call' => $answer['call'], 'status' => $status, 'reason' => $words]);
        return match (true) {
            $status === 401 => new CourierException('Shiprocket does not accept the login of the shop any more. Enter the password of the API user again.', 'account'),
            // Comes with HTTP 200, and with 500 too.
            ($answer['json']['status_code'] ?? null) == 350, preg_match('/wallet|recharge/i', $words) === 1
                => new CourierException('The wallet at Shiprocket is too low for this parcel. Recharge it in the Shiprocket panel, then book again.', 'account'),
            str_contains($words, 'SaaS invoice') => new CourierException("Shiprocket has stopped your account: $words.", 'account'),
            $status === 403 => new CourierException('The API user may not do this. Open it in the Shiprocket panel and tick the modules Orders, Shipments, Courier and Settings.', 'account'),
            $status === 429 => new CourierException('Shiprocket asks the shop to slow down. Please try again in a minute.', 'temporary', retryAfter: max(1, min(86400, (int) ($answer['headers']['retry-after'] ?? 60)))),
            $status >= 400 && $status < 500, $status < 300 && $words !== '' => new CourierException('Shiprocket refuses this' . ($words === '' ? " (code $status)." : ": $words."), 'refused'),
            $status >= 500 => self::noAnswer("Shiprocket has a problem (code $status)" . ($words === '' ? '.' : ": $words."), $isBooking),
            default => self::noAnswer('Shiprocket gave an answer that the shop cannot read.', $isBooking),
        };
    }

    public static function noAnswer(string $what, bool $isBooking): CourierException
    {
        return new CourierException($what . ($isBooking ? ' The parcel may be booked all the same: the shop asks again by itself.' : ' Please try again in a few minutes.'), 'temporary', $isBooking);
    }

    /** Shiprocket's own explanation, from all the places where it puts one. */
    public function words(array $answer): string
    {
        $json = $answer['json'] ?? [];
        $message = $json['message'] ?? $json['Message'] ?? null;
        $response = $json['response'] ?? null;
        $data = is_array($response) ? $response['data'] ?? null : $response;
        $reasons = is_array($json['errors'] ?? null) && $json['errors'] !== [] ? $json['errors'] : [
            is_string($message) ? json_decode($message, true) ?? $message : $message, // sometimes a JSON list inside the text
            $json['errors'] ?? null, // a plain text when the order cannot be cancelled
            $json['error'] ?? null,
            $json['awb_assign_error'] ?? null,
            is_array($data) ? $data['awb_assign_error'] ?? null : $data,
            $json['not_created'] ?? null,
        ];
        $found = [];
        array_walk_recursive($reasons, static function (mixed $reason) use (&$found): void {
            $text = rtrim(self::text($reason, 200), '. ');
            if (preg_match('/\pL/u', $text)) {
                $found[] = $text;
            }
        });
        return mb_substr(str_replace($this->password, '[removed]', implode('. ', array_unique($found))), 0, 220);
    }

    /** A text of the company as one plain line. */
    public static function text(mixed $value, int $max): string
    {
        return is_scalar($value) ? mb_substr(trim(preg_replace('/[\s\p{C}]+/u', ' ', strip_tags((string) $value))), 0, $max) : '';
    }

    private function token(): string
    {
        $sealed = FileCache::get($this->cacheKey('token'));
        return $sealed === null ? $this->logIn() : Crypto::decrypt($sealed, self::TOKEN_CONTEXT);
    }

    /** @throws CourierException */
    private function logIn(): string
    {
        $refusal = FileCache::get($this->cacheKey('refusal'));
        if ($refusal !== null) {
            throw new CourierException($refusal, 'account');
        }
        $answer = $this->request('POST', '/auth/login', ['email' => $this->email, 'password' => $this->password], null, self::READING, false);
        $token = $answer['json']['token'] ?? null;
        if ($answer['status'] === 200 && is_string($token) && $token !== '') {
            FileCache::set($this->cacheKey('token'), Crypto::encrypt($token, self::TOKEN_CONTEXT), self::TOKEN_SECONDS);
            return $token;
        }
        if (!in_array($answer['status'], [400, 401, 403, 422], true)) {
            throw $this->problem($answer);
        }
        $words = $this->words($answer);
        $refusal = match (true) {
            stripos($words, 'too many') !== false => 'Shiprocket has closed the login for half an hour after too many wrong tries.',
            stripos($words, 'inactive') !== false => 'This API user is not active. Switch it on in the Shiprocket panel.',
            default => 'Shiprocket does not accept this e-mail address and password. They must be those of the API user, not your own login.',
        } . ' The shop can try the same ones again after 30 minutes.';
        FileCache::set($this->cacheKey('refusal'), $refusal, self::REFUSED_SECONDS);
        throw new CourierException($refusal, 'account');
    }

    /** @return array{call: string, status: int, json: ?array, headers: array<string, string>} */
    private function request(string $method, string $path, ?array $body, #[\SensitiveParameter] ?string $token, int $timeout, bool $isBooking): array
    {
        try {
            $response = Http::request($method, Config::str('shiprocket.api') . $path, $body, $token === null ? [] : ['Authorization' => "Bearer $token"], $timeout);
        } catch (RuntimeException) {
            throw self::noAnswer('Shiprocket did not answer.', $isBooking);
        }
        return ['call' => "$method " . strtok($path, '?'), 'status' => $response['status'], 'json' => is_array($response['json']) ? $response['json'] : null, 'headers' => $response['headers']];
    }

    /** Another e-mail address or password has its own entries. */
    private function cacheKey(string $kind): string
    {
        return "shiprocket:$kind-" . Crypto::sign("$this->email\n$this->password", 'shiprocket-login');
    }
}
