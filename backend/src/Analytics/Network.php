<?php
declare(strict_types=1);

namespace Gimt\Analytics;

/** Internet addresses and networks: "203.0.113.7", "203.0.113.0/24", "2001:db8::/32" */
final class Network
{
    public static function isValid(string $network): bool
    {
        [$address, $bits] = explode('/', $network, 2) + [1 => null];
        $bytes = filter_var($address, FILTER_VALIDATE_IP) === false ? '' : inet_pton($address);
        return $bytes !== '' && ($bits === null || (preg_match('/^\d{1,3}$/', $bits) === 1 && (int) $bits <= strlen($bytes) * 8));
    }

    /** @param list<string> $networks */
    public static function contains(array $networks, string $ip): bool
    {
        $bytes = self::bytes($ip);
        foreach ($bytes === null ? [] : $networks as $network) {
            [$address, $bits] = explode('/', $network, 2) + [1 => null];
            $other = self::isValid($network) ? self::bytes($address) : null;
            if ($other === null || strlen($other) !== strlen($bytes)) {
                continue;
            }
            $bits = $bits === null ? strlen($bytes) * 8 : (int) $bits;
            $whole = intdiv($bits, 8);
            $mask = 0xFF00 >> $bits % 8 & 0xFF;
            if (strncmp($bytes, $other, $whole) === 0 && ($mask === 0 || (ord($bytes[$whole]) & $mask) === (ord($other[$whole]) & $mask))) {
                return true;
            }
        }
        return false;
    }

    /** 4 or 16 bytes; an IPv4 address that is written as IPv6 counts as IPv4. */
    public static function bytes(string $ip): ?string
    {
        $bytes = filter_var($ip, FILTER_VALIDATE_IP) === false ? null : inet_pton($ip);
        return $bytes !== null && str_starts_with($bytes, str_repeat("\0", 10) . "\xff\xff") ? substr($bytes, 12) : $bytes;
    }
}
