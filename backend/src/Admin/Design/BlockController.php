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

/** /admin/design/blocks: sections and popups saved to be used again. */
final class BlockController
{
    private const MAX = 200;

    public function index(): Response
    {
        return Response::json(array_map(self::shape(...), Db::all('SELECT * FROM design_blocks ORDER BY kind, name, id')));
    }

    /** {name, kind, data, schema} */
    public function store(Request $request): Response
    {
        ['name' => $name, 'kind' => $kind] = $request->validate(['name' => 'required|string|max:80', 'kind' => 'required|in:section,popup']);
        if (Db::value('SELECT COUNT(*) FROM design_blocks') >= self::MAX) {
            throw ApiException::conflict('You have ' . self::MAX . ' saved blocks. Delete one you no longer need first.');
        }
        $row = ['name' => $name, 'kind' => $kind, 'user_id' => $request->admin['id']] + self::checked($request, $kind);
        $id = Write::run($request, 'design_block.create', null, "Saved the block $name", static fn (): int => Db::insert('design_blocks', $row));
        return Response::json(self::one($id), status: 201);
    }

    /** {name, data?, schema} */
    public function update(Request $request, int $id): Response
    {
        $block = Write::find('design_blocks', $id, 'block');
        $row = $request->validate(['name' => 'required|string|max:80']);
        if (isset($request->body()['data'])) {
            $row += self::checked($request, $block['kind']);
        }
        Write::run($request, 'design_block.update', $id, "Changed the block {$row['name']}", static fn (): int => Db::update('design_blocks', $row, ['id' => $id]));
        return Response::json(self::one($id));
    }

    public function destroy(Request $request, int $id): Response
    {
        $block = Write::find('design_blocks', $id, 'block');
        Write::run($request, 'design_block.delete', $id, "Deleted the block {$block['name']}", static fn (): int => Db::delete('design_blocks', ['id' => $id]));
        return Response::json(['ok' => true]);
    }

    /** @return array{doc: array, doc_schema: int} The editor names its version of the document; one that does not is from before version 2. */
    private static function checked(Request $request, string $kind): array
    {
        $data = $request->body()['data'] ?? null;
        $isOld = ($request->body()['schema'] ?? 1) === 1 && is_array($data);
        return ['doc' => Document::checkBlock($kind, $isOld ? Upgrade::part($data) : $data, 'data'), 'doc_schema' => Upgrade::SCHEMA];
    }

    private static function one(int $id): array
    {
        return self::shape(Write::find('design_blocks', $id, 'block'));
    }

    /** SavedBlock; fields that are new since it was saved get their defaults */
    private static function shape(array $row): array
    {
        $data = Format::json($row['doc']);
        $data = $row['doc_schema'] === 1 ? Upgrade::part($data) : $data;
        return [
            'id' => $row['id'],
            'name' => $row['name'],
            'kind' => $row['kind'],
            'data' => $row['kind'] === 'popup' ? Document::popup($data) : Document::section($data),
            'created_at' => Format::iso($row['created_at']),
        ];
    }
}
