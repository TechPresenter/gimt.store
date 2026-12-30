<?php
declare(strict_types=1);

namespace Gimt\Seo\Backlinks;

use Gimt\Core\Db;
use Gimt\Seo\Job;
use Gimt\Seo\Tables;

/**
 * Once a day: websites from which visitors came. Anybody can send such a visit with an invented address, so only some new
 * ones join the list each day, and the checker looks whether the link exists.
 */
final class VisitLinks
{
    private const PORTION = 2000;
    private const NEW_PER_DAY = 50;

    public static function step(Job $job): bool
    {
        if (!$job->isDue() || !Tables::has('visit_sessions')) {
            return false;
        }
        $state = $job->state() + ['last' => 0, 'added' => 0];
        $rows = Db::all("SELECT id, referrer, landing, started_at FROM visit_sessions WHERE id > ? AND channel = 'referral' AND referrer IS NOT NULL ORDER BY id LIMIT " . self::PORTION, [$state['last']]);
        $links = [];
        foreach ($rows as $row) {
            try {
                $links[] = Links::clean(['url' => $row['referrer'], 'target' => $row['landing'], 'seen' => $row['started_at']]);
            } catch (WebException) {
                // Not the address of a public website: an app, or a computer of its own.
            }
        }
        $state['added'] += self::add($links, self::NEW_PER_DAY - $state['added']);
        $state['last'] = $rows === [] ? $state['last'] : end($rows)['id'];
        $isDone = count($rows) < self::PORTION;
        $isDone ? $job->finish('+1 day', ['added' => 0] + $state) : $job->keep($state);
        return !$isDone;
    }

    private static function add(array $links, int $room): int
    {
        $hashes = array_values(array_unique(array_column($links, 'url_hash')));
        $known = $hashes === [] ? [] : array_flip(Db::column('SELECT DISTINCT url_hash FROM seo_backlinks WHERE url_hash IN (' . Db::in($hashes) . ')', $hashes));
        $new = array_unique(array_column(array_filter($links, static fn (array $link): bool => !isset($known[$link['url_hash']])), 'url_hash'));
        $allowed = $known + array_flip(array_slice($new, 0, max(0, $room)));
        return Links::add(array_values(array_filter($links, static fn (array $link): bool => isset($allowed[$link['url_hash']]))), 'visits')['added'];
    }
}
