<?php
declare(strict_types=1);

namespace Gimt\Courier;

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Courier\Partners\Shadowfax;
use Gimt\Courier\Partners\Shiprocket;
use Gimt\Courier\Partners\Shipway;
use Gimt\Support\Format;
use Gimt\Support\Integrations;
use Gimt\Support\Phone;
use Gimt\Support\Settings;

/** The shipping partners the shop knows: their names, their keys and what is missing before a parcel can be booked. */
final class Partners
{
    public const NAMES = ['shiprocket', 'shipway', 'shadowfax'];
    /** Last part of the address for messages. Shiprocket refuses an address that names it, so none of them does. */
    public const HOOKS = ['shiprocket' => 'parcel-1', 'shipway' => 'parcel-2', 'shadowfax' => 'parcel-3'];
    private const LABELS = ['shiprocket' => 'Shiprocket', 'shipway' => 'Shipway', 'shadowfax' => 'Shadowfax'];
    private const KEYS_MISSING = [
        'shiprocket' => 'Enter the login of the API user.',
        'shipway' => 'Enter the e-mail address and license key.',
        'shadowfax' => 'Enter the token.',
    ];
    private const NO_CONFIG = ['email' => '', 'pickup_id' => '', 'pickup_name' => '', 'pickup_pincode' => '', 'mode' => 'live'];
    private const NO_SECRETS = ['secret' => '', 'webhook_token' => ''];

    /** @var array<string, Partner> */
    private static array $standIns = [];

    /**
     * The partner with the stored keys, switched on or not: parcels on their way are still followed.
     *
     * @throws CourierException
     */
    public static function get(string $name): Partner
    {
        $secrets = self::secrets($name);
        return $secrets['secret'] === ''
            ? throw new CourierException('The keys of ' . self::label($name) . ' are not saved in the shop. Enter them under Shipping partners.', 'account')
            : self::with($name, self::config($name), $secrets);
    }

    /** With these keys, saved or not. */
    public static function with(string $name, array $config, #[\SensitiveParameter] array $secrets): Partner
    {
        $config += self::NO_CONFIG;
        $secrets += self::NO_SECRETS;
        return self::$standIns[$name] ?? match ($name) {
            'shiprocket' => new Shiprocket($config, $secrets),
            'shipway' => new Shipway($config, $secrets),
            'shadowfax' => new Shadowfax($config, $secrets),
        };
    }

    /** Tests put their own partner here; null = the real one again. */
    public static function use(string $name, ?Partner $partner): void
    {
        self::$standIns = array_filter([$name => $partner] + self::$standIns);
    }

    public static function label(string $name): string
    {
        return self::LABELS[$name];
    }

    /** Does the partner keep a list of pickup addresses and wait to be called? Shadowfax gets the address with every parcel and comes by itself. */
    public static function hasPickups(string $name): bool
    {
        return $name !== 'shadowfax';
    }

    /** @return array{email: string, pickup_id: string, pickup_name: string, pickup_pincode: string, mode: 'test'|'live'} */
    public static function config(string $name): array
    {
        return array_intersect_key(Integrations::row($name)['config'] ?? [], self::NO_CONFIG) + self::NO_CONFIG;
    }

    /** @return array{secret: string, webhook_token: string} */
    public static function secrets(string $name): array
    {
        return array_intersect_key(Integrations::row($name)['secrets'] ?? [], self::NO_SECRETS) + self::NO_SECRETS;
    }

    public static function isReady(string $name): bool
    {
        return self::missing($name) === null;
    }

    /** What has to be done before a parcel can be booked, in one sentence. */
    public static function missing(string $name): ?string
    {
        ['email' => $email, 'pickup_id' => $pickup] = self::config($name);
        return match (true) {
            self::secrets($name)['secret'] === '', self::hasPickups($name) && $email === '' => self::KEYS_MISSING[$name],
            self::hasPickups($name) && $pickup === '' => $name === 'shipway' ? 'Choose the warehouse.' : 'Choose the pickup address.',
            !self::hasPickups($name) && self::dispatchMissing() !== null => self::dispatchMissing(),
            !Integrations::row($name)['is_active'] => self::label($name) . ' is switched off.',
            default => null,
        };
    }

    /** What a courier would not find in the dispatch address of the shop, in one sentence. */
    public static function dispatchMissing(): ?string
    {
        $address = self::dispatch();
        $missing = array_keys(array_filter(
            ['name' => 'name', 'street' => 'line1', 'city' => 'city', 'state' => 'state', 'pincode' => 'pincode', '10-digit mobile number' => 'phone'],
            static fn (string $field): bool => $address[$field] === '',
        ));
        return $missing === [] ? null : 'The dispatch address has no ' . implode(', no ', $missing) . '.';
    }

    /** Settings::dispatch() with the phone number as couriers want it: 10 digits, or '' when it is no Indian mobile number. */
    public static function dispatch(): array
    {
        $address = Settings::dispatch();
        return ['phone' => self::mobile($address['phone'])] + $address;
    }

    /** The 10 digits of an Indian mobile number, or ''. */
    public static function mobile(string $phone): string
    {
        $phone = Phone::parse($phone) ?? '';
        return str_starts_with($phone, '+') ? '' : $phone;
    }

    /** Couriers in AdminSettings.integrations, without is_refused. */
    public static function state(string $name): array
    {
        $row = Integrations::row($name);
        return [
            'is_ready' => self::isReady($name),
            'is_saved' => $row !== null,
            'is_active' => $row['is_active'] ?? false,
            'is_test' => $row !== null && self::with($name, self::config($name), self::secrets($name))->isTest(),
            'missing' => self::missing($name),
        ];
    }

    /** Parcels the shop still asks about. */
    public static function openBookings(string $name): int
    {
        return Db::value('SELECT COUNT(*) FROM courier_bookings WHERE partner = ? AND next_check_at IS NOT NULL', [$name]);
    }

    /** CourierPartner in admin.ts */
    public static function describe(string $name, bool $isSuperAdmin): array
    {
        $url = Config::webhook(self::HOOKS[$name]);
        $token = $isSuperAdmin ? self::secrets($name)['webhook_token'] : '';
        return [
            'name' => $name,
            'label' => self::label($name),
            'connection' => Integrations::describe($name, ['secret'], $isSuperAdmin),
            'settings' => self::config($name),
            'is_ready' => self::isReady($name),
            'missing' => self::missing($name),
            'webhook' => [
                // Shipway has no field for a token, so there it is part of the address.
                'url' => $name === 'shipway' && $token !== '' ? "$url/$token" : $url,
                'is_reachable' => str_starts_with($url, 'https://'),
                'token' => $token === '' ? null : $token,
                'last_at' => Format::iso(FileCache::get(WebhookController::LAST . $name)),
                'refused_at' => Format::iso(FileCache::get(WebhookController::REFUSED . $name)),
            ],
            'open_bookings' => self::openBookings($name),
        ];
    }
}
