<?php
declare(strict_types=1);

namespace Gimt\Email\Flows;

use Gimt\Core\Db;
use Gimt\Email\Audience;
use Gimt\Email\People;

/** The door of a flow: decides whether an occasion brings a person in, once per occasion. */
final class Entry
{
    /** Triggers where a second run next to the first would only repeat it. */
    private const ONE_AT_A_TIME = ['account_created', 'newsletter', 'popup', 'cart_abandoned', 'inactive', 'coupon_expiring'];

    /**
     * @param array{id: int, version: int, doc: array} $flow Flows::active()
     * @param string $subject names the occasion, e.g. "order:12"; one that was seen before does nothing
     * @param array<string, int> $ids see Occasion
     * @param ?string $refusal why the settings of the trigger already rule it out
     * @return bool the person is in
     */
    public static function offer(array $flow, string $email, ?int $userId, string $subject, array $ids, ?string $refusal = null): bool
    {
        return Db::tx(static function () use ($flow, $email, $userId, $subject, $ids, $refusal): bool {
            People::lock($email);
            if (Db::value('SELECT 1 FROM email_flow_runs WHERE flow_id = ? AND email = ? AND subject = ?', [$flow['id'], $email, $subject]) !== null) {
                return false;
            }
            $refusal ??= self::refusal($flow, $email, $userId, $subject, $ids);
            $first = $flow['doc']['steps'][0]['id'];
            $now = date('Y-m-d H:i:s');
            // A refused occasion is remembered, or the next search would find it again and never get to later ones.
            Db::insert('email_flow_runs', ['flow_id' => $flow['id'], 'version' => $flow['version'], 'email' => $email, 'user_id' => $userId, 'subject' => $subject, 'context' => $ids]
                + ($refusal === null ? ['status' => 'active', 'step_id' => $first, 'due_at' => $now, 'end_reason' => null, 'ended_at' => null] : ['status' => 'refused', 'step_id' => null, 'due_at' => null, 'end_reason' => $refusal, 'ended_at' => $now]));
            return $refusal === null;
        });
    }

    private static function refusal(array $flow, string $email, ?int $userId, string $subject, array $ids): ?string
    {
        $entry = $flow['doc']['entry'];
        $trigger = $flow['doc']['trigger']['type'];
        $has = static fn (string $condition, array $params = []): bool => Db::value("SELECT 1 FROM email_flow_runs WHERE flow_id = ? AND email = ? AND status <> 'refused' AND $condition LIMIT 1", [$flow['id'], $email, ...$params]) !== null;
        return match (true) {
            $userId !== null && Db::value("SELECT 1 FROM users WHERE id = ? AND status = 'active'", [$userId]) === null => 'The account is blocked.',
            in_array($trigger, self::ONE_AT_A_TIME, true) && $has("status = 'active'") => 'Is already in this flow.',
            isset($ids['product_id']) && $has("status = 'active' AND subject LIKE ?", [preg_replace('/[^:]*$/', '%', $subject)]) => 'Is already in this flow for the same product.',
            $entry['limit'] === 'once' && $has('1') => 'Has been in this flow before.',
            $entry['limit'] === 'days' && $has('created_at > NOW() - INTERVAL ? DAY', [$entry['days']]) => "Has been in this flow in the last {$entry['days']} days.",
            !Audience::includes($entry['rules'], $email, $userId, ['id' => 0, 'created_at' => date('Y-m-d H:i:s'), 'context' => $ids, 'known_order' => null]) => 'Does not meet the conditions for entering.',
            default => null,
        };
    }
}
