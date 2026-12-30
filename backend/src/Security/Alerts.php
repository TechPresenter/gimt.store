<?php
declare(strict_types=1);

namespace Gimt\Security;

use Gimt\Core\Db;
use Gimt\Core\RateLimiter;
use Gimt\Support\Mailer;
use Gimt\Support\MailTemplates;
use Gimt\Support\Notifier;

/** Tells Super Admins about incidents: the bell of the panel and e-mail, at most once an hour for each incident. */
final class Alerts
{
    private const DEFAULTS = ['from' => 'medium', 'emails' => []];
    private const PAGE = '/admin/security/incidents';
    /** An attack from many addresses makes many incidents. After this many mails in an hour the panel has to do. */
    private const MAILS_PER_HOUR = 10;

    /** @return array{from: 'low'|'medium'|'high'|'never', emails: list<string>} */
    public static function settings(): array
    {
        return Security::options('alerts', self::DEFAULTS);
    }

    public static function save(array $settings): void
    {
        Security::saveOptions('alerts', array_intersect_key($settings, self::DEFAULTS));
    }

    /** Called for every new or repeated incident; decides by itself whether it is time for an alert. */
    public static function send(int $incidentId): void
    {
        ['from' => $from, 'emails' => $emails] = self::settings();
        $incident = Db::one('SELECT * FROM security_incidents WHERE id = ?', [$incidentId]);
        $rank = array_flip(Incidents::SEVERITIES);
        if ($incident === null || $from === 'never' || $rank[$incident['severity']] < $rank[$from]) {
            return;
        }
        // Whoever moves the time sends the alert, so two requests at once send one.
        if (Db::exec('UPDATE security_incidents SET alerted_at = NOW() WHERE id = ? AND (alerted_at IS NULL OR alerted_at <= NOW() - INTERVAL 1 HOUR)', [$incidentId]) === 0) {
            return;
        }
        Notifier::add('security', $incident['title'], $incident['text'], self::PAGE);

        $facts = array_filter([
            'What happened' => $incident['text'],
            'How serious' => ucfirst($incident['severity']),
            'How often' => $incident['times'] > 1 ? "{$incident['times']} times since " . date('j M, H:i', strtotime($incident['created_at'])) : null,
            'Time' => date('j M Y, H:i'),
        ]);
        if (!RateLimiter::allow('security-mail', 'all', self::MAILS_PER_HOUR - 1, 3600)) {
            if (!RateLimiter::allow('security-mail-last', 'all', 1, 3600)) {
                return;
            }
            $facts['Please note'] = 'There are many incidents at the moment. For the next hour, further ones are shown only in the admin panel.';
        }
        $mail = MailTemplates::staffAlert("Security: {$incident['title']}", $facts, self::PAGE);
        foreach ($emails ?: Db::column("SELECT email FROM users WHERE role = 'super_admin' AND status = 'active'") as $email) {
            Mailer::queue($email, null, $mail);
        }
    }
}
