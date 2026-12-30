<?php
declare(strict_types=1);

namespace Gimt\Support;

use Generator;
use Gimt\Core\ApiException;

/** Reads uploaded CSV files from Excel, Google Sheets or LibreOffice. */
final class Csv
{
    /**
     * Yields line number => row keyed by header ("Selling Price" => selling_price). Blank lines are skipped,
     * short rows are padded, the delimiter (, ; or tab) and a Windows encoding are detected.
     *
     * @param list<string> $required header names that must be present
     * @return Generator<int, array<string, string>>
     */
    public static function rows(string $path, array $required = []): Generator
    {
        $lines = self::cells((string) file_get_contents($path));
        $header = array_map(static fn (string $name): string => trim(preg_replace('/[^a-z0-9]+/', '_', strtolower($name)), '_'), $lines->current() ?? []);
        $missing = array_diff($required, $header);
        if ($missing !== []) {
            throw ApiException::validation(['file' => 'Missing columns: ' . implode(', ', $missing) . '.']);
        }
        for ($lines->next(); $lines->valid(); $lines->next()) {
            $cells = $lines->current();
            if (implode('', $cells) === '') {
                continue;
            }
            $row = [];
            foreach ($header as $i => $name) {
                if ($name !== '') {
                    $row[$name] = trim($cells[$i] ?? '');
                }
            }
            yield $lines->key() => $row;
        }
    }

    /**
     * Yields line number (from 1) => cells as they are written, the header included. A blank line is [''].
     *
     * @return Generator<int, list<string>>
     */
    public static function cells(string $text): Generator
    {
        $text = str_starts_with($text, "\xEF\xBB\xBF") ? substr($text, 3) : $text;
        if (!mb_check_encoding($text, 'UTF-8')) {
            $text = mb_convert_encoding($text, 'UTF-8', 'Windows-1252');
        }
        $handle = fopen('php://temp', 'w+b');
        fwrite($handle, $text);
        rewind($handle);

        $firstLine = (string) strtok($text, "\r\n");
        $counts = [',' => substr_count($firstLine, ','), ';' => substr_count($firstLine, ';'), "\t" => substr_count($firstLine, "\t")];
        $delimiter = array_search(max($counts), $counts, true);
        for ($line = 1; ($cells = fgetcsv($handle, null, $delimiter, escape: '')) !== false; $line++) {
            yield $line => array_map('strval', $cells);
        }
        fclose($handle);
    }
}
