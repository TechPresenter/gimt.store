<?php
declare(strict_types=1);

namespace Gimt\Email\Flows;

use Gimt\Core\Db;
use Gimt\Email\Audience;
use Gimt\Support\Format;

/** What a flow wants to achieve. Whoever reaches the goal leaves the flow, so nobody is asked to buy what they just bought. */
final class Goals
{
    private const CONDITIONS = ['ordered' => 'ordered_since', 'reviewed' => 'reviewed', 'quote_answered' => 'quote_answered'];

    /** @param array $run row of email_flow_runs */
    public static function isReached(string $goal, string $trigger, array $run): bool
    {
        return match ($goal) {
            'none' => false,
            'clicked' => Db::value('SELECT 1 FROM email_sends WHERE run_id = ? AND clicked_at IS NOT NULL LIMIT 1', [$run['id']]) !== null,
            default => self::meets(['match' => 'all', 'rules' => [['rule' => self::CONDITIONS[$goal], 'op' => 'yes', 'value' => null]]], $trigger, $run),
        };
    }

    /** Whether the person of a run meets the rules now. */
    public static function meets(array $rules, string $trigger, array $run): bool
    {
        $context = is_array($run['context']) ? $run['context'] : Format::json($run['context']);
        return Audience::includes($rules, $run['email'], $run['user_id'], [
            'id' => $run['id'],
            'created_at' => $run['created_at'],
            'context' => $context,
            // The order a flow is about is no new order, unless the flow waits for its payment.
            'known_order' => $trigger === 'payment_pending' ? null : $context['order_id'] ?? null,
        ]);
    }

    /** Looks at once whether somebody has reached the goal of the flows they are in, after an event that may be it. */
    public static function check(string $email, string $goal): void
    {
        foreach (Db::column("SELECT r.id FROM email_flow_runs r WHERE r.email = ? AND r.status = 'active'", [$email]) as $id) {
            Db::tx(static function () use ($id, $goal): void {
                $run = Db::one("SELECT * FROM email_flow_runs WHERE id = ? AND status = 'active' FOR UPDATE", [$id]);
                $doc = $run === null ? null : Flows::latest($run['flow_id'])['doc'];
                if ($doc !== null && $doc['goal'] === $goal && self::isReached($goal, $doc['trigger']['type'], $run)) {
                    Runner::end($run, 'goal', null);
                }
            });
        }
    }
}
