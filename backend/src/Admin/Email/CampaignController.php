<?php
declare(strict_types=1);

namespace Gimt\Admin\Email;

use Gimt\Admin\Common\ListQuery;
use Gimt\Admin\Common\Write;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Email\Audience;
use Gimt\Email\Campaigns;
use Gimt\Email\Design;
use Gimt\Email\Flows\Clock;
use Gimt\Email\Presets;
use Gimt\Email\Preview;
use Gimt\Email\Rules;
use Gimt\Email\Stats;
use Gimt\Support\Format;

/** /admin/email/campaigns */
final class CampaignController
{
    private const STATES = ['draft', 'scheduled', 'sending', 'paused', 'sent', 'cancelled'];
    private const USE = ['type' => 'campaign', 'key' => null, 'is_service' => false];

    public function index(Request $request): Response
    {
        $list = ListQuery::from($request)
            ->search('c.name')
            ->filter('c.status', $request->enum('status', self::STATES))
            ->sort(['newest' => 'c.id DESC', 'name' => 'c.name, c.id'], 'newest');
        $rows = $list->rows('c.*', 'email_campaigns c');
        $ids = array_column($rows, 'id');
        $mails = $ids === [] ? [] : Stats::mails('source_id', ["s.kind = 'campaign' AND s.source_id IN (" . Db::in($ids) . ')', $ids]);
        $recipients = Db::pairs('SELECT campaign_id, COUNT(*) FROM email_campaign_recipients WHERE campaign_id IN (' . Db::in($ids) . ') GROUP BY campaign_id', $ids);
        return $list->page(
            array_map(static fn (array $row): array => self::shape($row) + ['recipients' => $recipients[$row['id']] ?? 0, 'mails' => $mails[$row['id']] ?? Stats::sum([])], $rows),
            $list->count('email_campaigns c'),
        );
    }

    /** GET /admin/email/campaign-starters */
    public function starters(): Response
    {
        $starters = Presets::campaigns();
        return Response::json(array_map(static fn (string $key, array $starter): array => ['key' => $key, 'name' => $starter[0], 'description' => $starter[1], 'icon' => $starter[2], 'design' => Output::doc($starter[3])], array_keys($starters), $starters));
    }

    /** POST {name, starter?} */
    public function store(Request $request): Response
    {
        $input = $request->validate(['name' => 'required|string|max:120', 'starter' => 'string|max:40|default:letter']);
        $design = Presets::campaigns()[$input['starter']][3] ?? throw ApiException::validation(['starter' => 'This design does not exist.']);
        $id = Write::run($request, 'email_campaign.create', null, "Created the campaign \"{$input['name']}\"", static fn (): int => Db::insert('email_campaigns', [
            'name' => $input['name'], 'design' => Design::clean($design, Campaigns::GROUPS, isDraft: true), 'rules' => Rules::EVERYBODY, 'created_by' => $request->admin['id'],
        ]));
        return Response::json(self::find($id), status: 201);
    }

    public function show(Request $request, int $id): Response
    {
        return Response::json(self::find($id));
    }

    /** PUT /{id} {name, design, segment_id, rules, per_minute, revision}: drafts only */
    public function update(Request $request, int $id): Response
    {
        $input = $request->validate(['name' => 'required|string|max:120', 'segment_id' => 'int', 'per_minute' => 'int|min:1|max:600|default:60', 'revision' => 'required|int']);
        if ($input['segment_id'] !== null && Db::value('SELECT 1 FROM email_segments WHERE id = ?', [$input['segment_id']]) === null) {
            throw ApiException::validation(['segment_id' => 'This audience no longer exists.']);
        }
        $row = ['design' => Design::clean(Input::json($request, 'design'), Campaigns::GROUPS, isDraft: true), 'rules' => Input::rules($request)] + array_diff_key($input, ['revision' => 1]);
        Write::run($request, 'email_campaign.update', $id, "Changed the campaign \"{$row['name']}\"", static function () use ($id, $row, $input): void {
            $campaign = Db::one('SELECT status, revision FROM email_campaigns WHERE id = ? FOR UPDATE', [$id]) ?? throw ApiException::notFound('This campaign no longer exists.');
            if ($campaign['status'] !== 'draft') {
                throw ApiException::conflict($campaign['status'] === 'scheduled' ? 'This campaign is already scheduled. Cancel the date first, then you can change it.' : 'This campaign has already been sent. Duplicate it to use it again.');
            }
            if ($campaign['revision'] !== $input['revision']) {
                throw ApiException::conflict('Somebody else has saved this campaign in the meantime. Load it again to see the changes.');
            }
            Db::update('email_campaigns', $row + ['revision' => $campaign['revision'] + 1], ['id' => $id]);
        });
        return Response::json(self::find($id));
    }

    public function destroy(Request $request, int $id): Response
    {
        $name = Write::find('email_campaigns', $id, 'campaign')['name'];
        Write::run($request, 'email_campaign.delete', $id, "Deleted the campaign \"$name\"", static function () use ($id): void {
            $status = Db::value('SELECT status FROM email_campaigns WHERE id = ? FOR UPDATE', [$id]);
            if (in_array($status, ['scheduled', 'sending', 'paused'], true)) {
                throw ApiException::conflict('Cancel the campaign before you delete it.');
            }
            // email_sends stays: the unsubscribe links of mails already delivered and the weekly limit need it.
            Db::delete('email_link_clicks', ['kind' => 'campaign', 'source_id' => $id]);
            Db::delete('email_campaigns', ['id' => $id]);
        });
        return Response::json(['ok' => true]);
    }

    /** POST /{id}/schedule {at?}: "2026-12-31T10:00" in Indian time; without it sending begins within a minute */
    public function schedule(Request $request, int $id): Response
    {
        $at = $request->validate(['at' => 'datetime'])['at'];
        $campaign = Write::find('email_campaigns', $id, 'campaign');
        Preview::assertSize(Format::json($campaign['design']), self::USE);
        Write::run($request, 'email_campaign.schedule', $id, "Scheduled the campaign \"{$campaign['name']}\" for " . ($at ?? 'now'), static fn () => Campaigns::schedule($id, $at));
        return Response::json(self::find($id));
    }

    public function pause(Request $request, int $id): Response
    {
        return self::change($request, $id, 'pause', 'Paused', Campaigns::pause(...));
    }

    public function resume(Request $request, int $id): Response
    {
        return self::change($request, $id, 'resume', 'Continued', Campaigns::resume(...));
    }

    public function cancel(Request $request, int $id): Response
    {
        return self::change($request, $id, 'cancel', 'Cancelled', Campaigns::cancel(...));
    }

    public function duplicate(Request $request, int $id): Response
    {
        $campaign = Write::find('email_campaigns', $id, 'campaign');
        $newId = Write::run($request, 'email_campaign.create', null, "Duplicated the campaign \"{$campaign['name']}\"", static fn (): int => Db::insert('email_campaigns', [
            'name' => mb_substr("Copy of {$campaign['name']}", 0, 120), 'created_by' => $request->admin['id'],
        ] + array_intersect_key($campaign, array_flip(['design', 'segment_id', 'rules', 'per_minute']))));
        return Response::json(self::find($newId), status: 201);
    }

    /** GET /{id}/recipients ?status=pending|sent|skipped &result=opened|clicked|unsubscribed|failed &q= */
    public function recipients(Request $request, int $id): Response
    {
        Write::find('email_campaigns', $id, 'campaign');
        $result = $request->enum('result', ['opened', 'clicked', 'unsubscribed', 'failed']);
        $list = ListQuery::from($request)
            ->where('r.campaign_id = ?', [$id])
            ->filter('r.status', $request->enum('status', ['pending', 'sent', 'skipped']))
            ->search('r.email', 'u.name')
            ->sort(['email' => 'r.email', 'newest' => 'r.handled_at DESC, r.email'], 'email');
        if ($result !== null) {
            $list->where("s.{$result}_at IS NOT NULL");
        }
        return $list->respond(
            'r.email, r.user_id, r.status, r.reason, u.name, s.sent_at, s.failed_at, s.opened_at, s.clicked_at, s.unsubscribed_at',
            "email_campaign_recipients r LEFT JOIN users u ON u.id = r.user_id LEFT JOIN email_sends s ON s.kind = 'campaign' AND s.source_id = r.campaign_id AND s.email = r.email",
            static fn (array $row): array => array_map(Format::iso(...), array_intersect_key($row, array_flip(['sent_at', 'failed_at', 'opened_at', 'clicked_at', 'unsubscribed_at']))) + $row,
        );
    }

    public function stats(Request $request, int $id): Response
    {
        Write::find('email_campaigns', $id, 'campaign');
        return Response::json(Stats::campaign($id));
    }

    private static function change(Request $request, int $id, string $action, string $verb, callable $change): Response
    {
        $name = Write::find('email_campaigns', $id, 'campaign')['name'];
        Write::run($request, "email_campaign.$action", $id, "$verb the campaign \"$name\"", static fn () => $change($id));
        return Response::json(self::find($id));
    }

    /** Campaign */
    private static function find(int $id): array
    {
        $row = Write::find('email_campaigns', $id, 'campaign');
        $design = Format::json($row['design']);
        try {
            Design::clean($design, Campaigns::GROUPS);
            $problems = [];
        } catch (ApiException $e) {
            $problems = $e->fields;
        }
        return self::shape($row) + [
            'design' => Output::doc($design),
            'rules' => Format::json($row['rules']),
            'problems' => (object) $problems,
            'warnings' => Design::warnings($design),
            'audience' => Audience::count(Campaigns::audience($row)),
            'recipients' => Db::value('SELECT COUNT(*) FROM email_campaign_recipients WHERE campaign_id = ?', [$id]),
            'quiet_until' => Clock::quietUntil()?->format(DATE_ATOM),
        ];
    }

    private static function shape(array $row): array
    {
        return [
            'id' => $row['id'],
            'name' => $row['name'],
            'subject' => Format::json($row['design'])['subject'],
            'status' => $row['status'],
            'segment_id' => $row['segment_id'],
            'per_minute' => $row['per_minute'],
            'revision' => $row['revision'],
            'scheduled_at' => Format::iso($row['scheduled_at']),
            'started_at' => Format::iso($row['started_at']),
            'finished_at' => Format::iso($row['finished_at']),
            'created_at' => Format::iso($row['created_at']),
            'updated_at' => Format::iso($row['updated_at']),
        ];
    }
}
