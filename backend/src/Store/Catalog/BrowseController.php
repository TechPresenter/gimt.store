<?php
declare(strict_types=1);

namespace Gimt\Store\Catalog;

use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Store\Seo\Redirects;
use Gimt\Support\ProductCards;

/** The ways into the catalogue besides categories: terms, brands, authors and collections. */
final class BrowseController
{
    private const AUTHORS = 'SELECT a.id, a.name, a.slug, a.bio, a.photo,
            (SELECT COUNT(*) FROM product_authors pa JOIN products p ON p.id = pa.product_id JOIN categories c ON c.id = p.category_id WHERE pa.author_id = a.id AND ' . ProductCards::VISIBLE . ') AS product_count
        FROM authors a WHERE a.is_active = 1';

    public function terms(Request $request): Response
    {
        $type = $request->query('type');
        if ($type !== null && !in_array($type, ProductFilter::TERM_TYPES, true)) {
            throw ApiException::validation(['type' => 'Choose one of: ' . implode(', ', ProductFilter::TERM_TYPES) . '.']);
        }
        return Response::json(Terms::list($type))->cachePublic();
    }

    public function term(Request $request, string $type, string $slug): Response
    {
        return Response::json(Terms::detail($type, $slug) ?? throw Redirects::missing("/$type/$slug", 'This page does not exist.'))->cachePublic();
    }

    public function brands(Request $request): Response
    {
        [$kind, $featured] = [$request->enum('kind', ['brand', 'publisher']), $request->bool('featured')];
        [$page, $perPage] = [$request->page(), $request->perPage(200, 500)];
        return Response::paginated(Brands::list($kind, $featured, $perPage, ($page - 1) * $perPage), Brands::total($kind, $featured), $page, $perPage)->cachePublic();
    }

    public function brand(Request $request, string $slug): Response
    {
        return Response::json(Brands::bySlug($slug) ?? throw Redirects::missing("/brand/$slug", 'This brand does not exist.'))->cachePublic();
    }

    public function authors(Request $request): Response
    {
        [$page, $perPage] = [$request->page(), $request->perPage(200, 500)];
        $authors = Db::all(self::AUTHORS . ' ORDER BY a.name, a.id LIMIT ? OFFSET ?', [$perPage, ($page - 1) * $perPage]);
        return Response::paginated($authors, Db::value('SELECT COUNT(*) FROM authors WHERE is_active = 1'), $page, $perPage)->cachePublic();
    }

    public function author(Request $request, string $slug): Response
    {
        return Response::json(Db::one(self::AUTHORS . ' AND a.slug = ?', [$slug]) ?? throw Redirects::missing("/author/$slug", 'This author does not exist.'))->cachePublic();
    }

    public function collections(Request $request): Response
    {
        return Response::json(Collections::list())->cachePublic();
    }

    public function collection(Request $request, string $slug): Response
    {
        return Response::json(Collections::find($slug) ?? throw Redirects::missing("/collection/$slug", 'This collection does not exist.'))->cachePublic();
    }
}
