<?php
declare(strict_types=1);

namespace Gimt\Store\Catalog;

use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\CategoryTree;
use Gimt\Support\Features;
use Gimt\Support\ProductCards;

final class SearchController
{
    private const PRODUCT_FIELDS = ['id' => 1, 'name' => 1, 'slug' => 1, 'image' => 1, 'price' => 1, 'mrp' => 1, 'authors' => 1, 'type' => 1];

    /** SearchSuggest: popular searches while the box is empty, matches as soon as something is typed. */
    public function suggest(Request $request): Response
    {
        $q = $request->query('q') ?? '';
        if (mb_strlen($q) < 2) {
            return Response::json(['products' => [], 'categories' => [], 'authors' => [], 'brands' => [], 'popular' => SearchLog::popular()])->cachePublic();
        }
        // More ids than needed: a search server may still list products that were hidden a moment ago.
        $cards = array_slice(ProductCards::byIds(array_slice(SearchQuery::run($q)->ids, 0, 24)), 0, 6);
        return Response::json([
            'products' => array_map(static fn (array $card): array => array_intersect_key($card, self::PRODUCT_FIELDS), $cards),
            'categories' => self::categories(CategoryTree::tree(), mb_strtolower($q)),
            'authors' => self::names('authors', $q),
            'brands' => self::names('brands', $q),
            'popular' => SearchLog::popular($q, 5),
        ])->cachePublic();
    }

    /** @return list<array{name: string, url: string}> */
    private static function categories(array $nodes, string $q): array
    {
        $found = [];
        foreach ($nodes as $node) {
            if ($node['product_count'] > 0 && preg_match('/(^|[^\p{L}\p{N}])' . preg_quote($q, '/') . '/iu', $node['name'])) {
                $found[] = ['name' => $node['name'], 'url' => $node['url']];
            }
            array_push($found, ...self::categories($node['children'], $q));
        }
        return array_slice($found, 0, 4);
    }

    /** Names with a word that starts with what was typed, while they have pages. @param 'authors'|'brands' $table @return list<array{name: string, slug: string}> */
    private static function names(string $table, string $q): array
    {
        if (!Features::on($table)) {
            return [];
        }
        $like = addcslashes($q, '%_\\') . '%';
        return Db::all("SELECT name, slug FROM $table WHERE is_active = 1 AND (name LIKE ? OR name LIKE ?) ORDER BY name LIKE ? DESC, name LIMIT 4", [$like, "% $like", $like]);
    }
}
