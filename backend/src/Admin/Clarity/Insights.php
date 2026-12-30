<?php
declare(strict_types=1);

namespace Gimt\Admin\Clarity;

use Gimt\Clarity\Links;
use Gimt\Clarity\Numbers;

/** Short true sentences about what gets in the way of visitors, for people who do not want to read tables. */
final class Insights
{
    /** Fewer visits than this say nothing: neither about the shop nor about one page or device. */
    private const MIN_SESSIONS = 100;
    private const MAX = 6;
    /** Visits this far down a page on average, in percent, are worth a hint. */
    private const SHALLOW = 40;
    private const ORDER = ['high' => 0, 'medium' => 1, 'info' => 2, 'good' => 3];

    /**
     * kind => [title, what it means, percent of the visits from which it is worth a look, and from which it is serious].
     * The limits are the judgement of this shop: Microsoft names none.
     */
    private const TROUBLE = [
        'rage' => ['Rage clicks', 'People clicked again and again on the same place, mostly because nothing happened.', 3, 10],
        'dead' => ['Dead clicks', 'People clicked on something and nothing changed on the page.', 10, 25],
        'quick_back' => ['Quick returns', 'People opened a page and went back almost at once.', 10, 25],
        'excessive_scroll' => ['Very much scrolling', 'People scrolled far more than usual, perhaps because they did not find what they were looking for.', 5, 15],
        'script_error' => ['Page errors', 'The browser reported an error, so a part of the page may not have worked. Please show this to your developer.', 2, 10],
        'click_error' => ['Clicks with an error', 'A click led to an error, so a button may not have worked. Please show this to your developer.', 1, 5],
    ];

    /**
     * @param array $now ClarityTotals
     * @param array|null $before ClarityTotals of the period before; null = cannot be compared
     * @param list<array> $pages ClarityPage
     * @param list<array> $devices ClarityRow
     * @return list<array{severity: string, title: string, text: string, url: ?string}> ClarityInsight, most important first
     */
    public static function find(array $now, ?array $before, array $pages, array $devices): array
    {
        if ($now['sessions'] < self::MIN_SESSIONS) {
            return [];
        }
        $before = $before !== null && $before['sessions'] >= self::MIN_SESSIONS ? $before : null;
        $pages = self::frequent($pages);
        $found = [];
        foreach (Numbers::TROUBLE as $kind) {
            $found[] = self::trouble($kind, $now, $before, $pages) ?? self::improvement($kind, $now, $before);
        }
        $found[] = self::device(array_filter(self::frequent($devices), static fn (array $row): bool => $row['name'] !== ''));
        $found[] = self::scroll($now);
        $found = array_values(array_filter($found));
        usort($found, static fn (array $a, array $b): int => self::ORDER[$a['severity']] <=> self::ORDER[$b['severity']]);
        return array_slice($found, 0, self::MAX);
    }

    private static function trouble(string $kind, array $now, ?array $before, array $pages): ?array
    {
        [$name, $meaning, $notable, $serious] = self::TROUBLE[$kind];
        $share = $now['trouble'][$kind]['share'];
        if ($share === null || $share < $notable) {
            return null;
        }
        $old = $before['trouble'][$kind]['share'] ?? null;
        $text = $meaning . ($old === null ? '' : ' In the period before it was ' . self::percent($old) . '.');
        usort($pages, static fn (array $a, array $b): int => $b['trouble'][$kind]['share'] <=> $a['trouble'][$kind]['share']);
        $worst = $pages[0]['trouble'][$kind]['share'] ?? 0;
        if ($worst > $share) {
            $text .= ' Of the pages with at least ' . self::MIN_SESSIONS . " visits it happens most on {$pages[0]['path']}: " . self::percent($worst) . ' of ' . number_format($pages[0]['sessions']) . ' visits.';
        }
        return self::insight($share >= $serious ? 'high' : 'medium', "$name in " . self::percent($share) . ' of the visits', $text, Links::trouble($kind));
    }

    /** A trouble that is no longer worth a look and has become rarer by a quarter or more. */
    private static function improvement(string $kind, array $now, ?array $before): ?array
    {
        [$name, , $notable] = self::TROUBLE[$kind];
        $share = $now['trouble'][$kind]['share'];
        $old = $before['trouble'][$kind]['share'] ?? 0;
        return $share === null || $old < $notable || $share > 0.75 * $old ? null
            : self::insight('good', "$name: down to " . self::percent($share) . ' of the visits', 'In the period before it was ' . self::percent($old) . '.', Links::trouble($kind));
    }

    /** One kind of device on which a trouble is at least twice as frequent as on another one. */
    private static function device(array $devices): ?array
    {
        $worst = null;
        foreach (['rage', 'dead', 'quick_back'] as $kind) {
            $shares = array_filter(array_combine(array_column($devices, 'name'), array_map(static fn (array $row): ?float => $row['trouble'][$kind]['share'], $devices)), static fn (?float $share): bool => $share !== null);
            [$name, , $notable] = self::TROUBLE[$kind];
            if (count($shares) < 2 || max($shares) < $notable || max($shares) < 2 * min($shares) || max($shares) - min($shares) <= ($worst['gap'] ?? 0)) {
                continue;
            }
            [$high, $low] = [array_search(max($shares), $shares, true), array_search(min($shares), $shares, true)];
            $worst = ['gap' => max($shares) - min($shares)] + self::insight(
                'medium',
                "$name differ between devices",
                "$high: " . self::percent($shares[$high]) . " of the visits. $low: " . self::percent($shares[$low]) . ' of the visits.',
                Links::trouble($kind),
            );
        }
        return $worst === null ? null : array_diff_key($worst, ['gap' => 1]);
    }

    private static function scroll(array $now): ?array
    {
        return $now['scroll'] === null || $now['scroll'] >= self::SHALLOW ? null
            : self::insight('info', 'Visitors see ' . self::percent($now['scroll']) . ' of a page on average', 'What stands further down is seen by few. Put the most important things at the top.', Links::all()['heatmaps'] ?? null);
    }

    /** @param list<array> $rows with "sessions" */
    private static function frequent(array $rows): array
    {
        return array_values(array_filter($rows, static fn (array $row): bool => $row['sessions'] >= self::MIN_SESSIONS));
    }

    private static function insight(string $severity, string $title, string $text, ?string $url): array
    {
        return ['severity' => $severity, 'title' => $title, 'text' => $text, 'url' => $url];
    }

    private static function percent(float $share): string
    {
        return round($share, 1) . '%';
    }
}
