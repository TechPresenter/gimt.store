<?php
declare(strict_types=1);

namespace Gimt\Email\Flows;

use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Support\Format;

/** Flows and the versions of their plans. Every save is a new version; people inside move on to it at their next step. */
final class Flows
{
    /** Old versions that are kept; those somebody is still in stay anyway. */
    private const KEEP = 20;

    /** @return array{version: int, trigger_type: string, name: string, status: string, doc: array} the plan new steps are taken from */
    public static function latest(int $flowId): array
    {
        $flow = Db::one(
            'SELECT f.name, f.status, f.trigger_type, f.version, v.doc FROM email_flows f JOIN email_flow_versions v ON v.flow_id = f.id AND v.version = f.version WHERE f.id = ?',
            [$flowId],
        ) ?? throw ApiException::notFound('This flow no longer exists.');
        return ['doc' => Format::json($flow['doc'])] + $flow;
    }

    /** @return list<array{id: int, name: string, version: int, activated_at: string, doc: array}> */
    public static function active(string $trigger): array
    {
        $flows = Db::all(
            "SELECT f.id, f.name, f.version, f.activated_at, v.doc FROM email_flows f JOIN email_flow_versions v ON v.flow_id = f.id AND v.version = f.version
             WHERE f.status = 'active' AND f.trigger_type = ? ORDER BY f.id",
            [$trigger],
        );
        $flows = array_map(static fn (array $flow): array => ['doc' => Format::json($flow['doc'])] + $flow, $flows);
        return array_values(array_filter($flows, static fn (array $flow): bool => !Occasion::isOff($flow['doc'])));
    }

    public static function create(string $name, array $doc, ?int $userId, ?string $preset = null): int
    {
        return Db::tx(static function () use ($name, $doc, $userId, $preset): int {
            $id = Db::insert('email_flows', ['name' => $name, 'preset' => $preset, 'trigger_type' => $doc['trigger']['type']]);
            Db::insert('email_flow_versions', ['flow_id' => $id, 'version' => 1, 'doc' => $doc, 'user_id' => $userId]);
            return $id;
        });
    }

    /** Stores a changed plan. $revision is the one the editor started from. */
    public static function save(int $id, string $name, mixed $input, int $revision, ?int $userId): void
    {
        Db::tx(static function () use ($id, $name, $input, $revision, $userId): void {
            $flow = self::lock($id);
            if ($flow['revision'] !== $revision) {
                throw ApiException::conflict('Somebody else has saved this flow in the meantime. Load it again to see the changes.');
            }
            $doc = FlowDoc::clean($input, $flow['status'] === 'paused')['doc'];
            $type = $doc['trigger']['type'];
            if ($type !== $flow['trigger_type'] && Db::value('SELECT 1 FROM email_flow_runs WHERE flow_id = ? LIMIT 1', [$id]) !== null) {
                throw ApiException::validation(['trigger.type' => 'People have already come in through the present trigger. Duplicate the flow to start it in another way.']);
            }
            $hasChanged = Format::json(Db::value('SELECT doc FROM email_flow_versions WHERE flow_id = ? AND version = ?', [$id, $flow['version']])) !== Format::json(json_encode($doc));
            $version = $flow['version'] + ($hasChanged ? 1 : 0);
            if ($hasChanged) {
                Db::insert('email_flow_versions', ['flow_id' => $id, 'version' => $version, 'doc' => $doc, 'user_id' => $userId]);
                Db::exec(
                    "DELETE FROM email_flow_versions WHERE flow_id = ? AND version < ? AND version NOT IN (SELECT version FROM email_flow_runs WHERE flow_id = ? AND status = 'active')",
                    [$id, $version - self::KEEP, $id],
                );
            }
            Db::update('email_flows', ['name' => $name, 'trigger_type' => $type, 'version' => $version, 'revision' => $revision + 1], ['id' => $id]);
        });
    }

    public static function activate(int $id): void
    {
        Db::tx(static function () use ($id): void {
            if (self::lock($id)['status'] === 'active') {
                return;
            }
            // Links to products, categories and coupons may have broken since the last save.
            FlowDoc::clean(self::latest($id)['doc'], false);
            Db::update('email_flows', ['status' => 'active', 'activated_at' => date('Y-m-d H:i:s')], ['id' => $id]);
        });
    }

    /** Nobody comes in and nobody goes on until the flow is switched on again. */
    public static function pause(int $id): void
    {
        Db::update('email_flows', ['status' => 'paused'], ['id' => $id]);
    }

    public static function delete(int $id): void
    {
        Db::tx(static function () use ($id): void {
            if (self::lock($id)['status'] === 'active') {
                throw ApiException::conflict('Pause the flow before you delete it.');
            }
            // email_sends stays: the unsubscribe links of mails already delivered and the weekly limit need it.
            Db::delete('email_link_clicks', ['kind' => 'flow', 'source_id' => $id]);
            Db::delete('email_flows', ['id' => $id]);
        });
    }

    private static function lock(int $id): array
    {
        return Db::one('SELECT * FROM email_flows WHERE id = ? FOR UPDATE', [$id]) ?? throw ApiException::notFound('This flow no longer exists.');
    }
}
