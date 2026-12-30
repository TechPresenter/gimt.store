<?php
declare(strict_types=1);

namespace Gimt\Analytics\Report;

use DateTimeImmutable;
use Gimt\Admin\Common\DateRange;
use Gimt\Core\Request;

/**
 * Whole Indian days, both ends included, and the period of the same length before. When a period ends today, the one
 * before ends at the same time of day, so that a day that is not over is not compared with a complete one.
 *
 * The SQL made here uses the alias s = visit_sessions. The dates in it are made here and never come from a request as text.
 */
final class Period
{
    private const MAX_DAYS = 400;

    public readonly string $from;
    public readonly string $to;
    public readonly string $previousFrom;
    public readonly string $previousTo;
    /** @var 'hour'|'day'|'week'|'month' */
    public readonly string $unit;
    /** Time until which the last day of the period before counts; null = all of it. */
    private readonly ?string $until;

    private function __construct(private readonly DateTimeImmutable $first, private readonly DateTimeImmutable $last)
    {
        $days = $this->days();
        [$this->from, $this->to] = [$first->format('Y-m-d'), $last->format('Y-m-d')];
        [$this->previousFrom, $this->previousTo] = [$first->modify("-$days days")->format('Y-m-d'), $first->modify('-1 day')->format('Y-m-d')];
        $this->unit = match (true) {
            $days === 1 => 'hour',
            $days <= 31 => 'day',
            $days <= 184 => 'week',
            default => 'month',
        };
        $this->until = $this->to === date('Y-m-d') ? date('H:i:s') : null;
    }

    /** ?from=&to=, the last 30 days without them. Days to come have no numbers and are left out. */
    public static function fromRequest(Request $request): self
    {
        $range = DateRange::fromRequest($request);
        $to = min($range->to, new DateTimeImmutable('today'));
        return new self(max(min($range->from, $to), $to->modify('-' . (self::MAX_DAYS - 1) . ' days')), $to);
    }

    public static function today(): self
    {
        $today = new DateTimeImmutable('today');
        return new self($today, $today);
    }

    public function days(): int
    {
        return $this->first->diff($this->last)->days + 1;
    }

    /** @return array{from: string, to: string} */
    public function toArray(): array
    {
        return ['from' => $this->from, 'to' => $this->to];
    }

    /** @return array{from: string, to: string} */
    public function previous(): array
    {
        return ['from' => $this->previousFrom, 'to' => $this->previousTo];
    }

    /** Is its last day over? What is only known per day cannot be compared before. */
    public function isOver(): bool
    {
        return $this->until === null;
    }

    /** Condition for visits of the period, or of both. */
    public function condition(bool $withBefore): string
    {
        $from = $withBefore ? $this->previousFrom : $this->from;
        $sql = "s.day >= '$from' AND s.day <= '$this->to'";
        return $withBefore && $this->until !== null ? "$sql AND (s.day >= '$this->from' OR s.started_at < '$this->previousTo $this->until')" : $sql;
    }

    /** 1 for the period, 0 for the one before. */
    public function isNow(string $day = 's.day'): string
    {
        return "($day >= '$this->from')";
    }

    /** Position of a day in buckets(); a day of the period before gets that of the day which it is compared with. */
    public function bucket(string $day = 's.day'): string
    {
        $offset = "DATEDIFF($day, '$this->previousFrom') % {$this->days()}";
        return match ($this->unit) {
            'hour' => 'HOUR(s.started_at)',
            'day' => "($offset)",
            'week' => "(($offset) DIV 7)",
            'month' => "PERIOD_DIFF(DATE_FORMAT('$this->from' + INTERVAL ($offset) DAY, '%Y%m'), '{$this->first->format('Ym')}')",
        };
    }

    /**
     * Without gaps: the hours of one day (today until now), days up to 31 days, weeks up to half a year, else calendar months.
     *
     * @return list<array{date: string, label: string, title: string, offset: int}> offset = days from the start to the last day of the bucket
     */
    public function buckets(): array
    {
        $buckets = [];
        if ($this->unit === 'hour') {
            for ($hour = 0, $end = $this->until === null ? 23 : (int) $this->until; $hour <= $end; $hour++) {
                $buckets[] = [
                    'date' => sprintf('%sT%02d', $this->from, $hour),
                    'label' => sprintf('%02d:00', $hour),
                    'title' => $this->first->format('M j, ') . sprintf('%02d:00 – %02d:00', $hour, $hour + 1),
                    'offset' => 0,
                ];
            }
            return $buckets;
        }
        for ($start = $this->first; $start <= $this->last; $start = $end->modify('+1 day')) {
            $end = min($this->last, match ($this->unit) {
                'day' => $start,
                'week' => $start->modify('+6 days'),
                'month' => $start->modify('last day of this month'),
            });
            $buckets[] = [
                'date' => $start->format('Y-m-d'),
                'label' => $start->format($this->unit === 'month' ? 'M Y' : 'M d'),
                'title' => match ($this->unit) {
                    'day' => $start->format('D, M j, Y'),
                    'week' => $start->format('M j – ') . $end->format('M j, Y'),
                    'month' => $start->format('F Y'),
                },
                'offset' => $this->first->diff($end)->days,
            ];
        }
        return $buckets;
    }

    /** The day of the period before that is $offset days after its start. */
    public function previousDay(int $offset): string
    {
        return $this->first->modify('+' . ($offset - $this->days()) . ' days')->format('Y-m-d');
    }
}
