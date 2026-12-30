<?php
declare(strict_types=1);

namespace Gimt\Security;

/** Codes of authenticator apps: RFC 6238 with SHA-1, 6 digits and 30 seconds, which every app knows. */
final class Totp
{
    private const PERIOD = 30;
    private const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

    /** 160 random bits as 32 letters. */
    public static function newSecret(): string
    {
        return self::encode(random_bytes(20));
    }

    /** What the QR code says. */
    public static function uri(string $secret, string $shop, string $email): string
    {
        $shop = str_replace(':', ' ', $shop); // a colon separates shop and account
        return 'otpauth://totp/' . rawurlencode($shop) . ':' . rawurlencode($email)
            . '?' . http_build_query(['secret' => $secret, 'issuer' => $shop, 'algorithm' => 'SHA1', 'digits' => 6, 'period' => self::PERIOD], '', '&', PHP_QUERY_RFC3986);
    }

    public static function step(int $time): int
    {
        return intdiv($time, self::PERIOD);
    }

    public static function code(string $secret, int $step): string
    {
        $hash = hash_hmac('sha1', pack('J', $step), self::decode($secret), true);
        $number = unpack('N', substr($hash, ord($hash[19]) & 15, 4))[1] & 0x7fffffff;
        return str_pad((string) ($number % 1_000_000), 6, '0', STR_PAD_LEFT);
    }

    /**
     * The 30-second step a code belongs to; one before and one after the present count too, because clocks differ.
     * Null when it is wrong, or not newer than $last, the step of the code that was used last.
     */
    public static function match(string $secret, string $code, ?int $last): ?int
    {
        $now = self::step(time());
        $found = null;
        foreach ([$now - 1, $now, $now + 1] as $step) {
            if (hash_equals(self::code($secret, $step), $code) && $step > ($last ?? 0)) {
                $found = $step;
            }
        }
        return $found;
    }

    /** Base32 without padding. Also makes the recovery codes. */
    public static function encode(string $bytes): string
    {
        $bits = implode('', array_map(static fn (string $byte): string => sprintf('%08b', ord($byte)), str_split($bytes)));
        return implode('', array_map(static fn (string $five): string => self::LETTERS[bindec(str_pad($five, 5, '0'))], str_split($bits, 5)));
    }

    private static function decode(string $text): string
    {
        $bits = implode('', array_map(static fn (string $letter): string => sprintf('%05b', strpos(self::LETTERS, $letter)), str_split($text)));
        return implode('', array_map(static fn (string $eight): string => chr(bindec($eight)), str_split(substr($bits, 0, intdiv(strlen($bits), 8) * 8), 8)));
    }
}
