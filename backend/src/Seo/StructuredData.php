<?php
declare(strict_types=1);

namespace Gimt\Seo;

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Support\Features;
use Gimt\Support\Money;
use Gimt\Support\Settings;

/**
 * JSON-LD about the shop itself, as Google documents it: organisation, website, physical shop, delivery and returns.
 * Product, breadcrumb and article markup is built by the storefront (lib/json-ld.ts).
 */
final class StructuredData
{
    /** Kinds of shop offered for the local business entry. */
    public const LOCAL_TYPES = ['BookStore' => 'Book shop', 'OfficeEquipmentStore' => 'Stationery and office shop', 'ElectronicsStore' => 'Electronics shop', 'Store' => 'Shop'];
    public const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

    private const SCHEMA = 'https://schema.org/';
    /** Heavier parcels are left out: their price is not stated on any page either. */
    private const WEIGHT_STEPS = [2000, 5000];

    /** @return array{organization: array, website: array, policies: ?array, local_business: ?array, default_brand: string} */
    public static function all(?array $settings = null): array
    {
        $settings ??= SeoSettings::get('structured');
        return [
            'organization' => self::organization($settings['organization']),
            'website' => self::website($settings),
            'policies' => Features::on('buying') ? self::policies($settings) : null,
            'local_business' => $settings['local']['is_active'] ? self::localBusiness($settings) : null,
            'default_brand' => $settings['default_brand'],
        ];
    }

    private static function organization(array $extra): array
    {
        $site = Settings::all();
        return self::node('OnlineStore', [
            '@id' => self::id('organization'),
            'name' => $site['store_name'],
            'legalName' => $extra['legal_name'],
            'alternateName' => $extra['alternate_name'],
            'url' => Config::url('/'),
            'logo' => self::picture($extra['logo'] ?? '/images/brand/icon-512.png'),
            'image' => self::picture('/images/brand/og-default.jpg'),
            'description' => $site['tagline'],
            'email' => $site['support_email'],
            'telephone' => $site['support_phone'],
            'foundingDate' => $extra['founding_date'],
            'taxID' => $extra['show_gstin'] ? $site['seller']['gstin'] : null,
            'address' => self::address($site['address']),
            'contactPoint' => self::part('ContactPoint', [
                'contactType' => 'customer support', 'telephone' => $site['support_phone'], 'email' => $site['support_email'], 'areaServed' => 'IN', 'availableLanguage' => ['en', 'hi'],
            ]),
            'sameAs' => array_values(array_unique(array_filter([...array_values($site['social']), ...$extra['links']]))),
        ]);
    }

    private static function website(array $settings): array
    {
        return self::node('WebSite', [
            '@id' => self::id('website'),
            'name' => Settings::get('store_name'),
            'alternateName' => $settings['organization']['alternate_name'],
            'url' => Config::url('/'),
            'inLanguage' => 'en-IN',
            'publisher' => ['@id' => self::id('organization')],
            'potentialAction' => $settings['search_box'] && Features::on('search') ? self::part('SearchAction', [
                'target' => self::part('EntryPoint', ['urlTemplate' => Config::url('/search?q={search_term_string}')]),
                'query-input' => 'required name=search_term_string',
            ]) : null,
        ]);
    }

    /** Delivery and returns for the whole shop. They stand on the homepage, joined to the organisation by its @id. */
    private static function policies(array $settings): ?array
    {
        $shipping = $settings['shipping']['is_active'] ? self::shipping($settings['shipping']) : [];
        $returns = $settings['returns']['is_active'] ? self::returns($settings['returns']) : null;
        return $shipping === [] && $returns === null ? null : self::node('OnlineStore', [
            '@id' => self::id('organization'),
            'name' => Settings::get('store_name'),
            'url' => Config::url('/'),
            'hasShippingService' => $shipping,
            'hasMerchantReturnPolicy' => $returns,
        ]);
    }

    /** One service per delivery method, with the charges and days of the checkout. @return list<array> */
    private static function shipping(array $settings): array
    {
        $remote = Db::one('SELECT COALESCE(MAX(extra_charge), 0) AS charge, COALESCE(MAX(extra_days), 0) AS days FROM pincode_rules WHERE is_serviceable = 1');
        $surcharge = Money::paise($remote['charge']);
        $services = [];
        foreach (Db::all('SELECT * FROM shipping_methods WHERE is_active = 1 ORDER BY sort_order, id') as $method) {
            $freeAbove = $method['free_above'] === null ? null : Money::paise($method['free_above']);
            // The days shown in the shop run from the order to the door; Google wants packing and travel apart.
            $transit = self::days(max(0, $method['eta_min_days'] - $settings['handling_min']), max(1, $method['eta_max_days'] - $settings['handling_max'] + $remote['days']));
            $condition = static fn (array $rate, array $when) => self::part('ShippingConditions', [
                'shippingDestination' => self::part('DefinedRegion', ['addressCountry' => 'IN']),
                'shippingRate' => self::part('MonetaryAmount', [...$rate, 'currency' => 'INR']),
                'transitTime' => $transit,
            ] + $when);

            $conditions = [];
            if ($freeAbove !== null) {
                $conditions[] = $condition(['value' => 0], ['orderValue' => self::part('MonetaryAmount', ['minValue' => Money::rupees($freeAbove), 'currency' => 'INR'])]);
            }
            $below = $freeAbove === null ? [] : ['orderValue' => self::part('MonetaryAmount', ['maxValue' => Money::rupees($freeAbove - 1), 'currency' => 'INR'])];
            $base = (int) $method['base_weight_grams'];
            $from = 0;
            foreach ([$base, ...array_filter(self::WEIGHT_STEPS, static fn (int $step): bool => $step > $base)] as $step) {
                $price = Money::paise($method['base_charge']) + (int) ceil(($step - $base) / 500) * Money::paise($method['per_500g_charge']) + $surcharge;
                $isExact = $step === $base && $surcharge === 0;
                $weight = self::part('QuantitativeValue', ($from > 0 ? ['minValue' => $from / 1000] : []) + ['maxValue' => $step / 1000, 'unitCode' => 'KGM']);
                $conditions[] = $condition([$isExact ? 'value' : 'maxValue' => Money::rupees($price)], $below + ['weight' => $weight]);
                $from = $step + 1;
            }
            $services[] = self::part('ShippingService', [
                '@id' => self::id("shipping-{$method['code']}"),
                'name' => $method['name'],
                'description' => $method['description'],
                'fulfillmentType' => self::SCHEMA . 'FulfillmentTypeDelivery',
                'handlingTime' => self::days($settings['handling_min'], $settings['handling_max']),
                'shippingConditions' => $conditions,
            ]);
        }
        return $services;
    }

    private static function returns(array $settings): array
    {
        $days = (int) Settings::get('return_window_days');
        return self::part('MerchantReturnPolicy', [
            '@id' => self::id('returns'),
            'applicableCountry' => 'IN',
            'returnPolicyCountry' => 'IN',
            'returnPolicyCategory' => self::SCHEMA . ($days > 0 ? 'MerchantReturnFiniteReturnWindow' : 'MerchantReturnNotPermitted'),
            'merchantReturnLink' => Config::url('/policies/returns'),
        ] + ($days === 0 ? [] : [
            'merchantReturnDays' => $days,
            'returnMethod' => self::SCHEMA . "Return{$settings['method']}",
            'returnFees' => $settings['fees'] === '' ? null : self::SCHEMA . $settings['fees'],
            'refundType' => self::SCHEMA . 'FullRefund',
            'itemCondition' => self::SCHEMA . 'NewCondition',
        ]));
    }

    private static function localBusiness(array $settings): array
    {
        $local = $settings['local'];
        $site = Settings::all();
        return self::node($local['type'], [
            '@id' => self::id('shop'),
            'name' => $local['name'] !== '' ? $local['name'] : $site['store_name'],
            'parentOrganization' => ['@id' => self::id('organization')],
            'url' => Config::url('/'),
            'image' => self::picture($settings['organization']['logo'] ?? '/images/brand/og-default.jpg'),
            'telephone' => $site['support_phone'],
            'address' => self::address($site['address']),
            'geo' => $local['latitude'] === null || $local['longitude'] === null ? null : self::part('GeoCoordinates', ['latitude' => $local['latitude'], 'longitude' => $local['longitude']]),
            'priceRange' => $local['price_range'],
            'openingHoursSpecification' => array_map(static fn (array $row): array => self::part('OpeningHoursSpecification', [
                'dayOfWeek' => $row['days'], 'opens' => $row['opens'], 'closes' => $row['closes'],
            ]), $local['hours']),
        ]);
    }

    private static function address(array $address): ?array
    {
        return $address['line1'] === '' ? null : self::part('PostalAddress', [
            'streetAddress' => $address['line1'], 'addressLocality' => $address['city'], 'addressRegion' => $address['state'], 'postalCode' => $address['pincode'], 'addressCountry' => 'IN',
        ]);
    }

    private static function days(int $min, int $max): array
    {
        return self::part('ServicePeriod', ['duration' => self::part('QuantitativeValue', ['minValue' => $min, 'maxValue' => max($min, $max), 'unitCode' => 'DAY'])]);
    }

    private static function picture(string $path): string
    {
        return Config::url(str_starts_with($path, '/') ? $path : "/media/$path");
    }

    private static function id(string $name): string
    {
        return Config::url("/#$name");
    }

    private static function node(string $type, array $fields): array
    {
        return ['@context' => 'https://schema.org'] + self::part($type, $fields);
    }

    /** Fields without a value are left out. */
    private static function part(string $type, array $fields): array
    {
        return ['@type' => $type] + array_filter($fields, static fn (mixed $value): bool => $value !== null && $value !== '' && $value !== []);
    }
}
