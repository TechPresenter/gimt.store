<?php
declare(strict_types=1);

namespace Gimt\Console;

use DateTimeImmutable;
use Gimt\Analytics\Archive;
use Gimt\Clarity\Calls;
use Gimt\Clarity\Fetch as ClarityFetch;
use Gimt\Clarity\Schedule as ClaritySchedule;
use Gimt\Clarity\Store as ClarityStore;
use Gimt\Core\ApiException;
use Gimt\Core\App;
use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Core\Later;
use Gimt\Core\Logger;
use Gimt\Core\Validator;
use Gimt\Courier\Following;
use Gimt\Courier\Labels;
use Gimt\Email\Engine;
use Gimt\Messaging\WhatsApp;
use Gimt\Messaging\WhatsAppReminders;
use Gimt\Security\AddressRules;
use Gimt\Security\AuditSeal;
use Gimt\Security\Backups;
use Gimt\Security\Checks;
use Gimt\Security\CodeBaseline;
use Gimt\Security\Lockdown;
use Gimt\Security\Policy;
use Gimt\Security\Restore;
use Gimt\Security\Security;
use Gimt\Security\SignIns;
use Gimt\Security\StaffAccount;
use Gimt\Security\StaffPasswords;
use Gimt\Security\StaffSessions;
use Gimt\Security\TwoFactor;
use Gimt\Seo\Audit\Audit as SiteAudit;
use Gimt\Seo\Jobs;
use Gimt\Seo\SeoSettings;
use Gimt\Seo\SpeedTests;
use Gimt\Seo\Tables;
use Gimt\Store\Payments\PaymentService;
use Gimt\Support\Audit;
use Gimt\Support\Auth;
use Gimt\Support\Design\Document;
use Gimt\Support\Design\Versions;
use Gimt\Support\IndexNow;
use Gimt\Support\Mailer;
use Gimt\Support\Permissions;
use Gimt\Support\Search\Search;
use Gimt\Support\Search\SearchIndexer;
use RuntimeException;
use Throwable;

/** php bin/console.php <command> [value] [--flag] [--name=value] */
final class Console
{
    private const COMMANDS = [
        'migrate' => ['migrate', 'Create missing tables; cron does it after an update. --fresh drops everything first (local only, or with --force)'],
        'seed' => ['seed', 'Fill the database with starter and demo data. Options are passed to the seeder'],
        'create-admin' => ['createAdmin', 'Create or update a staff account. --name= --email= --role=super_admin; the password is asked for, or read from ADMIN_PASSWORD'],
        'key:generate' => ['generateKey', 'Print a new APP_KEY for backend/.env'],
        'security:open' => ['openPanel', 'When nobody gets into the admin panel: removes address rules, locks of accounts and the lockdown, and switches codes by e-mail off'],
        'security:reset-two-factor' => ['resetTwoFactor', 'When the phone with the codes is lost: security:reset-two-factor <e-mail>'],
        'design:export' => ['exportDesign', 'Write the original design of the shop to frontend/src/lib/design/default-doc.json'],
        'search:reindex' => ['reindex', 'Rebuild the search index'],
        'flows:run' => ['runFlows', 'Move people through the e-mail flows and send the next portion of campaigns'],
        'mail:send' => ['sendMail', 'Deliver queued e-mails'],
        'mail:retry' => ['retryMail', 'Queue e-mails again that could not be delivered in the last 7 days, or --days='],
        'whatsapp:send' => ['sendWhatsApp', 'Queue WhatsApp reminders that are due and deliver waiting messages'],
        'orders:expire' => ['expireOrders', 'Cancel unpaid online orders whose time is up'],
        'parcels:follow' => ['followParcels', 'Ask the shipping partners about booked parcels that are due'],
        'refunds:sync' => ['syncRefunds', 'Ask the payment gateway about refunds that are still pending'],
        'seo:audit' => ['auditSeo', 'Check every page of the shop for SEO problems, or continue a check that is running. --max=pages'],
        'clarity:fetch' => ['fetchClarity', 'Fetch the numbers of the last days from Microsoft Clarity, if some are missing. cron does it every morning'],
        'seo:work' => ['workSeo', 'Fetch rankings, indexing, links on other websites and what visitors measured, as far as it is time for them'],
        'indexnow:send' => ['sendIndexNow', 'Submit changed pages to IndexNow'],
        'security:check' => ['checkSecurity', 'Run the checks of the Security Center and show the result. cron does it once a day'],
        'security:accept-code' => ['acceptCode', 'After an update: the present server code is the right one, compare with it from now on'],
        'security:reseal' => ['resealAudit', 'Seal the audit log anew, after APP_KEY was changed or a break was looked into'],
        'backup:make' => ['makeBackup', 'Make an encrypted backup of the database in storage/backups. cron does it as often as chosen in the panel'],
        'backup:restore' => ['restoreBackup', 'Put a backup back: its number in the list, or the path of a file. --yes skips the question'],
        'db:export' => ['exportDatabase', 'Write the database into one .sql file for the first import on another server: db:export <file.sql> [--database=name]'],
        'cleanup' => ['cleanup', 'Delete expired sessions, tokens, rate limits, old guest carts, old single visits and old logs'],
        'cron' => ['cron', 'Run the periodic commands; schedule it every minute'],
        'demo:clear' => ['clearDemo', 'Remove demo products, orders, customers, reviews, vendors, expenses, quotes and messages. --yes skips the question'],
    ];
    /** Orders module, written separately: Gimt\Store\Checkout\OrderService::expireUnpaid(): int */
    private const ORDER_SERVICE = 'Gimt\Store\Checkout\OrderService';
    private const SEEDER = 'Gimt\Seed\Seeder';
    /** Cron runs every minute; a slice of the site check leaves room for the other jobs. */
    private const AUDIT_SECONDS = 25;
    private const SEO_SECONDS = 12;
    private const CLARITY_SECONDS = 25;
    private const PARCEL_SECONDS = 25;

    /** @param array<int|string, string|true> $options values without a name have the keys 0, 1 … */
    private function __construct(private readonly array $options)
    {
    }

    /** @param list<string> $arguments without the script name */
    public static function run(array $arguments): int
    {
        $command = array_shift($arguments) ?? 'help';
        if (!isset(self::COMMANDS[$command])) {
            self::line("Usage: php bin/console.php <command>\n");
            foreach (self::COMMANDS as $name => [, $help]) {
                self::line(sprintf('  %-26s %s', $name, $help));
            }
            return $command === 'help' ? 0 : 1;
        }
        $options = [];
        foreach ($arguments as $argument) {
            if (preg_match('/^--([a-z][\w-]*)(?:=(.*))?$/s', $argument, $m)) {
                $options[$m[1]] = $m[2] ?? true;
            } else {
                $options[] = $argument;
            }
        }
        try {
            App::boot();
            (new self($options))->{self::COMMANDS[$command][0]}();
            Later::run();
            return 0;
        } catch (ApiException $e) {
            fwrite(STDERR, "Error: {$e->getMessage()}\n");
            foreach ($e->fields as $field => $message) {
                fwrite(STDERR, "  $field: $message\n");
            }
        } catch (Throwable $e) {
            Logger::exception($e, ['command' => $command]);
            fwrite(STDERR, 'Error: ' . $e->getMessage() . "\n");
        }
        return 1;
    }

    private function migrate(): void
    {
        $fresh = isset($this->options['fresh']);
        if ($fresh && !Config::isLocal() && !isset($this->options['force'])) {
            throw new RuntimeException('--fresh deletes all data. Outside APP_ENV=local it also needs --force.');
        }
        $created = Migrator::run($fresh);
        Security::flush(); // its protection starts with its tables
        self::line($created === [] ? 'All tables already exist.' : count($created) . ' tables created in ' . Config::str('db.name') . '.');
    }

    /** Cron: the first minute after an update makes the new tables. */
    private function updateTables(): void
    {
        $created = Migrator::runAfterUpdate();
        if ($created !== []) {
            Security::flush();
            self::line(count($created) . ' new tables created.');
        }
    }

    private function seed(): void
    {
        if (!class_exists(self::SEEDER)) {
            throw new RuntimeException('The seeder is not installed (src/Seed/Seeder.php).');
        }
        (self::SEEDER)::run(Db::instance(), $this->options);
        SearchIndexer::reindex();
        FileCache::flush();
        self::line('Seeding finished.');
    }

    private function createAdmin(): void
    {
        $password = getenv('ADMIN_PASSWORD');
        $input = Validator::check([
            'name' => $this->options['name'] ?? $this->ask('Name'),
            'email' => $this->options['email'] ?? $this->ask('E-mail'),
            'role' => $this->options['role'] ?? 'super_admin',
            'password' => $password !== false ? $password : $this->askHidden('Password. ' . (Security::ready() ? StaffPasswords::rule() : 'At least 10 characters.')),
        ], [
            'name' => 'required|string|min:2|max:120',
            'email' => 'required|email',
            'role' => 'required|in:' . implode(',', array_keys(Permissions::roles())),
            'password' => 'required|raw|min:10|max:128',
        ]);
        $data = ['name' => $input['name'], 'role' => $input['role'], 'status' => 'active'];
        Db::tx(static function () use ($input, $data): void {
            $id = Db::value('SELECT id FROM users WHERE email = ?', [$input['email']]);
            if ($id === null) {
                $id = Db::insert('users', $data + ['email' => $input['email'], 'password_hash' => Auth::hash(Auth::newToken()), 'email_verified_at' => date('Y-m-d H:i:s')]);
            } else {
                Db::update('users', $data, ['id' => $id]);
            }
            Auth::setPassword($id, $input['password']); // after the role, which decides about the rules for the password
            Auth::endSessions($id);
            Audit::log(null, 'staff.create', 'user', $id, "Console set up {$input['email']} as {$input['role']}");
        });
        self::line("{$input['email']} can now log in at " . Config::url('/admin/login') . ' as ' . Permissions::label($input['role']) . '.');
    }

    private function generateKey(): void
    {
        self::line('APP_KEY=' . bin2hex(random_bytes(32)));
        if (Config::str('app.key') !== '') {
            self::line('Keep the present key: keys and passwords saved in the admin panel can only be read with it.');
        }
    }

    /** Whoever can run commands on the server owns the shop: this is the way in when a rule of the panel shuts everybody out. */
    private function openPanel(): void
    {
        if (!Security::ready()) {
            self::line('Nothing to do: the tables for this protection do not exist yet.');
            return;
        }
        Db::tx(static function (): void {
            AddressRules::clear();
            Lockdown::end();
            Policy::save(['email_codes' => false]); // the mail server may be what is broken
            Db::exec('DELETE FROM sign_in_locks');
            Db::exec('DELETE FROM rate_limits'); // the counters that lead to new locks
            Audit::log(null, 'security.open', summary: 'Console removed address rules, locks of accounts and the lockdown, and switched codes by e-mail off');
        });
        self::line('The admin panel can be reached from everywhere again: ' . Config::url('/admin/login'));
        self::line('If a code is missing: security:reset-two-factor <e-mail>. If the password is missing: create-admin.');
    }

    private function resetTwoFactor(): void
    {
        self::needSecurity();
        ['email' => $email] = Validator::check(['email' => $this->options[0] ?? null], ['email' => 'required|email']);
        $member = Db::one('SELECT id, name, role FROM users WHERE email = ?', [$email]);
        if ($member === null || !Permissions::isStaff($member['role'])) {
            throw new RuntimeException("$email is not a staff account.");
        }
        if (!TwoFactor::isOn(StaffAccount::row($member['id']))) {
            self::line("$email does not use an authenticator app.");
            return;
        }
        Db::tx(static function () use ($member): void {
            TwoFactor::off($member['id']);
            StaffSessions::endAll($member['id']);
            Audit::log(null, 'staff.two_factor_reset', 'staff', $member['id'], "Console removed the second step of {$member['name']}");
        });
        self::line("$email can sign in with the password alone now. Set up a new app under “My profile”.");
    }

    private function exportDesign(): void
    {
        ['doc' => $doc, 'problems' => $problems] = Document::check(Versions::standard());
        if ($problems !== []) {
            throw ApiException::validation($problems, 'The original design is not complete.');
        }
        $file = dirname(Config::root()) . '/frontend/src/lib/design/default-doc.json';
        $json = json_encode(json_decode(Document::encode($doc)), JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        if (file_put_contents($file, "$json\n") === false) {
            throw new RuntimeException("Cannot write $file.");
        }
        self::line("Design written to $file.");
    }

    private function reindex(): void
    {
        self::line(SearchIndexer::reindex() . ' products indexed (' . Search::driver()->name() . ').');
    }

    private function runFlows(): void
    {
        $result = Engine::run();
        self::line("Flows: {$result['entered']} entered, {$result['steps']} steps, {$result['failed']} failed. Campaigns: {$result['campaign_mails']} mails.");
    }

    private function sendMail(): void
    {
        $result = Mailer::sendQueued();
        self::line("E-mails: {$result['sent']} sent, {$result['failed']} failed.");
    }

    private function retryMail(): void
    {
        self::line('E-mails: ' . Mailer::retryFailed(max(1, (int) ($this->options['days'] ?? 7))) . ' queued again.');
    }

    private function sendWhatsApp(): void
    {
        WhatsAppReminders::queue();
        $result = WhatsApp::sendQueued();
        self::line("WhatsApp: {$result['sent']} sent, {$result['failed']} failed.");
    }

    private function expireOrders(): void
    {
        if (!is_callable([self::ORDER_SERVICE, 'expireUnpaid'])) {
            self::line('Orders: the checkout module is not installed.');
            return;
        }
        self::line('Orders: ' . (self::ORDER_SERVICE)::expireUnpaid() . ' unpaid cancelled.');
    }

    private function followParcels(): void
    {
        $asked = Following::run(self::PARCEL_SECONDS);
        if ($asked > 0) {
            self::line("Parcels: $asked asked about.");
        }
    }

    private function syncRefunds(): void
    {
        self::line('Refunds: ' . PaymentService::syncPendingRefunds() . ' payments checked.');
    }

    private function sendIndexNow(): void
    {
        $result = IndexNow::sendQueued();
        self::line("IndexNow: {$result['sent']} sent, {$result['failed']} failed, {$result['skipped']} skipped.");
    }

    private function auditSeo(): void
    {
        $id = SiteAudit::running() ?? SiteAudit::start(null, isset($this->options['max']) ? (int) $this->options['max'] : null);
        do {
            SiteAudit::work($id, 10);
            $audit = Db::one('SELECT * FROM seo_audits WHERE id = ?', [$id]);
            self::line("{$audit['pages_done']} pages read");
            if ($audit['claimed_until'] !== null) {
                sleep(5); // somebody else is working on it at the moment
            }
        } while ($audit['finished_at'] === null);
        self::line($audit['status'] === 'failed' ? $audit['message'] : "Score {$audit['score']} of 100: {$audit['high']} serious, {$audit['medium']} medium and {$audit['low']} small problems. Details: " . Config::url('/admin/seo/audit'));
    }

    /** Rankings, indexing, links and visitor data, in short steps. */
    private function workSeo(): void
    {
        if (!Tables::has('seo_jobs')) {
            self::line('SEO: run "migrate" first, the tables are missing.');
            return;
        }
        $steps = Jobs::run(self::SEO_SECONDS);
        if ($steps > 0) {
            self::line("SEO: $steps steps for rankings, indexing, links and visitor data.");
        }
    }

    /** Cron: a piece of the running site check, the weekly check, and one waiting speed test. */
    private function continueSeo(): void
    {
        $id = SiteAudit::running();
        if ($id === null && SeoSettings::get('audit')['weekly'] && Db::value('SELECT COUNT(*) FROM seo_audits WHERE created_at > NOW() - INTERVAL 7 DAY') === 0) {
            $id = SiteAudit::start(null);
        }
        if ($id !== null) {
            SiteAudit::work($id, self::AUDIT_SECONDS);
            self::line('SEO: site check continued.');
        } elseif (SpeedTests::next()) {
            self::line('SEO: one speed test done.');
        }
    }

    private function fetchClarity(): void
    {
        $now = new DateTimeImmutable();
        $next = ClaritySchedule::nextAt($now);
        self::line(match (true) {
            $next === null => 'Clarity: no token is saved.',
            $next > $now => 'Clarity: nothing to fetch before ' . Calls::local($next) . '.',
            default => 'Clarity: ' . ClarityFetch::days($now, self::CLARITY_SECONDS) . ' kinds of numbers fetched.',
        });
    }

    private function checkSecurity(): void
    {
        self::needSecurity();
        Checks::run();
        foreach (Checks::last()['items'] as $check) {
            self::line(sprintf('  %-7s %s: %s', strtoupper($check['state']), $check['title'], $check['text']));
        }
    }

    private function acceptCode(): void
    {
        self::needSecurity();
        $files = CodeBaseline::accept();
        Audit::log(null, 'security.accept_code', 'security', null, "Console accepted the present server code ($files files)");
        Checks::run();
        self::line("$files files accepted. The daily check compares with them from now on.");
    }

    private function resealAudit(): void
    {
        self::needSecurity();
        $entries = AuditSeal::restart();
        Audit::log(null, 'security.reseal', 'security', null, "Console sealed the audit log anew ($entries entries)");
        self::line("$entries entries sealed.");
    }

    private function makeBackup(): void
    {
        self::needSecurity();
        $id = Backups::make('person');
        $backup = Db::one('SELECT * FROM backups WHERE id = ?', [$id]);
        Audit::log(null, 'backup.create', 'backup', $id, 'Console made a backup');
        self::line("Backup $id: {$backup['tables_count']} tables, {$backup['rows_count']} rows, read back completely. " . Backups::path($backup));
    }

    private function restoreBackup(): void
    {
        self::needSecurity();
        $which = (string) ($this->options[0] ?? throw new RuntimeException('Name the backup: its number in the list of the panel, or the path of a file.'));
        $backup = ctype_digit($which) ? Db::one('SELECT * FROM backups WHERE id = ?', [(int) $which]) ?? throw new RuntimeException("There is no backup $which.") : null;
        $name = $backup === null ? 'the backup ' . basename($which) : 'the backup of ' . Backups::name($backup);
        if (!isset($this->options['yes']) && $this->ask('All data in ' . Config::str('db.name') . " is replaced by $name. Type RESTORE") !== 'RESTORE') {
            self::line('Nothing was changed.');
            return;
        }
        Restore::run($backup === null ? $which : Backups::path($backup), $name, null, $backup);
        self::line('Done. Everybody is signed out. The state from before is the newest backup in the list.');
    }

    private function exportDatabase(): void
    {
        $path = (string) ($this->options[0] ?? throw new RuntimeException('Name the file: db:export /private/folder/shop.sql'));
        if (is_string($this->options['database'] ?? null)) {
            Config::override(['db.name' => $this->options['database']]);
        }
        ['tables' => $tables, 'rows' => $rows, 'size' => $size] = SqlExport::write($path);
        self::line(Config::str('db.name') . ": $tables tables, $rows rows, " . number_format($size / 1e6, 1) . " MB in $path");
        self::line('It holds the data of customers and staff. Delete it after the import.');
    }

    private static function needSecurity(): void
    {
        Security::ready() || throw new RuntimeException('Run "migrate" first, the tables are missing.');
    }

    /** Cron: seals new entries of the audit log, and once a day the checks. */
    private function watchSecurity(): void
    {
        AuditSeal::run();
        if (Checks::runDaily()) {
            self::line('Security: checks done.');
        }
    }

    private function backUp(): void
    {
        if (!Security::ready()) {
            return;
        }
        Backups::settle();
        if (Backups::runSchedule()) {
            self::line('Backup made.');
        }
    }

    private function cleanup(): void
    {
        $deleted = 0;
        foreach ([
            'DELETE FROM sessions WHERE expires_at < NOW()',
            'DELETE FROM user_tokens WHERE expires_at < NOW()',
            'DELETE FROM download_tokens WHERE expires_at < NOW() - INTERVAL 1 DAY',
            'DELETE FROM rate_limits WHERE reset_at < NOW()',
            // Signed-in customers keep their cart. Adding an item does not touch carts.updated_at, so items count too.
            'DELETE FROM carts WHERE user_id IS NULL AND updated_at < NOW() - INTERVAL 60 DAY
                AND NOT EXISTS (SELECT 1 FROM cart_items ci WHERE ci.cart_id = carts.id AND ci.created_at >= NOW() - INTERVAL 60 DAY)',
            "DELETE FROM email_outbox WHERE status = 'sent' AND sent_at < NOW() - INTERVAL 90 DAY",
            'DELETE FROM indexnow_log WHERE created_at < NOW() - INTERVAL 180 DAY',
            "DELETE FROM whatsapp_outbox WHERE status <> 'queued' AND created_at < NOW() - INTERVAL 180 DAY",
            'DELETE FROM whatsapp_webhooks WHERE created_at < NOW() - INTERVAL 30 DAY',
            'DELETE FROM seo_misses WHERE last_seen_at < NOW() - INTERVAL IF(is_ignored, 365, 90) DAY',
            'DELETE FROM seo_speed_tests WHERE created_at < NOW() - INTERVAL 400 DAY',
        ] as $sql) {
            $deleted += Db::exec($sql);
        }
        $deleted += Engine::cleanup() + Archive::run();
        $deleted += ClarityStore::cleanup();
        $deleted += Security::ready() ? SignIns::cleanup() : 0;
        Labels::cleanup();
        foreach ([...glob(Config::storage('logs/*.log')), ...glob(Config::storage('logs/mail/*.html'))] as $file) {
            if (filemtime($file) < time() - 30 * 86400) {
                unlink($file);
            }
        }
        self::line("Cleanup: $deleted rows deleted.");
    }

    /** One failing job does not stop the others; two runs never overlap. */
    private function cron(): void
    {
        if (!is_dir(Config::storage('cache'))) {
            mkdir(Config::storage('cache'), 0775, true);
        }
        $lock = fopen(Config::storage('cache/cron-' . Config::str('db.name') . '.lock'), 'c');
        if (!flock($lock, LOCK_EX | LOCK_NB)) {
            self::line('The previous run is still busy.');
            return;
        }
        touch(Config::storage('cache/cron-' . Config::str('db.name') . '.lock')); // Checks::cronAt()
        $jobs = ['updateTables', 'expireOrders', 'followParcels', 'runFlows', 'sendMail', 'sendWhatsApp', 'sendIndexNow'];
        if (FileCache::get('cron:refunds') === null) {
            FileCache::set('cron:refunds', true, 900);
            $jobs[] = 'syncRefunds';
        }
        if (FileCache::get('cron:cleanup') === null) {
            FileCache::set('cron:cleanup', true, 86400);
            $jobs[] = 'cleanup';
        }
        $jobs[] = 'fetchClarity';
        $jobs[] = 'workSeo';
        $jobs[] = 'watchSecurity';
        $jobs[] = 'continueSeo';
        $jobs[] = 'backUp'; // can take the longest
        $failed = [];
        foreach ($jobs as $job) {
            try {
                $this->$job();
            } catch (Throwable $e) {
                Logger::exception($e, ['job' => $job]);
                $failed[] = $job;
            }
        }
        if ($failed !== []) {
            throw new RuntimeException('Failed: ' . implode(', ', $failed) . '. See storage/logs.');
        }
    }

    private function clearDemo(): void
    {
        foreach (DemoCleaner::counts() as $what => $count) {
            self::line(sprintf('  %-24s %d', $what, $count));
        }
        if (!isset($this->options['yes']) && strtolower($this->ask('Delete this demo data from ' . Config::str('db.name') . '? Type "yes"')) !== 'yes') {
            self::line('Nothing was deleted.');
            return;
        }
        foreach (DemoCleaner::run() as $what => $count) {
            self::line(sprintf('  %-24s %d', $what, $count));
        }
        self::line('Demo data removed. Now check what is left as starter content: the design, coupons, pages, FAQs, blog posts, brands, authors and staff accounts.');
    }

    private function ask(string $question): string
    {
        fwrite(STDOUT, "$question: ");
        return trim((string) fgets(STDIN));
    }

    private function askHidden(string $question): string
    {
        // Many hosts switch shell_exec off; the answer can then be seen while it is typed.
        if (!stream_isatty(STDIN) || !function_exists('shell_exec')) {
            return $this->ask($question);
        }
        fwrite(STDOUT, "$question: ");
        if (PHP_OS_FAMILY === 'Windows') {
            $answer = shell_exec('powershell -NoProfile -Command "[Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR((Read-Host -AsSecureString)))"');
        } else {
            shell_exec('stty -echo');
            $answer = fgets(STDIN);
            shell_exec('stty echo');
        }
        fwrite(STDOUT, "\n");
        return rtrim((string) $answer, "\r\n");
    }

    private static function line(string $text): void
    {
        fwrite(STDOUT, "$text\n");
    }
}
