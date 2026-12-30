<?php
declare(strict_types=1);

namespace Gimt\Seo;

use Gimt\Core\ApiException;

/**
 * Titles and descriptions for pages without a text of their own: "{name}[ by {author}][ | {store}]".
 * A part in square brackets disappears when a value in it is missing, and from the end while the text is too wide.
 */
final class Patterns
{
    public const DEFAULTS = [
        'product' => ['title' => '{name}[ by {author}][ | {store}]', 'description' => '{summary}'],
        'category' => ['title' => '{name}[ | {store}]', 'description' => '{summary}'],
        'collection' => ['title' => '{name}[ | {store}]', 'description' => '{summary}'],
        'exam' => ['title' => '{name} Books & E-books[ | {store}]', 'description' => '{summary}'],
        'class' => ['title' => '{name} Books & Study Material[ | {store}]', 'description' => '{summary}'],
        'course' => ['title' => '{name} Books & Study Material[ | {store}]', 'description' => '{summary}'],
        'brand' => ['title' => '{name} Products[ | {store}]', 'description' => '{summary}'],
        'publisher' => ['title' => '{name} Books[ | {store}]', 'description' => '{summary}'],
        'author' => ['title' => 'Books by {name}[ | {store}]', 'description' => '{summary}'],
        'page' => ['title' => '{name}[ | {store}]', 'description' => '{summary}'],
        'post' => ['title' => '{name}[ | {store}]', 'description' => '{summary}'],
    ];

    /** Descriptions when a pattern gives nothing, because the record has no text yet. */
    public const FALLBACK = [
        'product' => 'Buy {name}[ by {author}] online at {store}, with delivery across India.',
        'category' => 'Shop {name} online at {store}, with delivery across India.',
        'collection' => '{name} at {store}: books, e-books, stationery and study gear.',
        'exam' => 'Books, e-books and practice papers for {name} at {store}.',
        'class' => 'Textbooks, guides and stationery for {name} at {store}.',
        'course' => 'Books and study material for {name} at {store}.',
        'brand' => 'Shop {name} products online at {store}, with delivery across India.',
        'publisher' => 'Buy books from {name} online at {store}, with delivery across India.',
        'author' => 'Buy books by {name} online at {store}, with delivery across India.',
        'page' => '{name} at {store}.',
        'post' => '{name}. Read more on the {store} blog.',
    ];

    /** Variables of each kind of page besides name, summary and store. */
    private const VARIABLES = [
        'product' => ['author', 'brand', 'category', 'exam', 'price', 'edition', 'isbn'],
        'category' => ['parent', 'count'],
        'collection' => ['count'], 'exam' => ['count'], 'class' => ['count'], 'course' => ['count'],
        'brand' => ['count'], 'publisher' => ['count'], 'author' => ['count'],
        'page' => [], 'post' => ['author', 'topic'],
    ];

    /** @return list<string> */
    public static function variables(string $type): array
    {
        return ['name', ...self::VARIABLES[$type], 'summary', 'store'];
    }

    /** @return list<string> the variables a text uses */
    public static function used(string $pattern): array
    {
        preg_match_all('/\{(\w+)\}/', $pattern, $m);
        return array_values(array_unique($m[1]));
    }

    /** @throws ApiException validation_failed */
    public static function check(string $type, string $pattern, string $field): void
    {
        $unknown = array_diff(self::used($pattern), self::variables($type));
        $plain = preg_replace('/\{\w+\}/', '', $pattern);
        $problem = match (true) {
            $unknown !== [] => '{' . reset($unknown) . '} does not exist here. You can use ' . implode(', ', array_map(static fn (string $v): string => "{{$v}}", self::variables($type))) . '.',
            strpbrk($plain, '{}') !== false => 'A curly bracket is missing or too many.',
            !preg_match('/^(?:[^\[\]]|\[[^\[\]]*\])*$/', $plain) => 'Every [ needs one ] after it, and brackets cannot be inside each other.',
            str_contains($field, 'title') && !preg_match('/\{name\}/', preg_replace('/\[[^\]]*\]/', '', $pattern)) => 'Keep {name} outside the square brackets, so that every page has its own title.',
            default => null,
        };
        if ($problem !== null) {
            throw ApiException::validation([$field => $problem]);
        }
    }

    /** @param array<string, string> $values */
    public static function title(string $pattern, array $values): string
    {
        return self::fill($pattern, $values, TextWidth::title(...), TextWidth::TITLE_MAX);
    }

    /**
     * Shortened to what Google shows: wide letters fill the two lines sooner.
     *
     * @param array<string, string> $values
     */
    public static function description(string $pattern, array $values): string
    {
        $text = self::excerpt(self::fill($pattern, $values, TextWidth::description(...), TextWidth::DESCRIPTION_MAX));
        for ($letters = mb_strlen($text) - 1; TextWidth::description($text) > TextWidth::DESCRIPTION_MAX; $letters--) {
            $text = self::excerpt($text, $letters);
        }
        return $text;
    }

    /** Plain text of at most $max letters, cut between words. */
    public static function excerpt(?string $html, int $max = 160): string
    {
        $text = html_entity_decode(strip_tags(preg_replace('/<(?:br|\/p|\/li|\/h\d|\/td|\/tr)\b[^>]*>/i', ' ', $html ?? '')), ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $text = trim(preg_replace('/[\s\x{A0}]+/u', ' ', $text));
        if (mb_strlen($text) <= $max) {
            return $text;
        }
        $cut = mb_substr($text, 0, $max - 1);
        $space = mb_strrpos($cut, ' ');
        return rtrim($space === false ? $cut : mb_substr($cut, 0, $space), ' ,;:-') . '…';
    }

    private static function fill(string $pattern, array $values, callable $width, int $max): string
    {
        $parts = preg_split('/(\[[^\]]*\])/', $pattern, flags: PREG_SPLIT_DELIM_CAPTURE | PREG_SPLIT_NO_EMPTY);
        $isOptional = static fn (string $part): bool => $part[0] === '[';
        foreach ($parts as $i => $part) {
            $missing = array_filter(self::used($part), static fn (string $name): bool => ($values[$name] ?? '') === '');
            $parts[$i] = $isOptional($part) && $missing !== [] ? '' : $part;
        }
        $parts = array_values(array_filter($parts, 'strlen'));
        $write = static fn (array $parts): string => trim(preg_replace('/\s+/u', ' ', preg_replace_callback(
            '/\{(\w+)\}/',
            static fn (array $m): string => $values[$m[1]] ?? '',
            implode('', array_map(static fn (string $p): string => $isOptional($p) ? substr($p, 1, -1) : $p, $parts)),
        )));
        for ($i = count($parts) - 1; $i >= 0 && $width($write($parts)) > $max; $i--) {
            if ($isOptional($parts[$i])) {
                unset($parts[$i]);
            }
        }
        return $write($parts);
    }
}
