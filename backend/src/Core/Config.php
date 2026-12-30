<?php
declare(strict_types=1);

namespace Gimt\Core;

use InvalidArgumentException;

/** Typed access to config/config.php. Process environment variables win over backend/.env. */
final class Config
{
    /** @var array<string, string|list<string>> */
    private static array $values = [];

    public static function load(string $root): void
    {
        $file = self::parseEnv("$root/.env");
        $define = require "$root/config/config.php";
        self::$values = $define(static function (string $key, string $default = '') use ($file): string {
            $process = getenv($key);
            return $process !== false ? $process : ($file[$key] ?? $default);
        });
    }

    public static function str(string $key): string
    {
        return (string) self::raw($key);
    }

    public static function int(string $key): int
    {
        return (int) self::raw($key);
    }

    /** @return list<string> */
    public static function list(string $key): array
    {
        return (array) self::raw($key);
    }

    public static function isLocal(): bool
    {
        return self::str('app.env') === 'local';
    }

    public static function isHttps(): bool
    {
        return str_starts_with(self::str('app.url'), 'https://');
    }

    /** Absolute storefront URL for a path: url('/verify-email'). */
    public static function url(string $path = ''): string
    {
        return self::str('app.url') . $path;
    }

    /** Address for the messages of a payment or WhatsApp service: webhook('cashfree'). */
    public static function webhook(string $service): string
    {
        return (self::str('app.webhook_url') ?: self::str('app.url')) . "/api/v1/webhooks/$service";
    }

    /** Absolute path under backend/. */
    public static function root(string $path = ''): string
    {
        return dirname(__DIR__, 2) . ($path === '' ? '' : "/$path");
    }

    /** Absolute path under the private storage directory. */
    public static function storage(string $path = ''): string
    {
        return self::str('paths.storage') . ($path === '' ? '' : "/$path");
    }

    /** Absolute path under the public media directory. */
    public static function media(string $path = ''): string
    {
        return self::str('paths.media') . ($path === '' ? '' : "/$path");
    }

    /** Replaces values for the rest of the process (tests). */
    public static function override(array $values): void
    {
        self::$values = $values + self::$values;
    }

    private static function raw(string $key): string|array
    {
        return self::$values[$key] ?? throw new InvalidArgumentException("Unknown config key: $key");
    }

    /** @return array<string, string> */
    private static function parseEnv(string $file): array
    {
        $values = [];
        foreach (is_file($file) ? file($file, FILE_IGNORE_NEW_LINES) : [] as $line) {
            if (!preg_match('/^\s*(?:export\s+)?([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$/', $line, $m)) {
                continue;
            }
            [, $key, $value] = $m;
            $values[$key] = preg_match('/^(["\'])(.*)\1$/', $value, $q) ? $q[2] : preg_replace('/\s+#.*$/', '', $value);
        }
        return $values;
    }
}
