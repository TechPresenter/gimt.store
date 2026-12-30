<?php
declare(strict_types=1);

namespace Gimt\Store\Account;

use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;

/** The customer's address book. One address is always the default while there is any. */
final class AddressController
{
    private const MAX = 20;
    private const RULES = [
        'label' => 'string|max:30|default:Home',
        'name' => 'required|string|min:2|max:120',
        'phone' => 'required|phone',
        'line1' => 'required|string|min:3|max:200',
        'line2' => 'string|max:200',
        'landmark' => 'string|max:120',
        'city' => 'required|string|min:2|max:80',
        'state' => 'required|string|min:2|max:60',
        'pincode' => 'required|pincode',
        'is_default' => 'bool',
    ];

    public function index(Request $request): Response
    {
        $rows = Db::all('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC', [$request->user['id']]);
        return Response::json(array_map(self::shape(...), $rows));
    }

    public function create(Request $request): Response
    {
        $input = $request->validate(self::RULES);
        $userId = $request->user['id'];
        $id = self::write($userId, static function () use ($userId, $input): int {
            if (Db::value('SELECT COUNT(*) FROM addresses WHERE user_id = ?', [$userId]) >= self::MAX) {
                throw ApiException::conflict('You can save up to ' . self::MAX . ' addresses. Please remove one you no longer use.');
            }
            return Db::insert('addresses', ['user_id' => $userId] + $input);
        }, $input['is_default']);
        return Response::json(self::shape(self::own($request, $id)), status: 201);
    }

    public function update(Request $request, int $id): Response
    {
        self::own($request, $id);
        $input = $request->validate(self::RULES);
        $userId = $request->user['id'];
        self::write($userId, static function () use ($id, $userId, $input): int {
            Db::update('addresses', $input, ['id' => $id, 'user_id' => $userId]);
            return $id;
        }, $input['is_default']);
        return Response::json(self::shape(self::own($request, $id)));
    }

    public function delete(Request $request, int $id): Response
    {
        self::own($request, $id);
        $userId = $request->user['id'];
        self::write($userId, static fn (): int => Db::delete('addresses', ['id' => $id, 'user_id' => $userId]), false);
        return Response::json(['ok' => true]);
    }

    /** Runs one change at a time per customer and leaves exactly one default address. @param callable(): int $change returns the address id */
    private static function write(int $userId, callable $change, bool $makeDefault): int
    {
        return Db::tx(static function () use ($userId, $change, $makeDefault): int {
            Db::value('SELECT id FROM users WHERE id = ? FOR UPDATE', [$userId]);
            $id = $change();
            $default = $makeDefault ? $id : Db::value('SELECT id FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC LIMIT 1', [$userId]);
            Db::exec('UPDATE addresses SET is_default = (id = ?) WHERE user_id = ?', [$default ?? 0, $userId]);
            return $id;
        });
    }

    private static function own(Request $request, int $id): array
    {
        return Db::one('SELECT * FROM addresses WHERE id = ? AND user_id = ?', [$id, $request->user['id']]) ?? throw ApiException::notFound('This address does not exist.');
    }

    /** Address in api.ts */
    private static function shape(array $row): array
    {
        return ['is_default' => (bool) $row['is_default']] + array_diff_key($row, ['user_id' => 1, 'created_at' => 1, 'updated_at' => 1]);
    }
}
