<?php
declare(strict_types=1);

namespace Gimt\Admin\Email;

use Gimt\Admin\Common\Write;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Email\Audience;
use Gimt\Support\Format;

/** /admin/email/segments: groups of people for campaigns. They are always looked up anew. */
final class SegmentController
{
    private const SAMPLE = 8;

    public function index(): Response
    {
        return Response::json(array_map(self::shape(...), Db::all('SELECT * FROM email_segments ORDER BY name, id')));
    }

    public function store(Request $request): Response
    {
        $row = self::input($request);
        $id = Write::run($request, 'email_segment.create', null, "Created the audience \"{$row['name']}\"", static fn (): int => Db::insert('email_segments', $row));
        return Response::json(self::shape(Write::find('email_segments', $id, 'audience')), status: 201);
    }

    public function update(Request $request, int $id): Response
    {
        Write::find('email_segments', $id, 'audience');
        $row = self::input($request);
        Write::run($request, 'email_segment.update', $id, "Changed the audience \"{$row['name']}\"", static fn (): int => Db::update('email_segments', $row, ['id' => $id]));
        return Response::json(self::shape(Write::find('email_segments', $id, 'audience')));
    }

    public function destroy(Request $request, int $id): Response
    {
        ['name' => $name, 'rules' => $rules] = Write::find('email_segments', $id, 'audience');
        Write::run($request, 'email_segment.delete', $id, "Deleted the audience \"$name\"", static function () use ($id, $name, $rules): void {
            // Campaigns that are over cannot choose another audience; they keep a copy of its rules.
            Db::exec("UPDATE email_campaigns SET rules = ?, segment_id = NULL, updated_at = updated_at WHERE segment_id = ? AND status IN ('sent', 'cancelled')", [$rules, $id]);
            $campaign = Db::value('SELECT name FROM email_campaigns WHERE segment_id = ? LIMIT 1', [$id]);
            if ($campaign !== null) {
                throw ApiException::conflict("The campaign \"$campaign\" uses \"$name\". Choose another audience there first.");
            }
            Db::delete('email_segments', ['id' => $id]);
        });
        return Response::json(['ok' => true]);
    }

    /** POST /admin/email/audience {rules}: how many people that would be now, and a few of them */
    public function audience(Request $request): Response
    {
        $rules = Input::rules($request);
        $people = array_map(static fn (array $row): array => ['state' => $row['state'] ?: null] + $row, Audience::sample($rules, self::SAMPLE));
        return Response::json(['count' => Audience::count($rules), 'sample' => $people]);
    }

    private static function input(Request $request): array
    {
        return $request->validate(['name' => 'required|string|max:120']) + ['rules' => Input::rules($request)];
    }

    /** Segment */
    private static function shape(array $row): array
    {
        $rules = Format::json($row['rules']);
        return ['id' => $row['id'], 'name' => $row['name'], 'rules' => $rules, 'count' => Audience::count($rules), 'updated_at' => Format::iso($row['updated_at'])];
    }
}
