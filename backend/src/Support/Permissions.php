<?php
declare(strict_types=1);

namespace Gimt\Support;

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Security\Security;

/** Staff roles: config/permissions.php, and over it what the shop has changed or added (table staff_roles). */
final class Permissions
{
    /** Always has every right, so that somebody can put the other roles right. */
    public const OWNER = 'super_admin';
    /** users.role of everybody who is not staff: never the name of a role. */
    private const NOT_STAFF = 'customer';

    /** @var array<string, array{label: string, permissions: array<string, string>}>|null */
    private static ?array $roles = null;

    /** All roles in force. @return array<string, array{label: string, permissions: array<string, string>}> */
    public static function roles(): array
    {
        return self::$roles ??= self::merge(self::original(), self::stored());
    }

    /** The roles as they were delivered. @return array<string, array{label: string, permissions: array<string, string>}> */
    public static function original(): array
    {
        static $roles = null;
        return $roles ??= require Config::root('config/permissions.php');
    }

    /** Every area of the panel. @return list<string> */
    public static function resources(): array
    {
        return array_keys(self::original()[self::OWNER]['permissions']);
    }

    public static function isStaff(string $role): bool
    {
        return isset(self::roles()[$role]);
    }

    public static function label(string $role): string
    {
        return self::roles()[$role]['label'] ?? 'Customer';
    }

    /** @return array<string, 'view'|'edit'> */
    public static function for(string $role): array
    {
        return self::roles()[$role]['permissions'] ?? [];
    }

    /** @param 'view'|'edit' $level */
    public static function can(string $role, string $resource, string $level): bool
    {
        $granted = self::for($role)[$resource] ?? null;
        return $granted === 'edit' || ($granted === 'view' && $level === 'view');
    }

    /** Does $role have at least all rights of $other? Only then may somebody with $role hand $other to a colleague. */
    public static function covers(string $role, string $other): bool
    {
        foreach (self::for($other) as $resource => $level) {
            if (!self::can($role, $resource, $level)) {
                return false;
            }
        }
        return $other !== self::OWNER || $role === self::OWNER;
    }

    /** After every change of staff_roles. */
    public static function flush(): void
    {
        self::$roles = null;
        FileCache::forget('security:roles');
    }

    /** @return list<array{name: string, label: string, permissions: string, is_own: int}> */
    private static function stored(): array
    {
        // A short time: a reader that is overtaken by a change may put the old rights into the cache once more.
        return !Security::ready() ? [] : FileCache::remember('security:roles', 60, static fn (): array => Db::all('SELECT name, label, permissions, is_own FROM staff_roles ORDER BY label, name'));
    }

    private static function merge(array $roles, array $stored): array
    {
        $resources = array_flip(self::resources());
        foreach ($stored as $row) {
            if ($row['name'] === self::OWNER || $row['name'] === self::NOT_STAFF || (!$row['is_own'] && !isset($roles[$row['name']]))) {
                continue;
            }
            $rights = array_filter(array_intersect_key(Format::json($row['permissions']), $resources), static fn (mixed $level): bool => $level === 'view' || $level === 'edit');
            $roles[$row['name']] = ['label' => $row['label'], 'permissions' => $rights];
        }
        return $roles;
    }
}
