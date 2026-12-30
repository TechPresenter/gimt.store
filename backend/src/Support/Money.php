<?php
declare(strict_types=1);

namespace Gimt\Support;

use InvalidArgumentException;

/** All arithmetic is in integer paise. Rupees appear only at the edges: DECIMAL columns, JSON and text. */
final class Money
{
    /** "299.50" | 299.5 | 299 | null => 29950 */
    public static function paise(string|int|float|null $rupees): int
    {
        if ($rupees === null || $rupees === '') {
            return 0;
        }
        $text = is_float($rupees) ? number_format($rupees, 2, '.', '') : (string) $rupees;
        if (!preg_match('/^(-?)(\d+)(?:\.(\d+))?$/', $text, $m)) {
            throw new InvalidArgumentException("Not an amount: $text");
        }
        $paise = (int) $m[2] * 100 + (int) round((float) ('0.' . ($m[3] ?? '0')) * 100);
        return $m[1] === '-' ? -$paise : $paise;
    }

    /** For JSON: 29950 => 299.5 */
    public static function rupees(int $paise): float
    {
        return $paise / 100;
    }

    /** For DECIMAL columns: 29950 => "299.50" */
    public static function decimal(int $paise): string
    {
        return sprintf('%s%d.%02d', $paise < 0 ? '-' : '', intdiv(abs($paise), 100), abs($paise) % 100);
    }

    /** For people: 124832000 => "₹12,48,320" (no decimals when whole). */
    public static function format(int $paise): string
    {
        [$whole, $fraction] = explode('.', self::decimal(abs($paise)));
        $grouped = preg_replace('/\B(?=(\d\d)+(?!\d))/', ',', substr($whole, 0, -3));
        $text = ($grouped === '' ? '' : "$grouped,") . substr($whole, -3);
        return ($paise < 0 ? '-' : '') . '₹' . $text . ($fraction === '00' ? '' : ".$fraction");
    }

    /** $percent of an amount, rounded half up to a paisa. */
    public static function percent(int $paise, string|int|float $percent): int
    {
        return self::divide($paise * self::paise($percent), 10_000);
    }

    /** Whole percent saved on MRP, rounded down so it is never overstated. */
    public static function discountPercent(int $mrp, int $price): int
    {
        return $mrp > $price && $mrp > 0 ? intdiv(($mrp - $price) * 100, $mrp) : 0;
    }

    /**
     * Splits a GST-inclusive amount: tax = gross * rate / (100 + rate).
     *
     * @return array{taxable: int, tax: int}
     */
    public static function splitGst(int $gross, string|int|float $rate): array
    {
        $rate = self::paise($rate);
        $tax = self::divide($gross * $rate, 10_000 + $rate);
        return ['taxable' => $gross - $tax, 'tax' => $tax];
    }

    /** @return array{cgst: int, sgst: int, igst: int} the odd paisa goes to CGST */
    public static function splitTax(int $tax, bool $intraState): array
    {
        $half = intdiv($tax, 2);
        return $intraState ? ['cgst' => $tax - $half, 'sgst' => $half, 'igst' => 0] : ['cgst' => 0, 'sgst' => 0, 'igst' => $tax];
    }

    /**
     * Shares $total over $weights so the parts add up exactly (largest remainder). Keys are kept.
     *
     * @param array<array-key, int> $weights
     * @return array<array-key, int>
     */
    public static function allocate(int $total, array $weights): array
    {
        $sum = array_sum($weights);
        if ($sum <= 0) {
            return array_map(static fn (): int => 0, $weights);
        }
        $shares = $remainders = [];
        foreach ($weights as $key => $weight) {
            $shares[$key] = intdiv($total * $weight, $sum);
            $remainders[$key] = $total * $weight % $sum;
        }
        arsort($remainders);
        $left = $total - array_sum($shares);
        foreach (array_slice(array_keys($remainders), 0, $left) as $key) {
            $shares[$key]++;
        }
        return $shares;
    }

    private static function divide(int $numerator, int $denominator): int
    {
        $rounded = intdiv(2 * abs($numerator) + $denominator, 2 * $denominator);
        return $numerator < 0 ? -$rounded : $rounded;
    }
}
