<?php
declare(strict_types=1);

namespace Gimt\Analytics;

use Gimt\Core\Config;

/** config/traffic.php */
final class Lists
{
    public static function get(string $name): array|string
    {
        static $lists = null;
        return ($lists ??= require Config::root('config/traffic.php'))[$name];
    }

    /** "IN" => "India"; a code nobody knows stays as it is. */
    public static function country(string $code): string
    {
        return self::get('countries')[$code] ?? $code;
    }

    /** "hi-IN" => "Hindi (India)" */
    public static function language(string $code): string
    {
        $parts = explode('-', $code);
        $name = self::get('languages')[$parts[0]] ?? $parts[0];
        $country = end($parts);
        return isset(self::get('countries')[$country]) ? "$name (" . self::country($country) . ')' : $name;
    }
}
