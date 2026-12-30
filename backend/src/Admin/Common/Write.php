<?php
declare(strict_types=1);

namespace Gimt\Admin\Common;

use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Support\Audit;
use PDOException;

/** What every admin write needs: one transaction, an audit row and readable errors. */
final class Write
{
    /**
     * Runs $change and writes the audit row in the same transaction, then returns the result of $change.
     *
     * $id = Write::run($request, 'coupon.create', null, "Created coupon $code", fn () => Db::insert('coupons', $row));
     *
     * @param string $action "entity.verb"
     * @param int|null $id null = $change returns the id of the new row
     */
    public static function run(Request $request, string $action, ?int $id, string $summary, callable $change): mixed
    {
        return Db::tx(static function () use ($request, $action, $id, $summary, $change): mixed {
            $result = $change();
            Audit::log($request, $action, strstr($action, '.', true), $id ?? $result, $summary);
            return $result;
        });
    }

    /** The row, or 404 "This coupon no longer exists." */
    public static function find(string $table, int $id, string $label): array
    {
        return Db::one("SELECT * FROM $table WHERE id = ?", [$id]) ?? throw ApiException::notFound("This $label no longer exists.");
    }

    /**
     * Turns a unique-key violation into a field error, which also covers two people saving at once.
     *
     * @param array<string, array{string, string}> $keys unique key name => [field, message]
     */
    public static function unique(array $keys, callable $change): mixed
    {
        try {
            return $change();
        } catch (PDOException $e) {
            if (Db::isDuplicate($e)) {
                foreach ($keys as $key => [$field, $message]) {
                    if (str_contains($e->getMessage(), $key)) {
                        throw ApiException::validation([$field => $message]);
                    }
                }
            }
            throw $e;
        }
    }
}
