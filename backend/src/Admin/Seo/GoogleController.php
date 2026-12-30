<?php
declare(strict_types=1);

namespace Gimt\Admin\Seo;

use Gimt\Admin\Integrations\SuperAdmin;
use Gimt\Core\ApiException;
use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\RateLimiter;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Seo\Google\Google;
use Gimt\Seo\Google\GoogleException;
use Gimt\Seo\Google\SearchConsole;
use Gimt\Seo\Site;
use Gimt\Support\Audit;
use Gimt\Support\Integrations;

/** /admin/seo/google: the service account of Search Console and the PageSpeed key. Both are kept encrypted. */
final class GoogleController
{
    private const PRIVATE = ['private_key', 'pagespeed_key'];

    /** SeoGoogle */
    public function show(Request $request): Response
    {
        $row = Integrations::row('google');
        $config = $row['config'] ?? [];
        return Response::json([
            'connection' => Integrations::describe('google', self::PRIVATE, SuperAdmin::is($request)),
            'client_email' => $config['client_email'] ?? null,
            'project_id' => $config['project_id'] ?? null,
            'site' => $config['site'] ?? '',
            'can_change' => SuperAdmin::is($request),
            'is_public' => Site::isPublic(),
            'shop_url' => Config::url('/'),
        ]);
    }

    /** PUT {service_account?: the JSON file, pagespeed_key?, site}; empty keys keep what is stored */
    public function update(Request $request): Response
    {
        SuperAdmin::required($request);
        $input = $request->validate(['service_account' => 'raw|max:10000', 'pagespeed_key' => 'raw|max:100', 'site' => 'string|max:200']);
        $stored = Integrations::row('google');
        $config = ($stored['config'] ?? []) + ['client_email' => null, 'project_id' => null, 'private_key_id' => null, 'site' => ''];
        $secrets = [];
        $notes = [];
        if (trim($input['service_account'] ?? '') !== '') {
            $key = Google::readKey($input['service_account']);
            $secrets['private_key'] = $key['private_key'];
            $config = array_diff_key($key, ['private_key' => 1]) + $config;
            $notes[] = "new key of {$key['client_email']}";
        }
        $speedKey = trim($input['pagespeed_key'] ?? '');
        if ($speedKey !== '') {
            if (!preg_match('/^[\w-]{20,}$/', $speedKey)) {
                throw ApiException::validation(['pagespeed_key' => 'This does not look like an API key. It is one long word that usually starts with "AIza".']);
            }
            $secrets['pagespeed_key'] = $speedKey;
            $notes[] = 'new PageSpeed key';
        }
        $config['site'] = self::site((string) $input['site']);
        if ($secrets === [] && ($stored['secrets'] ?? []) === []) {
            throw ApiException::validation(['service_account' => 'Paste the JSON key, or enter a PageSpeed key.']);
        }
        if ($config['site'] !== ($stored['config']['site'] ?? '')) {
            $notes[] = 'website ' . ($config['site'] ?: 'not chosen');
        }
        Db::tx(static function () use ($request, $config, $secrets, $notes): void {
            Integrations::save('google', $config, $secrets);
            Audit::log($request, 'integration.update', 'integration', 'google', 'Saved the Google connection' . ($notes === [] ? '' : ': ' . implode(', ', $notes)), ['client_email' => $config['client_email'], 'site' => $config['site']]);
        });
        return $this->show($request);
    }

    /** DELETE /google/search or /google/speed: forgets one of the two keys */
    public function destroy(Request $request, string $part): Response
    {
        SuperAdmin::required($request);
        $row = Integrations::row('google') ?? throw ApiException::notFound('There is no saved connection.');
        $isSearch = $part === 'search';
        $secrets = array_diff_key($row['secrets'], [$isSearch ? 'private_key' : 'pagespeed_key' => 1]);
        $config = $isSearch ? ['site' => ''] : $row['config'];
        Db::tx(static function () use ($request, $isSearch, $secrets, $config): void {
            Integrations::remove('google');
            if ($secrets !== []) {
                Integrations::save('google', $config, $secrets);
            }
            Audit::log($request, 'integration.delete', 'integration', 'google', $isSearch ? 'Disconnected Search Console' : 'Removed the PageSpeed key');
        });
        return $this->show($request);
    }

    /** POST …/check: which websites may the saved account read? Chooses the one of this shop when none is chosen. */
    public function check(Request $request): Response
    {
        SuperAdmin::required($request);
        RateLimiter::hit('check-google', (string) $request->admin['id'], 20, 600);
        $account = Google::account() ?? throw ApiException::conflict('Save the JSON key of the service account first.');
        $sites = [];
        try {
            $sites = (new SearchConsole($account))->sites();
            [$ok, $message] = $this->judge($account, $sites);
        } catch (GoogleException $e) {
            [$ok, $message] = [false, $e->getMessage()];
        }
        $site = $account['site'];
        if ($ok && $site === '') {
            $site = self::own($sites);
            Integrations::save('google', ['site' => $site] + Integrations::row('google')['config']);
        }
        Integrations::checked('google', $ok, $message);
        return Response::json(['ok' => $ok, 'message' => $message, 'sites' => $sites, 'site' => $site]);
    }

    /** @return array{bool, string} */
    private function judge(array $account, array $sites): array
    {
        $email = $account['client_email'];
        return match (true) {
            $sites === [] => [false, "The key works, but $email may not see any website yet. In Search Console open Settings → Users and permissions → Add user, enter this address and choose \"Full\"."],
            $account['site'] !== '' && !in_array($account['site'], $sites, true) => [false, "The key works, but not for {$account['site']}. This account may see: " . implode(', ', array_slice($sites, 0, 5)) . '.'],
            $account['site'] === '' && self::own($sites) === null => [false, 'The key works. Choose the website to show: ' . implode(', ', array_slice($sites, 0, 5)) . '.'],
            default => [true, 'Connected. Clicks and search terms of ' . ($account['site'] ?: self::own($sites)) . ' can be read.'],
        };
    }

    /** The website of this shop among those of the account; a domain property covers all its addresses, so it goes first. */
    private static function own(array $sites): ?string
    {
        if (count($sites) === 1) {
            return $sites[0];
        }
        $host = (string) parse_url(Config::str('app.url'), PHP_URL_HOST);
        $wanted = ['sc-domain:' . preg_replace('/^www\./', '', $host), Config::url('/')];
        return array_values(array_intersect($wanted, $sites))[0] ?? null;
    }

    /** Accepts "gimt.store", a full address or Google's own form "sc-domain:gimt.store". */
    private static function site(string $site): string
    {
        $site = strtolower(trim($site));
        if ($site === '') {
            return '';
        }
        if (preg_match('/^(?:sc-domain:)?((?:[a-z0-9-]+\.)+[a-z0-9-]{2,})$/', $site, $m)) {
            return "sc-domain:$m[1]";
        }
        if (preg_match('#^https?://[a-z0-9.-]+\.[a-z]{2,}(?:/[^\s?\#]*)?$#', $site)) {
            return rtrim($site, '/') . '/';
        }
        throw ApiException::validation(['site' => 'Enter the property as Search Console shows it: gimt.store or https://www.gimt.store/.']);
    }
}
