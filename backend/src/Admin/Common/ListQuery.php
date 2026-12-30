<?php
declare(strict_types=1);

namespace Gimt\Admin\Common;

use DateTimeImmutable;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Phone;

/**
 * Filters, search, sorting and paging of an admin list.
 *
 * return ListQuery::from($request)
 *     ->search('c.code', 'c.title')
 *     ->filter('c.type', $request->enum('type', ['percent', 'fixed']))
 *     ->sort(['newest' => 'c.id DESC', 'code' => 'c.code'], 'newest')
 *     ->respond('c.*', 'coupons c', self::shape(...));
 *
 * SQL text (columns, conditions, orders) must come from code, never from the request.
 */
final class ListQuery
{
    private const MAX_WORDS = 6;

    /** @var list<string> */
    private array $conditions = ['1'];
    private array $params = [];
    private string $order = '1';

    private function __construct(private readonly Request $request)
    {
    }

    public static function from(Request $request): self
    {
        return new self($request);
    }

    public function where(string $condition, array $params = []): self
    {
        $this->conditions[] = "($condition)";
        array_push($this->params, ...array_values($params));
        return $this;
    }

    /** column = value; ignored when the value is null, so optional query parameters can be passed as they are. */
    public function filter(string $column, string|int|null $value): self
    {
        return $value === null ? $this : $this->where("$column = ?", [$value]);
    }

    /** ?q= : every word must appear in at least one of the columns. A mobile number is also found in the way it is stored. */
    public function search(string ...$columns): self
    {
        $any = implode(' OR ', array_map(static fn (string $column): string => "$column LIKE ?", $columns));
        $text = $this->request->query('q') ?? '';
        $words = self::words($text);
        if (!$words) {
            return $this;
        }
        $condition = implode(' AND ', array_fill(0, count($words), "($any)"));
        // "+91 98765 43210" is stored as 9876543210. A bill number such as 7845/2026-27 looks alike, so this only adds.
        $phone = preg_match('/\p{L}/u', $text) ? null : Phone::parse($text);
        if ($phone !== null && $words !== [$phone]) {
            $condition = "($condition) OR ($any)";
            $words[] = $phone;
        }
        return $this->where($condition, array_merge(...array_map(static fn (string $word): array => array_fill(0, count($columns), self::like($word)), $words)));
    }

    /** ?from= and ?to= (YYYY-MM-DD, both inclusive, IST); either may be missing. */
    public function dates(string $column): self
    {
        $from = $this->request->date('from');
        $to = $this->request->date('to');
        if ($from !== null) {
            $this->where("$column >= ?", [$from]);
        }
        if ($to !== null) {
            $this->where("$column < ?", [(new DateTimeImmutable($to))->modify('+1 day')->format('Y-m-d')]);
        }
        return $this;
    }

    /**
     * ?sort= picks one of $orders. End each order with a unique column, or rows can repeat across pages.
     *
     * @param array<string, string> $orders
     */
    public function sort(array $orders, string $default): self
    {
        $this->order = $orders[$this->request->enum('sort', array_keys($orders), $default)];
        return $this;
    }

    /** The page with PageMeta; $map turns one row into its API shape. */
    public function respond(string $columns, string $from, callable $map, array $meta = []): Response
    {
        return $this->page(array_map($map, $this->rows($columns, $from)), $this->count($from), $meta);
    }

    /** Rows of the current page, for lists that load related data in one extra query. */
    public function rows(string $columns, string $from): array
    {
        $perPage = $this->perPage();
        return Db::all($this->sql($columns, $from) . " LIMIT $perPage OFFSET " . ($this->request->page() - 1) * $perPage, $this->params);
    }

    /** The first $limit rows, whatever ?page= says. */
    public function first(int $limit, string $columns, string $from): array
    {
        return Db::all($this->sql($columns, $from) . " LIMIT $limit", $this->params);
    }

    public function count(string $from): int
    {
        return Db::value("SELECT COUNT(*) FROM $from WHERE " . implode(' AND ', $this->conditions), $this->params);
    }

    public function page(array $items, int $total, array $meta = []): Response
    {
        return Response::paginated($items, $total, $this->request->page(), $this->perPage(), $meta);
    }

    /**
     * Every matching row as a CSV download; $map returns the cells of one row.
     *
     * @param list<string> $header
     */
    public function csv(string $filename, array $header, string $columns, string $from, callable $map): Response
    {
        $rows = Db::each($this->sql($columns, $from), $this->params);
        $rows->valid(); // runs the query now, while an error can still become a proper response
        return Response::csv($filename, $header, (static function () use ($rows, $map): iterable {
            // Not foreach: it refuses a query without rows, which valid() has already read to its end.
            for (; $rows->valid(); $rows->next()) {
                yield $map($rows->current());
            }
        })());
    }

    /** A LIKE pattern that finds the text anywhere, with % and _ taken literally. */
    public static function like(string $text): string
    {
        return '%' . addcslashes($text, '%_\\') . '%';
    }

    /** @return list<string> */
    private static function words(string $text): array
    {
        return array_slice(preg_split('/\s+/u', $text, flags: PREG_SPLIT_NO_EMPTY), 0, self::MAX_WORDS);
    }

    private function perPage(): int
    {
        return $this->request->perPage(20, 100);
    }

    private function sql(string $columns, string $from): string
    {
        return "SELECT $columns FROM $from WHERE " . implode(' AND ', $this->conditions) . " ORDER BY {$this->order}";
    }
}
