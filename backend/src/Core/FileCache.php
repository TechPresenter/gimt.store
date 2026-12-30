<?php
declare(strict_types=1);

namespace Gimt\Core;

/**
 * Small file cache in storage/cache/{database}. Keys look like "group:rest"; flush('group') drops the group.
 * Values must be plain data (arrays, strings, numbers, null).
 */
final class FileCache
{
    public static function get(string $key): mixed
    {
        $raw = @file_get_contents(self::file($key));
        $entry = $raw === false ? null : @unserialize($raw, ['allowed_classes' => false]);
        return is_array($entry) && $entry['expires'] > time() ? $entry['value'] : null;
    }

    public static function set(string $key, mixed $value, int $ttl): void
    {
        $file = self::file($key);
        if (!is_dir(dirname($file))) {
            @mkdir(dirname($file), 0775, true);
        }
        // Write beside, then swap in: readers never see half a file.
        $temporary = $file . '.' . bin2hex(random_bytes(4));
        if (@file_put_contents($temporary, serialize(['expires' => time() + $ttl, 'value' => $value])) !== false && !@rename($temporary, $file)) {
            @unlink($temporary);
        }
    }

    /** Returns the cached value or computes, stores and returns it. A null result is not cached. */
    public static function remember(string $key, int $ttl, callable $compute): mixed
    {
        $value = self::get($key);
        if ($value !== null) {
            return $value;
        }
        // The data may change while it is read here: what was read before the cache was dropped must not get into it again.
        $mark = self::mark($key);
        $value = $compute();
        if ($value !== null) {
            self::set($key, $value, $ttl);
            if (self::mark($key) !== $mark) {
                @unlink(self::file($key));
            }
        }
        return $value;
    }

    public static function forget(string $key): void
    {
        self::renew(self::group($key));
        @unlink(self::file($key));
    }

    /** Drops one group, or everything for this database when no group is given. */
    public static function flush(string $group = '*'): void
    {
        self::renew($group === '*' ? 'all' : $group);
        foreach (glob(self::directory() . "/$group/*") ?: [] as $file) {
            @unlink($file);
        }
    }

    /** Another text after every flush() and forget() that touches the key. */
    private static function mark(string $key): string
    {
        return @file_get_contents(self::directory() . '/' . self::group($key) . '.mark') . '-' . @file_get_contents(self::directory() . '/all.mark');
    }

    private static function renew(string $name): void
    {
        if (is_dir(self::directory()) || @mkdir(self::directory(), 0775, true)) {
            @file_put_contents(self::directory() . "/$name.mark", bin2hex(random_bytes(6)));
        }
    }

    private static function group(string $key): string
    {
        return explode(':', $key, 2)[0];
    }

    private static function file(string $key): string
    {
        return self::directory() . '/' . self::group($key) . '/' . sha1($key);
    }

    /** Per database, so test databases never serve each other's data. */
    private static function directory(): string
    {
        return Config::storage('cache/' . Config::str('db.name'));
    }
}
