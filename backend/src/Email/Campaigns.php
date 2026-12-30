<?php
declare(strict_types=1);

namespace Gimt\Email;

use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Logger;
use Gimt\Email\Flows\Clock;
use Gimt\Support\Format;
use Gimt\Support\Notifier;
use Throwable;

/**
 * One mail to many people. The audience is written down when sending begins; every recipient is then handled in an own
 * transaction, so an interrupted or doubled run neither forgets anybody nor writes twice.
 */
final class Campaigns
{
    /** Variables a campaign mail may use. */
    public const GROUPS = ['person'];
    /** With this many marketing mails still waiting for the mail server, the next portion waits as well. */
    private const MAX_WAITING = 500;
    /** Mails that cannot be made, one after the other, until the campaign is stopped. */
    private const MAX_PROBLEMS = 5;

    /** @return array the rules of the saved segment, or the campaign's own */
    public static function audience(array $campaign): array
    {
        return Format::json($campaign['segment_id'] === null ? $campaign['rules'] : Db::value('SELECT rules FROM email_segments WHERE id = ?', [$campaign['segment_id']]));
    }

    // ── What the owner does ─────────────────────────────────

    /** @param ?string $at "2026-12-31 10:00:00"; null = now */
    public static function schedule(int $id, ?string $at): void
    {
        self::change($id, ['draft'], 'Only a draft can be scheduled.', static function (array $campaign) use ($at): array {
            Design::clean(Format::json($campaign['design']), self::GROUPS);
            if ($at !== null && strtotime($at) < time()) {
                throw ApiException::validation(['scheduled_at' => 'This time has already passed.']);
            }
            if ($at !== null && strtotime($at) > strtotime('+1 year')) {
                throw ApiException::validation(['scheduled_at' => 'Choose a time within the next year.']);
            }
            if (Audience::count(self::audience($campaign)) === 0) {
                throw ApiException::validation(['rules' => 'At the moment nobody belongs to this audience.']);
            }
            return ['status' => 'scheduled', 'scheduled_at' => $at ?? date('Y-m-d H:i:s')];
        });
    }

    public static function pause(int $id): void
    {
        self::change($id, ['sending'], 'This campaign is not being sent at the moment.', static fn (): array => ['status' => 'paused']);
    }

    public static function resume(int $id): void
    {
        self::change($id, ['paused'], 'This campaign is not paused.', static fn (): array => ['status' => 'sending']);
    }

    /** A planned campaign becomes a draft again; one that has begun ends here. */
    public static function cancel(int $id): void
    {
        self::change($id, ['scheduled', 'sending', 'paused'], 'This campaign has already ended.', static fn (array $campaign): array => $campaign['status'] === 'scheduled'
            ? ['status' => 'draft', 'scheduled_at' => null]
            : ['status' => 'cancelled', 'finished_at' => date('Y-m-d H:i:s')]);
    }

    /**
     * @param list<string> $from
     * @param callable(array): array $values
     */
    private static function change(int $id, array $from, string $otherwise, callable $values): void
    {
        Db::tx(static function () use ($id, $from, $otherwise, $values): void {
            $campaign = Db::one('SELECT * FROM email_campaigns WHERE id = ? FOR UPDATE', [$id]) ?? throw ApiException::notFound('This campaign no longer exists.');
            if (!in_array($campaign['status'], $from, true)) {
                throw ApiException::conflict($otherwise);
            }
            Db::update('email_campaigns', $values($campaign), ['id' => $id]);
        });
    }

    // ── What cron does ──────────────────────────────────────

    /** @return int mails that were queued */
    public static function run(int $seconds): int
    {
        $end = microtime(true) + $seconds;
        foreach (Db::column("SELECT id FROM email_campaigns WHERE status = 'scheduled' AND scheduled_at <= NOW() ORDER BY scheduled_at") as $id) {
            self::start($id);
        }
        if (Clock::quietUntil() !== null) {
            return 0;
        }
        $sent = 0;
        foreach (Db::all("SELECT * FROM email_campaigns WHERE status = 'sending' ORDER BY started_at, id") as $campaign) {
            $sent += self::portion($campaign, $end);
        }
        return $sent;
    }

    private static function start(int $id): void
    {
        Db::tx(static function () use ($id): void {
            $campaign = Db::one("SELECT * FROM email_campaigns WHERE id = ? AND status = 'scheduled' AND scheduled_at <= NOW() FOR UPDATE SKIP LOCKED", [$id]);
            if ($campaign === null) {
                return;
            }
            $count = Audience::copyTo($id, self::audience($campaign));
            $now = date('Y-m-d H:i:s');
            Db::update('email_campaigns', $count === 0 ? ['status' => 'sent', 'started_at' => $now, 'finished_at' => $now] : ['status' => 'sending', 'started_at' => $now], ['id' => $id]);
        });
    }

    private static function portion(array $campaign, float $end): int
    {
        $waiting = Db::value("SELECT COUNT(*) FROM email_outbox WHERE status = 'queued' AND is_marketing = 1");
        $recent = Db::value("SELECT COUNT(*) FROM email_campaign_recipients WHERE campaign_id = ? AND status = 'sent' AND handled_at > NOW() - INTERVAL 55 SECOND", [$campaign['id']]);
        $emails = Db::column(
            "SELECT email FROM email_campaign_recipients WHERE campaign_id = ? AND status = 'pending' ORDER BY email LIMIT ?",
            [$campaign['id'], max(0, min($campaign['per_minute'] - $recent, self::MAX_WAITING - $waiting))],
        );
        $design = Format::json($campaign['design']);
        $sent = $inARow = 0;
        $failed = [];
        foreach ($emails as $email) {
            if (microtime(true) >= $end) {
                return $sent;
            }
            try {
                $sent += (int) Db::tx(static fn (): bool => self::send($campaign, $design, $email));
                $inARow = 0;
            } catch (Throwable $e) {
                Tracking::forget();
                Logger::exception($e, ['campaign' => $campaign['id']]);
                $failed[] = $email;
                if (++$inARow === self::MAX_PROBLEMS) {
                    Db::update('email_campaigns', ['status' => 'paused'], ['id' => $campaign['id'], 'status' => 'sending']);
                    Notifier::daily('contact', "The campaign \"{$campaign['name']}\" was paused", "The mail could not be made: {$e->getMessage()}", "/admin/email/campaigns/{$campaign['id']}");
                    return $sent;
                }
            }
        }
        if ($failed !== []) {
            // Something is wrong with these few only; the campaign does not wait for them.
            Db::update('email_campaign_recipients', ['status' => 'skipped', 'reason' => 'The mail could not be made for this person.', 'handled_at' => date('Y-m-d H:i:s')], ['campaign_id' => $campaign['id'], 'email' => $failed, 'status' => 'pending']);
        }
        Db::exec(
            "UPDATE email_campaigns SET status = 'sent', finished_at = NOW() WHERE id = ? AND status = 'sending' AND NOT EXISTS (SELECT 1 FROM email_campaign_recipients r WHERE r.campaign_id = email_campaigns.id AND r.status = 'pending')",
            [$campaign['id']],
        );
        return $sent;
    }

    /** @return bool the mail is in the queue */
    private static function send(array $campaign, array $design, string $email): bool
    {
        $recipient = Db::one(
            "SELECT r.* FROM email_campaign_recipients r WHERE r.campaign_id = ? AND r.email = ? AND r.status = 'pending' AND (SELECT c.status FROM email_campaigns c WHERE c.id = r.campaign_id) = 'sending' FOR UPDATE SKIP LOCKED",
            [$campaign['id'], $email],
        );
        if ($recipient === null) {
            return false;
        }
        $person = People::find($email, $recipient['user_id']);
        $refusal = Sends::queue(['kind' => 'campaign', 'source_id' => $campaign['id'], 'name' => $campaign['name']], $person, $design, (new Context())->person($person['name']), true);
        Db::update('email_campaign_recipients', ['status' => $refusal === null ? 'sent' : 'skipped', 'reason' => $refusal === null ? null : mb_substr($refusal, 0, 120), 'handled_at' => date('Y-m-d H:i:s')], ['campaign_id' => $campaign['id'], 'email' => $email]);
        return $refusal === null;
    }
}
