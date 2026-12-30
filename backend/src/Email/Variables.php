<?php
declare(strict_types=1);

namespace Gimt\Email;

/** {{first_name}} and {{first_name|there}}: what stands after the bar is used while the value is empty. */
final class Variables
{
    private const PATTERN = '/\{\{\s*(\w+)\s*(?:\|([^{}]*))?\}\}/u';

    /** @return list<string> */
    public static function names(string $text): array
    {
        preg_match_all(self::PATTERN, $text, $matches);
        return array_values(array_unique($matches[1]));
    }

    /** @param array<string, ?string> $values never expanded a second time, so a value may contain {{…}} */
    public static function fill(string $text, array $values): string
    {
        return preg_replace_callback(self::PATTERN, static fn (array $m): string => ($values[$m[1]] ?? '') !== '' ? $values[$m[1]] : trim($m[2] ?? ''), $text);
    }

    /** True when the text consists of nothing but variables that are empty. */
    public static function vanishes(string $text, array $values): bool
    {
        return str_contains($text, '{{') && trim(self::fill($text, $values), " \t\n\r\u{A0}") === '';
    }
}
