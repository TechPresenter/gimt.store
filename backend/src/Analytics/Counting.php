<?php
declare(strict_types=1);

namespace Gimt\Analytics;

use Gimt\Core\Db;
use Gimt\Seo\Site;
use Gimt\Support\Format;
use Gimt\Support\Settings;

/** What is counted: the setting "counting" and the state of the statistics. */
final class Counting
{
    public static function isOn(): bool
    {
        return Settings::get('counting.is_on');
    }

    public static function recognises(): bool
    {
        return Settings::get('counting.recognise_returning');
    }

    /** VisitCounting in analytics.ts, a part of /site; null = nothing is counted. Asks no table of the statistics. */
    public static function site(array $counting): ?array
    {
        return !$counting['is_on'] ? null : ['recognise_returning' => $counting['recognise_returning'], 'skips_staff' => $counting['skip_staff'] && Site::isPublic()];
    }

    public static function skips(string $ip): bool
    {
        return Network::contains(Settings::get('counting.skip_addresses'), $ip);
    }

    /** AnalyticsState in analytics.ts, in the meta of every report */
    public static function state(): array
    {
        $location = LocationFile::describe();
        $archived = Archive::until();
        return [
            'is_on' => self::isOn(),
            'since' => Format::iso(self::since()),
            'details_since' => $archived === null ? null : date('Y-m-d', strtotime("$archived +1 day")),
            'is_public' => Site::isPublic(),
            'skips_staff' => Settings::get('counting.skip_staff') && Site::isPublic(),
            'has_location_file' => $location !== null,
            'credit' => $location['credit'] ?? null,
        ];
    }

    /** The first visit ever counted; after some months only its day is known. */
    public static function since(): ?string
    {
        return Db::value('SELECT MIN(day) FROM visit_days WHERE sessions > 0')
            ?? Db::value('SELECT MIN(started_at) FROM visit_sessions WHERE day = (SELECT MIN(day) FROM visit_sessions)');
    }
}
