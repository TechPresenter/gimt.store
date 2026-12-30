<?php
declare(strict_types=1);

namespace Gimt\Core;

use RuntimeException;

/** AES-256-GCM for secrets kept in the database, and signatures for links. Both use APP_KEY. */
final class Crypto
{
    private const CIPHER = 'aes-256-gcm';

    public static function encrypt(string $plain, string $context): string
    {
        $nonce = random_bytes(12);
        $sealed = openssl_encrypt($plain, self::CIPHER, self::key('encrypt'), OPENSSL_RAW_DATA, $nonce, $tag, $context);
        return base64_encode($nonce . $tag . $sealed);
    }

    /** $context must be the one used to encrypt, so a value cannot be moved to another place. */
    public static function decrypt(string $sealed, string $context): string
    {
        $raw = (string) base64_decode($sealed, true);
        $plain = strlen($raw) < 28 ? false : openssl_decrypt(substr($raw, 28), self::CIPHER, self::key('encrypt'), OPENSSL_RAW_DATA, substr($raw, 0, 12), substr($raw, 12, 16), $context);
        if ($plain === false) {
            throw new RuntimeException('A stored secret cannot be read with the present APP_KEY.');
        }
        return $plain;
    }

    /** Short signature for a link; $purpose keeps signatures of different features apart. */
    public static function sign(string $text, string $purpose): string
    {
        return substr(hash_hmac('sha256', $text, self::key($purpose)), 0, 32);
    }

    public static function isSigned(string $text, string $purpose, string $signature): bool
    {
        return hash_equals(self::sign($text, $purpose), $signature);
    }

    /** 32 bytes for one purpose and, with a $salt, for one file. For what is too large for encrypt() and sign(). */
    public static function derive(string $purpose, string $salt = ''): string
    {
        return hash_hkdf('sha256', self::key($purpose), 32, $purpose, $salt);
    }

    /** Is there an APP_KEY? Without one nothing can be encrypted or signed. */
    public static function isReady(): bool
    {
        return preg_match('/^[0-9a-f]{64}$/', Config::str('app.key')) === 1;
    }

    private static function key(string $purpose): string
    {
        $key = Config::str('app.key');
        if (!self::isReady()) {
            throw new RuntimeException('APP_KEY is missing. Run "php bin/console.php key:generate" and put the line into backend/.env.');
        }
        return hash_hmac('sha256', $purpose, hex2bin($key), true);
    }
}
