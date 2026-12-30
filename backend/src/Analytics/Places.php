<?php
declare(strict_types=1);

namespace Gimt\Analytics;

use DateTimeZone;
use Exception;

/** Where a visitor is. The address is looked up in memory and forgotten. */
final class Places
{
    private const UNKNOWN = ['country' => '', 'region' => '', 'city' => ''];

    /** From the location file; without one, or when it does not know the address, the country of the time zone. @return array{country: string, region: string, city: string} */
    public static function of(string $ip, string $timezone): array
    {
        return LocationFile::find($ip) ?? ['country' => self::countryOf($timezone)] + self::UNKNOWN;
    }

    /** "Patna, Bihar", "India", "Unknown place" */
    public static function label(string $country, string $region, string $city): string
    {
        $parts = array_filter([$city, $region], 'strlen');
        return $parts === [] ? ($country === '' ? 'Unknown place' : Lists::country($country)) : implode(', ', array_unique($parts));
    }

    private static function countryOf(string $timezone): string
    {
        $old = Lists::get('old_timezones')[$timezone] ?? null;
        if ($old !== null || $timezone === '') {
            return $old ?? '';
        }
        try {
            $code = (new DateTimeZone($timezone))->getLocation()['country_code'] ?? '';
        } catch (Exception) {
            return '';
        }
        return preg_match('/^[A-Z]{2}$/', $code) === 1 ? $code : ''; // "??" for zones without a country, such as UTC
    }
}
