<?php
declare(strict_types=1);

namespace Gimt\Security;

use Gimt\Core\Config;
use Gimt\Core\Request;
use Gimt\Support\Integrations;
use Gimt\Support\Settings;

/** What protects the shop from outside or carries its alerts, and whether it works. */
final class Connections
{
    /** @return list<array{key: string, title: string, text: string, state: 'on'|'off'|'problem', href: ?string}> SecurityConnection[] */
    public static function all(Request $request): array
    {
        return [self::email(), self::whatsapp(), self::https(), self::cloudflare($request), self::virusScanner()];
    }

    private static function email(): array
    {
        $check = Integrations::row('smtp');
        $isRefused = $check !== null && $check['is_active'] && ($check['check']['ok'] ?? true) === false;
        return self::line('email', 'E-mail', match (true) {
            !Security::mailReady() => ['off', 'No mail server is connected. Alerts, sign-in codes and invitations only become files on this server.'],
            $isRefused => ['problem', 'The mail server refused the last test: ' . $check['check']['message']],
            default => ['on', 'Alerts, sign-in codes and invitations are sent by e-mail.'],
        }, '/admin/settings/email');
    }

    private static function whatsapp(): array
    {
        $check = Integrations::row('snapkio');
        return self::line('whatsapp', 'WhatsApp', match (true) {
            !Settings::whatsappConfigured() => ['off', 'Snapkio is not connected. Security alerts do not need it, they go by e-mail.'],
            ($check['check']['ok'] ?? true) === false => ['problem', 'Snapkio refused the last test: ' . $check['check']['message']],
            default => ['on', 'Snapkio is connected for messages about orders. Security alerts go by e-mail.'],
        }, '/admin/whatsapp');
    }

    private static function https(): array
    {
        return self::line('https', 'Encrypted connection (https)', Config::isHttps()
            ? ['on', 'The shop answers on https only: browsers are told so, and cookies are never sent without it.']
            : ['off', 'The address of the shop (APP_URL) does not begin with https. Passwords could be read on the way. On a test computer this is normal.'], null);
    }

    /** Cloudflare adds these two headers to every request. Only the request of this page can be looked at. */
    private static function cloudflare(Request $request): array
    {
        $visitor = $request->header('cf-connecting-ip');
        return self::line('cloudflare', 'Cloudflare', match (true) {
            $request->header('cf-ray') === null || $visitor === null => ['off', 'Your visit did not come through Cloudflare. It can keep attacks away before they reach the server, but the shop works without it.'],
            $visitor !== $request->ip() => ['problem', 'Visits come through Cloudflare, but the shop sees the address of Cloudflare instead of the visitor. Address rules and limits then hit everybody at once. Your server admin has to set real_ip_header, see DEPLOYMENT.md.'],
            default => ['on', 'Your visit came through Cloudflare, and the shop sees the real address of visitors.'],
        }, null);
    }

    private static function virusScanner(): array
    {
        $problem = VirusScan::isOn() ? VirusScan::problem() : null;
        return self::line('virus_scanner', 'Virus scanner (ClamAV)', match (true) {
            !VirusScan::isOn() => ['off', 'Uploaded files are checked for their type, but not for viruses. ' . (Config::str('app.shared_hosting') === '1'
                ? 'A scanner needs a server of your own; this hosting plan has none.'
                : 'Your server admin can install ClamAV and name it in backend/.env (CLAMAV).')],
            $problem !== null => ['problem', "$problem Until it works, no files can be uploaded."],
            default => ['on', 'Every uploaded file is checked before it is kept.'],
        }, null);
    }

    /** @param array{string, string} $result state and text */
    private static function line(string $key, string $title, array $result, ?string $href): array
    {
        return ['key' => $key, 'title' => $title, 'text' => $result[1], 'state' => $result[0], 'href' => $href];
    }
}
