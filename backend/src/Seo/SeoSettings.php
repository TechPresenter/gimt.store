<?php
declare(strict_types=1);

namespace Gimt\Seo;

use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Support\Audit;
use InvalidArgumentException;

/** The options of the SEO module: typed defaults here, changes in seo_settings. The controllers validate what is saved. */
final class SeoSettings
{
    private const DEFAULTS = [
        'patterns' => Patterns::DEFAULTS,
        'structured' => [
            'organization' => ['legal_name' => '', 'alternate_name' => '', 'founding_date' => null, 'logo' => null, 'links' => [], 'show_gstin' => false],
            'local' => ['is_active' => false, 'type' => 'BookStore', 'name' => '', 'price_range' => '', 'latitude' => null, 'longitude' => null, 'hours' => []],
            'search_box' => false,
            'shipping' => ['is_active' => true, 'handling_min' => 1, 'handling_max' => 2],
            'returns' => ['is_active' => true, 'method' => 'ByMail', 'fees' => ''],
            'default_brand' => '',
        ],
        'robots' => ['rules' => [], 'blocked_bots' => []],
        'llms' => ['is_active' => true, 'intro' => '', 'notes' => ''],
        'audit' => ['weekly' => true, 'max_pages' => 1000, 'delay_ms' => 200],
        'indexing' => ['is_on' => true, 'per_day' => 200],
    ];

    public static function get(string $name): array
    {
        $defaults = self::DEFAULTS[$name] ?? throw new InvalidArgumentException("Unknown SEO setting: $name");
        $saved = FileCache::remember('content:seo-settings', 600, static fn (): array => array_map(
            static fn (string $json): array => json_decode($json, true, flags: JSON_THROW_ON_ERROR),
            Db::pairs('SELECT name, value FROM seo_settings'),
        ));
        return self::merge($defaults, $saved[$name] ?? []);
    }

    public static function save(string $name, array $value): void
    {
        Audit::compare([$name => self::get($name)], [$name => $value]);
        $json = json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        Db::exec('INSERT INTO seo_settings (name, value) VALUES (?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value)', [$name, $json]);
        FileCache::forget('content:seo-settings');
    }

    private static function merge(array $defaults, array $saved): array
    {
        foreach (array_intersect_key($saved, $defaults) as $key => $value) {
            $isGroup = is_array($defaults[$key]) && $defaults[$key] !== [] && !array_is_list($defaults[$key]);
            $defaults[$key] = $isGroup ? self::merge($defaults[$key], (array) $value) : $value;
        }
        return $defaults;
    }
}
