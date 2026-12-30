<?php
declare(strict_types=1);

namespace Gimt\Admin\Email;

use Gimt\Admin\Common\ListQuery;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Format;
use Gimt\Support\Mailer;

/** /admin/email/log: every mail the shop has written, and what became of it. */
final class LogController
{
    private const COLUMNS = "m.id, m.to_email, m.to_name, m.subject, m.status, m.attempts, m.error, m.created_at, m.sent_at, COALESCE(s.kind, 'shop') AS kind, s.source_id, COALESCE(f.name, c.name) AS source_name, s.opened_at, s.clicked_at";
    private const FROM = "email_outbox m LEFT JOIN email_sends s ON s.outbox_id = m.id LEFT JOIN email_flows f ON s.kind = 'flow' AND f.id = s.source_id LEFT JOIN email_campaigns c ON s.kind = 'campaign' AND c.id = s.source_id";

    /** GET /log ?status= &kind=shop|flow|campaign &q= */
    public function index(Request $request): Response
    {
        $kind = $request->enum('kind', ['shop', 'flow', 'campaign']);
        $list = ListQuery::from($request)
            ->search('m.to_email', 'm.subject')
            ->filter('m.status', $request->enum('status', ['queued', 'sent', 'failed']));
        if ($kind !== null) {
            $list->where($kind === 'shop' ? 's.id IS NULL' : 's.kind = ?', $kind === 'shop' ? [] : [$kind]);
        }
        return $list->sort(['newest' => 'm.id DESC'], 'newest')->respond(self::COLUMNS, self::FROM, self::present(...));
    }

    /**
     * GET /log/{id}: the mail itself. Links that sign somebody in or change a password are made useless, also while the mail
     * still waits, and the picture that counts readers is left out: a look at the log is no reader.
     */
    public function show(Request $request, int $id): Response
    {
        $row = Db::one('SELECT ' . self::COLUMNS . ', m.html, m.text FROM ' . self::FROM . ' WHERE m.id = ?', [$id])
            ?? throw ApiException::notFound('This e-mail is no longer in the log.');
        return Response::json(self::present($row) + ['html' => preg_replace('~<img[^>]+/email/o/[^>]*>~', '', (string) Mailer::withoutTokens($row['html'])), 'text' => Mailer::withoutTokens($row['text'])]);
    }

    private static function present(array $row): array
    {
        return [
            'id' => $row['id'],
            'to' => $row['to_email'],
            'name' => $row['to_name'],
            'subject' => $row['subject'],
            'status' => $row['status'],
            'attempts' => $row['attempts'],
            'error' => $row['error'],
            'created_at' => Format::iso($row['created_at']),
            'sent_at' => Format::iso($row['sent_at']),
            'kind' => $row['kind'],
            'source' => $row['source_name'] === null ? null : ['id' => $row['source_id'], 'name' => $row['source_name']],
            'opened_at' => Format::iso($row['opened_at']),
            'clicked_at' => Format::iso($row['clicked_at']),
        ];
    }
}
