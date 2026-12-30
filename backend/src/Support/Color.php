<?php
declare(strict_types=1);

namespace Gimt\Support;

/** Colours as "#rrggbb"; the counterpart of frontend/src/lib/design/color.ts. */
final class Color
{
    /** Contrast as in WCAG 2: 1 to 21, and 4.5 is the least for running text. */
    public static function contrast(string $a, string $b): float
    {
        [$x, $y] = [self::luminance($a), self::luminance($b)];
        return (max($x, $y) + 0.05) / (min($x, $y) + 0.05);
    }

    private static function luminance(string $hex): float
    {
        [$r, $g, $b] = array_map(static function (string $part): float {
            $value = hexdec($part) / 255;
            return $value <= 0.03928 ? $value / 12.92 : (($value + 0.055) / 1.055) ** 2.4;
        }, str_split(substr($hex, 1, 6), 2));
        return 0.2126 * $r + 0.7152 * $g + 0.0722 * $b;
    }
}
