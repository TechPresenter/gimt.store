<?php
declare(strict_types=1);

namespace Gimt\Admin\Common;

use DateTimeImmutable;
use Gimt\Core\Request;

/** Whole days in IST, both ends included. Used by the dashboard and the reports. */
final class DateRange
{
    private const MAX_DAYS = 3660;

    private function __construct(public readonly DateTimeImmutable $from, public readonly DateTimeImmutable $to)
    {
    }

    /** ?from=&to=; without them the last $days days including today. Reversed dates are swapped. */
    public static function fromRequest(Request $request, int $days = 30): self
    {
        $to = new DateTimeImmutable($request->date('to') ?? 'today');
        $from = $request->date('from');
        $from = $from === null ? $to->modify('-' . ($days - 1) . ' days') : new DateTimeImmutable($from);
        [$from, $to] = $from > $to ? [$to, $from] : [$from, $to];
        return new self(max($from, $to->modify('-' . (self::MAX_DAYS - 1) . ' days')), $to);
    }

    public function days(): int
    {
        return $this->from->diff($this->to)->days + 1;
    }

    /** The period of the same length that ends the day before this one starts. */
    public function previous(): self
    {
        return new self($this->from->modify("-{$this->days()} days"), $this->from->modify('-1 day'));
    }

    /** @return array{from: string, to: string} */
    public function toArray(): array
    {
        return ['from' => $this->from->format('Y-m-d'), 'to' => $this->to->format('Y-m-d')];
    }

    /** Parameters for "column >= ? AND column < ?". @return array{string, string} */
    public function bounds(): array
    {
        return [$this->from->format('Y-m-d'), $this->to->modify('+1 day')->format('Y-m-d')];
    }

    /**
     * Chart buckets without gaps: days up to 31 days, weeks up to half a year, else calendar months.
     *
     * @return list<array{date: string, label: string, to: string}> first and last day of each bucket
     */
    public function buckets(): array
    {
        [$next, $label] = match (true) {
            $this->days() <= 31 => ['+1 day', 'M d'],
            $this->days() <= 184 => ['+7 days', 'M d'],
            default => ['first day of next month', 'M Y'],
        };
        $buckets = [];
        for ($start = $this->from; $start <= $this->to; $start = $end->modify('+1 day')) {
            $end = min($start->modify($next)->modify('-1 day'), $this->to);
            $buckets[] = ['date' => $start->format('Y-m-d'), 'label' => $start->format($label), 'to' => $end->format('Y-m-d')];
        }
        return $buckets;
    }

    /**
     * Adds up daily values per bucket.
     *
     * @param array<string, int> $byDay "YYYY-MM-DD" => value (paise or a count)
     * @return list<int> one value per bucket
     */
    public function fold(array $byDay): array
    {
        return array_map(static function (array $bucket) use ($byDay): int {
            return array_sum(array_filter($byDay, static fn (string $day): bool => $day >= $bucket['date'] && $day <= $bucket['to'], ARRAY_FILTER_USE_KEY));
        }, $this->buckets());
    }
}
