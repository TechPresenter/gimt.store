<?php
declare(strict_types=1);

namespace Gimt\Store\Seo;

use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Core\RateLimiter;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Seo\Llms;
use Gimt\Seo\Meta;
use Gimt\Seo\Misses;
use Gimt\Seo\Robots;
use Gimt\Seo\StructuredData;

final class SeoController
{
    /** Enough for a reader with an old bookmark list, too little for a scanner. */
    private const MISSES_PER_HOUR = 20;

    public function sitemap(Request $request): Response
    {
        return Response::json(Sitemap::data())->cachePublic();
    }

    /** SeoMeta: ?path=/product/… ; null = the page uses its own text */
    public function meta(Request $request): Response
    {
        return Response::json(Meta::forPath(mb_substr($request->query('path') ?? '/', 0, 400)))->cachePublic();
    }

    /** SeoStructuredData: the parts of the JSON-LD that belong to the shop as a whole */
    public function structured(Request $request): Response
    {
        return Response::json(StructuredData::all())->cachePublic();
    }

    public function robots(Request $request): Response
    {
        return Response::json(['text' => Robots::text()])->cachePublic();
    }

    public function llms(Request $request): Response
    {
        return Response::json(['text' => FileCache::remember('catalog:llms', 600, Llms::text(...))])->cachePublic();
    }

    /** POST /seo/misses {path, referrer}: the storefront reports an address it did not find. The answer is always the same. */
    public function miss(Request $request): Response
    {
        $input = $request->validate(['path' => 'required|raw|max:500', 'referrer' => 'raw|max:500']);
        if (RateLimiter::allow('seo-miss', $request->ip(), self::MISSES_PER_HOUR, 3600)) {
            Misses::record($input['path'], $input['referrer']);
        }
        return Response::json(['ok' => true]);
    }

    public function redirect(Request $request): Response
    {
        $redirect = Redirects::find($request->query('path') ?? '/') ?? throw ApiException::notFound('No redirect for this address.');
        Db::exec('UPDATE redirects SET hits = hits + 1 WHERE id = ?', [$redirect['id']]);
        return Response::json(['to' => $redirect['to_path'], 'code' => $redirect['code']]);
    }

    public function googleFeed(Request $request): Response
    {
        return Response::xml(FileCache::remember('catalog:google-feed', 900, GoogleFeed::xml(...)))->cachePublic(900);
    }
}
