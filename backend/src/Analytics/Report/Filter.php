<?php
declare(strict_types=1);

namespace Gimt\Analytics\Report;

use Gimt\Core\Request;

/** TrafficFilter in analytics.ts. Filters choose visits: everything a chosen visit did is counted. */
final class Filter
{
    public const NAMES = ['channel', 'source', 'campaign', 'device', 'browser', 'os', 'country', 'region', 'city', 'landing', 'path', 'visitor'];
    /** In a query an empty value means "no filter", so visits without a value are asked for with this one. */
    private const UNKNOWN = '-';

    /** @param array<string, string> $values name => exact value */
    private function __construct(private readonly array $values)
    {
    }

    public static function none(): self
    {
        return new self([]);
    }

    public static function fromRequest(Request $request): self
    {
        $values = [];
        foreach (self::NAMES as $name) {
            $values[$name] = $request->query($name);
        }
        return new self(array_map(
            static fn (string $value): string => $value === self::UNKNOWN ? '' : $value,
            array_filter($values, static fn (?string $value): bool => $value !== null),
        ));
    }

    public function isEmpty(): bool
    {
        return $this->values === [];
    }

    public function hasOtherThan(string ...$names): bool
    {
        return array_diff(array_keys($this->values), $names) !== [];
    }

    public function get(string $name): ?string
    {
        return $this->values[$name] ?? null;
    }

    /** Condition on visit_sessions s that starts with " AND", and its parameters. @return array{string, list<string|int>} */
    public function sql(Period $period): array
    {
        $sql = '';
        $params = [];
        foreach ($this->values as $name => $value) {
            $sql .= ' AND ' . match ($name) {
                'path' => "s.id IN (SELECT f.session_id FROM visit_views f WHERE f.path = ? AND f.day >= '$period->previousFrom' AND f.day <= '$period->to')",
                default => (new Dimension($name))->sql . ' = ?',
            };
            $params[] = $value;
        }
        return [$sql, $params];
    }
}
