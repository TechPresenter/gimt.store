<?php
declare(strict_types=1);

namespace Gimt\Support;

use DateTimeImmutable;

/** Database values => API values. */
final class Format
{
    /** "2026-12-27 10:00:00" => "2026-12-27T10:00:00+05:30" */
    public static function iso(?string $datetime): ?string
    {
        return $datetime === null ? null : (new DateTimeImmutable($datetime))->format(DATE_ATOM);
    }

    /** DECIMAL string => JSON number. */
    public static function money(string|int|float|null $decimal): ?float
    {
        return $decimal === null ? null : Money::rupees(Money::paise($decimal));
    }

    /** JSON column => array ([] for null). */
    public static function json(?string $json): array
    {
        return $json === null ? [] : (array) json_decode($json, true);
    }

    /** "2026-12-27 10:00:00" => "27 Dec 2026" (e-mails, invoices). */
    public static function date(?string $datetime): string
    {
        return $datetime === null ? '' : (new DateTimeImmutable($datetime))->format('j M Y');
    }
}
