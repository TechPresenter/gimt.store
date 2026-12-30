<?php
declare(strict_types=1);

namespace Gimt\Admin\Email;

use Gimt\Admin\Common\ListQuery;
use Gimt\Admin\Common\Write;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Email\Flows\FlowDoc;
use Gimt\Email\Flows\Flows;
use Gimt\Email\Flows\Runner;
use Gimt\Email\Flows\Trial;
use Gimt\Email\Presets;
use Gimt\Email\Preview;
use Gimt\Email\Schema;
use Gimt\Email\Stats;
use Gimt\Support\Format;

/** /admin/email/flows */
final class FlowController
{
    private const RUN_STATES = ['active', 'done', 'goal', 'stopped', 'failed', 'refused'];
    private const LIST_DAYS = 30;

    public function index(): Response
    {
        Presets::install();
        $flows = Db::all('SELECT f.*, v.doc FROM email_flows f JOIN email_flow_versions v ON v.flow_id = f.id AND v.version = f.version ORDER BY f.status DESC, f.id');
        $inside = Db::pairs("SELECT flow_id, COUNT(*) FROM email_flow_runs WHERE status = 'active' GROUP BY flow_id");
        $entered = Db::pairs("SELECT flow_id, COUNT(*) FROM email_flow_runs WHERE status <> 'refused' AND created_at >= NOW() - INTERVAL ? DAY GROUP BY flow_id", [self::LIST_DAYS]);
        $mails = Stats::mails('source_id', ["s.kind = 'flow' AND s.created_at >= NOW() - INTERVAL ? DAY", [self::LIST_DAYS]]);
        return Response::json(array_map(static fn (array $flow): array => self::shape($flow) + [
            'steps' => count(FlowDoc::index(Format::json($flow['doc'])['steps'])),
            'people_now' => $inside[$flow['id']] ?? 0,
            'entered' => $entered[$flow['id']] ?? 0,
            'mails' => $mails[$flow['id']] ?? Stats::sum([]),
        ], $flows));
    }

    /** GET /admin/email/flow-presets */
    public function presets(): Response
    {
        return Response::json(array_map(static fn (string $key, array $preset): array => ['key' => $key, 'name' => $preset[0], 'description' => $preset[1], 'icon' => $preset[2], 'trigger' => $preset[3]['trigger']['type']], array_keys(Presets::flows()), Presets::flows()));
    }

    /** POST {name?, preset} or {name, trigger} */
    public function store(Request $request): Response
    {
        $input = $request->validate(['name' => 'string|max:120', 'preset' => 'string|max:40', 'trigger' => 'string|max:40']);
        $preset = $input['preset'] === null ? null : Presets::flows()[$input['preset']] ?? throw ApiException::validation(['preset' => 'This ready-made flow does not exist.']);
        $doc = FlowDoc::clean($preset[3] ?? ['trigger' => ['type' => $input['trigger']]], true)['doc'];
        $name = $input['name'] ?? $preset[0] ?? Schema::get('triggers')[$input['trigger']]['label'];
        $id = Write::run($request, 'email_flow.create', null, "Created the flow \"$name\"", static fn (): int => Flows::create($name, $doc, $request->admin['id'], $input['preset']));
        return Response::json(self::find($id), status: 201);
    }

    public function show(Request $request, int $id): Response
    {
        return Response::json(self::find($id));
    }

    /** PUT /{id} {name, doc, revision} */
    public function update(Request $request, int $id): Response
    {
        $input = $request->validate(['name' => 'required|string|max:120', 'revision' => 'required|int']);
        $doc = Input::json($request, 'doc');
        Write::run($request, 'email_flow.update', $id, "Changed the flow \"{$input['name']}\"", static function () use ($id, $input, $doc, $request): void {
            Flows::save($id, $input['name'], $doc, $input['revision'], $request->admin['id']);
            if (Flows::latest($id)['status'] === 'active') {
                self::assertSizes($id);
            }
        });
        return Response::json(self::find($id));
    }

    public function destroy(Request $request, int $id): Response
    {
        $name = Write::find('email_flows', $id, 'flow')['name'];
        Write::run($request, 'email_flow.delete', $id, "Deleted the flow \"$name\"", static fn () => Flows::delete($id));
        return Response::json(['ok' => true]);
    }

    public function activate(Request $request, int $id): Response
    {
        $name = Write::find('email_flows', $id, 'flow')['name'];
        Write::run($request, 'email_flow.activate', $id, "Switched on the flow \"$name\"", static function () use ($id): void {
            Flows::activate($id);
            self::assertSizes($id);
        });
        return Response::json(self::find($id));
    }

    public function pause(Request $request, int $id): Response
    {
        $name = Write::find('email_flows', $id, 'flow')['name'];
        Write::run($request, 'email_flow.pause', $id, "Paused the flow \"$name\"", static fn () => Flows::pause($id));
        return Response::json(self::find($id));
    }

    public function duplicate(Request $request, int $id): Response
    {
        ['name' => $name, 'doc' => $doc] = Flows::latest($id);
        $copy = mb_substr("Copy of $name", 0, 120);
        $newId = Write::run($request, 'email_flow.create', null, "Duplicated the flow \"$name\"", static fn (): int => Flows::create($copy, $doc, $request->admin['id']));
        return Response::json(self::find($newId), status: 201);
    }

    /** GET /{id}/stats ?days=7|30|90|365; without days: since the beginning */
    public function stats(Request $request, int $id): Response
    {
        Write::find('email_flows', $id, 'flow');
        $days = $request->enum('days', ['7', '30', '90', '365']);
        return Response::json(Stats::flow($id, $days === null ? null : (int) $days));
    }

    // ── People ──────────────────────────────────────────────

    /** GET /{id}/people ?status= &step= &q= */
    public function people(Request $request, int $id): Response
    {
        Write::find('email_flows', $id, 'flow');
        return ListQuery::from($request)
            ->where('r.flow_id = ?', [$id])
            ->filter('r.status', $request->enum('status', self::RUN_STATES))
            ->filter('r.step_id', $request->query('step'))
            ->search('r.email', 'u.name')
            ->sort(['newest' => 'r.id DESC', 'next' => 'r.due_at IS NULL, r.due_at, r.id'], 'newest')
            ->respond('r.*, u.name', 'email_flow_runs r LEFT JOIN users u ON u.id = r.user_id', self::person(...));
    }

    /** GET /{id}/people/{run}: what happened to one person */
    public function journey(Request $request, int $id, int $runId): Response
    {
        $run = self::run($id, $runId);
        $mails = array_column(Db::all('SELECT step_id, subject, sent_at, failed_at, opened_at, clicked_at FROM email_sends WHERE run_id = ?', [$runId]), null, 'step_id');
        $log = array_map(static function (array $row) use ($mails): array {
            $mail = $mails[$row['step_id']] ?? null;
            return ['step_id' => $row['step_id'], 'outcome' => $row['outcome'], 'detail' => $row['detail'], 'at' => Format::iso($row['created_at']), 'mail' => $mail === null ? null : [
                'subject' => $mail['subject'], 'sent_at' => Format::iso($mail['sent_at']), 'failed_at' => Format::iso($mail['failed_at']), 'opened_at' => Format::iso($mail['opened_at']), 'clicked_at' => Format::iso($mail['clicked_at']),
            ]];
        }, Db::all('SELECT * FROM email_flow_log WHERE run_id = ? ORDER BY id', [$runId]));
        return Response::json(self::person($run) + ['log' => $log]);
    }

    /** POST /{id}/people/{run}/stop: takes one person out of the flow */
    public function stop(Request $request, int $id, int $runId): Response
    {
        $email = self::run($id, $runId)['email'];
        Write::run($request, 'email_flow.stop_person', $id, "Took $email out of a flow", static function () use ($runId): void {
            $run = Db::one("SELECT * FROM email_flow_runs WHERE id = ? AND status = 'active' FOR UPDATE", [$runId]) ?? throw ApiException::conflict('This person has already left the flow.');
            Runner::end($run, 'stopped', 'Taken out by your team.');
        });
        return Response::json(self::person(self::run($id, $runId)));
    }

    /** POST /admin/email/trial {doc, email?, choices?: {step id: yes|no}}: FlowTrial. Nothing is sent or stored. */
    public function trial(Request $request): Response
    {
        $doc = FlowDoc::clean(Input::json($request, 'doc'), true)['doc'];
        $choices = $request->body()['choices'] ?? [];
        return Response::json(Trial::walk($doc, Input::person($request), array_filter(is_array($choices) ? $choices : [], static fn (mixed $way): bool => in_array($way, ['yes', 'no'], true))));
    }

    // ── Shapes ──────────────────────────────────────────────

    private static function assertSizes(int $id): void
    {
        $flow = Flows::latest($id);
        foreach (FlowDoc::index($flow['doc']['steps']) as $stepId => ['step' => $step]) {
            if ($step['type'] === 'email') {
                Preview::assertSize($step['settings']['design'], ['type' => 'flow', 'key' => $flow['trigger_type'], 'is_service' => $step['settings']['purpose'] === 'service'], "steps.$stepId.settings.design");
            }
        }
    }

    private static function run(int $flowId, int $runId): array
    {
        return Db::one('SELECT r.*, u.name FROM email_flow_runs r LEFT JOIN users u ON u.id = r.user_id WHERE r.id = ? AND r.flow_id = ?', [$runId, $flowId]) ?? throw ApiException::notFound('This person is not in the flow.');
    }

    /** FlowPerson */
    private static function person(array $run): array
    {
        return [
            'id' => $run['id'],
            'email' => $run['email'],
            'name' => $run['name'],
            'user_id' => $run['user_id'],
            'status' => $run['status'],
            'step_id' => $run['step_id'],
            'is_waiting' => (bool) $run['is_waiting'],
            'due_at' => Format::iso($run['due_at']),
            'entered_at' => Format::iso($run['created_at']),
            'ended_at' => Format::iso($run['ended_at']),
            'reason' => $run['end_reason'],
        ];
    }

    /** Flow */
    private static function find(int $id): array
    {
        $flow = Write::find('email_flows', $id, 'flow');
        $doc = Flows::latest($id)['doc'];
        // What would keep the flow from being switched on, including products or coupons that no longer exist.
        try {
            $problems = FlowDoc::clean($doc, true)['missing'];
        } catch (ApiException $e) {
            $problems = $e->fields;
        }
        return self::shape($flow) + [
            'doc' => Output::doc($doc),
            'problems' => (object) $problems,
            'people_now' => Db::value("SELECT COUNT(*) FROM email_flow_runs WHERE flow_id = ? AND status = 'active'", [$id]),
            'has_people' => Db::value('SELECT 1 FROM email_flow_runs WHERE flow_id = ? LIMIT 1', [$id]) !== null,
        ];
    }

    private static function shape(array $flow): array
    {
        $preset = Presets::flows()[$flow['preset'] ?? ''] ?? null;
        return [
            'id' => $flow['id'],
            'name' => $flow['name'],
            'description' => $preset[1] ?? null,
            'icon' => $preset[2] ?? Schema::get('triggers')[$flow['trigger_type']]['icon'],
            'preset' => $flow['preset'],
            'status' => $flow['status'],
            'trigger' => $flow['trigger_type'],
            'version' => $flow['version'],
            'revision' => $flow['revision'],
            'activated_at' => Format::iso($flow['activated_at']),
            'updated_at' => Format::iso($flow['updated_at']),
        ];
    }
}
