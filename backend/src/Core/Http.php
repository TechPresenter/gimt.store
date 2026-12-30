<?php
declare(strict_types=1);

namespace Gimt\Core;

use RuntimeException;

/** Outgoing HTTP with TLS verification on. Uses curl, or PHP streams where the extension is missing. */
final class Http
{
    /**
     * Sends a request; arrays are encoded as JSON.
     *
     * @param array<string, string> $headers
     * @return array{status: int, body: string, json: mixed, headers: array<string, string>} json is null when the body is not JSON; header names in lower case
     * @throws RuntimeException when no response arrives (DNS, TLS, timeout)
     */
    public static function request(string $method, string $url, array|string|null $body = null, array $headers = [], int $timeout = 15): array
    {
        if (is_array($body)) {
            $body = json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
            $headers += ['Content-Type' => 'application/json'];
        }
        $lines = [];
        foreach ($headers + ['Accept' => 'application/json', 'User-Agent' => 'GIMT.Store'] as $name => $value) {
            $lines[] = "$name: $value";
        }
        [$status, $content, $received] = extension_loaded('curl')
            ? self::viaCurl($method, $url, $body, $lines, $timeout)
            : self::viaStream($method, $url, $body, $lines, $timeout);
        $named = [];
        foreach ($received as $line) {
            [$name, $value] = explode(':', $line, 2) + [1 => null];
            if ($value !== null) {
                $named[strtolower(trim($name))] = trim($value);
            }
        }
        return ['status' => $status, 'body' => $content, 'json' => json_decode($content, true), 'headers' => $named];
    }

    /** @return array{int, string, list<string>} status, body, header lines */
    private static function viaCurl(string $method, string $url, ?string $body, array $headers, int $timeout): array
    {
        $curl = curl_init($url);
        $received = [];
        curl_setopt_array($curl, [
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => min(5, $timeout),
            CURLOPT_TIMEOUT => $timeout,
            CURLOPT_HEADERFUNCTION => static function ($curl, string $line) use (&$received): int {
                $received[] = $line;
                return strlen($line);
            },
        ] + ($body === null ? [] : [CURLOPT_POSTFIELDS => $body]));
        $content = curl_exec($curl);
        if ($content === false) {
            throw new RuntimeException("$method " . self::withoutQuery($url) . ' failed: ' . curl_error($curl));
        }
        return [(int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE), $content, $received];
    }

    /** @return array{int, string, list<string>} status, body, header lines */
    private static function viaStream(string $method, string $url, ?string $body, array $headers, int $timeout): array
    {
        $handle = @fopen($url, 'rb', false, stream_context_create(['http' => [
            'method' => $method,
            'header' => $headers,
            'content' => $body ?? '',
            'timeout' => $timeout,
            'ignore_errors' => true,
            'follow_location' => 0,
        ]]));
        if ($handle === false) {
            throw new RuntimeException("$method " . self::withoutQuery($url) . ' failed: no response');
        }
        $content = (string) stream_get_contents($handle);
        $received = stream_get_meta_data($handle)['wrapper_data'];
        preg_match('/^HTTP\/\S+ (\d{3})/', $received[0] ?? '', $m);
        fclose($handle);
        return [(int) ($m[1] ?? 0), $content, $received];
    }

    private static function withoutQuery(string $url): string
    {
        return strtok($url, '?');
    }
}
