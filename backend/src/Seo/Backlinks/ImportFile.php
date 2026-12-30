<?php
declare(strict_types=1);

namespace Gimt\Seo\Backlinks;

use Gimt\Core\ApiException;
use Gimt\Seo\Site;
use Gimt\Support\Csv;

/**
 * A list of links from Search Console, Bing Webmaster Tools or another tool: a CSV file, or a ZIP file with several. The
 * names of the columns differ and are not documented, so they are recognised by name, then by content; staff can also
 * choose them.
 */
final class ImportFile
{
    public const MAX_ROWS = 20_000;
    public const COLUMNS = ['url', 'target', 'anchor', 'seen'];
    private const SAMPLE = 5;
    private const LOOKED_AT = 30;

    /** Names in small letters with single spaces. */
    private const NAMES = [
        'url' => ['linking page', 'linking url', 'source url', 'source page', 'source', 'from url', 'url from', 'referring page url', 'referring page', 'backlink', 'backlink url', 'page with the link', 'external link'],
        'target' => ['target page', 'target url', 'target', 'to url', 'url to', 'destination url', 'linked page', 'page of the shop'],
        'anchor' => ['anchor text', 'anchor', 'anchors', 'link text', 'link anchor', 'words'],
        'seen' => ['last crawled', 'last seen', 'last seen at', 'discovered', 'discovered on', 'date'],
    ];

    /** @param array<string, list<list<string>>> $tables name of the file => lines with their cells, by line number; line 0 = header */
    private function __construct(private readonly array $tables)
    {
    }

    public static function read(string $path): self
    {
        $data = (string) file_get_contents($path);
        $tables = [];
        $rows = 0;
        foreach (ZipFile::isZip($data) ? ZipFile::csvFiles($data) : ['' => $data] as $name => $text) {
            $text = self::readable($text);
            $lines = [];
            foreach (Csv::cells($text) as $line => $cells) {
                if ($lines === [] && self::isAddress($cells[0])) { // a bare list of addresses without a header
                    $lines[0] = array_map(static fn (int $i): string => 'Column ' . ($i + 1), array_keys($cells));
                }
                if (implode('', $cells) === '') {
                    continue;
                }
                $lines[$lines === [] ? 0 : $line] = array_map('trim', $cells);
                if (++$rows > self::MAX_ROWS + 50) {
                    throw ApiException::validation(['file' => 'The file has more than ' . number_format(self::MAX_ROWS) . ' lines. Split it.']);
                }
            }
            if (count($lines) > 1) {
                $tables[$name] = $lines;
            }
        }
        return $tables !== [] ? new self($tables) : throw ApiException::validation(['file' => 'There are no lines in this file.']);
    }

    /** Excel ("Unicode text") and some tools write two bytes for every letter, and say so at the start of the file. */
    private static function readable(string $text): string
    {
        $encoding = ["\xFF\xFE" => 'UTF-16LE', "\xFE\xFF" => 'UTF-16BE'][substr($text, 0, 2)] ?? null;
        return $encoding === null ? $text : mb_convert_encoding(substr($text, 2), 'UTF-8', $encoding);
    }

    /** @return list<string> the columns of all files */
    public function headers(): array
    {
        return array_values(array_unique(array_filter(array_merge(...array_values(array_map(static fn (array $lines): array => $lines[0], $this->tables))), 'strlen')));
    }

    /** The first lines as they are written. @return list<array<string, string>> column => text */
    public function sample(): array
    {
        $lines = [];
        foreach ($this->tables as $table) {
            foreach (array_slice($table, 1, self::SAMPLE) as $cells) {
                $line = [];
                foreach ($table[0] as $place => $name) {
                    $line[$name] = mb_substr($cells[$place] ?? '', 0, 200);
                }
                $lines[] = $line;
            }
        }
        return array_slice($lines, 0, self::SAMPLE);
    }

    /**
     * Which column holds what, as far as it is recognised.
     *
     * @param array<string, string> $chosen by staff: url => "Linking page", …
     * @return array{url: ?string, target: ?string, anchor: ?string, seen: ?string}
     */
    public function columns(array $chosen = []): array
    {
        $result = array_fill_keys(self::COLUMNS, null);
        foreach ($this->tables as $table) {
            foreach ($this->places($table, $chosen) as $column => $place) {
                $result[$column] ??= $table[0][$place];
            }
        }
        return $result;
    }

    /** Only lists that count links per website or per page, as "Top linking sites" does? They hold no address of a link. */
    public function isSummary(): bool
    {
        $headers = array_map(self::plain(...), $this->headers());
        return array_intersect($headers, ['linking sites', 'linking pages', 'incoming links', 'links', 'site', 'domain']) !== [];
    }

    /**
     * The links of all files with an address column.
     *
     * @return array{links: list<array>, rows: int, refused: list<array{line: int, text: string, message: string}>} links from Links::clean()
     */
    public function links(array $chosen = []): array
    {
        $result = ['links' => [], 'rows' => 0, 'refused' => []];
        foreach ($this->tables as $table) {
            $places = $this->places($table, $chosen);
            if (!isset($places['url'])) {
                continue;
            }
            unset($table[0]);
            foreach ($table as $line => $cells) {
                $result['rows']++;
                $row = array_map(static fn (int $place): string => $cells[$place] ?? '', $places);
                try {
                    $result['links'][] = Links::clean($row);
                } catch (WebException $e) {
                    $result['refused'][] = ['line' => $line, 'text' => mb_substr($row['url'], 0, 120), 'message' => $e->getMessage()];
                }
            }
        }
        return $result;
    }

    /** @return array<string, int> column of ours => place in the table */
    private function places(array $table, array $chosen): array
    {
        $names = array_map(self::plain(...), $table[0]);
        $places = [];
        foreach (self::NAMES as $column => $known) {
            $exact = array_search($chosen[$column] ?? null, $table[0], true); // names in other scripts have no plain form
            if ($exact !== false) {
                $places[$column] = $exact;
                continue;
            }
            $wanted = isset($chosen[$column]) ? [self::plain($chosen[$column])] : ($chosen === [] ? $known : []);
            $found = array_values(array_diff(array_intersect($wanted, $names), ['']));
            if ($found !== []) {
                $places[$column] = array_search($found[0], $names, true);
            }
        }
        if ($chosen !== []) {
            return $places;
        }
        // Not recognised by name: a column full of addresses, of other websites or of the shop.
        foreach (array_keys($names) as $place) {
            $texts = array_filter(array_map(static fn (array $cells): string => $cells[$place] ?? '', array_slice($table, 1, self::LOOKED_AT)), 'strlen');
            $addresses = array_filter($texts, self::isAddress(...));
            if ($addresses === [] || count($addresses) < 0.8 * count($texts) || in_array($place, $places, true)) {
                continue;
            }
            $isOwn = count(array_filter($addresses, static fn (string $url): bool => Site::path($url) !== null)) > count($addresses) / 2;
            $places[$isOwn ? 'target' : 'url'] ??= $place;
        }
        return $places;
    }

    private static function isAddress(string $text): bool
    {
        return preg_match('#^https?://[^\s/]+\.[^\s/]#i', trim($text)) === 1;
    }

    private static function plain(string $name): string
    {
        return trim(preg_replace('/[^a-z0-9]+/', ' ', strtolower($name)));
    }
}
