<?php
declare(strict_types=1);

namespace Gimt\Email\Flows;

use DateTimeImmutable;
use Gimt\Core\Db;
use Gimt\Core\Logger;
use Gimt\Support\Format;
use Gimt\Support\Notifier;
use Throwable;

/**
 * Moves people through their flows. Each step is one transaction that holds the row of the person: what the step does,
 * the note that it was done and the move to the next step are saved together or not at all. Two runs at the same time,
 * or a crash in between, therefore never do a step twice.
 */
final class Runner
{
    /** Minutes until a step that failed is tried again; after the last one the person's run is given up. */
    private const RETRY = [1, 5, 30, 120];
    /** Later than this a mail would only confuse, e.g. after a flow was paused for weeks. */
    private const MAX_LATE_DAYS = 7;
    private const PORTION = 200;

    /** @return array{steps: int, failed: int} */
    public static function run(int $seconds): array
    {
        $end = microtime(true) + $seconds;
        $result = ['steps' => 0, 'failed' => 0];
        do {
            $due = Db::column(
                "SELECT r.id FROM email_flow_runs r JOIN email_flows f ON f.id = r.flow_id AND f.status = 'active' WHERE r.status = 'active' AND r.due_at <= NOW() ORDER BY r.due_at, r.id LIMIT ?",
                [self::PORTION],
            );
            $before = $result['steps'];
            foreach ($due as $runId) {
                do {
                    $hasMoved = self::step($runId);
                    $result['steps'] += (int) $hasMoved;
                    $result['failed'] += (int) ($hasMoved === null);
                } while ($hasMoved && microtime(true) < $end);
                if (microtime(true) >= $end) {
                    return $result;
                }
            }
            // Without progress the rest is held by another run.
        } while ($due !== [] && $result['steps'] > $before);
        return $result;
    }

    /** Does the next step of one person. @return ?bool true = done, false = nothing to do now, null = failed */
    public static function step(int $runId): ?bool
    {
        try {
            return Db::tx(static fn (): bool => self::next($runId));
        } catch (Throwable $e) {
            Logger::exception($e, ['flow_run' => $runId]);
            self::failed($runId, $e);
            return null;
        }
    }

    private static function next(int $runId): bool
    {
        $run = Db::one("SELECT * FROM email_flow_runs WHERE id = ? AND status = 'active' AND due_at <= NOW() FOR UPDATE SKIP LOCKED", [$runId]);
        $flow = $run === null ? null : Flows::latest($run['flow_id']);
        if ($flow === null || $flow['status'] !== 'active') {
            return false;
        }
        $run['context'] = Format::json($run['context']);
        $trigger = $flow['trigger_type'];
        $index = FlowDoc::index($flow['doc']['steps']);
        if ($run['version'] !== $flow['version']) {
            $run = self::follow($run, $index, $flow['version']);
        }

        $reason = match (true) {
            strtotime($run['due_at']) < time() - self::MAX_LATE_DAYS * 86400 => 'The flow stood still for too long.',
            $run['user_id'] !== null && Db::value("SELECT 1 FROM users WHERE id = ? AND status = 'active'", [$run['user_id']]) === null => 'The account is blocked or was deleted.',
            Occasion::isOff($flow['doc']) => 'What this flow is about is switched off in the shop.',
            default => Occasion::isOver($trigger, $run['context'], $run['user_id']),
        };
        if (Goals::isReached($flow['doc']['goal'], $trigger, $run)) {
            self::end($run, 'goal', null);
            return true;
        }
        if ($reason !== null) {
            self::end($run, 'stopped', $reason);
            return true;
        }
        $entry = $index[$run['step_id']] ?? null;
        if ($entry === null) {
            self::end($run, 'done', null);
            return true;
        }
        return self::perform($flow, $run, $entry);
    }

    /** The flow was changed while the person was inside. */
    private static function follow(array $run, array $index, int $version): array
    {
        $old = Db::value('SELECT doc FROM email_flow_versions WHERE flow_id = ? AND version = ?', [$run['flow_id'], $run['version']]);
        $stepId = FlowDoc::resolve(FlowDoc::index(Format::json($old)['steps'] ?? []), $index, $run['step_id']);
        $isWaiting = $run['is_waiting'] && $stepId === $run['step_id'] && $index[$stepId]['step']['type'] === 'wait';
        Db::update('email_flow_runs', ['version' => $version, 'step_id' => $stepId, 'is_waiting' => $isWaiting], ['id' => $run['id']]);
        return ['version' => $version, 'step_id' => $stepId, 'is_waiting' => (int) $isWaiting] + $run;
    }

    /** @param array{step: array, next: ?string, yes?: ?string, no?: ?string} $entry */
    private static function perform(array $flow, array $run, array $entry): bool
    {
        $step = $entry['step'];
        // After a step was moved in the editor somebody may come past it a second time.
        $done = Db::one('SELECT outcome FROM email_flow_log WHERE run_id = ? AND step_id = ?', [$run['id'], $step['id']]);
        if ($step['type'] === 'wait' && $done === null && !$run['is_waiting']) {
            Db::update('email_flow_runs', ['is_waiting' => true, 'due_at' => Clock::waitUntil($step['settings']), 'attempts' => 0], ['id' => $run['id']]);
            return true;
        }
        $result = $done ?? ($step['type'] === 'wait' ? ['outcome' => 'waited', 'detail' => null] : Steps::perform($flow, $run, $step));
        if ($result instanceof DateTimeImmutable) {
            Db::update('email_flow_runs', ['due_at' => $result, 'attempts' => 0], ['id' => $run['id']]);
            return true;
        }
        if ($done === null) {
            Db::insert('email_flow_log', ['flow_id' => $run['flow_id'], 'run_id' => $run['id'], 'step_id' => $step['id'], 'outcome' => $result['outcome'], 'detail' => $result['detail'] === null ? null : mb_substr($result['detail'], 0, 200)]);
        }
        $next = $step['type'] === 'stop' ? null : ($step['type'] === 'condition' ? $entry[$result['outcome']] : $entry['next']);
        if ($next === null) {
            self::end($run, 'done', null);
            return true;
        }
        $context = isset($result['coupon_id']) ? ['coupon_id' => $result['coupon_id']] + $run['context'] : $run['context'];
        Db::update('email_flow_runs', ['step_id' => $next, 'is_waiting' => false, 'due_at' => date('Y-m-d H:i:s'), 'attempts' => 0, 'context' => $context], ['id' => $run['id']]);
        return true;
    }

    /** @param 'done'|'goal'|'stopped'|'failed' $status */
    public static function end(array $run, string $status, ?string $reason): void
    {
        Db::update('email_flow_runs', ['status' => $status, 'end_reason' => $reason, 'is_waiting' => false, 'due_at' => null, 'ended_at' => date('Y-m-d H:i:s')], ['id' => $run['id']]);
    }

    private static function failed(int $runId, Throwable $e): void
    {
        Db::tx(static function () use ($runId, $e): void {
            $run = Db::one("SELECT r.*, f.name FROM email_flow_runs r JOIN email_flows f ON f.id = r.flow_id WHERE r.id = ? AND r.status = 'active' FOR UPDATE", [$runId]);
            if ($run === null) {
                return;
            }
            $minutes = self::RETRY[$run['attempts']] ?? null;
            if ($minutes !== null) {
                Db::update('email_flow_runs', ['attempts' => $run['attempts'] + 1, 'due_at' => date('Y-m-d H:i:s', time() + 60 * $minutes)], ['id' => $runId]);
                return;
            }
            self::end($run, 'failed', mb_substr($e->getMessage(), 0, 200));
            Notifier::daily('contact', "The e-mail flow \"{$run['name']}\" has a problem", "A step did not work for {$run['email']}: {$e->getMessage()}", "/admin/email/flows/{$run['flow_id']}");
        });
    }
}
