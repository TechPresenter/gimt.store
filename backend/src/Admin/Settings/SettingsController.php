<?php
declare(strict_types=1);

namespace Gimt\Admin\Settings;

use Gimt\Admin\Common\ContentChange;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\RateLimiter;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Audit;
use Gimt\Support\Mailer;
use Gimt\Support\MailTemplates;
use Gimt\Support\Search\SearchIndexer;
use Gimt\Support\Settings;
use RuntimeException;

/** /admin/settings. Keys and passwords have their own pages (Gimt\Admin\Integrations) and are not accepted here. */
final class SettingsController
{
    /** Part of AdminSettings or SiteSettings but decided by the server; a form may send them back unchanged. */
    private const READ_ONLY = ['integrations', 'online_payment_enabled', 'payment_methods', 'payment_simulator', 'whatsapp_updates', 'gst_registered', 'counting'];
    /** Values that end up in script tags, meta tags or file names. */
    private const FORMATS = [
        'indexnow_key' => ['/^[A-Za-z0-9-]{8,128}$/', 'Use 8 to 128 letters, numbers and hyphens.'],
        'analytics.ga4_id' => ['/^G-[A-Z0-9]{4,}$/', 'A GA4 ID looks like G-ABC123DEF4.'],
        'analytics.gtm_id' => ['/^GTM-[A-Z0-9]{4,}$/', 'A Tag Manager ID looks like GTM-ABC1234.'],
        'analytics.meta_pixel_id' => ['/^\d{8,20}$/', 'A Meta Pixel ID contains numbers only.'],
        'analytics.clarity_id' => ['/^[a-z0-9]{6,20}$/i', 'A Clarity ID contains letters and numbers only.'],
        'verification.google' => ['/^[\w=-]+$/', 'Paste only the content value of the tag.'],
        'verification.bing' => ['/^[\w=-]+$/', 'Paste only the content value of the tag.'],
        'verification.facebook' => ['/^[\w=-]+$/', 'Paste only the content value of the tag.'],
    ];

    public function show(Request $request): Response
    {
        return Response::json(Settings::admin());
    }

    /** PUT accepts any part of AdminSettings. */
    public function update(Request $request): Response
    {
        $input = array_diff_key($request->body(), array_flip(self::READ_ONLY));
        $this->check($input);
        $changed = Db::tx(static function () use ($request, $input): array {
            $changed = Settings::update($input);
            if ($changed !== []) {
                Audit::log($request, 'settings.update', 'settings', null, 'Changed settings: ' . implode(', ', $changed));
            }
            return $changed;
        });
        if ($changed !== []) {
            ContentChange::published();
        }
        return $this->show($request);
    }

    /** POST /settings/search-reindex */
    public function reindex(Request $request): Response
    {
        set_time_limit(600);
        try {
            $count = SearchIndexer::reindex();
        } catch (RuntimeException $e) {
            throw ApiException::conflict('The search server did not answer. ' . $e->getMessage());
        }
        Audit::log($request, 'settings.reindex', 'settings', null, "Rebuilt the search index: $count products");
        return Response::json(['documents' => $count, 'message' => "Search index rebuilt for $count products."]);
    }

    /** POST /settings/test-email {email?} sends at once, by default to the person asking. */
    public function testEmail(Request $request): Response
    {
        $email = $request->validate(['email' => 'email'])['email'] ?? $request->admin['email'];
        RateLimiter::hit('test-email', (string) $request->admin['id'], 5, 600);
        $mail = MailTemplates::staffAlert('Test e-mail', ['Requested by' => $request->admin['name'], 'Time' => date('j M Y, H:i')], '/admin/settings/email');
        try {
            Mailer::sendNow($email, null, $mail);
        } catch (RuntimeException $e) {
            throw ApiException::conflict('The test e-mail could not be sent. ' . $e->getMessage());
        }
        Audit::log($request, 'settings.test_email', 'settings', null, "Sent a test e-mail to $email");
        return Response::json(['message' => "Test e-mail sent to $email."]);
    }

    /** What Settings::update() leaves open: unknown names, formats and limits that depend on each other. */
    private function check(array $input): void
    {
        $current = Settings::all();
        $errors = [];
        foreach (array_keys($input) as $key) {
            if (!array_key_exists($key, $current)) {
                $errors[$key] = 'This setting does not exist here.';
                continue;
            }
            if (is_array($current[$key]) && !array_is_list($current[$key]) && is_array($input[$key])) {
                foreach (array_diff_key($input[$key], $current[$key]) as $field => $value) {
                    $errors["$key.$field"] = 'This setting does not exist here.';
                }
            }
        }
        foreach (self::FORMATS as $path => [$pattern, $message]) {
            [$group, $field] = explode('.', $path) + [1 => null];
            $value = $field === null ? $input[$group] ?? null : $input[$group][$field] ?? null;
            if (is_string($value) && trim($value) !== '' && !preg_match($pattern, trim($value))) {
                $errors[$path] = $message;
            }
        }
        $limits = $input + $current;
        if (is_numeric($limits['cod_min_order']) && is_numeric($limits['cod_max_order']) && $limits['cod_min_order'] > $limits['cod_max_order']) {
            $errors['cod_max_order'] = 'The highest order value must not be below the lowest.';
        }
        if ($errors !== []) {
            throw ApiException::validation($errors);
        }
    }
}
