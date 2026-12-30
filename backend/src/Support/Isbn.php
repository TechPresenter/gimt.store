<?php
declare(strict_types=1);

namespace Gimt\Support;

use Gimt\Core\Config;

final class Isbn
{
    /** Strips spaces and hyphens and checks the check digit: "978-0-306-40615-7" => "9780306406157"; null when invalid. */
    public static function normalise(string $input): ?string
    {
        $isbn = strtoupper(preg_replace('/[\s\-‐-―]+|^ISBN(?:-1[03])?:?/iu', '', trim($input)) ?? '');
        $valid = match (strlen($isbn)) {
            10 => preg_match('/^\d{9}[\dX]$/', $isbn) && self::check10($isbn) === $isbn[9],
            13 => preg_match('/^97[89]\d{10}$/', $isbn) && self::check13($isbn) === $isbn[12],
            default => false,
        };
        return $valid ? $isbn : null;
    }

    public static function isValid(string $input): bool
    {
        return self::normalise($input) !== null;
    }

    /** The 13-digit form of a valid ISBN, else null. */
    public static function to13(string $input): ?string
    {
        $isbn = self::normalise($input);
        if ($isbn === null || strlen($isbn) === 13) {
            return $isbn;
        }
        $base = '978' . substr($isbn, 0, 9);
        return $base . self::check13($base);
    }

    /** The 10-digit form, else null (979… numbers have none). */
    public static function to10(string $input): ?string
    {
        $isbn = self::normalise($input);
        if ($isbn === null || strlen($isbn) === 10) {
            return $isbn;
        }
        $base = substr($isbn, 3, 9);
        return str_starts_with($isbn, '978') ? $base . self::check10($base) : null;
    }

    /** The number as the shop shows it: null for the invented ones of the sample books. */
    public static function shown(?string $isbn): ?string
    {
        static $samples = null;
        $samples ??= array_flip(require Config::root('config/sample_isbns.php'));
        return $isbn === null || isset($samples[self::to13($isbn) ?? '']) ? null : $isbn;
    }

    private static function check10(string $digits): string
    {
        $sum = 0;
        for ($i = 0; $i < 9; $i++) {
            $sum += (10 - $i) * (int) $digits[$i];
        }
        $check = (11 - $sum % 11) % 11;
        return $check === 10 ? 'X' : (string) $check;
    }

    private static function check13(string $digits): string
    {
        $sum = 0;
        for ($i = 0; $i < 12; $i++) {
            $sum += (int) $digits[$i] * ($i % 2 ? 3 : 1);
        }
        return (string) ((10 - $sum % 10) % 10);
    }
}
