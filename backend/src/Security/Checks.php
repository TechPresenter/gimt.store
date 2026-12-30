<?php
declare(strict_types=1);

namespace Gimt\Security;

use FilesystemIterator;
use Gimt\Core\Config;
use Gimt\Core\Crypto;
use Gimt\Core\Db;
use Gimt\Core\Logger;
use Gimt\Support\Format;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;
use Throwable;

/**
 * The list "Is everything in order?" of the Security Center. Cron runs it once a day, a button at any time. Every text
 * also says what its check cannot see.
 */
final class Checks
{
    /** name => [title, page where it is put right, severity of the incident when it fails (null = the list is enough)] */
    private const ALL = [
        'two_factor' => ['Two-factor of Super Admins', '/admin/security/users', null],
        'staff' => ['Unused staff accounts', '/admin/staff', null],
        'demo' => ['Demo accounts', '/admin/staff', null],
        'mail' => ['Alerts by e-mail', '/admin/settings/email', null],
        'backup' => ['Backup', '/admin/security/backups', 'medium'],
        'cron' => ['Regular jobs (cron)', null, null],
        'code' => ['Server code', '/admin/security', 'high'],
        'audit' => ['Audit log', '/admin/audit', 'high'],
        'public' => ['Public folder', null, 'high'],
        'uploads' => ['Uploaded files', null, 'high'],
        'app_key' => ['Encryption key', null, null],
        'production' => ['Settings of the server', null, null],
        'database_user' => ['Rights of the database account', null, null],
        'php' => ['PHP version', null, null],
    ];
    /** Names in the public folder that belong there. */
    private const PUBLIC = ['.htaccess', '.well-known', 'index.php', 'media', 'robots.txt', 'router.php'];
    /** What the shop itself stores; anything else was put there by somebody. */
    private const UPLOADED = ['avif', 'epub', 'gif', 'ico', 'jpeg', 'jpg', 'pdf', 'png', 'svg', 'webp', 'zip'];
    /** Last day with security updates, https://www.php.net/supported-versions.php */
    private const PHP_UNTIL = ['8.2' => '2026-12-31', '8.3' => '2027-12-31', '8.4' => '2028-12-31', '8.5' => '2029-12-31'];
    private const UNUSED_DAYS = 90;
    /** Cron comes every minute, but one run may take a while. */
    private const CRON_MINUTES = 30;

    /** Runs all of them and keeps the results. Failures that may mean an attack become incidents. */
    public static function run(): void
    {
        $position = 0;
        foreach (self::ALL as $name => [$title, , $severity]) {
            [$state, $text] = self::result($name);
            Db::exec(
                'INSERT INTO security_checks (name, state, title, text, position, ran_at) VALUES (?, ?, ?, ?, ?, NOW())
                 ON DUPLICATE KEY UPDATE state = VALUES(state), title = VALUES(title), text = VALUES(text), position = VALUES(position), ran_at = VALUES(ran_at)',
                [$name, $state, $title, mb_strimwidth($text, 0, 400, '…'), ++$position],
            );
            if ($severity !== null && $state === 'failed') {
                Incidents::report('check_failed', $name, $severity, "Security check failed: $title", $text);
            } elseif ($severity !== null && $state === 'ok') {
                Incidents::settle('check_failed', $name, 'The check is all right again.');
            }
        }
    }

    /** For cron: once a day. */
    public static function runDaily(): bool
    {
        if (!Security::ready() || Db::value('SELECT 1 FROM security_checks WHERE position > 0 AND ran_at > NOW() - INTERVAL 24 HOUR LIMIT 1') !== null) {
            return false;
        }
        self::run();
        return true;
    }

    /** @return array{ran_at: ?string, items: list<array>} SecurityOverview.checks */
    public static function last(): array
    {
        $rows = Db::all('SELECT name, state, title, text, ran_at FROM security_checks WHERE position > 0 ORDER BY position');
        $items = [];
        foreach ($rows as $row) {
            // Cron cannot report that it has stopped, so this one is always looked at now.
            [$state, $text] = $row['name'] === 'cron' ? self::cron() : [$row['state'], $row['text']];
            $items[] = ['key' => $row['name'], 'state' => $state, 'title' => $row['title'], 'text' => $text, 'href' => self::ALL[$row['name']][1] ?? null];
        }
        return ['ran_at' => $rows === [] ? null : Format::iso(max(array_column($rows, 'ran_at'))), 'items' => $items];
    }

    /** When cron last began, from the file that keeps two runs apart. */
    public static function cronAt(): ?string
    {
        $file = Config::storage('cache/cron-' . Config::str('db.name') . '.lock');
        clearstatcache(true, $file);
        return is_file($file) ? date('Y-m-d H:i:s', filemtime($file)) : null;
    }

    // ── The checks: each returns [state, text] ──────────────

    private static function result(string $name): array
    {
        try {
            return match ($name) {
                'two_factor' => self::twoFactor(),
                'staff' => self::staff(),
                'demo' => self::demo(),
                'mail' => self::mail(),
                'backup' => self::backup(),
                'cron' => self::cron(),
                'code' => self::code(),
                'audit' => self::audit(),
                'public' => self::publicFolder(),
                'uploads' => self::uploads(),
                'app_key' => self::appKey(),
                'production' => self::production(),
                'database_user' => self::databaseUser(),
                'php' => self::php(),
            };
        } catch (Throwable $e) {
            Logger::exception($e, ['check' => $name]);
            return ['look', 'This check could not be done. The reason is in storage/logs on the server.'];
        }
    }

    private static function twoFactor(): array
    {
        $people = Db::all("SELECT u.name, u.role, s.totp_since IS NOT NULL AS has_app FROM users u LEFT JOIN staff_security s ON s.user_id = u.id WHERE u.role <> 'customer' AND u.status = 'active' ORDER BY u.name");
        $without = array_values(array_filter($people, static fn (array $person): bool => !$person['has_app']));
        $owners = array_column(array_filter($without, static fn (array $person): bool => $person['role'] === 'super_admin'), 'name');
        return match (true) {
            $owners !== [] => ['failed', self::names($owners) . (count($owners) === 1 ? ' signs' : ' sign') . ' in with a password alone. Whoever learns it has the whole shop. An authenticator app is set up under "My profile".'],
            $without !== [] => ['look', 'All Super Admins use an authenticator app. Without one: ' . self::names(array_column($without, 'name')) . '.'],
            default => ['ok', 'Everybody in the team signs in with an authenticator app.'],
        };
    }

    private static function staff(): array
    {
        $names = Db::column("SELECT name FROM users WHERE role <> 'customer' AND status = 'active' AND COALESCE(last_login_at, created_at) < NOW() - INTERVAL ? DAY ORDER BY name", [self::UNUSED_DAYS]);
        return $names === []
            ? ['ok', 'Everybody with access has signed in within the last ' . self::UNUSED_DAYS . ' days, or is new.']
            : ['look', 'Not signed in for ' . self::UNUSED_DAYS . ' days: ' . self::names($names) . '. Block accounts that nobody needs.'];
    }

    private static function demo(): array
    {
        $staff = Db::column("SELECT email FROM users WHERE is_demo = 1 AND status = 'active' AND role <> 'customer' ORDER BY email");
        $customers = Db::value("SELECT COUNT(*) FROM users WHERE is_demo = 1 AND role = 'customer'");
        return match (true) {
            $staff !== [] => [self::serious(), 'Demo accounts can open the admin panel: ' . self::names($staff) . '. Block them before the shop is public.'],
            $customers > 0 => ['look', "$customers demo customers are still there. \"php bin/console.php demo:clear\" on the server removes all demo data."],
            default => ['ok', 'No account from the demo data is left.'],
        };
    }

    private static function mail(): array
    {
        return Security::mailReady()
            ? ['ok', 'A mail server is connected. Whether mails arrive, only a test mail shows.']
            : ['look', 'No mail server is connected, so nobody gets an e-mail when something happens. The bell in the panel still works.'];
    }

    private static function backup(): array
    {
        $newest = Db::one("SELECT * FROM backups WHERE state = 'ready' AND checked_at IS NOT NULL ORDER BY id DESC LIMIT 1");
        ['every_days' => $days] = Backups::schedule();
        if ($newest === null) {
            return ['failed', 'There is no backup yet. ' . (Crypto::isReady() ? 'Make one now.' : Backups::NO_KEY)];
        }
        if (!is_file(Backups::path($newest))) {
            return ['failed', 'The file of the newest backup is gone from the server. Make a new one.'];
        }
        $age = intdiv(time() - strtotime($newest['created_at']), 86400);
        return match (true) {
            $age > max(7, 2 * $days) || ($days > 0 && $age > $days + 1) => ['failed', "The newest backup is $age days old. " . ($days > 0 ? 'The schedule does not work: look at the list for the reason.' : 'The schedule is switched off.')],
            $days === 0 => ['look', 'The newest backup is from ' . Backups::name($newest) . ', but the schedule is switched off.'],
            default => ['ok', 'The newest backup is from ' . Backups::name($newest) . ' and was read back completely. It lies on this same server: download one now and then, and keep pictures, e-books and backend/.env apart.'],
        };
    }

    private static function cron(): array
    {
        $at = self::cronAt();
        return match (true) {
            $at === null => ['failed', 'The regular jobs have never run. Without them no e-mails, backups or checks happen. ' . (Config::str('app.shared_hosting') === '1' ? 'HOSTINGER.md' : 'DEPLOYMENT.md') . ' shows the line for cron.'],
            strtotime($at) < time() - self::CRON_MINUTES * 60 => ['failed', 'The regular jobs last ran on ' . date('j M Y, H:i', strtotime($at)) . '. Without them no e-mails, backups or checks happen.'],
            default => ['ok', 'The regular jobs last ran at ' . date('H:i', strtotime($at)) . '.'],
        };
    }

    private static function code(): array
    {
        ['at' => $at, 'changed' => $changed, 'is_forged' => $isForged] = CodeBaseline::compare();
        $limits = 'Not covered: the pages of the shop (Next.js), backend/.env and the database.';
        return match (true) {
            $at === null => ['look', "Nobody has accepted the present code yet. Do it once when you know that the server is clean; later changes then show here. $limits"],
            $isForged => ['failed', 'The saved fingerprint of the code was changed, or APP_KEY is another one than before. If you did not change the key, somebody else has been in the database.'],
            $changed !== [] => ['failed', count($changed) . (count($changed) === 1 ? ' file is' : ' files are') . ' different since ' . date('j M Y', strtotime($at)) . ': ' . self::names($changed) . '. After an update this is right, accept the new code. Otherwise ask your server admin at once.'],
            default => ['ok', 'All files are as they were accepted on ' . date('j M Y, H:i', strtotime($at)) . ". $limits"],
        };
    }

    private static function audit(): array
    {
        AuditSeal::run();
        $seal = AuditSeal::verify();
        return match ($seal['state']) {
            'intact' => ['ok', number_format($seal['entries']) . ' entries are sealed one after the other, and none was changed or removed. The newest ones are sealed after ten minutes.'],
            'broken' => ['failed', 'The seals do not fit from ' . date('j M Y, H:i', strtotime((string) $seal['broken_at'])) . ' on: an entry was changed or removed in the database, or APP_KEY was changed. DEPLOYMENT.md says what to do.'],
            'none' => ['look', 'No entry is sealed yet. The regular jobs do it' . (Crypto::isReady() ? '.' : ' as soon as the server has an APP_KEY.')],
        };
    }

    private static function publicFolder(): array
    {
        $extra = array_values(array_diff(scandir(Config::str('paths.public')), ['.', '..', ...self::PUBLIC]));
        return $extra === []
            ? ['ok', 'The public folder of the server holds only the entry file and pictures. Other websites on the same server are not looked at.']
            : ['failed', 'Everybody can open these: ' . self::names($extra) . ' in the public folder. Such files are often forgotten copies or tools, or they were left by an attacker. Remove what does not belong there.'];
    }

    private static function uploads(): array
    {
        $found = [];
        foreach ([Config::media(), Config::storage('ebooks')] as $folder) {
            $files = is_dir($folder) ? new RecursiveIteratorIterator(new RecursiveDirectoryIterator($folder, FilesystemIterator::SKIP_DOTS)) : [];
            foreach ($files as $file) {
                // The two files of the folder itself, and a picture that is being written at this moment (Image::saveWebp).
                $isOurs = (in_array($file->getFilename(), ['.htaccess', '.gitignore'], true) && dirname($file->getPathname()) === $folder)
                    || preg_match('/\.webp\.[0-9a-f]{8}\.tmp$/', $file->getFilename()) === 1;
                $extension = strtolower($file->getExtension());
                if (!$isOurs && (!in_array($extension, self::UPLOADED, true) || ($extension === 'svg' && self::isActiveSvg($file->getPathname())))) {
                    $found[] = $file->getFilename();
                }
            }
        }
        return $found === []
            ? ['ok', 'Only pictures and books, judged by the names of the files.' . (VirusScan::isOn() ? '' : ' A virus scanner, which looks inside, is not connected.')]
            : ['failed', 'Files that this shop never stores: ' . self::names($found) . '. Ask your server admin to look at them.'];
    }

    private static function isActiveSvg(string $path): bool
    {
        return preg_match('/<script|\son\w+\s*=|javascript:|<foreignObject/i', (string) file_get_contents($path)) === 1;
    }

    private static function appKey(): array
    {
        return Crypto::isReady()
            ? ['ok', 'Passwords of connected services and backups are encrypted. Is a copy of APP_KEY kept outside this server? Without it, backups cannot be read.']
            : ['failed', (Config::str('app.key') === '' ? 'APP_KEY is missing' : 'APP_KEY has the wrong form') . '. Run "php bin/console.php key:generate" on the server and put the line into backend/.env.'];
    }

    private static function production(): array
    {
        $wrong = array_keys(array_filter([
            'APP_ENV is "local", so errors are shown in detail and payments can be simulated' => Config::isLocal(),
            'APP_URL does not begin with https' => !Config::isHttps(),
            'PROXY_SECRET is shorter than 32 characters and could be guessed' => in_array(strlen(Config::str('app.proxy_secret')), range(1, 31), true),
        ]));
        return match (true) {
            $wrong === [] => ['ok', 'The shop runs in production mode and on https.'],
            self::isTestComputer() => ['look', 'This is a test computer (' . Config::str('app.url') . '). Before the shop is public: ' . implode('; ', $wrong) . '.'],
            default => ['failed', implode('; ', $wrong) . '. This is set in backend/.env.'],
        };
    }

    private static function databaseUser(): array
    {
        $user = strtok((string) Db::value('SELECT CURRENT_USER()'), '@');
        return $user === 'root'
            ? [self::serious(), 'The shop uses the main account of the database ("root"). A hole in any program could then reach every database on the server. Make an account that may use only this one, and put it into backend/.env.']
            : ['ok', 'The shop does not use the main account of the database. Whether its account could reach other databases is not checked.'];
    }

    private static function php(): array
    {
        $version = PHP_MAJOR_VERSION . '.' . PHP_MINOR_VERSION;
        $until = self::PHP_UNTIL[$version] ?? null;
        return match (true) {
            $until === null => ['look', "This shop does not know until when PHP $version gets security updates. See php.net/supported-versions."],
            $until < date('Y-m-d') => ['failed', "PHP $version gets no security updates since " . Format::date($until) . '. Ask your host for a newer version.'],
            $until < date('Y-m-d', strtotime('+90 days')) => ['look', "PHP $version gets security updates only until " . Format::date($until) . '. Plan the change to a newer version.'],
            default => ['ok', 'PHP ' . PHP_VERSION . ' gets security updates until ' . Format::date($until) . '. Whether the newest one is installed is not checked.'],
        };
    }

    // ── Helpers ─────────────────────────────────────────────

    /** What is dangerous on a public server is normal on the computer of a developer. */
    private static function serious(): string
    {
        return self::isTestComputer() ? 'look' : 'failed';
    }

    private static function isTestComputer(): bool
    {
        return preg_match('/^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|.+\.(localhost|test))$/', (string) parse_url(Config::str('app.url'), PHP_URL_HOST)) === 1;
    }

    /** "Asha, Ravi, Meena and 3 more" */
    private static function names(array $names): string
    {
        return implode(', ', array_slice($names, 0, 4)) . (count($names) > 4 ? ' and ' . count($names) - 4 . ' more' : '');
    }
}
