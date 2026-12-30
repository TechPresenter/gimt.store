<?php
declare(strict_types=1);

namespace Gimt\Support\Search;

use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Support\Isbn;
use Gimt\Support\ProductCards;

/**
 * Tries, in order, until something matches: ISBN or SKU; every word (as a prefix, FULLTEXT); every word anywhere (LIKE);
 * the spelling-corrected query; any of the words.
 */
final class MysqlSearch implements SearchDriver
{
    private const VISIBLE = 'FROM products p JOIN categories c ON c.id = p.category_id WHERE ' . ProductCards::VISIBLE;
    private const MATCH = 'MATCH(p.name, p.subtitle, p.search_text) AGAINST (? IN BOOLEAN MODE)';

    /** InnoDB leaves these out of the index, so requiring them would match nothing. */
    private const STOP_WORDS = [
        'a', 'about', 'an', 'are', 'as', 'at', 'be', 'by', 'com', 'de', 'en', 'for', 'from', 'how', 'i', 'in', 'is', 'it', 'la', 'of', 'on',
        'or', 'that', 'the', 'this', 'to', 'was', 'what', 'when', 'where', 'who', 'will', 'with', 'und', 'www', 'and',
    ];

    public function name(): string
    {
        return 'mysql';
    }

    public function search(string $query, int $limit = 1000): SearchResult
    {
        $words = self::words($query);
        $ids = $this->byCode($query, $limit) ?: $this->byAllWords($query, $words, $limit) ?: $this->byLike($query, $words, $limit);
        if ($ids !== [] || $words === []) {
            return new SearchResult($ids);
        }
        $corrected = $this->correct($words);
        if ($corrected !== $words) {
            $text = implode(' ', $corrected);
            $ids = $this->byAllWords($text, $corrected, $limit);
            if ($ids !== []) {
                return new SearchResult($ids, $text);
            }
        }
        return new SearchResult($this->byAnyWord($corrected, $limit), partial: true);
    }

    public function healthy(): bool
    {
        return true;
    }

    public function documents(): int
    {
        return Db::value('SELECT COUNT(*) ' . self::VISIBLE);
    }

    /** @return list<string> lower-case words worth searching for, at most ten */
    public static function words(string $query): array
    {
        return array_slice(self::split($query), 0, 10);
    }

    /**
     * The words of two letters once more, as "10__ gk__". Most servers index only words of three letters and more; the
     * search for "10*" finds this spelling on every one of them.
     */
    public static function padded(string $text): string
    {
        return implode(' ', array_map(static fn (string $w): string => $w . '__', array_filter(self::split($text), static fn (string $w): bool => mb_strlen($w) === 2)));
    }

    /** @return list<string> every useful word once, cut the way the index cuts them: "Lucent's" is "lucent" */
    private static function split(string $text): array
    {
        $words = preg_split('/[^\p{L}\p{M}\p{N}]+/u', preg_replace("/['’]s(?![\p{L}\p{M}\p{N}])/u", '', mb_strtolower($text)), -1, PREG_SPLIT_NO_EMPTY);
        return array_values(array_unique(array_diff($words, self::STOP_WORDS)));
    }

    /**
     * SQL condition for "the name has all these words, whole", so that "ca" prefers "CA Foundation" to "Camlin".
     *
     * @param list<string> $words from words()
     * @return array{string, list<string>} condition and parameters
     */
    public static function inName(array $words): array
    {
        return [$words === [] ? '0' : implode(' AND ', array_fill(0, count($words), 'p.name REGEXP ?')), array_map(self::wholeWord(...), $words)];
    }

    /** @param string $joiners more characters that make $word part of something longer, escaped for a regex */
    private static function wholeWord(string $word, string $joiners = ''): string
    {
        return "(?<![\\p{L}\\p{M}\\p{N}$joiners])$word(?![\\p{L}\\p{M}\\p{N}$joiners])";
    }

    /** @return list<int> */
    private function byCode(string $query, int $limit): array
    {
        $isbn = Isbn::normalise($query);
        return Db::column(
            'SELECT p.id FROM products p JOIN categories c ON c.id = p.category_id LEFT JOIN product_books pb ON pb.product_id = p.id
             WHERE ' . ProductCards::VISIBLE . ' AND (p.sku = ? OR pb.isbn13 = ? OR pb.isbn10 = ?) ORDER BY p.id LIMIT ?',
            [$query, $isbn === null ? null : Isbn::to13($isbn), $isbn === null ? null : Isbn::to10($isbn), $limit],
        );
    }

    /** @return list<int> */
    private function byAllWords(string $query, array $words, int $limit): array
    {
        $indexed = array_filter($words, static fn (string $w): bool => mb_strlen($w) >= 2);
        if ($indexed === []) {
            return [];
        }
        return $this->fulltext($query, $words, implode(' ', array_map(static fn (string $w): string => "+$w*", $indexed)), $limit);
    }


    /**
     * Products with more of the words first. When some have several, those with a single one are left out: "upsc books under 500"
     * is not about paper with 500 sheets.
     *
     * @return list<int>
     */
    private function byAnyWord(array $words, int $limit): array
    {
        $long = array_values(array_filter($words, static fn (string $w): bool => mb_strlen($w) >= 3));
        if ($long === []) {
            return [];
        }
        $any = implode(' ', $long);
        $rows = Db::all(
            'SELECT p.id, ' . implode(' + ', array_fill(0, count($long), '(' . self::MATCH . ' > 0)')) . ' AS found ' . self::VISIBLE . ' AND ' . self::MATCH
            . ' ORDER BY found DESC, ' . self::MATCH . ' + LOG10(1 + p.sold_count) DESC, p.id LIMIT ?',
            [...$long, $any, $any, min($limit, 60)],
        );
        $least = min(2, $rows[0]['found'] ?? 0);
        return array_column(array_filter($rows, static fn (array $row): bool => $row['found'] >= $least), 'id');
    }

    /** Names with all the words first, then relevance with a boost for names that contain the phrase and a small one for popular products. */
    private function fulltext(string $phrase, array $words, string $expression, int $limit): array
    {
        $like = addcslashes($phrase, '%_\\');
        [$inName, $nameParams] = self::inName($words);
        return array_column(Db::all(
            'SELECT p.id, (' . self::MATCH . " + 100 * ($inName)" . ' + 40 * (p.name LIKE ?) + 20 * (p.name LIKE ?) + LOG10(1 + p.sold_count)) AS score '
            . self::VISIBLE . ' AND ' . self::MATCH . ' ORDER BY score DESC, p.id LIMIT ?',
            [$expression, ...$nameParams, "$like%", "%$like%", $expression, $limit],
        ), 'id');
    }

    /** Finds words inside other words and single characters, which FULLTEXT cannot. */
    private function byLike(string $query, array $words, int $limit): array
    {
        if ($words === []) {
            return [];
        }
        $conditions = $params = [];
        foreach ($words as $word) {
            // Nearly every text contains any given letter, so a single one has to stand alone, as in "C++".
            [$operator, $params[]] = mb_strlen($word) === 1 ? ['REGEXP', self::wholeWord($word)] : ['LIKE', '%' . addcslashes($word, '%_\\') . '%'];
            $conditions[] = "CONCAT_WS(' ', p.name, p.subtitle, p.search_text) $operator ?";
        }
        // "c" prefers "Let Us C" to the initials in "H.C. Verma" and to "USB-C".
        $alone = array_map(static fn (string $w): string => self::wholeWord($w, '.\\-'), $words);
        return Db::column(
            'SELECT p.id ' . self::VISIBLE . ' AND ' . implode(' AND ', $conditions) . ' ORDER BY p.name LIKE ? DESC, (' . self::inName($words)[0] . ') DESC, p.sold_count DESC, p.id LIMIT ?',
            [...$params, '%' . addcslashes($query, '%_\\') . '%', ...$alone, $limit],
        );
    }

    /** Replaces each unknown Latin word with the closest word used in the catalogue. */
    private function correct(array $words): array
    {
        $vocabulary = self::vocabulary();
        return array_map(static function (string $word) use ($vocabulary): string {
            $length = strlen($word);
            if ($length < 4 || isset($vocabulary[$word]) || !preg_match('/^[a-z]+$/', $word)) {
                return $word;
            }
            $best = $word;
            $bestScore = ($length >= 6 ? 2 : 1) + 0.99;
            foreach ($vocabulary as $candidate => $uses) {
                $candidate = (string) $candidate;
                if (abs(strlen($candidate) - $length) > 2) {
                    continue;
                }
                // Common words and a shared first letter win ties.
                $score = levenshtein($word, $candidate) + ($candidate[0] === $word[0] ? 0 : 0.5) - min(0.4, $uses / 1000);
                if ($score < $bestScore) {
                    [$best, $bestScore] = [$candidate, $score];
                }
            }
            return $best;
        }, $words);
    }

    /** Compounds and initials written the way the catalogue writes them: "pendrive" is "pen drive", "note book" is "notebook", "hc verma" is "h c verma". */
    public static function respell(string $text): string
    {
        $forms = self::compounds();
        $words = explode(' ', $text);
        for ($i = 0; $i < count($words); $i++) {
            $joined = isset($words[$i + 1]) ? $forms[self::singular(mb_strtolower($words[$i] . $words[$i + 1]))] ?? null : null;
            $own = $forms[self::singular(mb_strtolower($words[$i]))] ?? '';
            if ($joined !== null && !str_contains($joined, ' ')) {
                array_splice($words, $i, 2, $joined);
            } elseif (str_contains($own, ' ')) {
                $words[$i] = $own;
            }
        }
        return implode(' ', $words);
    }

    /** @return array<string, string> written together => as in names of products and authors: "notebook" => "notebook", "pendrive" => "pen drive", "hc" => "h c" */
    private static function compounds(): array
    {
        return FileCache::remember('catalog:compounds', 3600, static function (): array {
            $single = $pairs = [];
            foreach (Db::column('SELECT p.name ' . self::VISIBLE . ' UNION SELECT name FROM authors WHERE is_active = 1') as $name) {
                $name = mb_strtolower($name);
                preg_match_all('/[a-z]{4,}/', $name, $words);
                preg_match_all('/(?<![a-z])(?=([a-z]{2,})[ -]([a-z]{2,}))/', $name, $neighbours, PREG_SET_ORDER);
                preg_match_all('/(?<![a-z.])(?:[a-z]\. ?){2,}/', $name, $initials);
                foreach ($initials[0] as $letters) {
                    $letters = preg_replace('/[^a-z]/', '', $letters);
                    $pairs[$letters] = implode(' ', str_split($letters));
                }
                foreach ($words[0] as $word) {
                    $single[self::singular($word)] = self::singular($word);
                }
                foreach ($neighbours as [, $first, $second]) {
                    $pairs[self::singular($first . $second)] = $first . ' ' . self::singular($second);
                }
            }
            return $single + $pairs;
        });
    }

    /** Good enough to compare two spellings; the search itself looks for words that start with the result. */
    private static function singular(string $word): string
    {
        return preg_replace('/(?<=x|ch|sh)es$|(?<=[a-rt-z]{3})s$/', '', $word);
    }

    /** @return array<string, int> word => number of products using it */
    private static function vocabulary(): array
    {
        return FileCache::remember('catalog:vocabulary', 3600, static function (): array {
            $counts = [];
            foreach (Db::each("SELECT CONCAT_WS(' ', p.name, p.subtitle, p.search_text) AS text " . self::VISIBLE) as $row) {
                preg_match_all('/[a-z]{4,}/', mb_strtolower($row['text']), $found);
                foreach (array_unique($found[0]) as $word) {
                    $counts[$word] = ($counts[$word] ?? 0) + 1;
                }
            }
            return $counts;
        });
    }
}
