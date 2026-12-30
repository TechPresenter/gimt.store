<?php
declare(strict_types=1);

namespace Gimt\Store\Content;

use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\RateLimiter;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Store\Seo\Redirects;

/** Landing pages and the counters of popups. */
final class DesignController
{
    private const COUNTERS = ['view' => 'views', 'click' => 'clicks', 'submit' => 'submits', 'close' => 'closes'];

    /** LandingPageData */
    public function page(Request $request, string $slug): Response
    {
        return Response::json(Design::page($slug) ?? throw Redirects::missing("/p/$slug", 'This page does not exist.'))->cachePublic();
    }

    /** {event: view|click|submit|close}. Counts only; nothing about the visitor is kept. */
    public function popupEvent(Request $request, string $id): Response
    {
        ['event' => $event] = $request->validate(['event' => 'required|in:' . implode(',', array_keys(self::COUNTERS))]);
        if (!Design::hasPopup($id)) {
            throw ApiException::notFound('This popup no longer exists.');
        }
        $visitor = RateLimiter::network($request->ip());
        if (RateLimiter::allow('popup.event', "$visitor|$id|$event", 30, 3600)) {
            $counter = self::COUNTERS[$event];
            Db::exec("INSERT INTO popup_stats (popup_id, day, $counter) VALUES (?, CURDATE(), 1) ON DUPLICATE KEY UPDATE $counter = $counter + 1", [$id]);
        }
        return Response::json(['ok' => true]);
    }
}
