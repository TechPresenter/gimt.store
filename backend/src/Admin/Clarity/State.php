<?php
declare(strict_types=1);

namespace Gimt\Admin\Clarity;

use DateTimeImmutable;
use Gimt\Admin\Integrations\SuperAdmin;
use Gimt\Clarity\Calls;
use Gimt\Clarity\ClarityException;
use Gimt\Clarity\Schedule;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Seo\Site;
use Gimt\Support\Features;
use Gimt\Support\Format;
use Gimt\Support\Integrations;
use Gimt\Support\Settings;

/** ClarityState: is Clarity running in the shop, may the shop read its numbers, and how far has it come? */
final class State
{
    private const AGE_NOTICE = [
        'text' => 'Microsoft says that Clarity should not be used on websites made for people under 18. This shop also sells school books, so many visitors may be younger. Decide whether Clarity is right for your shop before you switch it on. If you are not sure, ask a lawyer.',
        'url' => 'https://learn.microsoft.com/en-us/clarity/setup-and-installation/clarity-api',
    ];

    public static function show(Request $request): array
    {
        $now = new DateTimeImmutable();
        $project = Settings::get('analytics.clarity_id');
        $next = Schedule::nextAt($now);
        $stored = Db::one('SELECT MIN(last_day - INTERVAL (days - 1) DAY) AS first_day, MAX(last_day) AS last_day FROM clarity_periods');
        return [
            'project_id' => $project,
            'is_counting' => Features::on('analytics'),
            'is_public' => Site::isPublic(),
            'is_running' => $project !== '' && Features::on('analytics') && Site::isPublic(),
            'connection' => Integrations::describe('clarity', ['token'], SuperAdmin::is($request)),
            'token_expires_at' => Integrations::row('clarity')['config']['expires_at'] ?? null,
            'is_refused' => Schedule::isRefused(),
            'can_change' => SuperAdmin::is($request),
            'last_fetch' => self::lastFetch(),
            'next_fetch_at' => $next === null ? null : Format::iso(Calls::local(max($next, $now))),
            'calls' => self::calls($now),
            'first_day' => $stored['first_day'],
            'last_day' => $stored['last_day'],
            'age_notice' => self::AGE_NOTICE,
        ];
    }

    /** @return array{limit: int, left: int, resets_at: string} ClarityCalls */
    public static function calls(DateTimeImmutable $now): array
    {
        return ['limit' => Calls::LIMIT, 'left' => Calls::left($now), 'resets_at' => Format::iso(Calls::local(Calls::utc($now)->modify('tomorrow')))];
    }

    private static function lastFetch(): ?array
    {
        $call = Db::one("SELECT at, status, is_ok FROM clarity_calls WHERE purpose <> 'test' ORDER BY day DESC, number DESC LIMIT 1");
        return $call === null ? null : ['at' => Format::iso($call['at']), 'ok' => (bool) $call['is_ok'], 'message' => $call['is_ok'] ? null : ClarityException::explain($call['status'])];
    }
}
