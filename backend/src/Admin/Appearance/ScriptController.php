<?php
declare(strict_types=1);

namespace Gimt\Admin\Appearance;

use Closure;
use Gimt\Admin\Common\ContentChange;
use Gimt\Admin\Common\Write;
use Gimt\Admin\Integrations\SuperAdmin;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\CustomScripts;
use Gimt\Support\Format;

/** /admin/scripts, Super Admin only: a script can read whatever visitors type. Every state is kept as a version. */
final class ScriptController
{
    private const SELECT = 'SELECT s.*, u.name AS updated_by FROM custom_scripts s LEFT JOIN users u ON u.id = s.user_id';
    private const FIELDS = ['name' => 1, 'is_active' => 1, 'kind' => 1, 'code' => 1, 'place' => 1, 'consent' => 1, 'show_on' => 1, 'hide_on' => 1, 'hosts' => 1];

    /** Middleware of these routes. */
    public static function guard(): Closure
    {
        return static function (Request $request, callable $next): Response {
            SuperAdmin::required($request, 'Only a Super Admin can see and change scripts.');
            return $next($request);
        };
    }

    /** CustomScript[] */
    public function index(): Response
    {
        return Response::json(array_map(self::shape(...), Db::all(self::SELECT . ' ORDER BY s.name, s.id')));
    }

    public function store(Request $request): Response
    {
        $row = self::input($request);
        if (Db::value('SELECT COUNT(*) FROM custom_scripts') >= CustomScripts::MAX) {
            throw ApiException::conflict('There are ' . CustomScripts::MAX . ' scripts already. Delete one you no longer need first; every script makes the shop slower.');
        }
        $id = Write::run($request, 'script.create', null, "Added the script {$row['name']}" . self::state($row), static function () use ($request, $row): int {
            $id = Db::insert('custom_scripts', $row + ['user_id' => $request->admin['id']]);
            self::keep($request, $id, $row);
            return $id;
        });
        ContentChange::published();
        return Response::json(self::one($id), status: 201);
    }

    public function update(Request $request, int $id): Response
    {
        return $this->change($request, Write::find('custom_scripts', $id, 'script'), self::input($request), 'Changed');
    }

    public function destroy(Request $request, int $id): Response
    {
        $script = Write::find('custom_scripts', $id, 'script');
        Write::run($request, 'script.delete', $id, "Deleted the script {$script['name']}", static fn (): int => Db::delete('custom_scripts', ['id' => $id]));
        ContentChange::published();
        return Response::json(['ok' => true]);
    }

    /** {id, saved_at, saved_by, script}[], newest first */
    public function versions(Request $request, int $id): Response
    {
        Write::find('custom_scripts', $id, 'script');
        return Response::json(array_map(static fn (array $row): array => [
            'id' => $row['id'],
            'saved_at' => Format::iso($row['created_at']),
            'saved_by' => $row['name'],
            'script' => self::fields(Format::json($row['script'])),
        ], Db::all('SELECT v.id, v.script, v.created_at, u.name FROM custom_script_versions v LEFT JOIN users u ON u.id = v.user_id WHERE v.script_id = ? ORDER BY v.id DESC LIMIT 50', [$id])));
    }

    /** An earlier state comes back switched off, so that somebody looks at it before it runs. */
    public function restore(Request $request, int $id, int $versionId): Response
    {
        $script = Write::find('custom_scripts', $id, 'script');
        $version = Db::value('SELECT script FROM custom_script_versions WHERE id = ? AND script_id = ?', [$versionId, $id]) ?? throw ApiException::notFound('This version does not exist.');
        return $this->change($request, $script, ['is_active' => false] + Format::json($version), 'Took back an earlier version of');
    }

    private function change(Request $request, array $script, array $row, string $what): Response
    {
        if ($row != array_intersect_key(CustomScripts::read($script), self::FIELDS)) {
            Write::run($request, 'script.update', $script['id'], "$what the script {$row['name']}" . self::state($row), static function () use ($request, $script, $row): void {
                Db::update('custom_scripts', $row + ['user_id' => $request->admin['id']], ['id' => $script['id']]);
                self::keep($request, $script['id'], $row);
            });
            ContentChange::published();
        }
        return Response::json(self::one($script['id']));
    }

    private static function keep(Request $request, int $id, array $row): void
    {
        Db::insert('custom_script_versions', ['script_id' => $id, 'script' => $row, 'user_id' => $request->admin['id']]);
    }

    /** @return array the columns of FIELDS */
    private static function input(Request $request): array
    {
        $input = $request->validate([
            'name' => 'required|string|max:80',
            'active' => 'bool',
            'kind' => 'required|in:inline,file',
            'code' => 'required|raw|max:60000',
            'place' => 'required|in:head,body',
            'consent' => 'required|in:necessary,analytics,marketing',
            'show_on' => 'array|max:50',
            'show_on.*' => 'string|max:200',
            'hide_on' => 'array|max:50',
            'hide_on.*' => 'string|max:200',
            'hosts' => 'array|max:50',
            'hosts.*' => 'string|max:300',
        ]);
        $row = CustomScripts::check(['is_active' => $input['active']] + $input);
        return array_replace(self::FIELDS, array_intersect_key($row, self::FIELDS));
    }

    private static function state(array $row): string
    {
        return $row['is_active'] ? ', which runs in the shop' : ', which is off';
    }

    private static function one(int $id): array
    {
        return self::shape(Db::one(self::SELECT . ' WHERE s.id = ?', [$id]));
    }

    /** CustomScript */
    private static function shape(array $row): array
    {
        return ['id' => $row['id']] + self::fields(CustomScripts::read($row)) + ['updated_at' => Format::iso($row['updated_at']), 'updated_by' => $row['updated_by']];
    }

    private static function fields(array $row): array
    {
        return ['name' => $row['name'], 'active' => (bool) $row['is_active']] + array_diff_key(array_replace(self::FIELDS, array_intersect_key($row, self::FIELDS)), ['is_active' => 1]);
    }
}
