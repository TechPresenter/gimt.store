<?php
declare(strict_types=1);

namespace Gimt\Support;

use Closure;
use Gimt\Admin\ShopPass;
use Gimt\Core\ApiException;
use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Core\Request;
use Gimt\Core\Response;
use InvalidArgumentException;

/** The switches of config/features.php: what visitors can use right now. Staff change them in Admin\Appearance\FeatureController. */
final class Features
{
    /** DeviceSet in design.ts */
    public const DEVICES = ['all', 'desktop', 'tablet', 'phone', 'desktop_tablet', 'desktop_phone', 'tablet_phone'];

    private static ?array $config = null;
    /** @var array<string, array{on: bool, devices: string}>|null switches that were ever changed */
    private static ?array $stored = null;

    /** Can visitors use it, on whatever device? Off as well while something it requires is off. */
    public static function on(string $key): bool
    {
        return self::blockedBy($key) === null && self::state($key)['on'];
    }

    /** Name of a switch that this one requires and that is off, otherwise null. */
    public static function blockedBy(string $key): ?string
    {
        foreach (self::definition($key)['requires'] as $needed) {
            if (!self::on($needed)) {
                return self::blockedBy($needed) ?? self::definition($needed)['label'];
            }
        }
        return null;
    }

    /** The switch itself, whatever it requires. @return array{on: bool, devices: string} */
    public static function state(string $key): array
    {
        $isManaged = self::definition($key)['managed'] !== null;
        return $isManaged ? ['on' => self::managed($key), 'devices' => 'all'] : self::stored()[$key] ?? ['on' => true, 'devices' => 'all'];
    }

    /** What a change would touch right now, such as "12 open orders"; null = nothing. */
    public static function atStake(string $key): ?string
    {
        $rule = self::definition($key)['affects'];
        $count = $rule === null ? 0 : (int) Db::value($rule[0]);
        return $count === 0 ? null : number_format($count) . ' ' . $rule[$count === 1 ? 1 : 2];
    }

    /** SiteFeatures: only what is not simply on, so usually nothing, and the addresses of hidden categories. @return array<string, string|false> */
    public static function site(): array
    {
        $site = array_fill_keys(CategoryTree::hiddenUrls(), false);
        foreach (array_keys(self::all()) as $key) {
            $value = self::on($key) ? self::state($key)['devices'] : false;
            if ($value !== 'all') {
                $site[$key] = $value;
            }
        }
        return $site;
    }

    /** Text for visitors while the shop is closed, otherwise null. @return array{title: string, text: string, until: string|null}|null */
    public static function maintenance(): ?array
    {
        return self::on('shop_open') ? null : self::notice();
    }

    /** @return array{title: string, text: string, until: string|null} */
    public static function notice(): array
    {
        $notice = Settings::get('maintenance');
        return ['until' => Format::iso($notice['until'])] + $notice;
    }

    /** Does an address of the shop lead somewhere? */
    public static function pathIsOn(string $path): bool
    {
        foreach (self::config()['paths'] as $start => $key) {
            if ($path === $start || str_starts_with($path, "$start/")) {
                return self::on($key);
            }
        }
        return true;
    }

    // ── Middleware ──────────────────────────────────────────

    /**
     * Refuses requests for a function that is off, and what visitors want to do while the shop is closed. Staff who came through “Look at the shop” may still try things.
     *
     * @param string|null $message for customers, where the usual one says too little
     */
    public static function need(string $key, ?string $message = null): Closure
    {
        return static function (Request $request, callable $next) use ($key, $message): Response {
            $isReading = in_array($request->method, ['GET', 'HEAD'], true);
            if (!self::on($key)) {
                throw ApiException::featureOff($isReading ? 404 : 403, $message);
            }
            if (!$isReading && !self::on('shop_open') && !ShopPass::isGood($request->cookie(ShopPass::LOOK_COOKIE) ?? '')) {
                throw ApiException::maintenance(self::notice()['title']);
            }
            return $next($request);
        };
    }

    /** For lists that are only a part of a page: empty while the function is off. */
    public static function orEmpty(string $key): Closure
    {
        return static fn (Request $request, callable $next): Response => self::on($key) ? $next($request) : Response::json([])->cachePublic();
    }

    // ── Definitions ─────────────────────────────────────────

    /** @return array<string, array{label: string, icon: string, when_off: string, devices: bool, critical: bool, super: bool, requires: list<string>, affects: ?array, managed: ?array}> */
    public static function all(): array
    {
        return self::config()['features'];
    }

    /** @return array{groups: array<string, array{label: string, icon: string, keys: list<string>}>, presets: array, paths: array<string, string>, features: array} */
    public static function config(): array
    {
        if (self::$config === null) {
            $config = require Config::root('config/features.php');
            $features = $groups = [];
            foreach ($config['groups'] as $name => [$label, $icon, $entries]) {
                $groups[$name] = ['label' => $label, 'icon' => $icon, 'keys' => array_keys($entries)];
                foreach ($entries as $key => $entry) {
                    $features[$key] = array_combine(['label', 'icon', 'when_off'], array_slice($entry, 0, 3)) + array_slice($entry, 3)
                        + ['devices' => false, 'critical' => false, 'super' => isset($entry['managed']), 'requires' => [], 'affects' => null, 'managed' => null];
                }
            }
            self::$config = ['groups' => $groups, 'features' => $features] + $config;
        }
        return self::$config;
    }

    /** Settings::flush() drops the stored switches, too; call it after every change. */
    public static function flush(): void
    {
        self::$stored = null;
    }

    private static function definition(string $key): array
    {
        return self::all()[$key] ?? throw new InvalidArgumentException("Unknown feature: $key");
    }

    private static function stored(): array
    {
        // A short time: a reader that is overtaken by a change may put the old switches into the cache once more.
        return self::$stored ??= FileCache::remember('settings:features', 60, static fn (): array => array_map(
            static fn (array $row): array => ['on' => (bool) $row['is_on'], 'devices' => $row['devices']],
            array_column(Db::all('SELECT feature_key, is_on, devices FROM feature_switches'), null, 'feature_key'),
        ));
    }

    /** Values that are kept in the settings of their module. */
    private static function managed(string $key): bool
    {
        return match ($key) {
            'cod' => Settings::get('cod_enabled'),
            'online_payment' => Settings::onlinePayment(),
            'whatsapp_updates' => Settings::whatsappConfigured(),
        };
    }
}
