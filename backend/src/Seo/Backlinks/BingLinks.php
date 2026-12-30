<?php
declare(strict_types=1);

namespace Gimt\Seo\Backlinks;

use Gimt\Seo\Bing\Bing;
use Gimt\Seo\Job;

/** Once a week: every page of the shop Bing knows links to, and the links themselves. One request in a step. */
final class BingLinks
{
    private const MAX_LISTS = 40;
    private const MAX_PAGES_OF_LINKS = 10;
    private const START = ['list' => 0, 'targets' => [], 'page' => 0, 'found' => 0, 'added' => 0];

    public static function step(Job $job): bool
    {
        $bing = Bing::connected();
        if ($bing === null || $bing->site === '' || !$job->isDue()) {
            return false;
        }
        $state = ($job->state()['is_done'] ?? true) ? self::START : $job->state();
        if ($state['targets'] !== []) {
            $state = self::links($bing, $state);
        } elseif ($state['list'] < self::MAX_LISTS) {
            ['pages' => $pages, 'total' => $total] = $bing->linkedPages($state['list']);
            $state = ['targets' => $pages, 'page' => 0, 'list' => $pages === [] || $state['list'] + 1 >= $total ? self::MAX_LISTS : $state['list'] + 1] + $state;
        }
        $isDone = $state['targets'] === [] && $state['list'] === self::MAX_LISTS;
        $isDone ? $job->finish('+7 days', ['is_done' => true] + $state) : $job->keep(['is_done' => false] + $state);
        return !$isDone;
    }

    private static function links(Bing $bing, array $state): array
    {
        $target = $state['targets'][0];
        ['links' => $links, 'total' => $total] = $bing->links($target, $state['page']);
        $clean = [];
        foreach ($links as $link) {
            try {
                $clean[] = Links::clean($link + ['target' => $target]);
            } catch (WebException) {
                // An address of the shop itself, or none that can be opened.
            }
        }
        $result = Links::add($clean, 'bing');
        $isLast = $links === [] || $state['page'] + 1 >= min($total, self::MAX_PAGES_OF_LINKS);
        return [
            'targets' => $isLast ? array_slice($state['targets'], 1) : $state['targets'],
            'page' => $isLast ? 0 : $state['page'] + 1,
            'found' => $state['found'] + count($links),
            'added' => $state['added'] + $result['added'],
        ] + $state;
    }
}
