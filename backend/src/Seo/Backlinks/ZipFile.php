<?php
declare(strict_types=1);

namespace Gimt\Seo\Backlinks;

use Gimt\Core\ApiException;

/** Reads the CSV files in a ZIP. PHP's own extension for that is missing on many servers. */
final class ZipFile
{
    private const MAX_FILES = 20;
    private const MAX_BYTES = 30_000_000;

    public static function isZip(string $data): bool
    {
        return str_starts_with($data, "PK\x03\x04");
    }

    /** @return array<string, string> name => content of every CSV file */
    public static function csvFiles(string $data): array
    {
        $end = strrpos($data, "PK\x05\x06");
        $list = $end === false || strlen($data) < $end + 22 ? throw self::broken() : unpack('vcount/Vsize/Vstart', $data, $end + 10);
        $files = [];
        $left = self::MAX_BYTES;
        for ($i = 0, $at = $list['start']; $i < $list['count']; $i++, $at += 46 + $entry['name'] + $entry['extra'] + $entry['comment']) {
            if (substr($data, $at, 4) !== "PK\x01\x02" || strlen($data) < $at + 46) {
                throw self::broken();
            }
            $entry = unpack('vflags/vmethod/x8/Vpacked/Vsize/vname/vextra/vcomment/x8/Vstart', $data, $at + 8);
            $name = substr($data, $at + 46, $entry['name']);
            if (!str_ends_with(strtolower($name), '.csv') || str_starts_with(basename($name), '.')) {
                continue;
            }
            if (count($files) === self::MAX_FILES || $entry['size'] > $left) {
                throw ApiException::validation(['file' => 'This ZIP file holds more than can be read at once. Upload the CSV files one by one.']);
            }
            $files[mb_scrub($name)] = self::content($data, $entry);
            $left -= $entry['size'];
        }
        return $files !== [] ? $files : throw ApiException::validation(['file' => 'There is no CSV file in this ZIP file.']);
    }

    /** What is stored may be longer than it claims; more than that is never unpacked. */
    private static function content(string $data, array $entry): string
    {
        $isLocal = substr($data, $entry['start'], 4) === "PK\x03\x04" && strlen($data) >= $entry['start'] + 30;
        $isReadable = $isLocal && ($entry['flags'] & 1) === 0 && in_array($entry['method'], [0, 8], true);
        $head = $isReadable ? unpack('vname/vextra', $data, $entry['start'] + 26) : throw self::broken();
        $packed = substr($data, $entry['start'] + 30 + $head['name'] + $head['extra'], $entry['packed']);
        $text = $entry['method'] === 0 || $entry['size'] === 0 ? $packed : @gzinflate($packed, $entry['size']);
        return $text !== false && strlen($text) === $entry['size'] ? $text : throw self::broken();
    }

    private static function broken(): ApiException
    {
        return ApiException::validation(['file' => 'This ZIP file cannot be read. Unpack it and upload the CSV file in it.']);
    }
}
