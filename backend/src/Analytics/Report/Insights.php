<?php
declare(strict_types=1);

namespace Gimt\Analytics\Report;

use Gimt\Core\Db;

/**
 * Short sentences about what changed and what stands out. Each one only repeats numbers of the report, and only when there
 * are enough of them that it is probably no accident.
 */
final class Insights
{
    private const MOST = 4;
    private const FEWEST_VISITS = 50;
    private const FEWEST_ORDERS = 10;
    /** Percent more or less that is worth a sentence. */
    private const CHANGE = 15;

    /** @var list<array{int, array}> importance and insight */
    private array $found = [];

    /** $now and $before: sums, see Numbers */
    public function __construct(private readonly Traffic $traffic, private readonly array $now, private readonly array $before)
    {
    }

    /** @param list<array> $channels TrafficRow[] @param list<array> $devices TrafficRow[] */
    public function all(array $channels, array $devices): array
    {
        if ($this->now['sessions'] >= self::FEWEST_VISITS) {
            $this->devices(array_column($devices, null, 'key'));
            $this->landings();
            $this->missingPages();
            if ($this->before['sessions'] >= self::FEWEST_VISITS) {
                $this->visits();
                $this->orders();
                $this->channels($channels);
            }
        }
        usort($this->found, static fn (array $a, array $b): int => $b[0] <=> $a[0]);
        return array_column(array_slice($this->found, 0, self::MOST), 1);
    }

    private function visits(): void
    {
        $change = Numbers::change($this->now['sessions'], $this->before['sessions']);
        if (abs($change) >= self::CHANGE) {
            $more = $change > 0;
            $this->add(90, $more ? 'good' : 'bad', $more ? 'More visits' : 'Fewer visits', sprintf('%s instead of %s in the period before: %s.', self::count($this->now['sessions'], 'visit'), self::number($this->before['sessions']), self::percent($change)), '/admin/analytics/sources');
        }
    }

    private function orders(): void
    {
        if ($this->now['orders'] + $this->before['orders'] < 2 * self::FEWEST_ORDERS) {
            return;
        }
        $rates = array_map(static fn (array $sum): float => Numbers::percent($sum['conversions'], $sum['sessions'], 2), [$this->now, $this->before]);
        if ($rates[1] == 0 || abs(Numbers::change(...$rates)) >= self::CHANGE) {
            $more = $rates[0] > $rates[1];
            $this->add(100, $more ? 'good' : 'bad', $more ? 'More visits end with an order' : 'Fewer visits end with an order', sprintf('%s%% of the visits, %s%% in the period before.', $rates[0], $rates[1]), '/admin/analytics/conversions');
        }
    }

    /** The channel with the largest difference. */
    private function channels(array $channels): void
    {
        $changed = array_filter($channels, static fn (array $row): bool => $row['change'] !== null && abs($row['change']) >= 2 * self::CHANGE && $row['sessions'] >= self::FEWEST_VISITS / 2);
        $difference = static fn (array $row): float => abs($row['sessions'] - $row['sessions'] / (1 + $row['change'] / 100));
        usort($changed, static fn (array $a, array $b): int => $difference($b) <=> $difference($a));
        if ($changed !== []) {
            $row = $changed[0];
            $more = $row['change'] > 0;
            $this->add(80, $more ? 'good' : 'bad', $row['label'] . ($more ? ': more visits' : ': fewer visits'), sprintf('%s, %s than in the period before.', self::count($row['sessions'], 'visit'), self::percent($row['change'])), '/admin/analytics/sources');
        }
    }

    /** Phones that order much less often than computers point to a page that is hard to use on a small screen. */
    private function devices(array $devices): void
    {
        [$phone, $computer] = [$devices['phone'] ?? null, $devices['computer'] ?? null];
        if ($phone === null || $computer === null || min($phone['sessions'], $computer['sessions']) < 2 * self::FEWEST_VISITS || $phone['orders'] + $computer['orders'] < self::FEWEST_ORDERS) {
            return;
        }
        if ($phone['conversion_rate'] < $computer['conversion_rate'] / 2) {
            $this->add(70, 'info', 'People order less often on a phone', sprintf('%s%% of the visits on phones end with an order, %s%% on computers.', $phone['conversion_rate'], $computer['conversion_rate']), '/admin/analytics/conversions');
        }
    }

    /** The first page that sends most people away again. */
    private function landings(): void
    {
        $usual = Numbers::percent($this->now['bounces'], $this->now['sessions']);
        $rows = array_filter($this->traffic->top('landing', 20), static fn (array $row): bool => $row['sessions'] >= self::FEWEST_VISITS && $row['bounce_rate'] >= $usual + 20);
        usort($rows, static fn (array $a, array $b): int => $b['sessions'] * $b['bounce_rate'] <=> $a['sessions'] * $a['bounce_rate']);
        if ($rows !== []) {
            $row = $rows[0];
            $this->add(60, 'bad', 'Many leave right after the first page', sprintf('%s: %s%% of %s that began there saw nothing else. For the whole shop it is %s%%.', $row['note'] ?? $row['label'], $row['bounce_rate'], self::count($row['sessions'], 'visit'), $usual), '/admin/analytics/pages/detail?page_path=' . rawurlencode($row['key']));
        }
    }

    private function missingPages(): void
    {
        [$visits, $params] = $this->traffic->visits(withBefore: false);
        $count = Db::value("SELECT COUNT(DISTINCT s.id) FROM ($visits) s JOIN visit_views t ON t.session_id = s.id WHERE t.is_missing = 1", $params);
        if ($count >= self::FEWEST_VISITS / 5 && $count >= $this->now['sessions'] / 100) {
            $this->add(50, 'bad', 'Pages that do not exist', self::count($count, 'visit') . ' opened an address that the shop does not have.', '/admin/seo/redirects');
        }
    }

    private function add(int $importance, string $tone, string $title, string $text, string $href): void
    {
        $this->found[] = [$importance, ['tone' => $tone, 'title' => $title, 'text' => $text, 'href' => $href]];
    }

    /** "23% more", "8% fewer" */
    private static function percent(float $change): string
    {
        return round(abs($change)) . '% ' . ($change > 0 ? 'more' : 'fewer');
    }

    private static function count(int $count, string $word): string
    {
        return self::number($count) . " $word" . ($count === 1 ? '' : 's');
    }

    /** Indian grouping: 1,23,456 */
    private static function number(int $number): string
    {
        return preg_replace('/(?<=\d)(?=(?:\d\d)+\d$)/', ',', (string) $number);
    }
}
