<?php
declare(strict_types=1);

namespace Gimt\Admin\Security;

use Gimt\Admin\Common\ListQuery;
use Gimt\Admin\Common\Write;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Security\Alerts;
use Gimt\Security\Incidents;
use Gimt\Security\Security;
use Gimt\Support\Audit;
use Gimt\Support\Format;

/** /admin/security/incidents and /admin/security/alerts */
final class IncidentController
{
    private const COLUMNS = 'i.*, reporter.name AS reporter, resolver.name AS resolver';
    private const FROM = 'security_incidents i LEFT JOIN users reporter ON reporter.id = i.reported_by LEFT JOIN users resolver ON resolver.id = i.resolved_by';
    private const TEXT = 'text|max:1000';

    /** GET ?state=open|resolved&page → SecurityIncident[] */
    public function index(Request $request): Response
    {
        return ListQuery::from($request)
            ->search('i.title', 'i.text', 'i.note')
            ->filter('i.state', $request->enum('state', ['open', 'resolved']))
            ->sort(['newest' => 'i.last_at DESC, i.id DESC'], 'newest')
            ->respond(self::COLUMNS, self::FROM, self::shape(...));
    }

    /** POST {title, text?, severity}: something that a person has noticed */
    public function store(Request $request): Response
    {
        $input = $request->validate(['title' => 'required|string|min:3|max:190', 'text' => self::TEXT, 'severity' => 'required|in:' . implode(',', Incidents::SEVERITIES)]);
        $id = Write::run($request, 'security_incident.create', null, "Reported: {$input['title']}", static fn (): int => Db::insert('security_incidents', $input + ['kind' => 'manual', 'reported_by' => $request->admin['id']]));
        Alerts::send($id);
        return self::one($id);
    }

    /** PATCH {state?, note?} */
    public function update(Request $request, int $id): Response
    {
        $input = array_filter(
            $request->validate(['state' => 'in:open,resolved', 'note' => self::TEXT], partial: true),
            static fn (mixed $value, string $field): bool => $value !== null || $field === 'note',
            ARRAY_FILTER_USE_BOTH,
        );
        Write::unique(['uq_security_incidents_open' => ['state', 'The same thing has happened again and has an open entry already.']], static fn (): mixed => Db::tx(static function () use ($request, $id, $input): void {
            $incident = Db::one('SELECT * FROM security_incidents WHERE id = ? FOR UPDATE', [$id]) ?? throw ApiException::notFound('This incident no longer exists.');
            $state = $input['state'] ?? $incident['state'];
            if ($state !== $incident['state']) {
                $isOpen = $state === 'open';
                $input += [
                    'open_key' => $isOpen ? Incidents::openKey($incident['kind'], $incident['topic']) : null,
                    'resolved_by' => $isOpen ? null : $request->admin['id'],
                    'resolved_at' => $isOpen ? null : date('Y-m-d H:i:s'),
                ];
            }
            Db::update('security_incidents', $input, ['id' => $id]);
            $verb = $state === $incident['state'] ? 'Wrote a note on' : ($state === 'open' ? 'Opened again' : 'Marked as done');
            Audit::log($request, 'security_incident.update', 'security_incident', $id, "$verb: {$incident['title']}");
        }));
        return self::one($id);
    }

    /** SecurityAlerts */
    public function alerts(Request $request): Response
    {
        return Response::json(Alerts::settings() + ['mail_ready' => Security::mailReady()]);
    }

    /** PUT {from, emails} */
    public function saveAlerts(Request $request): Response
    {
        $input = $request->validate(['from' => 'required|in:never,' . implode(',', Incidents::SEVERITIES), 'emails' => 'array|max:10', 'emails.*' => 'required|email']);
        $input['emails'] = array_values(array_unique($input['emails']));
        Db::tx(static function () use ($request, $input): void {
            Audit::compare(Alerts::settings(), $input);
            Alerts::save($input);
            Audit::log($request, 'security.alerts', 'security', null, $input['from'] === 'never' ? 'Switched the security alerts off' : 'Changed who gets security alerts');
        });
        return $this->alerts($request);
    }

    private static function one(int $id): Response
    {
        return Response::json(self::shape(Db::one('SELECT ' . self::COLUMNS . ' FROM ' . self::FROM . ' WHERE i.id = ?', [$id])));
    }

    /** SecurityIncident */
    private static function shape(array $row): array
    {
        return [
            'reported_by' => $row['reporter'],
            'resolved_by' => $row['resolver'],
            'created_at' => Format::iso($row['created_at']),
            'last_at' => Format::iso($row['last_at']),
            'resolved_at' => Format::iso($row['resolved_at']),
        ] + array_intersect_key($row, array_flip(['id', 'kind', 'severity', 'title', 'text', 'times', 'state', 'note']));
    }
}
