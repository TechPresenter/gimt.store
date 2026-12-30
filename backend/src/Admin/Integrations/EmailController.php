<?php
declare(strict_types=1);

namespace Gimt\Admin\Integrations;

use Gimt\Admin\Common\ListQuery;
use Gimt\Core\ApiException;
use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\RateLimiter;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Audit;
use Gimt\Support\Format;
use Gimt\Support\Integrations;
use Gimt\Support\Mailer;
use Gimt\Support\MailServerException;
use Gimt\Support\Smtp;

/** /admin/settings/email: the mail server, its DNS entries and the queue. */
final class EmailController
{
    private const LOCAL = ['localhost', '127.0.0.1', '::1'];
    private const RETRY_DAYS = 7;

    /** EmailServer in admin.ts */
    public function show(Request $request): Response
    {
        $config = (Integrations::row('smtp') ?? Integrations::get('smtp'))['config'];
        $inForce = Integrations::mailer();
        return Response::json([
            'connection' => Integrations::describe('smtp', ['pass'], SuperAdmin::is($request)),
            'settings' => [
                'provider' => $config['provider'] ?? 'custom',
                'host' => $config['host'] ?? '',
                'port' => (int) ($config['port'] ?? 587),
                'encryption' => $config['encryption'] ?? 'tls',
                'user' => $config['user'] ?? '',
                'from' => $config['from'] ?? '',
                'from_name' => $config['from_name'] ?? '',
                'reply_to' => $config['reply_to'] ?? '',
            ],
            'in_force' => array_intersect_key($inForce, ['driver' => 1, 'host' => 1, 'from' => 1, 'from_name' => 1, 'reply_to' => 1]),
            'queue' => self::queue(),
        ]);
    }

    public function update(Request $request): Response
    {
        SuperAdmin::required($request);
        $input = self::read($request);
        $server = self::server($input);
        $config = array_diff_key($input, ['pass' => 1, 'is_active' => 1]);
        Db::tx(static function () use ($request, $input, $server, $config): void {
            Integrations::save('smtp', $config, ['pass' => $server['pass']], $input['is_active']);
            Audit::log($request, 'integration.update', 'integration', 'smtp', "Saved the mail server {$config['host']}" . ($input['is_active'] ? '' : ' (switched off)') . ($input['pass'] === null ? '' : ' with a new password'), $config);
        });
        return $this->show($request);
    }

    public function destroy(Request $request): Response
    {
        SuperAdmin::required($request);
        Db::tx(static function () use ($request): void {
            Integrations::remove('smtp');
            Audit::log($request, 'integration.delete', 'integration', 'smtp', 'Removed the mail server and its password');
        });
        return $this->show($request);
    }

    /** POST …/check {the form, saved or not} connects and logs in, and sends nothing. */
    public function check(Request $request): Response
    {
        SuperAdmin::required($request);
        $input = self::read($request);
        $server = self::server($input);
        RateLimiter::hit('check-email', (string) $request->admin['id'], 20, 600);
        try {
            Smtp::check($server);
            $result = ['ok' => true, 'message' => "Connected to {$server['host']}" . ($server['user'] === '' ? '.' : ' and logged in.') . ' Nothing was sent.'];
        } catch (MailServerException $e) {
            $result = ['ok' => false, 'message' => $e->getMessage()];
        }
        $stored = Integrations::row('smtp');
        if ($stored !== null && $stored['config'] == array_diff_key($input, ['pass' => 1, 'is_active' => 1]) && $stored['secrets'] == array_filter(['pass' => $server['pass']])) {
            Integrations::checked('smtp', $result['ok'], $result['message']);
        }
        return Response::json($result);
    }

    /** GET …/dns ?domain= &selector= */
    public function dns(Request $request): Response
    {
        $server = Integrations::mailer();
        $domain = strtolower($request->query('domain') ?? substr(strrchr($server['from'], '@') ?: '@', 1));
        $selector = $request->query('selector');
        if (!preg_match('/^(?=.{4,253}$)([a-z0-9-]{1,63}\.)+[a-z]{2,63}$/', $domain)) {
            throw ApiException::validation(['domain' => 'Enter a domain such as gimt.store.']);
        }
        if ($selector !== null && !preg_match('/^[a-zA-Z0-9._-]{1,63}$/', $selector)) {
            throw ApiException::validation(['selector' => 'The name contains letters, numbers and hyphens only.']);
        }
        RateLimiter::hit('mail-dns', (string) $request->admin['id'], 30, 600);
        return Response::json(['domain' => $domain, 'records' => (new MailDns())->check($domain, $server['host'], $selector)]);
    }

    /** GET …/queue ?status= &q= */
    public function mails(Request $request): Response
    {
        return ListQuery::from($request)
            ->search('to_email', 'subject')
            ->filter('status', $request->enum('status', ['queued', 'sent', 'failed']))
            ->sort(['newest' => 'id DESC'], 'newest')
            ->respond('id, to_email, subject, status, attempts, error, created_at, sent_at', 'email_outbox', static fn (array $row): array => [
                'id' => $row['id'],
                'to' => $row['to_email'],
                'subject' => $row['subject'],
                'status' => $row['status'],
                'attempts' => $row['attempts'],
                'error' => $row['error'],
                'created_at' => Format::iso($row['created_at']),
                'sent_at' => Format::iso($row['sent_at']),
            ]);
    }

    /** POST …/queue/retry {id?} queues one failed mail again, or all of the last days. */
    public function retry(Request $request): Response
    {
        $id = $request->validate(['id' => 'int|min:1'])['id'];
        $count = Db::tx(static function () use ($request, $id): int {
            $count = $id === null
                ? Mailer::retryFailed(self::RETRY_DAYS)
                : Db::exec("UPDATE email_outbox SET status = 'queued', attempts = 0, error = NULL, created_at = NOW(), next_at = NOW() WHERE id = ? AND status = 'failed'", [$id]);
            if ($count > 0) {
                Audit::log($request, 'email.retry', 'email', $id, $id === null ? "Queued $count failed e-mails again" : 'Queued a failed e-mail again');
            }
            return $count;
        });
        return Response::json(['queued' => $count, 'message' => $count === 0 ? 'There was nothing to send again.' : ($count === 1 ? 'The e-mail goes out within a minute.' : "$count e-mails go out within the next minutes.")]);
    }

    private static function read(Request $request): array
    {
        $input = $request->validate([
            'provider' => 'required|in:gmail,zoho,hostinger,outlook,ses,brevo,custom',
            'host' => 'required|string|max:190',
            'port' => 'required|int|min:1|max:65535',
            'encryption' => 'required|in:tls,ssl,none',
            'user' => 'string|max:190',
            'pass' => 'raw|max:255',
            'from' => 'required|email',
            'from_name' => 'required|string|max:80',
            'reply_to' => 'email',
            'is_active' => 'bool',
        ]);
        $input['host'] = strtolower($input['host']);
        $isLocal = in_array($input['host'], self::LOCAL, true);
        if (!$isLocal && !preg_match('/^(?=.{4,190}$)([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z0-9-]{2,}$/', $input['host'])) {
            throw ApiException::validation(['host' => 'Enter only the server name, for example smtp.gmail.com.']);
        }
        if ($input['encryption'] === 'none' && !$isLocal && $input['user'] !== null) {
            throw ApiException::validation(['encryption' => 'Without encryption the password could be read on the way. Choose STARTTLS or SSL.']);
        }
        foreach (['user', 'reply_to'] as $optional) {
            $input[$optional] ??= '';
        }
        return $input;
    }

    /** The whole server entry. A blank password means the stored one, but only for the server it was entered for. */
    private static function server(array $input): array
    {
        $stored = Integrations::row('smtp') ?? Integrations::get('smtp');
        $isSame = ($stored['config']['host'] ?? null) === $input['host'] && ($stored['config']['user'] ?? null) === $input['user'];
        $password = $input['pass'] ?? ($isSame ? $stored['secrets']['pass'] ?? '' : '');
        if ($password === '' && $input['user'] !== '') {
            throw ApiException::validation(['pass' => ($stored['secrets']['pass'] ?? '') === '' ? 'Enter the password.' : 'Enter the password again, because the server or the user name has changed.']);
        }
        return ['pass' => $password] + $input;
    }

    private static function queue(): array
    {
        $counts = Db::one(
            "SELECT COALESCE(SUM(status = 'queued'), 0) AS waiting, COALESCE(SUM(status = 'sent' AND sent_at >= CURDATE()), 0) AS sent_today,
                    COALESCE(SUM(status = 'failed' AND created_at > NOW() - INTERVAL ? DAY), 0) AS failed, MIN(CASE WHEN status = 'queued' THEN created_at END) AS waiting_since
             FROM email_outbox",
            [self::RETRY_DAYS],
        );
        return [
            'waiting' => (int) $counts['waiting'],
            'sent_today' => (int) $counts['sent_today'],
            'failed' => (int) $counts['failed'],
            'waiting_since' => Format::iso($counts['waiting_since']),
            // On a live server mails wait at most a minute. In development nobody runs cron.
            'is_stuck' => $counts['waiting_since'] !== null && strtotime($counts['waiting_since']) < time() - 900 && !Config::isLocal(),
        ];
    }
}
