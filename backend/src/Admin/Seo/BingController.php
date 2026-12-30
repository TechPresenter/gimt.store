<?php
declare(strict_types=1);

namespace Gimt\Admin\Seo;

use Gimt\Admin\Integrations\SuperAdmin;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\RateLimiter;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Seo\Bing\Bing;
use Gimt\Seo\Bing\BingException;
use Gimt\Seo\Job;
use Gimt\Support\Audit;
use Gimt\Support\Integrations;

/** /admin/seo/bing: the API key of Bing Webmaster Tools, kept encrypted. Bing tells which websites link to the shop. */
final class BingController
{
    /** SeoBing */
    public function show(Request $request): Response
    {
        $job = Job::find('bing');
        $state = $job->state();
        return Response::json([
            'connection' => Integrations::describe('bing', ['api_key'], SuperAdmin::is($request)),
            'site' => Integrations::row('bing')['config']['site'] ?? '',
            'can_change' => SuperAdmin::is($request),
            'sync' => $job->describe(),
            'found' => ($state['is_done'] ?? false) ? $state['found'] : null,
        ]);
    }

    /** PUT {api_key} */
    public function update(Request $request): Response
    {
        SuperAdmin::required($request);
        $key = trim($request->validate(['api_key' => 'required|raw|max:100'])['api_key']);
        if (preg_match('/^[A-Za-z0-9-]{20,}$/', $key) !== 1) {
            throw ApiException::validation(['api_key' => 'This does not look like an API key. It is one long word of letters and numbers.']);
        }
        Db::tx(static function () use ($request, $key): void {
            Integrations::save('bing', ['site' => ''], ['api_key' => $key]);
            Audit::log($request, 'integration.update', 'integration', 'bing', 'Saved the key of Bing Webmaster Tools');
        });
        return $this->show($request);
    }

    public function destroy(Request $request): Response
    {
        SuperAdmin::required($request);
        Integrations::row('bing') ?? throw ApiException::notFound('There is no saved connection.');
        Db::tx(static function () use ($request): void {
            Integrations::remove('bing');
            Audit::log($request, 'integration.delete', 'integration', 'bing', 'Removed the key of Bing Webmaster Tools');
        });
        return $this->show($request);
    }

    /** POST …/check: does the key work, and is the shop in this account? Then its links are fetched with the next minutes. */
    public function check(Request $request): Response
    {
        SuperAdmin::required($request);
        RateLimiter::hit('check-bing', (string) $request->admin['id'], 20, 600);
        $bing = Bing::connected() ?? throw ApiException::conflict('Save the key first.');
        $sites = [];
        $own = null;
        try {
            $sites = $bing->sites();
            $own = Bing::own($sites);
            [$ok, $message] = match (true) {
                $own === null => [false, 'The key works, but the website of this shop is not in the Bing account. Add it in Bing Webmaster Tools; it can be taken over from Search Console there.'],
                !$own['is_verified'] => [false, "The key works, but {$own['url']} is not verified yet. Finish that in Bing Webmaster Tools."],
                default => [true, "Connected. Links to {$own['url']} are fetched once a week."],
            };
        } catch (BingException $e) {
            [$ok, $message] = [false, $e->getMessage()];
        }
        if ($ok && $bing->site !== $own['url']) {
            Integrations::save('bing', ['site' => $own['url']]);
            Job::find('bing')->wake();
        }
        Integrations::checked('bing', $ok, $message);
        return Response::json(['ok' => $ok, 'message' => $message, 'sites' => array_column($sites, 'url'), 'site' => $ok ? $own['url'] : '']);
    }
}
