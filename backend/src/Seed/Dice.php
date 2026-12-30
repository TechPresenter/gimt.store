<?php
declare(strict_types=1);

namespace Gimt\Seed;

use Random\Engine\Mt19937;
use Random\Randomizer;

/** Repeatable randomness: the same seed gives the same demo data on every machine. */
final class Dice
{
    private readonly Randomizer $random;

    public function __construct(int $seed)
    {
        $this->random = new Randomizer(new Mt19937($seed));
    }

    public function int(int $min, int $max): int
    {
        return $this->random->getInt($min, $max);
    }

    /** True in $percent of 100 cases. */
    public function chance(int $percent): bool
    {
        return $this->int(1, 100) <= $percent;
    }

    /** Between 0 and 1. */
    public function fraction(): float
    {
        return $this->int(0, 1_000_000) / 1_000_000;
    }

    public function pick(array $values): mixed
    {
        return array_values($values)[$this->int(0, count($values) - 1)];
    }

    /** @return list<mixed> $count different values, or all of them when there are fewer */
    public function some(array $values, int $count): array
    {
        return array_slice($this->random->shuffleArray(array_values($values)), 0, $count);
    }

    /** A key, chosen as often as its weight says. @param non-empty-array<array-key, int> $weights */
    public function weighted(array $weights): int|string
    {
        $left = $this->int(1, array_sum($weights));
        foreach ($weights as $key => $weight) {
            $left -= $weight;
            if ($left <= 0) {
                break;
            }
        }
        return $key;
    }
}
