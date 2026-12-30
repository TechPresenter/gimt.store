<?php
declare(strict_types=1);

namespace Gimt\Support;

use Gimt\Analytics\Counting;
use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Core\Validator;
use Gimt\Courier\Partners;
use Gimt\Seo\Site;
use Gimt\Support\Search\Search;
use InvalidArgumentException;

/** Store settings: typed defaults here, changes in the settings table. Keys and passwords belong to Integrations. */
final class Settings
{
    private const PUBLIC = [
        'store_name' => 'GIMT.Store',
        'tagline' => 'Your Complete Educational Store',
        'legal_line' => 'A Unit of GIMT Education Group',
        'support_phone' => '+91 96254 46477',
        'support_email' => 'support@gimt.store',
        'support_hours' => 'Mon – Sat, 9 AM – 7 PM',
        'whatsapp' => null,
        'address' => ['line1' => '', 'city' => '', 'state' => '', 'pincode' => '', 'country' => 'India'],
        'free_shipping_above' => 499,
        'cod_enabled' => true,
        'social' => ['youtube' => '', 'linkedin' => '', 'instagram' => '', 'facebook' => '', 'x' => ''],
        'apps' => ['google_play' => '', 'app_store' => ''],
        'analytics' => ['ga4_id' => '', 'gtm_id' => '', 'meta_pixel_id' => '', 'clarity_id' => ''],
        'verification' => ['google' => '', 'bing' => '', 'facebook' => ''],
        'indexnow_key' => '',
        'return_window_days' => 7,
    ];
    private const PRIVATE = [
        'cod_fee' => 0,
        'cod_max_order' => 10_000,
        'cod_min_order' => 0,
        'unpaid_order_minutes' => 30,
        'max_downloads' => 10,
        'order_alert_email' => '',
        'seller' => ['name' => 'GIMT.Store', 'address' => '', 'gstin' => '', 'state' => ''],
        // Where parcels leave and come back to; see dispatch(). Customers only read it on the parcel.
        'dispatch' => ['name' => '', 'phone' => '', 'line1' => '', 'line2' => '', 'city' => '', 'state' => '', 'pincode' => ''],
        // What the booking of a courier starts with, and when its order counts as shipped.
        'parcel' => ['length_cm' => 25, 'breadth_cm' => 20, 'height_cm' => 5, 'packaging_grams' => 50, 'item_grams' => 300, 'ship_when' => 'picked_up'],
        'maintenance' => ['title' => 'We will be back soon', 'text' => 'We are making our shop better for you. Please visit us again in a little while.', 'until' => null],
        // The shop's own visitor statistics, changed under Analytics › Counting.
        'counting' => ['is_on' => true, 'recognise_returning' => false, 'skip_staff' => true, 'skip_addresses' => [], 'keep_months' => 14],
    ];
    private const RULES = [
        'store_name' => 'required|string|max:80',
        'tagline' => 'string|max:120',
        'legal_line' => 'string|max:160',
        'support_phone' => 'required|string|max:30',
        'support_email' => 'required|email',
        'support_hours' => 'string|max:80',
        'whatsapp' => 'own_number',
        'address' => 'array',
        'address.line1' => 'string|max:200',
        'address.city' => 'string|max:80',
        'address.state' => 'string|max:60',
        'address.pincode' => 'pincode',
        'address.country' => 'string|max:60',
        'free_shipping_above' => 'required|numeric|min:0',
        'cod_enabled' => 'bool',
        'social.youtube' => 'url',
        'social.linkedin' => 'url',
        'social.instagram' => 'url',
        'social.facebook' => 'url',
        'social.x' => 'url',
        'apps.google_play' => 'url',
        'apps.app_store' => 'url',
        'analytics.ga4_id' => 'string|max:20',
        'analytics.gtm_id' => 'string|max:20',
        'analytics.meta_pixel_id' => 'string|max:30',
        'analytics.clarity_id' => 'string|max:30',
        'verification.google' => 'string|max:120',
        'verification.bing' => 'string|max:120',
        'verification.facebook' => 'string|max:120',
        'indexnow_key' => 'string|max:128',
        'return_window_days' => 'required|int|min:0|max:90',
        'cod_fee' => 'required|numeric|min:0|max:1000',
        'cod_max_order' => 'required|numeric|min:0',
        'cod_min_order' => 'required|numeric|min:0',
        'unpaid_order_minutes' => 'required|int|min:10|max:1440',
        'max_downloads' => 'required|int|min:1|max:100',
        'order_alert_email' => 'email',
        'seller' => 'array',
        'seller.name' => 'required|string|max:160',
        'seller.address' => 'string|max:300',
        'seller.gstin' => 'gstin',
        'seller.state' => 'string|max:60',
        'dispatch' => 'array',
        'dispatch.name' => 'string|max:80',
        'dispatch.phone' => 'phone',
        'dispatch.line1' => 'string|max:120',
        'dispatch.line2' => 'string|max:120',
        'dispatch.city' => 'string|max:60',
        'dispatch.state' => 'string|max:60',
        'dispatch.pincode' => 'pincode',
        'parcel' => 'array',
        'parcel.length_cm' => 'required|int|min:1|max:150',
        'parcel.breadth_cm' => 'required|int|min:1|max:150',
        'parcel.height_cm' => 'required|int|min:1|max:150',
        'parcel.packaging_grams' => 'required|int|min:0|max:5000',
        'parcel.item_grams' => 'required|int|min:1|max:20000',
        'parcel.ship_when' => 'required|in:picked_up,booked',
        'maintenance' => 'array',
        'maintenance.title' => 'required|string|max:80',
        'maintenance.text' => 'string|max:400',
        'maintenance.until' => 'datetime',
        'counting' => 'array',
        'counting.is_on' => 'bool',
        'counting.recognise_returning' => 'bool',
        'counting.skip_staff' => 'bool',
        'counting.skip_addresses' => 'array|max:50',
        'counting.skip_addresses.*' => 'string|max:50',
        'counting.keep_months' => 'required|int|min:1|max:60',
    ];

    private static ?array $loaded = null;

    /** Settings::get('cod_fee'), Settings::get('seller.state') */
    public static function get(string $key): mixed
    {
        $value = self::all();
        foreach (explode('.', $key) as $part) {
            if (!is_array($value) || !array_key_exists($part, $value)) {
                throw new InvalidArgumentException("Unknown setting: $key");
            }
            $value = $value[$part];
        }
        return $value;
    }

    /** Every stored setting, private ones included. */
    public static function all(): array
    {
        // A setting that is new in this version is missing in what an earlier one put into the cache.
        return self::$loaded ??= FileCache::remember('settings:all', 600, static function (): array {
            $settings = self::PUBLIC + self::PRIVATE;
            foreach (Db::pairs('SELECT setting_key, value FROM settings') as $key => $json) {
                if (array_key_exists($key, $settings)) {
                    $settings[$key] = self::merge($settings[$key], $settings[$key], json_decode($json, true));
                }
            }
            // The delivery charge is decided by the shipping method, so what the site says must come from there too.
            $freeAbove = Db::one("SELECT free_above FROM shipping_methods WHERE code = 'standard' AND is_active = 1");
            if ($freeAbove !== null) {
                $settings['free_shipping_above'] = Money::rupees(Money::paise($freeAbove['free_above']));
            }
            return $settings;
        }) + self::PRIVATE + self::PUBLIC;
    }

    /**
     * Where parcels leave and come back to. Without a dispatch address it is the address of the store.
     *
     * @return array{name: string, phone: string, line1: string, line2: string, city: string, state: string, pincode: string}
     */
    public static function dispatch(): array
    {
        ['dispatch' => $dispatch, 'address' => $store, 'store_name' => $name, 'support_phone' => $phone] = self::all();
        $place = $dispatch['line1'] !== '' ? $dispatch : ['line2' => ''] + array_diff_key($store, ['country' => 1]);
        return ['name' => $dispatch['name'] ?: $name, 'phone' => $dispatch['phone'] ?: $phone] + $place;
    }

    /** SiteSettings in api.ts */
    public static function site(): array
    {
        $all = self::all();
        return (Features::on('analytics') ? [] : ['analytics' => self::PUBLIC['analytics']]) + array_intersect_key($all, self::PUBLIC) + [
            'online_payment_enabled' => self::onlinePayment(),
            'payment_methods' => self::onlinePayment() ? Integrations::onlineMethods() : [],
            'payment_simulator' => self::paymentSimulator(),
            'whatsapp_updates' => self::whatsappConfigured(),
            'gst_registered' => self::get('seller.gstin') !== '',
            'counting' => Counting::site($all['counting']),
        ];
    }

    /** AdminSettings in admin.ts, with the read-only integration status. */
    public static function admin(): array
    {
        $search = Search::driver();
        return array_diff_key(self::all(), ['counting' => 1]) + ['integrations' => [
            'cashfree' => ['configured' => self::cashfreeActive(), 'mode' => Integrations::cashfree()['mode'], 'is_saved' => self::cashfreeConfigured(), 'is_simulated' => self::paymentSimulator(), 'is_refused' => self::isRefused('cashfree')],
            'mail' => array_intersect_key(Integrations::mailer(), ['driver' => 1, 'from' => 1]) + ['is_refused' => self::isRefused('smtp')],
            'whatsapp' => ['configured' => self::whatsappConfigured(), 'is_saved' => (Integrations::row('snapkio')['secrets']['api_key'] ?? '') !== '', 'is_refused' => self::isRefused('snapkio')],
            'couriers' => array_combine(Partners::NAMES, array_map(static fn (string $name): array => Partners::state($name) + ['is_refused' => self::isRefused($name)], Partners::NAMES)),
            'search' => ['driver' => $search->name(), 'healthy' => $search->healthy(), 'documents' => $search->documents()],
            'indexnow' => ['configured' => IndexNow::enabled()],
            'feed' => ['is_on' => Features::on('google_feed'), 'url' => Config::url('/feeds/google.xml'), 'is_public' => Site::isPublic()],
            'analytics' => ['is_on' => Features::on('analytics')],
        ]];
    }

    /**
     * Validates and saves a partial update such as ['cod_fee' => 40, 'seller' => ['state' => 'Haryana']].
     * Unknown keys are ignored. Returns the names of the settings that changed.
     *
     * @return list<string>
     */
    public static function update(array $input): array
    {
        $clean = Validator::check($input, self::RULES, partial: true);
        $current = self::all();
        $defaults = self::PUBLIC + self::PRIVATE;
        $changed = [];
        foreach ($clean as $key => $value) {
            $new = self::merge($defaults[$key], $current[$key], $value);
            $json = self::encode($new);
            if ($json === self::encode($current[$key])) {
                continue;
            }
            Audit::compare([$key => $current[$key]], [$key => $new]);
            Db::exec(
                'INSERT INTO settings (setting_key, value, is_public) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE value = ?',
                [$key, $json, array_key_exists($key, self::PUBLIC), $json],
            );
            if ($key === 'free_shipping_above') {
                Db::update('shipping_methods', ['free_above' => $value > 0 ? $value : null], ['code' => 'standard']);
            }
            $changed[] = $key;
        }
        Db::afterCommit(self::flush(...));
        return $changed;
    }

    public static function flush(): void
    {
        self::$loaded = null;
        Features::flush();
        FileCache::flush('settings');
    }

    /** Can new orders be paid online? */
    public static function onlinePayment(): bool
    {
        return self::cashfreeActive() || self::paymentSimulator();
    }

    public static function cashfreeActive(): bool
    {
        return self::cashfreeConfigured() && Integrations::cashfree()['is_active'];
    }

    /** Are there keys? Enough to refund earlier payments, even while online payment is switched off. */
    public static function cashfreeConfigured(): bool
    {
        ['app_id' => $appId, 'secret_key' => $secret] = Integrations::cashfree();
        return $appId !== '' && $secret !== '';
    }

    /** Can the shop send WhatsApp messages? Customers are only asked for their consent when it can. */
    public static function whatsappConfigured(): bool
    {
        ['api_key' => $key, 'phone_number_id' => $number] = Integrations::snapkio();
        return $key !== '' && $number !== '';
    }

    /** Pay without a gateway: local development only, and only while nobody has set up (or switched off) Cashfree. */
    public static function paymentSimulator(): bool
    {
        return Config::isLocal() && !self::cashfreeConfigured() && Integrations::row('cashfree') === null;
    }

    /** The keys saved in the panel are in use, but failed their last check. */
    private static function isRefused(string $service): bool
    {
        $row = Integrations::row($service);
        return $row !== null && $row['is_active'] && ($row['check']['ok'] ?? true) === false;
    }

    private static function encode(mixed $value): string
    {
        return json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    }

    /** Lays a stored or submitted value over the current one, field by field. Text settings are never null unless their default is. */
    private static function merge(mixed $default, mixed $current, mixed $value): mixed
    {
        if (is_array($default) && !array_is_list($default)) {
            foreach (array_intersect_key((array) $value, $default) as $field => $new) {
                $current[$field] = self::merge($default[$field], $current[$field], $new);
            }
            return $current;
        }
        return is_string($default) && $value === null ? '' : $value;
    }
}
