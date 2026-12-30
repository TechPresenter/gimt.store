<?php
declare(strict_types=1);

namespace Gimt\Support;

use Gimt\Core\ApiException;
use Gimt\Core\Config;
use Gimt\Core\Crypto;
use Gimt\Core\Db;
use Gimt\Core\Logger;
use Gimt\Courier\Partners;
use InvalidArgumentException;
use RuntimeException;

/**
 * Settings and keys of outside services, entered in the admin panel. Secrets are encrypted in the database and never
 * leave the server: describe() is what an API answer may contain.
 *
 * A switched-on entry wins over backend/.env. Without an entry .env applies. A switched-off mail server falls back to
 * .env as well; a switched-off WhatsApp account is off. Cashfree keys are always there, because earlier payments still
 * need refunds: is_active says whether customers can pay. For the same reason the keys of earlier Cashfree accounts stay
 * stored until the entry is removed, see cashfreeKeys(). The keys of the shipping partners are read by Courier\Partners, also
 * of one that is switched off: its parcels are still on their way.
 */
final class Integrations
{
    public const NAMES = ['smtp', 'cashfree', 'snapkio', 'google', 'clarity', 'bing', ...Partners::NAMES];

    /** Fewer characters than this are not hinted at: the last four would give away too much. */
    private const MIN_HINT = 12;

    /** @var array<string, array{config: array, secrets: array<string, string>, is_active: bool, check: ?array}>|null */
    private static ?array $rows = null;

    /**
     * The settings in force.
     *
     * @return array{config: array<string, mixed>, secrets: array<string, string>, source: 'panel'|'env'|'none'}
     */
    public static function get(string $name): array
    {
        $row = self::row($name);
        if ($row !== null && $row['is_active']) {
            return ['config' => $row['config'], 'secrets' => $row['secrets'], 'source' => 'panel'];
        }
        if ($name === 'smtp' && Config::str('smtp.host') !== '') {
            $config = ['host' => Config::str('smtp.host'), 'port' => Config::int('smtp.port'), 'encryption' => Config::str('smtp.encryption'), 'user' => Config::str('smtp.user')];
            return ['config' => $config, 'secrets' => ['pass' => Config::str('smtp.pass')], 'source' => 'env'];
        }
        if ($name === 'cashfree' && $row !== null) {
            return ['config' => $row['config'], 'secrets' => $row['secrets'], 'source' => 'none'];
        }
        if ($name === 'cashfree' && Config::str('cashfree.app_id') !== '') {
            $config = ['app_id' => Config::str('cashfree.app_id'), 'mode' => Config::str('cashfree.mode')];
            return ['config' => $config, 'secrets' => ['secret_key' => Config::str('cashfree.secret_key')], 'source' => 'env'];
        }
        return ['config' => [], 'secrets' => [], 'source' => 'none'];
    }

    /**
     * How mail leaves the shop: the mail server of the admin panel, or backend/.env without one.
     *
     * @return array{driver: string, host: string, port: int, encryption: string, user: string, pass: string, from: string, from_name: string, reply_to: string}
     */
    public static function mailer(): array
    {
        ['config' => $config, 'secrets' => $secrets, 'source' => $source] = self::get('smtp');
        $filled = static fn (string $key, string $fallback): string => ($config[$key] ?? '') !== '' ? $config[$key] : $fallback;
        return [
            'driver' => $source === 'panel' ? 'smtp' : Config::str('mail.driver'),
            'host' => $config['host'] ?? '',
            'port' => (int) ($config['port'] ?? 587),
            'encryption' => $config['encryption'] ?? 'tls',
            'user' => $config['user'] ?? '',
            'pass' => $secrets['pass'] ?? '',
            'from' => $filled('from', Config::str('mail.from')),
            'from_name' => $filled('from_name', Config::str('mail.from_name')),
            'reply_to' => $config['reply_to'] ?? '',
        ];
    }

    /** @return array{app_id: string, secret_key: string, mode: 'production'|'sandbox', methods: list<string>, is_active: bool} methods: empty = all */
    public static function cashfree(): array
    {
        ['config' => $config, 'secrets' => $secrets, 'source' => $source] = self::get('cashfree');
        return [
            'app_id' => $config['app_id'] ?? '',
            'secret_key' => $secrets['secret_key'] ?? '',
            'mode' => ($config['mode'] ?? '') === 'production' ? 'production' : 'sandbox',
            'methods' => $config['methods'] ?? [],
            'is_active' => $source !== 'none',
        ];
    }

    /** @return list<string> What customers read about paying online. While nobody has chosen, not pay later and EMI: Cashfree has to approve those first. */
    public static function onlineMethods(): array
    {
        return self::cashfree()['methods'] ?: ['upi', 'cards', 'netbanking', 'wallets'];
    }

    /** The Cashfree account new payments are opened with: "production:<App ID>". Every payment remembers its own. */
    public static function cashfreeAccount(): string
    {
        ['mode' => $mode, 'app_id' => $appId] = self::cashfree();
        return "$mode:$appId";
    }

    /**
     * The keys for payments of one account: only that account knows them, whatever is saved now. null = the present one.
     *
     * @return array{app_id: string, secret_key: string, mode: string}|null null when its keys are not stored (any more)
     */
    public static function cashfreeKeys(?string $account): ?array
    {
        $keys = self::cashfree();
        if ($account !== null && $account !== self::cashfreeAccount()) {
            [$mode, $appId] = explode(':', $account, 2);
            $keys = ['app_id' => $appId, 'secret_key' => self::row('cashfree')['secrets']["secret_key:$account"] ?? '', 'mode' => $mode];
        }
        return $keys['app_id'] === '' || $keys['secret_key'] === '' ? null : $keys;
    }

    /** Saves the Cashfree account. The one used so far stays stored as an earlier account. */
    public static function saveCashfree(array $config, #[\SensitiveParameter] string $secretKey, bool $isActive): void
    {
        $before = self::cashfreeKeys(null);
        $account = self::cashfreeAccount();
        $earlier = $before === null || $account === "{$config['mode']}:{$config['app_id']}" ? [] : ["secret_key:$account" => $before['secret_key']];
        self::save('cashfree', $config, ['secret_key' => $secretKey] + $earlier, $isActive);
    }

    /** @return array{api_key: string, webhook_secret: string, phone_number_id: string, staff_phones: list<string>} */
    public static function snapkio(): array
    {
        ['config' => $config, 'secrets' => $secrets] = self::get('snapkio');
        return [
            'api_key' => $secrets['api_key'] ?? '',
            'webhook_secret' => $secrets['webhook_secret'] ?? '',
            'phone_number_id' => $config['phone_number_id'] ?? '',
            'staff_phones' => $config['staff_phones'] ?? [],
        ];
    }

    /**
     * Stores an entry. The result of the last check is forgotten, because it was about the old settings.
     *
     * @param array<string, ?string> $secrets empty ones keep what is stored
     * @throws ApiException conflict when the server has no APP_KEY to encrypt them with
     */
    public static function save(string $name, array $config, array $secrets = [], bool $isActive = true): void
    {
        $before = self::row($name) ?? ['config' => [], 'secrets' => [], 'is_active' => null];
        $secrets = array_filter($secrets, static fn (?string $value): bool => $value !== null && $value !== '') + $before['secrets'];
        if ($secrets !== [] && !Crypto::isReady()) {
            throw ApiException::conflict('Keys and passwords cannot be saved yet, because this server has no APP_KEY to encrypt them with. Run "php bin/console.php key:generate" on the server, put the line into backend/.env and save again.');
        }
        $sealed = $secrets === [] ? null : Crypto::encrypt(json_encode($secrets, JSON_THROW_ON_ERROR), $name);
        Db::exec(
            'INSERT INTO integrations (name, config, secrets, is_active) VALUES (?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE config = VALUES(config), secrets = VALUES(secrets), is_active = VALUES(is_active), checked_at = NULL, check_ok = NULL, check_message = NULL',
            [$name, $config, $sealed, $isActive],
        );
        Audit::compare($before['config'] + ['is_active' => $before['is_active']], $config + ['is_active' => $isActive]);
        foreach (array_keys(array_diff_assoc($secrets, $before['secrets'])) as $field) {
            str_contains($field, ':') || Audit::note($field, null, 'changed'); // "secret_key:<account>" is only kept, not new
        }
        self::flush();
        Db::afterCommit(self::flush(...));
    }

    /**
     * Switches a service on or off without touching its keys.
     *
     * @throws ApiException conflict when it has no keys yet, or keys that only the server knows
     */
    public static function toggle(string $name, bool $on): void
    {
        $row = self::row($name);
        if (($row['secrets'] ?? []) !== []) {
            Db::update('integrations', ['is_active' => $on], ['name' => $name]);
        } elseif (!$on && $row === null && self::get($name)['source'] === 'none') {
            self::save($name, [], [], false); // the test payments of a computer without keys
        } elseif ($on && $row !== null && Config::isLocal() && $name === 'cashfree') {
            self::remove($name);
        } else {
            throw ApiException::conflict($on ? 'Please enter the keys of this service first.' : 'The keys of this service are kept on the server. Please enter them in the settings to switch it here.');
        }
        self::flush();
        Db::afterCommit(self::flush(...));
    }

    /** Deletes an entry with its keys; backend/.env applies again. */
    public static function remove(string $name): void
    {
        Db::delete('integrations', ['name' => $name]);
        self::flush();
    }

    /** Remembers what a connection check found. $message must be safe to show. */
    public static function checked(string $name, bool $ok, string $message): void
    {
        Db::exec('UPDATE integrations SET checked_at = NOW(), check_ok = ?, check_message = ?, updated_at = updated_at WHERE name = ?', [$ok, mb_substr($message, 0, 300), $name]);
        self::flush();
    }

    /**
     * What the admin panel may see. Every secret becomes "has_<field>" and "<field>_ending" (its last four characters,
     * for super admins only).
     *
     * @param list<string> $fields the secrets this service has
     * @return array{source: string, is_saved: bool, is_active: bool, check: ?array{at: string, ok: bool, message: string}, ...}
     */
    public static function describe(string $name, array $fields, bool $isSuperAdmin): array
    {
        $row = self::row($name);
        $secrets = ($row ?? self::get($name))['secrets'];
        $hints = [];
        foreach ($fields as $field) {
            $secret = $secrets[$field] ?? '';
            $hints["has_$field"] = $secret !== '';
            $hints["{$field}_ending"] = $isSuperAdmin && strlen($secret) >= self::MIN_HINT ? substr($secret, -4) : null;
        }
        return [
            'source' => self::get($name)['source'],
            'is_saved' => $row !== null,
            'is_active' => $row['is_active'] ?? false,
            'check' => $row['check'] ?? null,
        ] + $hints;
    }

    /** The stored entry, switched on or not. */
    public static function row(string $name): ?array
    {
        if (!in_array($name, self::NAMES, true)) {
            throw new InvalidArgumentException("Unknown integration: $name");
        }
        self::$rows ??= array_column(array_map(self::read(...), Db::all('SELECT * FROM integrations')), null, 'name');
        return self::$rows[$name] ?? null;
    }

    public static function flush(): void
    {
        self::$rows = null;
    }

    private static function read(array $row): array
    {
        $secrets = [];
        if ($row['secrets'] !== null) {
            try {
                $secrets = json_decode(Crypto::decrypt($row['secrets'], $row['name']), true, flags: JSON_THROW_ON_ERROR);
            } catch (RuntimeException $e) {
                // APP_KEY was changed. The shop goes on without this service until the keys are entered again.
                Logger::error('Stored keys cannot be read', ['integration' => $row['name'], 'error' => $e->getMessage()]);
            }
        }
        return [
            'name' => $row['name'],
            'config' => json_decode($row['config'], true),
            'secrets' => $secrets,
            'is_active' => (bool) $row['is_active'],
            'check' => $row['checked_at'] === null ? null : ['at' => Format::iso($row['checked_at']), 'ok' => (bool) $row['check_ok'], 'message' => (string) $row['check_message']],
        ];
    }
}
