<?php
declare(strict_types=1);

namespace Gimt\Support;

use DateTimeImmutable;
use DateTimeInterface;
use Gimt\Core\Db;

/** Sequential document numbers. Inside a transaction a rolled-back number is given out again, so invoices have no gaps. */
final class Counter
{
    /** Next value of a named counter; a new counter begins at $start. */
    public static function next(string $name, int $start = 1): int
    {
        Db::exec('INSERT INTO counters (name, value) VALUES (?, LAST_INSERT_ID(?)) ON DUPLICATE KEY UPDATE value = LAST_INSERT_ID(value + 1)', [$name, $start]);
        return Db::value('SELECT LAST_INSERT_ID()');
    }

    /** GIMT1001, GIMT1002… */
    public static function orderNumber(): string
    {
        return 'GIMT' . self::next('order', 1001);
    }

    /** GS/2026-27/000001, restarting every Indian financial year (1 April). */
    public static function invoiceNumber(DateTimeInterface $date = new DateTimeImmutable()): string
    {
        $year = self::financialYear($date);
        return sprintf('GS/%s/%06d', $year, self::next("invoice_$year"));
    }

    /** BQ1001… */
    public static function quoteNumber(): string
    {
        return 'BQ' . self::next('quote', 1001);
    }

    /** PO1001… */
    public static function purchaseNumber(): string
    {
        return 'PO' . self::next('purchase', 1001);
    }

    /** "2026-27" */
    public static function financialYear(DateTimeInterface $date): string
    {
        $start = (int) $date->format('Y') - ((int) $date->format('n') < 4 ? 1 : 0);
        return sprintf('%d-%02d', $start, ($start + 1) % 100);
    }
}
