<?php
declare(strict_types=1);

namespace Gimt\Admin\Design;

use Gimt\Admin\Common\Write;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Design\Document;
use Gimt\Support\Design\Upgrade;
use Gimt\Support\Format;

/** /admin/design/themes: looks the shop has saved for itself, next to the ready ones of config/design.php. */
final class ThemeController
{
    private const MAX = 60;
    private const SELECT = 'SELECT t.*, u.name AS created_by FROM design_themes t LEFT JOIN users u ON u.id = t.user_id';

    /** SavedTheme[] */
    public function index(): Response
    {
        return Response::json(array_map(self::shape(...), Db::all(self::SELECT . ' ORDER BY t.id DESC')));
    }

    /** {name, theme} */
    public function store(Request $request): Response
    {
        ['name' => $name] = $request->validate(['name' => 'required|string|max:80']);
        $theme = Document::checkTheme($request->body()['theme'] ?? null);
        if (Db::value('SELECT COUNT(*) FROM design_themes') >= self::MAX) {
            throw ApiException::conflict('You have ' . self::MAX . ' looks of your own. Delete one you no longer need first.');
        }
        $id = Write::run($request, 'design_theme.create', null, "Saved the look $name", static fn (): int => Db::insert('design_themes', ['name' => $name, 'theme' => $theme, 'doc_schema' => Upgrade::SCHEMA, 'user_id' => $request->admin['id']]));
        return Response::json(self::one($id), status: 201);
    }

    /** {name} */
    public function rename(Request $request, int $id): Response
    {
        $theme = Write::find('design_themes', $id, 'look');
        $row = $request->validate(['name' => 'required|string|max:80']);
        Write::run($request, 'design_theme.update', $id, "Renamed the look {$theme['name']} to {$row['name']}", static fn (): int => Db::update('design_themes', $row, ['id' => $id]));
        return Response::json(self::one($id));
    }

    public function destroy(Request $request, int $id): Response
    {
        $theme = Write::find('design_themes', $id, 'look');
        Write::run($request, 'design_theme.delete', $id, "Deleted the look {$theme['name']}", static fn (): int => Db::delete('design_themes', ['id' => $id]));
        return Response::json(['ok' => true]);
    }

    private static function one(int $id): array
    {
        return self::shape(Db::one(self::SELECT . ' WHERE t.id = ?', [$id]));
    }

    /** Fields that are new since it was saved get their defaults. */
    private static function shape(array $row): array
    {
        return [
            'id' => $row['id'],
            'name' => $row['name'],
            'theme' => Document::theme(Format::json($row['theme'])),
            'created_by' => $row['created_by'],
            'created_at' => Format::iso($row['created_at']),
        ];
    }
}
