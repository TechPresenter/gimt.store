<?php
declare(strict_types=1);

namespace Gimt\Seo\Backlinks;

use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Seo\Audit\Fetcher;
use Gimt\Seo\Job;
use Gimt\Seo\Robots;
use Gimt\Seo\Site;

/**
 * Looks whether the links are still there: a few every minute, each about every two weeks, never two pages of one website
 * right after each other, and no page that robots.txt of its website closes.
 */
final class Checker
{
    private const PER_MINUTE = 5;
    /** Days until the next look, by the result. */
    private const AGAIN = ['live' => 14, 'lost' => 30, 'unreachable' => 14];
    /** After the first tries without an answer the next one comes sooner, and a link that was there still counts. */
    private const RETRY_DAYS = [1 => 1, 2 => 3];
    /** More links of one page than this belong to a list of the shop's products, and tell nothing new. */
    private const MAX_NEW_TARGETS = 10;
    private const ROBOTS_KEPT = 40;
    private const ROBOTS_BYTES = 100_000;
    /** Rules counted once for every robot they are for, and rules with several "*": more are found only in files made to do harm. */
    private const MAX_RULES = 50_000;
    private const MAX_SLOW_RULES = 50;

    public function __construct(private readonly Web $web = new Web())
    {
    }

    public static function step(Job $job, Web $web = new Web()): bool
    {
        if (!Site::isPublic() || !$job->isDue()) {
            return false;
        }
        $link = Db::one(
            'SELECT * FROM seo_backlinks l WHERE is_removed = 0 AND next_check_at <= NOW()
             AND NOT EXISTS (SELECT 1 FROM seo_backlinks o WHERE o.domain = l.domain AND o.checked_at > NOW() - INTERVAL 1 MINUTE)
             ORDER BY next_check_at, id LIMIT 1',
        );
        if ($link === null) {
            return false;
        }
        (new self($web))->check($link);
        $done = ($job->state()['done'] ?? 0) + 1;
        $done < self::PER_MINUTE ? $job->keep(['done' => $done]) : $job->finish('+50 seconds');
        return $done < self::PER_MINUTE;
    }

    public function check(array $link): void
    {
        // Written first: a page that breaks the check is not read again and again.
        Db::update('seo_backlinks', ['checked_at' => date('Y-m-d H:i:s'), 'next_check_at' => date('Y-m-d H:i:s', strtotime('+1 day'))], ['id' => $link['id']]);
        try {
            $page = $this->read($link['url']);
            $this->judge($link, $page);
        } catch (WebException $e) {
            $this->unanswered($link, $e->getMessage());
        }
    }

    /** @throws WebException */
    private function read(string $url): array
    {
        $target = Web::parse($url);
        $known = FileCache::get('links:robots') ?? [];
        $robots = $known[$target['origin']] ?? null;
        if ($robots === null || $robots['at'] < time() - 86400) {
            $answer = $this->web->get("{$target['origin']}/robots.txt", self::ROBOTS_BYTES);
            if ($answer['status'] >= 500) {
                throw new WebException("The website has a problem at the moment (status {$answer['status']}).");
            }
            $robots = ['at' => time(), 'text' => $answer['status'] === 200 ? $answer['body'] : ''];
            if (self::isTooMuch($robots['text'])) {
                throw new WebException('The robots.txt of this website is too long to follow, so the link is not checked. Open the page yourself to look.');
            }
            FileCache::set('links:robots', array_slice([$target['origin'] => $robots] + $known, 0, self::ROBOTS_KEPT), 86400);
        }
        if (!Robots::allowed($robots['text'], Web::ROBOT, $target['path'])) {
            throw new WebException('The website asks programs not to open this page (robots.txt), so the link is not checked. Open the page yourself to look.');
        }
        return $this->web->get($url);
    }

    /** Would this robots.txt fill the memory (many robots before many rules) or keep the server busy? */
    private static function isTooMuch(string $robots): bool
    {
        $names = $rules = $slow = 0;
        $isNaming = false;
        foreach (preg_split('/[\r\n]+/', $robots) as $line) {
            if (preg_match('/^\s*(user-agent|allow|disallow)\s*:([^#]*)/i', $line, $m) === 1) {
                $isName = strtolower($m[1]) === 'user-agent';
                $names = $isName ? ($isNaming ? $names : 0) + 1 : $names;
                $rules += $isName ? 0 : $names;
                $slow += substr_count($m[2], '*') > 2 ? 1 : 0;
                $isNaming = $isName;
            }
        }
        return $rules > self::MAX_RULES || $slow > self::MAX_SLOW_RULES;
    }

    private function judge(array $link, array $page): void
    {
        if (in_array($page['status'], [404, 410], true)) {
            $this->save($link, 'lost', 'The page with the link no longer exists.');
            return;
        }
        if ($page['status'] !== 200) {
            $this->unanswered($link, match (true) {
                in_array($page['status'], [401, 403, 429, 451], true) => "The website does not let programs read this page (status {$page['status']}). Open it yourself to look.",
                default => "The website has a problem at the moment (status {$page['status']}).",
            });
            return;
        }
        $found = LinkFinder::find($page['body'], $page['headers']['x-robots-tag'] ?? '');
        $isNew = $link['kind'] === null; // the link was never seen so far, so the source may have named another page of the shop
        if (isset($found[$link['target']])) {
            $this->seen($link, $found[$link['target']]);
        } elseif ($isNew && $found !== []) {
            $this->adopt($link, $found);
        } elseif ($page['body'] === '' || $page['is_cut']) {
            $this->unanswered($link, $page['body'] === '' ? 'This is no web page but a file, so the link in it cannot be checked.' : 'The page is very long, and the link is not in its first part.');
        } elseif ($isNew && $link['source'] === 'visits') {
            $this->save($link, 'unreachable', 'Visitors came from this website, but browsers often do not tell from which of its pages.');
        } else {
            $this->save($link, 'lost', match (true) {
                $found !== [] => 'The page links to ' . mb_substr((string) array_key_first($found), 0, 150) . ' of the shop now.',
                $isNew => 'There is no link to the shop in this page. If you see one there, a script adds it later.',
                default => 'The page exists, but the link was taken out.',
            });
        }
    }

    private function seen(array $link, array $found): void
    {
        $this->save($link, 'live', null, ['anchor' => $found['anchor'], 'kind' => $found['kind'], 'last_seen_at' => date('Y-m-d H:i:s')]);
    }

    /** The page leads to other pages of the shop than expected: this row becomes one of them, the others join the list. */
    private function adopt(array $link, array $found): void
    {
        $known = Db::column('SELECT target FROM seo_backlinks WHERE url_hash = ? AND id <> ?', [$link['url_hash'], $link['id']]);
        $new = array_slice(array_values(array_diff_key($found, array_flip($known))), 0, self::MAX_NEW_TARGETS);
        if ($new === []) {
            Db::delete('seo_backlinks', ['id' => $link['id']]);
            return;
        }
        Db::update('seo_backlinks', ['target' => $new[0]['target']], ['id' => $link['id']]);
        $this->seen(['target' => $new[0]['target']] + $link, $new[0]);
        foreach (array_slice($new, 1) as $other) {
            $now = date('Y-m-d H:i:s');
            $row = array_intersect_key($link, ['url' => 1, 'url_hash' => 1, 'domain' => 1, 'source' => 1, 'first_seen_at' => 1]) + $other
                + ['state' => 'live', 'last_seen_at' => $now, 'checked_at' => $now, 'next_check_at' => self::later('live'), 'target_status' => self::status($other['target'])];
            Db::insert('seo_backlinks', $row);
        }
    }

    private function unanswered(array $link, string $message): void
    {
        $failures = min(100, $link['failures'] + 1);
        $days = self::RETRY_DAYS[$failures] ?? null;
        $state = $link['state'] === 'lost' || ($link['state'] === 'live' && $days !== null) ? $link['state'] : 'unreachable';
        $this->save($link, $state, $message, ['failures' => $failures] + ($days === null ? [] : ['next_check_at' => date('Y-m-d H:i:s', strtotime("+$days days"))]));
    }

    private function save(array $link, string $state, ?string $message, array $more = []): void
    {
        Db::update('seo_backlinks', $more + [
            'state' => $state,
            'message' => $message,
            'lost_at' => $state === 'lost' ? $link['lost_at'] ?? date('Y-m-d H:i:s') : null,
            'failures' => 0,
            'next_check_at' => self::later($state),
            'target_status' => self::status($link['target']),
        ], ['id' => $link['id']]);
    }

    /** Spread over some days, so that a large import is not checked in one go again. */
    private static function later(string $state): string
    {
        return date('Y-m-d H:i:s', time() + self::AGAIN[$state] * 86400 + random_int(-86400, 86400));
    }

    /** What the page of the shop answers; null = not known. */
    private static function status(string $target): ?int
    {
        return $target === '' ? null : (Fetcher::get($target, 'HEAD', 10)['status'] ?: null);
    }
}
