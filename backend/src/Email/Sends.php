<?php
declare(strict_types=1);

namespace Gimt\Email;

use Gimt\Core\Db;
use Gimt\Email\Render\Renderer;
use Gimt\Support\Mailer;
use Gimt\Support\Slug;
use RuntimeException;

/** Mails of flows and campaigns on their way through the queue. Each has one row in email_sends, which its links name. */
final class Sends
{
    private const PAUSED = 'The campaign is paused.';

    /**
     * Queues one mail, inside the transaction of the step that sends it.
     *
     * @param array{kind: 'flow'|'campaign', source_id: int, name: string, step_id?: string, run_id?: int} $source
     * @param array{email: string, user_id: ?int, name: ?string} $person People::find()
     * @return ?string why the person does not get it; null = queued
     */
    public static function queue(array $source, array $person, array $design, Context $context, bool $isMarketing): ?string
    {
        $refusal = $isMarketing ? People::refusalNow($person['email']) : null;
        if ($refusal !== null) {
            return $refusal;
        }
        $id = Db::insert('email_sends', [
            'kind' => $source['kind'], 'source_id' => $source['source_id'], 'step_id' => $source['step_id'] ?? '', 'run_id' => $source['run_id'] ?? null,
            'email' => $person['email'], 'user_id' => $person['user_id'], 'is_marketing' => $isMarketing, 'subject' => mb_substr($design['subject'], 0, 200),
        ]);
        $context = clone $context;
        if ($isMarketing) {
            $campaign = Slug::make($source['name'], $source['kind'], 60);
            $context->link = static fn (string $url): string => Links::isWeb($url) ? Tracking::link($id, Links::withSource($url, $campaign)) : $url;
            $context->unsubscribeUrl = Tracking::unsubscribePage($id);
            $context->pixelUrl = Tracking::pixel($id);
        }
        $mail = Renderer::render($design, $context);
        self::assertTransaction();
        $outboxId = Mailer::queue($person['email'], $person['name'], $mail, $isMarketing, $isMarketing ? Tracking::unsubscribeHeaders($id) : []);
        Db::update('email_sends', ['outbox_id' => $outboxId, 'subject' => $mail['subject']], ['id' => $id]);
        return null;
    }

    /**
     * A deadlock makes the database undo the whole transaction. Code that catches its own errors, like the renderer, hides
     * that; whatever is written afterwards would no longer belong together.
     */
    public static function assertTransaction(): void
    {
        if (!Db::pdo()->inTransaction()) {
            throw new RuntimeException('The database has undone this step.');
        }
    }

    // ── Reports of the mailer ───────────────────────────────

    /** Why a queued mail must not leave any more: the consent may have been withdrawn or the campaign stopped while it waited. */
    public static function refusal(array $outbox): ?string
    {
        if (!$outbox['is_marketing']) {
            return null;
        }
        $campaign = Db::one("SELECT c.status FROM email_sends s LEFT JOIN email_campaigns c ON c.id = s.source_id WHERE s.outbox_id = ? AND s.kind = 'campaign'", [$outbox['id']]);
        return match (true) {
            $campaign === null => People::refusal($outbox['to_email']),
            $campaign['status'] === null => 'The campaign was deleted.',
            $campaign['status'] === 'cancelled' => 'The campaign was cancelled.',
            $campaign['status'] === 'paused' => self::PAUSED,
            default => People::refusal($outbox['to_email']),
        };
    }

    /**
     * Takes a mail out of the queue and out of the statistics; the step or campaign remembers why. A paused campaign makes
     * the mail anew when it goes on.
     */
    public static function withdraw(int $outboxId, string $reason): void
    {
        Db::tx(static function () use ($outboxId, $reason): void {
            $send = Db::one('SELECT * FROM email_sends WHERE outbox_id = ? FOR UPDATE', [$outboxId]);
            if ($send !== null && $send['kind'] === 'campaign') {
                $values = $reason === self::PAUSED ? ['status' => 'pending', 'handled_at' => null] : ['status' => 'skipped', 'reason' => mb_substr($reason, 0, 120)];
                Db::update('email_campaign_recipients', $values, ['campaign_id' => $send['source_id'], 'email' => $send['email']]);
            } elseif ($send !== null) {
                Db::update('email_flow_log', ['outcome' => 'skipped', 'detail' => $reason], ['run_id' => $send['run_id'], 'step_id' => $send['step_id']]);
            }
            Db::delete('email_sends', ['outbox_id' => $outboxId]);
            Db::delete('email_outbox', ['id' => $outboxId]);
        });
    }

    public static function delivered(array $outbox): void
    {
        Db::exec('UPDATE email_sends SET sent_at = NOW(), failed_at = NULL WHERE outbox_id = ?', [$outbox['id']]);
        Db::exec('UPDATE email_people SET failures = 0 WHERE email = ? AND failures > 0', [$outbox['to_email']]);
    }

    /** The mail was given up. Only a refusal of the address counts against the person, not a quota or a fault of the shop. */
    public static function failed(array $outbox, bool $isAddressRefused): void
    {
        Db::exec('UPDATE email_sends SET failed_at = NOW() WHERE outbox_id = ?', [$outbox['id']]);
        if ($isAddressRefused) {
            Db::exec('INSERT INTO email_people (email, failures) VALUES (?, 1) ON DUPLICATE KEY UPDATE failures = LEAST(failures + 1, 100)', [$outbox['to_email']]);
        }
    }
}
