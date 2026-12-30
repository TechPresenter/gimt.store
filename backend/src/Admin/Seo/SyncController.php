<?php
declare(strict_types=1);

namespace Gimt\Admin\Seo;

use Gimt\Core\ApiException;
use Gimt\Core\RateLimiter;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Seo\Bing\Bing;
use Gimt\Seo\Google\Google;
use Gimt\Seo\Google\SearchConsole;
use Gimt\Seo\Job;
use Gimt\Seo\Jobs;
use Gimt\Seo\Site;

/** /admin/seo/sync: does periodic work now instead of waiting for its time. */
final class SyncController
{
    /** Shorter than a browser and the web server wait. */
    private const SECONDS = 8;

    /** POST /sync/{rankings|indexing|links|bing|visits|vitals}: SeoSyncResult */
    public function store(Request $request, string $name): Response
    {
        if (!isset(Jobs::STEPS[$name])) {
            throw ApiException::notFound('There is no such task.');
        }
        $problem = match ($name) {
            'rankings', 'indexing' => SearchConsole::connected() === null ? 'Connect Google Search Console first.' : null,
            'bing' => (Bing::connected()->site ?? '') === '' ? 'Save the key of Bing Webmaster Tools and check it first.' : null,
            'vitals' => Google::pageSpeedKey() === '' ? 'Save a PageSpeed key first.' : (Site::isPublic() ? null : 'This works as soon as the shop is online under its own address.'),
            'links' => Site::isPublic() ? null : 'Links can be checked as soon as the shop is online under its own address.',
            default => null,
        };
        if ($problem !== null) {
            throw ApiException::conflict($problem);
        }
        RateLimiter::hit('seo-sync', (string) $request->admin['id'], 60, 600);
        set_time_limit(120);
        $job = Job::find($name);
        // While it is in the middle of its work, it goes on there; waking an earlier pause tries again.
        $job->isDue() || $job->wake();
        $steps = Jobs::run(self::SECONDS, $name);
        return Response::json(['steps' => $steps] + Job::find($name)->describe());
    }
}
