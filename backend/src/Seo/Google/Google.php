<?php
declare(strict_types=1);

namespace Gimt\Seo\Google;

use Gimt\Core\ApiException;
use Gimt\Core\Config;
use Gimt\Core\Crypto;
use Gimt\Core\FileCache;
use Gimt\Core\Http;
use Gimt\Core\Logger;
use Gimt\Support\Integrations;
use RuntimeException;

/**
 * Signs in to Google with a service account (RS256 token, developers.google.com/identity/protocols/oauth2/service-account)
 * and sends requests. Account and PageSpeed key come from the integration "google".
 */
final class Google
{
    private const SCOPE = 'https://www.googleapis.com/auth/webmasters';
    private const TOKEN_URL = 'https://oauth2.googleapis.com/token';
    private const LIFETIME = 3600;

    /**
     * Reads the key file of a service account. Addresses inside the file are ignored: the shop only talks to Google.
     *
     * @return array{client_email: string, private_key: string, private_key_id: string, project_id: string}
     * @throws ApiException validation_failed
     */
    public static function readKey(string $json, string $field = 'service_account'): array
    {
        $file = json_decode($json, true);
        $text = static fn (string $name): string => is_array($file) && is_string($file[$name] ?? null) ? trim($file[$name]) : '';
        $problem = match (true) {
            !is_array($file) => 'This is not the content of a JSON key file. Open the file in a text editor and copy everything.',
            $text('type') !== 'service_account' => 'This is another kind of key. Create a key of a "service account" and choose JSON.',
            !filter_var($text('client_email'), FILTER_VALIDATE_EMAIL) => 'The e-mail address of the service account is missing in this file.',
            openssl_pkey_get_private($text('private_key')) === false => 'The private key in this file cannot be read. Download a new JSON key from Google Cloud.',
            default => null,
        };
        while (openssl_error_string() !== false) {
            // Empties OpenSSL's list of errors, so that the next check starts clean.
        }
        if ($problem !== null) {
            throw ApiException::validation([$field => $problem]);
        }
        return array_combine($names = ['client_email', 'private_key', 'private_key_id', 'project_id'], array_map($text, $names));
    }

    /** @return array{client_email: string, private_key: string, private_key_id: string, project_id: string, site: string}|null null = no key; site '' = not chosen yet */
    public static function account(): ?array
    {
        ['config' => $config, 'secrets' => $secrets] = Integrations::get('google');
        return ($secrets['private_key'] ?? '') === '' ? null : [
            'client_email' => $config['client_email'],
            'private_key' => $secrets['private_key'],
            'private_key_id' => $config['private_key_id'] ?? '',
            'project_id' => $config['project_id'] ?? '',
            'site' => $config['site'] ?? '',
        ];
    }

    public static function pageSpeedKey(): string
    {
        return Integrations::get('google')['secrets']['pagespeed_key'] ?? '';
    }

    /** The signed statement that is exchanged for an access token. */
    public static function jwt(array $account, int $now): string
    {
        $encode = static fn (string $part): string => rtrim(strtr(base64_encode($part), '+/', '-_'), '=');
        $head = ['alg' => 'RS256', 'typ' => 'JWT'] + ($account['private_key_id'] === '' ? [] : ['kid' => $account['private_key_id']]);
        $claims = ['iss' => $account['client_email'], 'scope' => self::SCOPE, 'aud' => self::TOKEN_URL, 'iat' => $now, 'exp' => $now + self::LIFETIME];
        $text = $encode(json_encode($head, JSON_THROW_ON_ERROR)) . '.' . $encode(json_encode($claims, JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR));
        if (!openssl_sign($text, $signature, $account['private_key'], OPENSSL_ALGO_SHA256)) {
            throw new GoogleException('The private key of the service account cannot be used. Enter the JSON key again.');
        }
        return "$text." . $encode($signature);
    }

    /**
     * A request in the name of the service account.
     *
     * @return array the decoded answer
     * @throws GoogleException
     */
    public static function send(array $account, string $method, string $url, ?array $body = null): array
    {
        return self::call($method, $url, $body, ['Authorization' => 'Bearer ' . self::token($account)], $account['client_email']);
    }

    /** @throws GoogleException */
    public static function call(string $method, string $url, array|string|null $body = null, array $headers = [], string $email = '', int $timeout = 20): array
    {
        try {
            $answer = Http::request($method, self::address($url), $body, $headers, $timeout);
        } catch (RuntimeException) {
            throw new GoogleException('Google did not answer. Check the internet connection of the server and try again.');
        }
        if ($answer['status'] >= 200 && $answer['status'] < 300) {
            return is_array($answer['json']) ? $answer['json'] : [];
        }
        if ($answer['status'] !== 404) { // Google has nothing about a page: an answer like others
            Logger::warning('Google refused a request', ['url' => strtok($url, '?'), 'status' => $answer['status'], 'answer' => mb_substr($answer['body'], 0, 500)]);
        }
        $json = is_array($answer['json']) ? $answer['json'] : [];
        throw new GoogleException(self::explain($answer['status'], $json, $email), $answer['status'], self::isLimit($answer['status'], $json));
    }

    /** Valid for an hour, so it is kept, encrypted, a little less than that. */
    private static function token(array $account): string
    {
        $cache = 'google:token-' . sha1($account['client_email'] . $account['private_key']);
        $sealed = FileCache::get($cache);
        if ($sealed !== null) {
            return Crypto::decrypt($sealed, 'google-token');
        }
        $answer = self::call('POST', self::TOKEN_URL, http_build_query([
            'grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer',
            'assertion' => self::jwt($account, time()),
        ]), ['Content-Type' => 'application/x-www-form-urlencoded']);
        $token = $answer['access_token'] ?? '';
        if (!is_string($token) || $token === '') {
            throw new GoogleException('Google did not accept the sign-in. Try again in a few minutes.');
        }
        FileCache::set($cache, Crypto::encrypt($token, 'google-token'), max(60, (int) ($answer['expires_in'] ?? self::LIFETIME) - 300));
        return $token;
    }

    /** google.api replaces the hosts of Google in tests. */
    private static function address(string $url): string
    {
        $stub = Config::str('google.api');
        return $stub === '' ? $url : $stub . preg_replace('#^https://[^/]+#', '', $url);
    }

    private static function isLimit(int $status, array $answer): bool
    {
        return $status === 429 || preg_match('/rateLimitExceeded|quotaExceeded|userRateLimitExceeded/i', self::reasons($answer)) === 1;
    }

    /** The short words Google gives as reasons, all in one text. */
    private static function reasons(array $answer): string
    {
        $error = $answer['error'] ?? '';
        return is_array($error) ? implode(' ', array_column([...($error['errors'] ?? []), ...($error['details'] ?? [])], 'reason')) : '';
    }

    private static function explain(int $status, array $answer, string $email): string
    {
        $error = $answer['error'] ?? '';
        if (is_string($error) && $error !== '') { // the sign-in answers {"error": "invalid_grant", "error_description": "…"}
            return match (true) {
                $error === 'invalid_grant' && str_contains($answer['error_description'] ?? '', 'timeframe') => 'The clock of the server is wrong, so Google refuses the sign-in. Set the time of the server.',
                $error === 'invalid_grant' => 'Google does not know this key. It was deleted, disabled or belongs to another account. Create a new JSON key and enter it here.',
                in_array($error, ['disabled_client', 'deleted_client', 'invalid_client'], true) => 'The service account is switched off or deleted in Google Cloud. Switch it on, or create a new one.',
                default => "Google refused the sign-in ($error).",
            };
        }
        $message = is_array($error) ? (string) ($error['message'] ?? '') : '';
        $reasons = self::reasons($answer);
        return match (true) {
            preg_match('/SERVICE_DISABLED|accessNotConfigured/', $reasons) === 1 => 'This API is switched off in your Google Cloud project. Open Google Cloud → APIs & Services → Library, switch it on and try again after a few minutes.',
            preg_match('/API_KEY_INVALID|keyInvalid|API_KEY_SERVICE_BLOCKED/', $reasons) === 1 || str_contains($message, 'API key not valid') => 'Google does not accept the PageSpeed key. Copy it again from Google Cloud → APIs & Services → Credentials.',
            self::isLimit($status, $answer) => 'Google allows no more requests at the moment. Try again later.',
            $status === 401 => 'Google does not accept the sign-in of the service account any more. Enter a new JSON key.',
            $status === 403 && $email !== '' => "Google does not let $email see this website. In Search Console open Settings → Users and permissions and add this address with full permission.",
            $status >= 500 && $message === '' => 'Google has a problem at the moment. Try again in a few minutes.',
            default => 'Google answered: ' . ($message === '' ? "status $status" : mb_substr($message, 0, 250)),
        };
    }
}
