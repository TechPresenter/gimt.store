<?php
declare(strict_types=1);

namespace Gimt\Email;

use Gimt\Admin\Common\Sales;
use Gimt\Core\Db;

/** Numbers of flows and campaigns. Rates are left to the screens; "queued" is what the others are a part of. */
final class Stats
{
    private const MAILS = 'COUNT(*) AS queued, COALESCE(SUM(s.sent_at IS NOT NULL), 0) AS delivered, COALESCE(SUM(s.failed_at IS NOT NULL), 0) AS failed, COALESCE(SUM(s.opened_at IS NOT NULL), 0) AS opened,
        COALESCE(SUM(s.clicked_at IS NOT NULL), 0) AS clicked, COALESCE(SUM(s.unsubscribed_at IS NOT NULL), 0) AS unsubscribed';
    private const ORDERS = 'FROM email_orders eo JOIN email_sends s ON s.id = eo.send_id JOIN orders o ON o.id = eo.order_id WHERE ' . Sales::COUNTED;
    private const NO_MAILS = ['queued' => 0, 'delivered' => 0, 'failed' => 0, 'opened' => 0, 'clicked' => 0, 'unsubscribed' => 0, 'orders' => 0, 'revenue' => 0.0];

    /**
     * Mails by any column of email_sends, with the orders credited to them.
     *
     * @param 'step_id'|'source_id' $by
     * @param array{string, list<mixed>} $where condition on email_sends s
     * @return array<string|int, array> MailNumbers
     */
    public static function mails(string $by, array $where): array
    {
        [$sql, $params] = $where;
        $numbers = [];
        foreach (Db::all("SELECT s.$by AS name, " . self::MAILS . " FROM email_sends s WHERE $sql GROUP BY s.$by", $params) as $row) {
            $numbers[$row['name']] = array_map(intval(...), array_diff_key($row, ['name' => 1])) + self::NO_MAILS;
        }
        foreach (Db::all("SELECT s.$by AS name, COUNT(*) AS orders, SUM(" . Sales::REVENUE . ') AS revenue ' . self::ORDERS . " AND $sql GROUP BY s.$by", $params) as $row) {
            $numbers[$row['name']] = ['orders' => $row['orders'], 'revenue' => round((float) $row['revenue'], 2)] + $numbers[$row['name']];
        }
        return $numbers;
    }

    /** @param list<array> $numbers MailNumbers */
    public static function sum(array $numbers): array
    {
        $sum = self::NO_MAILS;
        foreach ($numbers as $row) {
            foreach ($sum as $key => $value) {
                $sum[$key] = $value + $row[$key];
            }
        }
        return ['revenue' => round($sum['revenue'], 2)] + $sum;
    }

    /** @return array FlowStats */
    public static function flow(int $id, ?int $days): array
    {
        $since = $days === null ? '' : ' AND %s >= NOW() - INTERVAL ? DAY';
        $params = $days === null ? [$id] : [$id, $days];
        $mails = self::mails('step_id', ["s.kind = 'flow' AND s.source_id = ?" . sprintf($since, 's.created_at'), $params]);
        $steps = [];
        foreach (Db::all('SELECT step_id, outcome, COUNT(*) AS n FROM email_flow_log WHERE flow_id = ?' . sprintf($since, 'created_at') . ' GROUP BY step_id, outcome', $params) as $row) {
            $steps[$row['step_id']]['outcomes'][$row['outcome']] = $row['n'];
        }
        foreach (Db::pairs("SELECT step_id, COUNT(*) FROM email_flow_runs WHERE flow_id = ? AND status = 'active' AND step_id IS NOT NULL GROUP BY step_id", [$id]) as $step => $count) {
            $steps[$step]['here_now'] = $count;
        }
        foreach ($mails as $step => $numbers) {
            $steps[$step]['mails'] = $numbers;
        }
        $runs = Db::pairs('SELECT status, COUNT(*) FROM email_flow_runs WHERE flow_id = ?' . sprintf($since, 'created_at') . ' GROUP BY status', $params);
        return [
            'days' => $days,
            'people' => $runs + ['active' => 0, 'done' => 0, 'goal' => 0, 'stopped' => 0, 'failed' => 0, 'refused' => 0],
            'mails' => self::sum($mails),
            'steps' => (object) array_map(static fn (array $step): array => ['outcomes' => (object) ($step['outcomes'] ?? [])] + $step + ['here_now' => 0, 'mails' => null], $steps),
            'timeline' => self::flowDays($id, $days ?? 90),
            'links' => self::links('flow', $id),
        ];
    }

    /** @return list<array{date: string, entered: int, goal: int, mails: int}> without gaps */
    private static function flowDays(int $id, int $days): array
    {
        $count = static fn (string $sql): array => Db::pairs($sql, [$id, $days - 1]);
        $entered = $count("SELECT DATE(created_at), COUNT(*) FROM email_flow_runs WHERE flow_id = ? AND status <> 'refused' AND created_at >= CURDATE() - INTERVAL ? DAY GROUP BY 1");
        $goal = $count("SELECT DATE(ended_at), COUNT(*) FROM email_flow_runs WHERE flow_id = ? AND status = 'goal' AND ended_at >= CURDATE() - INTERVAL ? DAY GROUP BY 1");
        $mails = $count("SELECT DATE(created_at), COUNT(*) FROM email_sends WHERE kind = 'flow' AND source_id = ? AND created_at >= CURDATE() - INTERVAL ? DAY GROUP BY 1");
        $rows = [];
        for ($i = $days - 1; $i >= 0; $i--) {
            $date = date('Y-m-d', strtotime("-$i days"));
            $rows[] = ['date' => $date, 'entered' => $entered[$date] ?? 0, 'goal' => $goal[$date] ?? 0, 'mails' => $mails[$date] ?? 0];
        }
        return $rows;
    }

    /** @return array CampaignStats */
    public static function campaign(int $id): array
    {
        $recipients = Db::pairs('SELECT status, COUNT(*) FROM email_campaign_recipients WHERE campaign_id = ? GROUP BY status', [$id]) + ['pending' => 0, 'sent' => 0, 'skipped' => 0];
        return [
            'recipients' => $recipients + ['total' => array_sum($recipients)],
            'skipped' => array_map(static fn (string $reason, int $count): array => ['reason' => $reason, 'count' => $count], ...self::columns(Db::pairs(
                "SELECT COALESCE(reason, ''), COUNT(*) AS n FROM email_campaign_recipients WHERE campaign_id = ? AND status = 'skipped' GROUP BY 1 ORDER BY n DESC",
                [$id],
            ))),
            'mails' => self::sum(self::mails('source_id', ["s.kind = 'campaign' AND s.source_id = ?", [$id]])),
            'timeline' => Db::all(
                "SELECT DATE_FORMAT(at, '%Y-%m-%dT%H:00:00+05:30') AS at, CAST(SUM(opened) AS SIGNED) AS opened, CAST(SUM(clicked) AS SIGNED) AS clicked FROM (
                    SELECT opened_at AS at, 1 AS opened, 0 AS clicked FROM email_sends WHERE kind = 'campaign' AND source_id = ? AND opened_at IS NOT NULL
                    UNION ALL SELECT clicked_at, 0, 1 FROM email_sends WHERE kind = 'campaign' AND source_id = ? AND clicked_at IS NOT NULL
                 ) x GROUP BY 1 ORDER BY 1 LIMIT 168",
                [$id, $id],
            ),
            'links' => self::links('campaign', $id),
        ];
    }

    /** @return array{list<string>, list<int>} */
    private static function columns(array $pairs): array
    {
        return [array_map(strval(...), array_keys($pairs)), array_values($pairs)];
    }

    /** @return list<array{url: string, step_id: string, clicks: int}> the most clicked first */
    private static function links(string $kind, int $id): array
    {
        $rows = Db::all('SELECT l.url, c.step_id, c.clicks FROM email_link_clicks c JOIN email_links l ON l.id = c.link_id WHERE c.kind = ? AND c.source_id = ? ORDER BY c.clicks DESC, l.id LIMIT 30', [$kind, $id]);
        return array_map(static fn (array $row): array => ['url' => Links::label($row['url'])] + $row, $rows);
    }

    /** The last 30 days of the whole studio. @return array EmailOverview without the lists */
    public static function overview(): array
    {
        $recent = "s.is_marketing = 1 AND s.created_at >= NOW() - INTERVAL 30 DAY";
        return [
            'mails' => self::sum(self::mails('source_id', [$recent, []])),
            'audience' => Audience::count(Rules::EVERYBODY),
            'waiting' => Db::value("SELECT COUNT(*) FROM email_outbox WHERE status = 'queued'"),
            'failed' => Db::value("SELECT COUNT(*) FROM email_outbox WHERE status = 'failed' AND created_at >= NOW() - INTERVAL 7 DAY"),
            'people_in_flows' => Db::value("SELECT COUNT(*) FROM email_flow_runs WHERE status = 'active'"),
            'timeline' => self::days(),
        ];
    }

    /** @return list<array{date: string, delivered: int, opened: int, clicked: int}> */
    private static function days(): array
    {
        $found = array_column(Db::all(
            'SELECT DATE(created_at) AS date, CAST(SUM(sent_at IS NOT NULL) AS SIGNED) AS delivered, CAST(SUM(opened_at IS NOT NULL) AS SIGNED) AS opened, CAST(SUM(clicked_at IS NOT NULL) AS SIGNED) AS clicked
             FROM email_sends WHERE is_marketing = 1 AND created_at >= CURDATE() - INTERVAL 29 DAY GROUP BY 1',
        ), null, 'date');
        return array_map(static function (int $ago) use ($found): array {
            $date = date('Y-m-d', strtotime("-$ago days"));
            return $found[$date] ?? ['date' => $date, 'delivered' => 0, 'opened' => 0, 'clicked' => 0];
        }, range(29, 0));
    }
}
