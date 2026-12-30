<?php
declare(strict_types=1);

namespace Gimt\Admin\Security;

use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Security\Checks;
use Gimt\Security\CodeBaseline;
use Gimt\Security\Security;
use Gimt\Security\StaffSessions;
use Gimt\Support\Audit;

/** /admin/security/overview and the checks: the first page of the Security Center. */
final class OverviewController
{
    private const DAYS = 14;

    /** SecurityOverview */
    public function show(Request $request): Response
    {
        return Response::json([
            'signed_in' => array_sum(StaffSessions::counts()),
            'failed_24h' => Db::value("SELECT COUNT(*) FROM sign_ins WHERE result = 'failed' AND created_at > NOW() - INTERVAL 1 DAY"),
            'open_incidents' => Db::value("SELECT COUNT(*) FROM security_incidents WHERE state = 'open'"),
            'blocked_addresses' => Db::value("SELECT COUNT(*) FROM address_rules WHERE type = 'block' AND (expires_at IS NULL OR expires_at > NOW())"),
            'checks' => Checks::last(),
            'days' => self::days(),
        ]);
    }

    /** POST …/checks */
    public function run(Request $request): Response
    {
        set_time_limit(300);
        Checks::run();
        Audit::log($request, 'security.check', 'security', null, 'Ran the security checks');
        return $this->show($request);
    }

    /** POST …/checks/accept-code {password} */
    public function acceptCode(Request $request): Response
    {
        Security::confirm($request);
        $files = CodeBaseline::accept();
        Audit::log($request, 'security.accept_code', 'security', null, "Accepted the present server code ($files files)");
        return $this->run($request);
    }

    /** @return list<array{date: string, signed_in: int, failed: int}> days without a sign-in are there, too */
    private static function days(): array
    {
        $first = date('Y-m-d', strtotime('-' . (self::DAYS - 1) . ' days'));
        $rows = array_column(Db::all(
            "SELECT DATE(created_at) AS day, SUM(result = 'ok') AS good, SUM(result = 'failed') AS bad FROM sign_ins WHERE created_at >= ? GROUP BY DATE(created_at)",
            [$first],
        ), null, 'day');
        return array_map(static function (int $n) use ($first, $rows): array {
            $day = date('Y-m-d', strtotime("$first +$n days"));
            return ['date' => $day, 'signed_in' => (int) ($rows[$day]['good'] ?? 0), 'failed' => (int) ($rows[$day]['bad'] ?? 0)];
        }, range(0, self::DAYS - 1));
    }
}
