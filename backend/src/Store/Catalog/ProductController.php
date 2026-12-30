<?php
declare(strict_types=1);

namespace Gimt\Store\Catalog;

use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\RateLimiter;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Features;
use Gimt\Support\ProductCards;
use Gimt\Support\Uploads;

final class ProductController
{
    public function index(Request $request): Response
    {
        $filter = ProductFilter::fromRequest($request);
        if ($filter->q !== null && !Features::on('search')) {
            throw ApiException::featureOff(404);
        }
        [$page, $perPage] = [$request->page(), $request->perPage()];
        $sort = $filter->sort($request->enum('sort', ProductFilter::SORTS));
        $total = ProductList::total($filter);
        // Filters that leave nothing over say nothing about the words.
        if ($filter->q !== null && $page === 1 && !$filter->narrowsSearch()) {
            SearchLog::record($request, $filter->q, $filter->isExact ? $total : 0);
        }
        return Response::paginated(
            ($page - 1) * $perPage < $total ? ProductList::cards($filter, $perPage, ($page - 1) * $perPage, $sort) : [],
            $total,
            $page,
            $perPage,
            ['facets' => Facets::for($filter), 'sort' => $sort, 'did_you_mean' => $filter->didYouMean, 'partial' => $filter->isPartial],
        )->cachePublic();
    }

    public function show(Request $request, string $slug): Response
    {
        return Response::json(ProductPage::detail($slug))->cachePublic();
    }

    public function related(Request $request, string $slug): Response
    {
        return Response::json(ProductPage::related($slug))->cachePublic();
    }

    public function boughtTogether(Request $request, string $slug): Response
    {
        return Response::json(ProductPage::boughtTogether($slug))->cachePublic();
    }

    public function byIds(Request $request): Response
    {
        $ids = array_filter($request->csv('ids'), static fn (string $id): bool => preg_match('/^\d{1,9}$/', $id) === 1);
        return Response::json(ProductCards::byIds(array_slice(array_values($ids), 0, 24)))->cachePublic();
    }

    /** Streams the free preview, shown in the browser. */
    public function sample(Request $request, string $slug): Response
    {
        $product = ProductPage::find($slug);
        $file = Db::one('SELECT storage_path, original_name, mime FROM digital_files WHERE product_id = ? AND is_active = 1 AND is_sample = 1 ORDER BY sort_order, id LIMIT 1', [$product['id']]);
        $path = $file === null ? null : Uploads::ebookPath($file['storage_path']);
        if ($path === null || !is_file($path)) {
            throw ApiException::notFound('There is no free preview for this product.');
        }
        $name = "{$product['name']} - preview." . strtolower(pathinfo($file['original_name'], PATHINFO_EXTENSION) ?: 'pdf');
        return Response::file($request, $path, $name, $file['mime'], inline: true);
    }

    /** Counts one view per visitor, product and hour. */
    public function view(Request $request, string $slug): Response
    {
        $id = ProductPage::find($slug)['id'];
        if (RateLimiter::allow("product-view-$id", $request->ip(), 1, 3600)) {
            Db::exec('UPDATE products SET view_count = view_count + 1, updated_at = updated_at WHERE id = ?', [$id]);
        }
        return Response::json(['ok' => true]);
    }
}
