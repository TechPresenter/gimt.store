<?php
declare(strict_types=1);

namespace Gimt\Support;

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\Http;
use Gimt\Core\Logger;
use RuntimeException;

/** Tells Bing and other IndexNow engines about changed pages. Off without a key or on a local address. */
final class IndexNow
{
    private const ENDPOINT = 'https://api.indexnow.org/indexnow';

    public static function enabled(): bool
    {
        $host = (string) parse_url(Config::str('app.url'), PHP_URL_HOST);
        $isLocal = $host === 'localhost' || str_ends_with($host, '.localhost') || str_ends_with($host, '.test') || filter_var($host, FILTER_VALIDATE_IP);
        return !$isLocal && Settings::get('indexnow_key') !== '';
    }

    /** Queues a storefront path ("/product/indian-polity") once until it is sent. False when IndexNow is off. */
    public static function queue(string $path): bool
    {
        if (!self::enabled()) {
            return false;
        }
        $url = mb_substr(Config::url($path), 0, 500);
        if (Db::value("SELECT 1 FROM indexnow_log WHERE url = ? AND status = 'queued'", [$url]) === null) {
            Db::insert('indexnow_log', ['url' => $url]);
        }
        return true;
    }

    /**
     * Submits everything queued in one request.
     *
     * @return array{sent: int, failed: int, skipped: int}
     */
    public static function sendQueued(int $limit = 1000): array
    {
        $result = ['sent' => 0, 'failed' => 0, 'skipped' => 0];
        $rows = Db::pairs("SELECT id, url FROM indexnow_log WHERE status = 'queued' ORDER BY id LIMIT ?", [$limit]);
        if ($rows === []) {
            return $result;
        }
        if (!self::enabled()) {
            return self::finish($rows, 'skipped', null, 'IndexNow is not configured', $result);
        }
        $key = Settings::get('indexnow_key');
        try {
            $response = Http::request('POST', self::ENDPOINT, [
                'host' => parse_url(Config::str('app.url'), PHP_URL_HOST),
                'key' => $key,
                'keyLocation' => Config::url("/$key.txt"),
                'urlList' => array_values(array_unique($rows)),
            ]);
        } catch (RuntimeException $e) {
            Logger::exception($e);
            return self::finish($rows, 'failed', null, 'No response', $result);
        }
        $accepted = in_array($response['status'], [200, 202], true);
        return self::finish($rows, $accepted ? 'sent' : 'failed', $response['status'], $accepted ? null : mb_substr($response['body'], 0, 255), $result);
    }

    private static function finish(array $rows, string $status, ?int $httpCode, ?string $message, array $result): array
    {
        Db::update('indexnow_log', [
            'status' => $status,
            'http_code' => $httpCode,
            'message' => $message,
            'sent_at' => date('Y-m-d H:i:s'),
        ], ['id' => array_keys($rows)]);
        $result[$status] = count($rows);
        return $result;
    }
}
