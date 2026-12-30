<?php
declare(strict_types=1);

namespace Gimt\Admin\Common;

use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Support\CategoryTree;
use Gimt\Support\IndexNow;
use Gimt\Support\Search\SearchIndexer;
use Gimt\Support\Settings;

/** Call after the transaction whenever staff change something shoppers see. */
final class ContentChange
{
    /** Clears the "catalog:" and "content:" caches and tells search engines about the changed pages. */
    public static function published(string ...$paths): void
    {
        Settings::flush();
        FileCache::flush('content');
        CategoryTree::flush(); // Last: sections, sitemap and feeds are made from the other two.
        array_map(IndexNow::queue(...), array_unique($paths));
    }

    /**
     * After saving products, or anything they are found by (brand, author, term, category).
     *
     * @param list<int> $ids
     * @param string ...$paths other pages that changed, e.g. a product's old address
     */
    public static function products(array $ids, string ...$paths): void
    {
        SearchIndexer::update($ids);
        foreach (IndexNow::enabled() ? array_chunk($ids, 500) : [] as $chunk) {
            foreach (Db::column("SELECT slug FROM products WHERE status <> 'draft' AND id IN (" . Db::in($chunk) . ')', $chunk) as $slug) {
                $paths[] = "/product/$slug";
            }
        }
        self::published(...$paths);
    }

    /**
     * After a page got a new address: a permanent redirect, without chains or loops.
     * Call it inside the transaction that changes the slug.
     */
    public static function moved(string $from, string $to): void
    {
        if ($from === $to) {
            return;
        }
        Db::delete('redirects', ['from_path' => $to]);
        Db::update('redirects', ['to_path' => $to], ['to_path' => $from]);
        Db::exec('INSERT INTO redirects (from_path, to_path, code) VALUES (?, ?, 301) ON DUPLICATE KEY UPDATE to_path = VALUES(to_path), code = 301', [$from, $to]);
    }
}
