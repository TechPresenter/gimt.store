<?php
declare(strict_types=1);

namespace Gimt\Email;

use Gimt\Core\Db;
use Gimt\Core\Logger;
use Gimt\Email\Flows\Runner;
use Gimt\Email\Flows\Triggers;
use Throwable;

/** What "console flows:run" does every minute: bring people into flows, move them on, and send the next portion of campaigns. */
final class Engine
{
    /** Together well below a minute, so that the mails still leave in the same run of cron. */
    private const FLOW_SECONDS = 20;
    private const CAMPAIGN_SECONDS = 15;

    /** @return array{entered: int, steps: int, failed: int, campaign_mails: int} */
    public static function run(): array
    {
        $result = ['entered' => 0, 'steps' => 0, 'failed' => 0, 'campaign_mails' => 0];
        foreach ([
            static fn (): array => ['entered' => Triggers::search()],
            static fn (): array => Runner::run(self::FLOW_SECONDS),
            static fn (): array => ['campaign_mails' => Campaigns::run(self::CAMPAIGN_SECONDS)],
        ] as $part) {
            try {
                $result = $part() + $result;
            } catch (Throwable $e) {
                Logger::exception($e, ['job' => 'flows:run']);
                $result['failed']++;
            }
        }
        return $result;
    }

    /** Statistics older than two years and coupons nobody used. Returns the number of deleted rows. */
    public static function cleanup(): int
    {
        return array_sum(array_map(Db::exec(...), [
            "DELETE FROM email_flow_runs WHERE status <> 'active' AND ended_at < NOW() - INTERVAL 24 MONTH",
            'DELETE FROM email_sends WHERE created_at < NOW() - INTERVAL 24 MONTH',
            'DELETE c FROM coupons c JOIN email_coupons e ON e.coupon_id = c.id WHERE c.used_count = 0 AND c.ends_at < NOW() - INTERVAL 90 DAY AND NOT EXISTS (SELECT 1 FROM coupon_redemptions r WHERE r.coupon_id = c.id)',
        ]));
    }
}
