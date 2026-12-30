<?php
declare(strict_types=1);

namespace Gimt\Store\Catalog;

use Gimt\Core\Db;
use Gimt\Support\ProductCards;
use Gimt\Support\Search\MysqlSearch;
use Gimt\Support\Search\Search;
use Gimt\Support\Search\SearchResult;

/**
 * Prepares what a shopper typed for the search engine: common short forms, Hindi words and compounds written differently
 * are searched as typed and as the words used in the catalogue. "class 12", "12th" or "कक्षा १२" narrows the results to that class instead of
 * matching any "12", and "ebooks" narrows them to digital products instead of matching every book.
 */
final class SearchQuery
{
    private const WORDS = [
        'maths' => 'mathematics', 'math' => 'mathematics', 'gk' => 'general knowledge', 'sst' => 'social science', 'evs' => 'environmental studies',
        'bio' => 'biology', 'chem' => 'chemistry', 'std' => 'class', 'grade' => 'class', 'ebook' => 'e-book', 'ebooks' => 'e-books',
        'जीव विज्ञान' => 'biology', 'सामाजिक विज्ञान' => 'social science', 'सामान्य ज्ञान' => 'general knowledge', 'रसायन विज्ञान' => 'chemistry', 'भौतिक विज्ञान' => 'physics',
        'हिंदी' => 'hindi', 'हिन्दी' => 'hindi', 'अंग्रेजी' => 'english', 'अंग्रेज़ी' => 'english', 'गणित' => 'mathematics', 'विज्ञान' => 'science', 'भौतिकी' => 'physics', 'रसायन' => 'chemistry',
        'इतिहास' => 'history', 'भूगोल' => 'geography', 'संविधान' => 'constitution', 'राजनीति' => 'polity', 'कक्षा' => 'class', 'परीक्षा' => 'exam', 'रेलवे' => 'railway', 'बैंक' => 'bank',
        'किताब' => 'book', 'किताबें' => 'books', 'पुस्तक' => 'book', 'पुस्तकें' => 'books', 'कॉपी' => 'notebook', 'पेन' => 'pen', 'कलम' => 'pen', 'पेंसिल' => 'pencil', 'बैग' => 'bag', 'बोतल' => 'bottle', 'रंग' => 'colour',
    ];
    private const DIGITS = ['०' => '0', '१' => '1', '२' => '2', '३' => '3', '४' => '4', '५' => '5', '६' => '6', '७' => '7', '८' => '8', '९' => '9'];
    private const CLASS_WORD = '(?:class|std|grade|कक्षा)';
    private const IN_CLASS = '/(?<![\p{L}\p{M}\p{N}])(?:' . self::CLASS_WORD . '[\s-]*(1[0-2]|[1-9])(?:st|nd|rd|th)?|(1[0-2]|[1-9])(?:st|nd|rd|th)(?:\s+' . self::CLASS_WORD . ')?)(?![\p{L}\p{M}\p{N}])/iu';
    private const EBOOK = '/(?<![\p{L}\p{M}\p{N}])e[\s-]?books?(?![\p{L}\p{M}\p{N}])/iu';

    public static function run(string $typed): SearchResult
    {
        $rest = $text = trim(strtr(preg_replace('/\s+/u', ' ', $typed), self::DIGITS));
        $within = null;
        [$class, $format] = ['', ''];
        if (preg_match(self::IN_CLASS, $rest, $m)) {
            $class = 'class ' . ($m[1] !== '' ? $m[1] : $m[2]);
            $within = self::products(
                "p.id IN (SELECT pt.product_id FROM product_terms pt JOIN terms t ON t.id = pt.term_id WHERE t.type = 'class' AND t.slug = ?)",
                [strtr($class, ' ', '-')],
                'p.name REGEXP ? DESC, p.is_book DESC',
                ["$class([^0-9]|$)"],
            );
            $rest = str_replace($m[0], ' ', $rest);
        }
        if (preg_match(self::EBOOK, $rest)) {
            $format = 'e-books';
            // A stand for e-book readers is still found by its own name.
            $digital = self::products("p.type = 'digital' OR p.name REGEXP ?", ['(?<![\\p{L}\\p{N}])e[ -]?book'], "p.type = 'digital' DESC");
            $within = $within === null ? $digital : array_values(array_intersect($within, $digital));
            $rest = preg_replace(self::EBOOK, ' ', $rest);
        }
        if ($within === null) {
            return self::search($text);
        }
        if ($within !== [] && MysqlSearch::words($rest) === []) {
            return new SearchResult($within);
        }
        $result = self::search($rest);
        $ids = array_values(array_intersect($result->ids, $within));
        return $ids === [] ? self::search($text) : new SearchResult($ids, $result->didYouMean === null ? null : trim("$class $result->didYouMean $format"), $result->partial);
    }

    /** Names with the typed words come first, then what the catalogue's words find, then other matches of the typed words. */
    private static function search(string $text): SearchResult
    {
        $translated = self::translate($text);
        $result = Search::query($translated);
        $typed = $translated === $text ? $result : Search::query($text);
        if ($typed === $result || !$typed->isExact()) {
            return $result;
        }
        [$inName, $params] = MysqlSearch::inName(MysqlSearch::words($text));
        $named = Db::column('SELECT p.id FROM products p WHERE p.id IN (' . Db::in($typed->ids) . ") AND $inName", [...$typed->ids, ...$params]);
        return new SearchResult(array_values(array_unique([...array_intersect($typed->ids, $named), ...($result->isExact() ? $result->ids : []), ...$typed->ids])));
    }

    /** @return list<int> visible products, bestsellers first within $order */
    private static function products(string $where, array $params, string $order, array $orderParams = []): array
    {
        return Db::column(
            'SELECT p.id FROM products p JOIN categories c ON c.id = p.category_id WHERE ' . ProductCards::VISIBLE . " AND ($where) ORDER BY $order, p.sold_count DESC, p.id",
            [...$params, ...$orderParams],
        );
    }

    private static function translate(string $text): string
    {
        $words = implode('|', array_map('preg_quote', array_keys(self::WORDS)));
        return MysqlSearch::respell(preg_replace_callback("/(?<![\\p{L}\\p{M}\\p{N}-])(?:$words)(?![\\p{L}\\p{M}\\p{N}-])/iu", static fn (array $m): string => self::WORDS[mb_strtolower($m[0])], $text));
    }
}
