<?php
declare(strict_types=1);

namespace Gimt\Support;

use Gimt\Core\Config;

/**
 * Mobile numbers of every country. An Indian number is stored as its 10 digits, any other as "+447911123456".
 * The same rules as frontend/src/lib/phone.ts; tools/checks/phone.mjs compares the two.
 */
final class Phone
{
    private const HOME_CODE = '91';

    /** @var array<string, array{0: string, 1: string, 2: list<int>, 3?: string}>|null country => code, digit in front inside the country, digits of a mobile number */
    private static ?array $countries = null;

    /** How the number is stored, or null when it is no mobile number. A number without a code is an Indian one. */
    public static function parse(string $text): ?string
    {
        if (!preg_match('/^(\+|00)?(\d+)$/D', self::digits($text), $m)) {
            return null;
        }
        $row = $m[1] === '' ? null : self::rowFor($m[2]);
        if ($m[1] !== '' && $row === null) {
            return null;
        }
        [$code, $trunk, $lengths] = $row ?? [self::HOME_CODE, '', []];
        $digits = $row === null ? $m[2] : substr($m[2], strlen($code));
        if ($code === self::HOME_CODE) {
            $digits = preg_replace('/^(?:91|0)(?=\d{10}$)/D', '', $digits);
            return preg_match('/^[6-9]\d{9}$/D', $digits) ? $digits : null;
        }
        $fits = static fn (int $length): bool => in_array($length, $lengths, true);
        $isZero = str_starts_with($trunk, '0');
        if ($trunk !== '' && str_starts_with($digits, $trunk) && $fits(strlen($digits) - strlen($trunk)) && ($isZero || !$fits(strlen($digits)))) {
            $digits = substr($digits, strlen($trunk));
        }
        return $fits(strlen($digits)) && !($isZero && str_starts_with($digits, '0')) ? "+$code$digits" : null;
    }

    /** "+919876543210", the form WhatsApp needs; null when it is no mobile number. */
    public static function e164(string $text): ?string
    {
        $phone = self::parse($text);
        return $phone === null || str_starts_with($phone, '+') ? $phone : '+' . self::HOME_CODE . $phone;
    }

    /** The number of the shop itself for WhatsApp, which may also be an Indian landline: "+911204567890". */
    public static function ownNumber(string $text): ?string
    {
        return self::e164($text) ?? (preg_match('/^(?:(?:\+|00)?91)?0?([1-9]\d{9})$/D', self::digits($text), $m) ? '+' . self::HOME_CODE . $m[1] : null);
    }

    /** The same mobile number, however each was written. A foreign one may also be given without its country code or without the "+". */
    public static function isSame(string $stored, string $given): bool
    {
        $phone = self::parse($stored);
        if ($phone === null) {
            return false;
        }
        if (hash_equals($phone, self::parse($given) ?? '')) {
            return true;
        }
        if ($phone[0] !== '+') {
            return false;
        }
        $digits = self::digits($given);
        $full = substr($phone, 1);
        $national = substr($full, strlen(self::rowFor($full)[0]));
        // In some countries the 0 in front belongs to the number, in others it is only dialled.
        return in_array($digits, [$full, $national], true) || ltrim($digits, '0') === $national;
    }

    /** What is wrong with a number that parse() refuses. */
    public static function problem(string $text): string
    {
        $row = preg_match('/^(?:\+|00)(\d+)/', self::digits($text), $m) ? self::rowFor($m[1]) : null;
        if ($row === null || $row[0] === self::HOME_CODE) {
            return 'Enter a 10-digit mobile number, or choose another country.';
        }
        return 'Enter a mobile number with ' . (count($row[2]) > 2 ? $row[2][0] . ' to ' . end($row[2]) : implode(' or ', $row[2])) . ' digits.';
    }

    /** @return array<string, array{0: string, 1: string, 2: list<int>, 3?: string}> */
    public static function countries(): array
    {
        return self::$countries ??= json_decode((string) file_get_contents(Config::root('config/phone-countries.json')), true, flags: JSON_THROW_ON_ERROR);
    }

    /** The digits with a "+" in front if there was one. Everything else goes: spaces, brackets, "tel:", the name that was copied along. */
    private static function digits(string $text): string
    {
        return (preg_match('/^[^\d+]*\+/', $text) ? '+' : '') . preg_replace('/\D+/', '', $text);
    }

    /** The country whose code the digits start with; no code is the beginning of another. */
    private static function rowFor(string $digits): ?array
    {
        $largest = null;
        foreach (self::countries() as $row) {
            if (!str_starts_with($digits, $row[0])) {
                continue;
            }
            if (!isset($row[3])) {
                $largest = $row;
            } elseif (preg_match("/^(?:$row[3])/", substr($digits, strlen($row[0])))) {
                return $row;
            }
        }
        return $largest;
    }
}
