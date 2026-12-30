<?php
declare(strict_types=1);

namespace Gimt\Email;

use Gimt\Core\Config;

/** config/email.php */
final class Schema
{
    /** A block without own setting starts with these fields. */
    public const NESTED_IN = 'columns';

    public static function get(string $part): array
    {
        static $schema = null;
        return ($schema ??= require Config::root('config/email.php'))[$part];
    }

    /** @return list<string> groups of variables a flow with this trigger has */
    public static function triggerGroups(string $trigger): array
    {
        return self::get('triggers')[$trigger]['groups'];
    }

    /** @return list<string> */
    public static function templateGroups(string $key): array
    {
        return self::get('templates')[$key][3];
    }

    /**
     * The variables of the given groups; "store" always belongs to them.
     *
     * @param list<string> $groups
     * @return array<string, array{0: string, 1: string, 2?: bool}> name => label, example, is a link
     */
    public static function variables(array $groups): array
    {
        return array_merge(...array_values(array_intersect_key(self::get('variables'), array_flip(['store', ...$groups]))));
    }

    /**
     * The blocks a mail with these groups may use.
     *
     * @param list<string> $groups
     * @return array<string, array>
     */
    public static function blocks(array $groups): array
    {
        return array_filter(self::get('blocks'), static fn (array $block): bool => array_diff($block['needs'] ?? [], $groups) === []);
    }
}
