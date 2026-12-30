<?php
declare(strict_types=1);

namespace Gimt\Analytics;

use Gimt\Core\ApiException;
use Gimt\Core\Config;
use RuntimeException;

/** The file that knows the country, state and city of an internet address, such as "IP to City Lite" of db-ip.com. */
final class LocationFile
{
    private const MAX_MB = 300;
    /** "DB-IP City Lite" has about 60 MB packed and 130 MB unpacked. */
    private const MAX_UNPACKED = 600 * 1024 * 1024;
    private const CHUNK = 262_144;
    private const UNREADABLE = 'This file could not be read. Choose the file "IP to City Lite" in the format MMDB from db-ip.com.';

    /** @return array{country: string, region: string, city: string}|null null = no file, or the file does not know */
    public static function find(string $ip): ?array
    {
        $path = self::path();
        try {
            $record = $path === null ? null : Mmdb::open($path)->find($ip);
        } catch (RuntimeException) {
            return null; // a damaged file: the time zone has to do
        }
        $country = $record['country']['iso_code'] ?? null;
        if (!is_string($country) || preg_match('/^[A-Z]{2}$/', $country) !== 1) {
            return null;
        }
        $name = static fn (mixed $value): string => is_string($value) && mb_check_encoding($value, 'UTF-8') ? mb_substr($value, 0, 80) : '';
        return ['country' => $country, 'region' => $name($record['subdivisions'][0]['names']['en'] ?? null), 'city' => $name($record['city']['names']['en'] ?? null)];
    }

    /** LocationFile in analytics.ts */
    public static function describe(): ?array
    {
        $path = self::path();
        try {
            $about = $path === null ? null : Mmdb::open($path)->metadata;
        } catch (RuntimeException) {
            return null;
        }
        return $about === null ? null : [
            'name' => strtr(preg_replace('/\s*\(.*$/', '', $about['database_type']), ['DBIP' => 'DB-IP', '-' => ' ']),
            'built_at' => date(DATE_ATOM, $about['build_epoch']),
            'size' => filesize($path),
            'has_cities' => stripos($about['database_type'], 'city') !== false,
            'credit' => self::credit($about['database_type']),
        ];
    }

    /** Megabytes a file may have when it is uploaded: PHP often allows less than we do. */
    public static function maxUpload(): int
    {
        $limits = array_map(static fn (string $name): int => intdiv(ini_parse_quantity((string) ini_get($name)), 1024 * 1024), ['upload_max_filesize', 'post_max_size']);
        return min(self::MAX_MB, ...array_filter($limits, static fn (int $limit): bool => $limit > 0));
    }

    /** Takes a file as .mmdb or .mmdb.gz. The one before goes only when the new one can be read. */
    public static function install(string $source): void
    {
        $target = self::folder() . '/' . date('YmdHis') . '-' . bin2hex(random_bytes(3)) . '.mmdb';
        try {
            self::unpack($source, "$target.part");
            self::check("$target.part");
            rename("$target.part", $target);
        } finally {
            @unlink("$target.part");
        }
        self::remove($target);
    }

    /** Fetches the free file of this month, or of the month before while the new one is not out yet. */
    public static function fetch(): void
    {
        set_time_limit(1200);
        ignore_user_abort(true);
        $lock = fopen(self::folder() . '/fetch.lock', 'c');
        if (!flock($lock, LOCK_EX | LOCK_NB)) {
            throw ApiException::conflict('The file is being fetched already. Please wait a few minutes.');
        }
        $packed = self::folder() . '/fetched.part';
        try {
            foreach (['first day of this month', 'first day of last month'] as $month) {
                if (self::download(sprintf(Config::str('location.url'), date('Y-m', strtotime($month))), $packed) && self::tryToInstall($packed)) {
                    return;
                }
            }
        } finally {
            @unlink($packed);
        }
        throw ApiException::conflict('db-ip.com did not send the file. Please try again later, or download it there yourself and upload it here.');
    }

    private static function tryToInstall(string $source): bool
    {
        try {
            self::install($source);
            return true;
        } catch (ApiException $e) {
            return $e->errorCode === 'validation_failed' ? false : throw $e;
        }
    }

    public static function delete(): void
    {
        self::remove();
    }

    private static function path(): ?string
    {
        // Names begin with the time of the installation. A file that is still in use cannot be deleted on Windows and may stay for a while.
        $files = glob(Config::storage('location/*.mmdb')) ?: [];
        return $files === [] ? null : max($files);
    }

    private static function folder(): string
    {
        $folder = Config::storage('location');
        if (!is_dir($folder)) {
            mkdir($folder, 0775, true);
        }
        return $folder;
    }

    private static function remove(string $except = ''): void
    {
        foreach (glob(Config::storage('location/*.mmdb')) ?: [] as $file) {
            if (basename($file) !== basename($except)) {
                @unlink($file);
            }
        }
    }

    /** gzopen() reads files that are not packed as they are. */
    private static function unpack(string $source, string $target): void
    {
        $in = gzopen($source, 'rb');
        $out = fopen($target, 'wb');
        try {
            for ($size = 0; !gzeof($in); $size += strlen($chunk)) {
                $chunk = @gzread($in, self::CHUNK);
                if ($chunk === false || $chunk === '' || $size > self::MAX_UNPACKED) {
                    break; // the check that follows finds out what is missing
                }
                if (@fwrite($out, $chunk) !== strlen($chunk)) {
                    throw ApiException::conflict('There is not enough space on the server for this file.');
                }
            }
        } finally {
            gzclose($in);
            fclose($out);
        }
    }

    private static function check(string $path): void
    {
        try {
            $file = Mmdb::open($path);
            for ($n = 1; $n < 224; $n++) {
                if (is_string($file->find("$n.1.1.1")['country']['iso_code'] ?? null)) {
                    return;
                }
            }
        } catch (RuntimeException) {
            // explained below
        }
        throw ApiException::validation(['file' => self::UNREADABLE], self::UNREADABLE);
    }

    /** Written to the disk piece by piece; false when there is no such file or it did not come completely. */
    private static function download(string $url, string $target): bool
    {
        $in = @fopen($url, 'rb', false, stream_context_create(['http' => ['timeout' => 30, 'ignore_errors' => true, 'follow_location' => 1, 'max_redirects' => 3, 'user_agent' => 'GIMT.Store']]));
        if ($in === false) {
            return false;
        }
        $lines = implode("\n", stream_get_meta_data($in)['wrapper_data']);
        $status = preg_match_all('~^HTTP/\S+ (\d{3})~m', $lines, $m) ? (int) end($m[1]) : 0;
        $length = preg_match_all('~^content-length:\s*(\d+)~mi', $lines, $m) ? (int) end($m[1]) : null;
        $out = fopen($target, 'wb');
        $max = self::MAX_MB * 1024 * 1024;
        $size = $status === 200 && ($length ?? 0) <= $max ? @stream_copy_to_stream($in, $out, $max + 1) : 0;
        fclose($in);
        fclose($out);
        return $size > 0 && $size <= $max && ($length === null || $size === $length);
    }

    /** @return array{text: string, url: string}|null what the licence of the file asks us to show with every place */
    private static function credit(string $type): ?array
    {
        return match (true) {
            str_starts_with($type, 'DBIP') => ['text' => 'IP Geolocation by DB-IP', 'url' => 'https://db-ip.com'],
            str_starts_with($type, 'GeoLite') => ['text' => 'This product includes GeoLite2 data created by MaxMind, available from https://www.maxmind.com', 'url' => 'https://www.maxmind.com'],
            default => null,
        };
    }
}
