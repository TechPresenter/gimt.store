<?php
declare(strict_types=1);

namespace Gimt\Support\Search;

use Gimt\Core\Db;
use Gimt\Core\Logger;
use Gimt\Support\CategoryTree;
use Gimt\Support\Isbn;
use RuntimeException;

/** Keeps products.search_text (and Meilisearch, when active) in step with authors, ISBN, brand, terms and categories. */
final class SearchIndexer
{
    private const BATCH = 300;

    /** Rebuilds every product. Returns how many. */
    public static function reindex(): int
    {
        $driver = Search::driver();
        if ($driver instanceof MeiliSearch) {
            $driver->reset();
        }
        $ids = Db::column('SELECT id FROM products ORDER BY id');
        self::index($ids, $driver);
        CategoryTree::flush();
        return count($ids);
    }

    /**
     * Call after saving products, or anything they are found by (authors, brand, terms, category).
     * A search server that is down never makes the save fail; the next reindex catches up.
     *
     * @param list<int> $productIds
     */
    public static function update(array $productIds): void
    {
        try {
            self::index($productIds, Search::driver());
        } catch (RuntimeException $e) {
            Logger::warning('Search index not updated', ['error' => $e->getMessage()]);
        }
    }

    /**
     * Call after deleting products.
     *
     * @param list<int> $productIds
     */
    public static function remove(array $productIds): void
    {
        $driver = Search::driver();
        if ($driver instanceof MeiliSearch) {
            try {
                $driver->delete($productIds);
            } catch (RuntimeException $e) {
                Logger::warning('Search index not updated', ['error' => $e->getMessage()]);
            }
        }
    }

    /** @param list<int> $productIds */
    private static function index(array $productIds, SearchDriver $driver): void
    {
        foreach (array_chunk($productIds, self::BATCH) as $ids) {
            $documents = self::documents($ids);
            Db::tx(static function () use ($documents): void {
                foreach ($documents as $document) {
                    $short = MysqlSearch::padded("{$document['name']} {$document['subtitle']} {$document['text']}");
                    Db::exec('UPDATE products SET search_text = ?, updated_at = updated_at WHERE id = ?', [trim("{$document['text']} $short"), $document['id']]);
                }
            });
            if ($driver instanceof MeiliSearch) {
                $visible = array_filter($documents, static fn (array $d): bool => $d['visible']);
                $driver->upsert(array_values(array_map(static fn (array $d): array => array_diff_key($d, ['visible' => 1]), $visible)));
                $driver->delete(array_values(array_diff($ids, array_column($visible, 'id'))));
            }
        }
    }

    /** @return list<array> */
    private static function documents(array $ids): array
    {
        $in = Db::in($ids);
        $names = static function (string $sql) use ($ids): array {
            $grouped = [];
            foreach (Db::all($sql, $ids) as $row) {
                $grouped[$row['product_id']][] = $row['name'];
            }
            return $grouped;
        };
        $authors = $names("SELECT pa.product_id, a.name FROM product_authors pa JOIN authors a ON a.id = pa.author_id WHERE pa.product_id IN ($in) ORDER BY pa.sort_order");
        $terms = $names("SELECT pt.product_id, t.name FROM product_terms pt JOIN terms t ON t.id = pt.term_id WHERE pt.product_id IN ($in) ORDER BY t.type, t.sort_order");

        $rows = Db::all(
            "SELECT p.id, p.sku, p.name, p.subtitle, p.sold_count, p.status = 'active' AND c.is_active = 1 AS visible,
                    b.name AS brand, c.name AS category, parent.name AS parent_category, pb.isbn13, pb.isbn10
             FROM products p JOIN categories c ON c.id = p.category_id LEFT JOIN categories parent ON parent.id = c.parent_id
             LEFT JOIN brands b ON b.id = p.brand_id LEFT JOIN product_books pb ON pb.product_id = p.id
             WHERE p.id IN ($in)",
            $ids,
        );
        return array_map(static function (array $row) use ($authors, $terms): array {
            $isbn = array_unique(array_filter([$row['isbn13'], $row['isbn10'], Isbn::to10($row['isbn13'] ?? ''), Isbn::to13($row['isbn10'] ?? '')]));
            $people = $authors[$row['id']] ?? [];
            return [
                'id' => $row['id'],
                'name' => $row['name'],
                'subtitle' => $row['subtitle'],
                'sku' => $row['sku'],
                'isbn' => array_values($isbn),
                'authors' => $people,
                'brand' => $row['brand'],
                'text' => implode(' ', array_filter([...$people, $row['brand'], ...$isbn, $row['sku'], ...$terms[$row['id']] ?? [], $row['category'], $row['parent_category']])),
                'sold_count' => $row['sold_count'],
                'visible' => (bool) $row['visible'],
            ];
        }, $rows);
    }
}
