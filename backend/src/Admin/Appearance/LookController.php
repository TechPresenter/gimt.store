<?php
declare(strict_types=1);

namespace Gimt\Admin\Appearance;

use Gimt\Admin\Common\Write;
use Gimt\Admin\Integrations\SuperAdmin;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\AdminLook;
use Gimt\Support\Format;

/** /admin/look: the look of the panel. A Super Admin sets it for everybody; the space is also a matter of each person. */
final class LookController
{
    private const HISTORY = 30;

    /** GET /admin-look, without a session: the sign-in page and the first paint of the panel need it. No names, no history. */
    public function forEverybody(): Response
    {
        return Response::json(['look' => AdminLook::saved()])->cachePublic();
    }

    /** AdminLookState in appearance.ts */
    public function show(Request $request): Response
    {
        $canEdit = SuperAdmin::is($request);
        return Response::json([
            'look' => AdminLook::saved(),
            'standard' => AdminLook::standard(),
            'presets' => $canEdit ? AdminLook::presets() : [],
            'mine' => self::choices($request),
            'can_edit' => $canEdit,
            'history' => $canEdit ? array_map(
                static fn (array $row): array => ['id' => $row['id'], 'saved_at' => Format::iso($row['created_at']), 'saved_by' => $row['name']],
                Db::all('SELECT l.id, l.created_at, u.name FROM admin_looks l LEFT JOIN users u ON u.id = l.user_id ORDER BY l.id DESC LIMIT ' . self::HISTORY),
            ) : [],
        ]);
    }

    /** {look} */
    public function update(Request $request): Response
    {
        self::guard($request);
        return $this->save($request, AdminLook::check($request->body()['look'] ?? null), 'Changed the look of the admin panel');
    }

    /** POST /admin/look/history/{id}/restore */
    public function restore(Request $request, int $id): Response
    {
        self::guard($request);
        $row = Db::one('SELECT look, created_at FROM admin_looks WHERE id = ?', [$id]) ?? throw ApiException::notFound('This look no longer exists.');
        return $this->save($request, AdminLook::complete(Format::json($row['look'])), "Took back the look of the admin panel from {$row['created_at']}");
    }

    /** {density, sidebar_collapsed} → MyAdminLook. For everybody in the panel, so nothing is written to the activity log. */
    public function mine(Request $request): Response
    {
        $choices = $request->validate(['density' => 'in:compact,designed,roomy', 'sidebar_collapsed' => 'bool']);
        Db::exec(
            'INSERT INTO admin_look_choices (user_id, density, sidebar_collapsed) VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE density = VALUES(density), sidebar_collapsed = VALUES(sidebar_collapsed)',
            [$request->admin['id'], $choices['density'], (int) $choices['sidebar_collapsed']],
        );
        return Response::json(self::choices($request));
    }

    private static function guard(Request $request): void
    {
        SuperAdmin::required($request, 'Only a Super Admin can change the look for everybody. Your own choice of space is in the menu under your name.');
    }

    private function save(Request $request, array $look, string $summary): Response
    {
        if ($look !== AdminLook::saved()) {
            Write::run($request, 'admin_look.update', null, $summary, static fn (): int => Db::insert('admin_looks', ['look' => $look, 'user_id' => $request->admin['id']]));
        }
        return $this->show($request);
    }

    private static function choices(Request $request): array
    {
        $row = Db::one('SELECT density, sidebar_collapsed FROM admin_look_choices WHERE user_id = ?', [$request->admin['id']]);
        return ['density' => $row['density'] ?? null, 'sidebar_collapsed' => (bool) ($row['sidebar_collapsed'] ?? false)];
    }
}
