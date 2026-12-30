<?php
declare(strict_types=1);

namespace Gimt\Admin\Security;

use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Audit;
use Gimt\Support\Permissions;
use Gimt\Support\Slug;

/** /admin/roles: what each role may see and change. Nobody hands out more than they have, or touches their own role. */
final class RoleController
{
    private const LEVELS = ['view' => 1, 'edit' => 2];
    private const RULES = ['label' => 'required|string|min:2|max:40', 'permissions' => 'required|array|max:60'];

    /** StaffRole[] */
    public function index(Request $request): Response
    {
        $people = Db::pairs("SELECT role, COUNT(*) FROM users WHERE role <> 'customer' GROUP BY role");
        $original = Permissions::original();
        $roles = Permissions::roles();
        return Response::json(array_map(static fn (string $key, array $role): array => [
            'key' => $key,
            'label' => $role['label'],
            'permissions' => (object) $role['permissions'],
            'people' => $people[$key] ?? 0,
            'is_fixed' => $key === Permissions::OWNER,
            'is_own' => !isset($original[$key]),
            'is_changed' => isset($original[$key]) && self::changes($original[$key]['permissions'], $role['permissions']) !== [],
        ], array_keys($roles), array_values($roles)));
    }

    public function store(Request $request): Response
    {
        $input = $request->validate(self::RULES);
        $rights = self::rights($request, $input['permissions'], []);
        $this->write(static function () use ($request, $input, $rights): void {
            self::checkLabel($input['label'], null);
            // The prefix keeps own roles apart from "customer" and from roles that a later version of the shop brings.
            $key = 'own_' . substr(strtr(Slug::make($input['label']), '-', '_'), 0, 10) . '_' . bin2hex(random_bytes(2));
            Db::insert('staff_roles', ['name' => $key, 'label' => $input['label'], 'permissions' => $rights, 'is_own' => true]);
            self::note([], $rights);
            Audit::log($request, 'role.create', 'role', $key, "Added the role {$input['label']}");
        });
        return $this->index($request);
    }

    public function update(Request $request, string $key): Response
    {
        $role = self::changeable($request, $key);
        $input = $request->fill(['label' => $role['label']])->validate(self::RULES);
        $rights = self::rights($request, $input['permissions'], $role['permissions']);
        $this->write(static function () use ($request, $key, $role, $input, $rights): void {
            self::checkLabel($input['label'], $key);
            Db::exec(
                'INSERT INTO staff_roles (name, label, permissions, is_own) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE label = VALUES(label), permissions = VALUES(permissions)',
                [$key, $input['label'], $rights, !isset(Permissions::original()[$key])],
            );
            Audit::note('label', $role['label'], $input['label']);
            self::note($role['permissions'], $rights);
            Audit::log($request, 'role.update', 'role', $key, "Changed the role {$input['label']}");
        });
        return $this->index($request);
    }

    /** An own role that nobody has. */
    public function destroy(Request $request, string $key): Response
    {
        $role = self::changeable($request, $key);
        if (isset(Permissions::original()[$key])) {
            throw ApiException::conflict("“{$role['label']}” belongs to the shop and cannot be deleted. You can take its rights away.");
        }
        $this->write(static function () use ($request, $key, $role): void {
            $people = Db::value('SELECT COUNT(*) FROM users WHERE role = ?', [$key]);
            if ($people > 0) {
                throw ApiException::conflict($people === 1 ? "One person has the role “{$role['label']}”. Give that person another role first." : "$people people have the role “{$role['label']}”. Give them another role first.");
            }
            Db::delete('staff_roles', ['name' => $key, 'is_own' => 1]);
            self::note($role['permissions'], []);
            Audit::log($request, 'role.delete', 'role', $key, "Deleted the role {$role['label']}");
        });
        return $this->index($request);
    }

    /** Back to the rights and the name the role was delivered with. */
    public function reset(Request $request, string $key): Response
    {
        $role = self::changeable($request, $key);
        $original = Permissions::original()[$key] ?? throw ApiException::conflict('This role was made in this shop, so there are no original rights.');
        self::checkRights($request, $original['permissions'], $role['permissions']);
        $this->write(static function () use ($request, $key, $role, $original): void {
            Db::delete('staff_roles', ['name' => $key]);
            Audit::note('label', $role['label'], $original['label']);
            self::note($role['permissions'], $original['permissions']);
            Audit::log($request, 'role.reset', 'role', $key, "Gave the role {$original['label']} its original rights");
        });
        return $this->index($request);
    }

    // ── Internals ───────────────────────────────────────────

    private function write(callable $change): void
    {
        Db::tx($change);
        Permissions::flush();
    }

    /** The role, unless it is fixed or the one of the person who asks. */
    private static function changeable(Request $request, string $key): array
    {
        $role = Permissions::roles()[$key] ?? throw ApiException::notFound('This role no longer exists.');
        if ($key === Permissions::OWNER) {
            throw ApiException::conflict('A Super Admin always has every right, so that somebody can put the others right.');
        }
        if ($key === $request->admin['role']) {
            throw ApiException::forbidden('This is your own role. Ask a Super Admin to change it.');
        }
        return $role;
    }

    /** @return array<string, 'view'|'edit'> clean rights in the order of the panel */
    private static function rights(Request $request, array $sent, array $before): array
    {
        $rights = [];
        foreach (Permissions::resources() as $resource) {
            $level = $sent[$resource] ?? null;
            if ($level !== null && !isset(self::LEVELS[is_string($level) ? $level : ''])) {
                throw ApiException::validation(['permissions' => 'Choose “view”, “edit” or nothing for each area.']);
            }
            $rights += $level === null ? [] : [$resource => $level];
        }
        if (array_diff(array_keys($sent), Permissions::resources()) !== []) {
            throw ApiException::validation(['permissions' => 'One of these areas does not exist. Please reload the page.']);
        }
        if ($rights === []) {
            throw ApiException::validation(['permissions' => 'Choose at least one area.']);
        }
        self::checkRights($request, $rights, $before);
        return $rights;
    }

    /**
     * What a role had already may stay; every change has to be about a right of the person who makes it. Also taking away:
     * otherwise they could make a colleague small enough to change that account, and keep it until the role is put right.
     */
    private static function checkRights(Request $request, array $rights, array $before): void
    {
        foreach (self::changes($before, $rights) as $resource) {
            [$old, $new] = [$before[$resource] ?? '', $rights[$resource] ?? ''];
            $higher = (self::LEVELS[$old] ?? 0) > (self::LEVELS[$new] ?? 0) ? $old : $new;
            if (!Permissions::can($request->admin['role'], $resource, $higher)) {
                throw ApiException::validation(['permissions' => 'You cannot give or take away rights that you do not have yourself: ' . strtr($resource, '_', ' ') . '.']);
            }
        }
    }

    private static function checkLabel(string $label, ?string $key): void
    {
        foreach (Permissions::roles() as $other => $role) {
            if ($other !== $key && mb_strtolower($role['label']) === mb_strtolower($label)) {
                throw ApiException::validation(['label' => 'There is a role with this name already.']);
            }
        }
    }

    private static function note(array $before, array $after): void
    {
        foreach (self::changes($before, $after) as $resource) {
            Audit::note($resource, $before[$resource] ?? null, $after[$resource] ?? null);
        }
    }

    /** @return list<string> areas with another right than before */
    private static function changes(array $before, array $after): array
    {
        return array_values(array_filter(Permissions::resources(), static fn (string $resource): bool => ($before[$resource] ?? null) !== ($after[$resource] ?? null)));
    }
}
