<?php
declare(strict_types=1);

namespace Gimt\Seo\Audit;

use Gimt\Core\Config;
use Gimt\Core\Logger;

/** Reads pages of this shop, and of nothing else: every request goes to one origin, and redirects are not followed. */
final class Fetcher
{
    public const USER_AGENT = 'GimtSeoAudit/1.0 (site check of the shop itself)';
    /** Google reads the first 2 MB of a page. */
    public const MAX_BYTES = 2_000_000;

    /** seo.crawl_origin is for shops whose public address does not reach the server from inside. */
    public static function origin(): string
    {
        $inside = Config::str('seo.crawl_origin');
        return $inside !== '' ? $inside : Config::str('app.url');
    }

    /**
     * @param string $path "/shop?page=2"
     * @return array{status: int, headers: array<string, string>, body: string, bytes: int, ms: int} status 0 = no answer;
     *         ms = until the first byte; bytes = size without compression
     */
    public static function get(string $path, string $method = 'GET', int $timeout = 20, int $maxBytes = self::MAX_BYTES): array
    {
        $host = parse_url(Config::str('app.url'), PHP_URL_HOST) . (($port = parse_url(Config::str('app.url'), PHP_URL_PORT)) === null ? '' : ":$port");
        $start = hrtime(true);
        $handle = @fopen(self::origin() . $path, 'rb', false, stream_context_create(['http' => [
            'method' => $method,
            'header' => ["Host: $host", 'Accept: text/html,application/xhtml+xml,*/*;q=0.5', 'Accept-Language: en-IN', 'Connection: close', ...(Config::isHttps() ? ['X-Forwarded-Proto: https'] : [])],
            'user_agent' => self::USER_AGENT,
            'timeout' => $timeout,
            'ignore_errors' => true,
            'follow_location' => 0,
        ]]));
        $ms = (int) ((hrtime(true) - $start) / 1_000_000);
        if ($handle === false) {
            Logger::warning('Site check: no answer', ['path' => $path]);
            return ['status' => 0, 'headers' => [], 'body' => '', 'bytes' => 0, 'ms' => $ms];
        }
        $lines = stream_get_meta_data($handle)['wrapper_data'];
        $body = $method === 'HEAD' ? '' : (string) stream_get_contents($handle, $maxBytes + 1);
        fclose($handle);
        $headers = [];
        foreach ($lines as $line) {
            [$name, $value] = explode(':', $line, 2) + [1 => null];
            if ($value !== null) {
                $name = strtolower(trim($name));
                $headers[$name] = isset($headers[$name]) ? $headers[$name] . ', ' . trim($value) : trim($value);
            }
        }
        preg_match('/^HTTP\/\S+ (\d{3})/', $lines[0] ?? '', $m);
        return [
            'status' => (int) ($m[1] ?? 0),
            'headers' => $headers,
            'body' => $body,
            'bytes' => max(strlen($body), (int) ($headers['content-length'] ?? 0)),
            'ms' => $ms,
        ];
    }

    /**
     * The path of an address when it belongs to this shop, else null. Queries are dropped, except ?page=, because
     * filters and sorting show the same page again.
     */
    public static function path(string $url, string $base = '/'): ?string
    {
        $url = trim($url);
        if ($url === '' || $url[0] === '#' || preg_match('#^(?!https?:)[a-z][a-z0-9+.-]*:#i', $url)) {
            return null;
        }
        $parts = parse_url($url);
        if ($parts === false) {
            return null;
        }
        if (isset($parts['host'])) {
            $home = parse_url(Config::str('app.url'));
            if (strcasecmp($parts['host'], $home['host']) !== 0 || ($parts['port'] ?? null) !== ($home['port'] ?? null)) {
                return null;
            }
        }
        $path = $parts['path'] ?? (isset($parts['host']) ? '/' : strtok($base, '?'));
        if ($path[0] !== '/') {
            $path = rtrim(dirname(strtok($base, '?') . 'x'), '/\\') . "/$path";
        }
        $steps = [];
        foreach (explode('/', $path) as $step) {
            if ($step === '..') {
                array_pop($steps);
            } elseif ($step !== '.' && $step !== '') {
                $steps[] = $step;
            }
        }
        parse_str($parts['query'] ?? '', $query);
        $page = is_string($query['page'] ?? null) && preg_match('/^[1-9]\d{0,3}$/', $query['page']) && $query['page'] !== '1' ? "?page={$query['page']}" : '';
        return '/' . implode('/', $steps) . $page;
    }
}
