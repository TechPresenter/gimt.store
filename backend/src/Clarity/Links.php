<?php
declare(strict_types=1);

namespace Gimt\Clarity;

use Gimt\Core\Config;
use Gimt\Support\Settings;

/**
 * Addresses inside Clarity. It cannot be shown in another website and gives out no recordings or heatmap pictures, so the
 * panel links to them. Microsoft documents only a part of these addresses, see docs/INTEGRATIONS.md.
 */
final class Links
{
    private const BASE = 'https://clarity.microsoft.com/projects/view/';
    private const PERIOD = ['date' => 'Last 3 days'];
    /** Filters of the recordings. There are none for errors. */
    private const FILTERS = ['rage' => 'rageClickCount', 'dead' => 'deadClickCount', 'quick_back' => 'QuickbackClickPresent', 'excessive_scroll' => 'ExcessiveScrollPresent'];

    /** ClarityLinks; null without a project ID */
    public static function all(): ?array
    {
        return Settings::get('analytics.clarity_id') === '' ? null : [
            'dashboard' => self::to('dashboard', self::PERIOD),
            'recordings' => self::to('impressions', self::PERIOD),
            'heatmaps' => self::to('heatmaps', self::PERIOD),
            'trouble' => array_map(static fn (string $filter): string => self::to('impressions', self::PERIOD + [$filter => 1]), self::FILTERS),
        ];
    }

    /** Recordings with this kind of trouble, or the dashboard when Clarity has no filter for it. */
    public static function trouble(string $kind): ?string
    {
        return isset(self::FILTERS[$kind]) ? self::to('impressions', self::PERIOD + [self::FILTERS[$kind] => 1]) : self::to('dashboard', self::PERIOD);
    }

    /** Heatmap of one page; none for the pages of single orders, which the shop keeps together. */
    public static function heatmap(string $path): ?string
    {
        return str_contains($path, '*') ? null : self::to('heatmaps', ['date_h' => self::PERIOD['date'], 'url_h' => Config::url($path)]);
    }

    private static function to(string $page, array $query): ?string
    {
        $project = Settings::get('analytics.clarity_id');
        return $project === '' ? null : self::BASE . rawurlencode($project) . "/$page?" . http_build_query($query, encoding_type: PHP_QUERY_RFC3986);
    }
}
