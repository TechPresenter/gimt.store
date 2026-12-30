<?php
declare(strict_types=1);

namespace Gimt\Seo\Backlinks;

use Gimt\Core\Db;
use Gimt\Seo\Site;
use PDOException;

/** The list of links on other websites. A link is one page of another website that leads to one page of the shop. */
final class Links
{
    public const MAX = 50_000;
    private const CHUNK = 500;
    private const MAX_URL = 500;

    /**
     * Checks one link as it came from a file, a service or a person.
     *
     * @param array{url: string, target?: ?string, anchor?: ?string, seen?: ?string} $link target = page of the shop, with or without the host; seen = "Y-m-d…"
     * @return array{url: string, url_hash: string, domain: string, target: string, anchor: ?string, seen: string}
     * @throws WebException
     */
    public static function clean(array $link): array
    {
        $page = Web::parse(trim($link['url']));
        if (in_array($page['host'], Site::hosts(), true)) {
            throw new WebException('This is a page of your own shop. Only links on other websites belong here.');
        }
        if (strlen($page['url']) > self::MAX_URL) {
            throw new WebException('This address is too long.');
        }
        $target = trim($link['target'] ?? '');
        $path = $target === '' ? '' : Site::path($target);
        if ($path === null || mb_strlen($path) > 255) {
            throw new WebException('The page it leads to does not belong to this shop.');
        }
        $anchor = trim(preg_replace('/\s+/u', ' ', $link['anchor'] ?? ''));
        $seen = preg_match('/^\d{4}-\d\d-\d\d/', $link['seen'] ?? '') === 1 ? strtotime($link['seen']) : false; // other ways of writing leave open which number is the day
        return [
            'url' => $page['url'],
            'url_hash' => sha1($page['url']),
            'domain' => Site::withoutWww($page['host']),
            'target' => $path,
            'anchor' => $anchor === '' ? null : mb_substr($anchor, 0, 255),
            'seen' => date('Y-m-d H:i:s', $seen === false ? time() : max(strtotime('2000-01-01'), min(time(), $seen))),
        ];
    }

    /**
     * Adds links that are not on the list yet and notes that the others were seen again. Links that staff took off the list
     * stay away, unless somebody enters them again by hand.
     *
     * @param list<array> $links from clean()
     * @param 'google'|'bing'|'file'|'visits'|'hand' $source
     * @param bool $isTest only counts
     * @return array{added: int, known: int, removed: int, full: int} removed = taken off the list earlier; full = there is no room for them
     */
    public static function add(array $links, string $source, bool $isTest = false): array
    {
        $result = ['added' => 0, 'known' => 0, 'removed' => 0, 'full' => 0];
        $room = self::MAX - Db::value('SELECT COUNT(*) FROM seo_backlinks WHERE is_removed = 0');
        $unique = [];
        foreach ($links as $link) {
            $unique["{$link['url_hash']}|{$link['target']}"] ??= $link;
        }
        foreach (array_chunk($unique, self::CHUNK) as $chunk) {
            $save = static function () use ($chunk, $source, $isTest, $room): array {
                $result = ['added' => 0, 'known' => 0, 'removed' => 0, 'full' => 0];
                $stored = [];
                $hashes = array_values(array_unique(array_column($chunk, 'url_hash')));
                foreach (Db::all('SELECT id, url_hash, target, is_removed, first_seen_at FROM seo_backlinks WHERE url_hash IN (' . Db::in($hashes) . ') FOR UPDATE', $hashes) as $row) {
                    $stored[$row['url_hash']][$row['target']] = $row;
                }
                $new = [];
                foreach ($chunk as $link) {
                    $rows = $stored[$link['url_hash']] ?? [];
                    // Without a page of the shop, any row of this address is the same link; a row without one stands for all.
                    $row = $rows[$link['target']] ?? ($link['target'] === '' ? reset($rows) ?: null : (($rows['']['is_removed'] ?? false) ? $rows[''] : null));
                    if ($row !== null && ($source === 'hand' || !$row['is_removed'])) {
                        $result[$row['is_removed'] ? 'added' : 'known']++;
                        $isTest || self::seenAgain($row, $link, $source);
                    } elseif ($row !== null) {
                        $result['removed']++;
                    } elseif (count($new) >= $room) {
                        $result['full']++;
                    } else {
                        $result['added']++;
                        // The row without a page goes, but not the day it was seen first.
                        $new[] = ['url' => $link['url'], 'url_hash' => $link['url_hash'], 'domain' => $link['domain'], 'target' => $link['target'], 'anchor' => $link['anchor'], 'source' => $source, 'first_seen_at' => min($link['seen'], $rows['']['first_seen_at'] ?? $link['seen']), 'last_seen_at' => $link['seen']];
                    }
                }
                if (!$isTest && $new !== []) {
                    Db::insertMany('seo_backlinks', $new);
                    $named = array_values(array_unique(array_column(array_filter($new, static fn (array $row): bool => $row['target'] !== ''), 'url_hash')));
                    $named === [] || Db::exec("DELETE FROM seo_backlinks WHERE target = '' AND is_removed = 0 AND url_hash IN (" . Db::in($named) . ')', $named);
                }
                return $result;
            };
            try {
                $counts = Db::tx($save);
            } catch (PDOException $e) { // somebody saved one of them at the same moment: now it is known
                $counts = Db::isDuplicate($e) ? Db::tx($save) : throw $e;
            }
            $room -= $counts['added'];
            foreach ($counts as $name => $count) {
                $result[$name] += $count;
            }
        }
        return $result;
    }

    private static function seenAgain(array $row, array $link, string $source): void
    {
        Db::exec(
            "UPDATE seo_backlinks SET anchor = COALESCE(anchor, ?), first_seen_at = LEAST(first_seen_at, ?), last_seen_at = IF(state = 'lost', last_seen_at, GREATEST(last_seen_at, ?)) WHERE id = ?",
            [$link['anchor'], $link['seen'], $link['seen'], $row['id']],
        );
        if ($row['is_removed']) {
            Db::update('seo_backlinks', ['is_removed' => 0, 'source' => $source, 'state' => 'waiting', 'failures' => 0, 'lost_at' => null, 'message' => null, 'next_check_at' => date('Y-m-d H:i:s')], ['id' => $row['id']]);
        }
    }
}
