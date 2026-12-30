<?php
declare(strict_types=1);

namespace Gimt\Seed;

use Gimt\Core\Config;

/** Reads the PHP data files in database/seeds. */
final class Data
{
    /** Data::load('content/terms') */
    public static function load(string $name): array
    {
        return (static fn (string $file): array => require $file)(Config::root("database/seeds/$name.php"));
    }

    /** Every product of the catalogue files, in file order. @return list<array> */
    public static function products(): array
    {
        $names = array_map(static fn (string $file): string => 'catalog/' . basename($file, '.php'), glob(Config::root('database/seeds/catalog/*.php')));
        return array_merge(...array_map(self::load(...), $names));
    }
}
