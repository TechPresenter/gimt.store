<?php
declare(strict_types=1);

namespace Gimt\Email;

use Gimt\Admin\Common\MediaPath;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Support\HtmlSanitizer;

/**
 * Checks and cleans values against the field descriptions of config/email.php. Unknown keys are dropped, missing ones
 * get their default. Problems are collected by path ("blocks.3.settings.url") instead of stopping at the first: "errors"
 * are wrong values, "missing" are required fields that are still empty, which a draft may have.
 */
final class Fields
{
    /** @var array<string, string> path => message */
    public array $errors = [];
    /** @var array<string, string> path => message */
    public array $missing = [];

    /**
     * @param array<string, mixed> $variables names that may stand in {{…}}; null = text without variables
     * @param list<string> $groups what the flow is about, for its conditions; null = not in a flow
     */
    public function __construct(private readonly ?array $variables = null, private readonly ?array $groups = null)
    {
    }

    /** @param bool $isDraft required fields may still be empty */
    public function assert(bool $isDraft = false): void
    {
        $problems = $this->errors + ($isDraft ? [] : $this->missing);
        if ($problems !== []) {
            throw ApiException::validation($problems);
        }
    }

    /**
     * @param list<array> $fields
     * @return array<string, mixed>
     */
    public function object(array $fields, mixed $values, string $path = ''): array
    {
        $values = is_array($values) ? $values : [];
        $clean = [];
        foreach ($fields as $field) {
            $key = $field['key'];
            $clean[$key] = array_key_exists($key, $values) ? $values[$key] : $field['default'];
            // What a hidden field contains does not matter, but it must still be harmless.
            $isShown = !isset($field['when']) || in_array($clean[$field['when']['key']] ?? null, $field['when']['in'], true);
            $clean[$key] = $this->value(['required' => ($field['required'] ?? false) && $isShown] + $field, $clean[$key], ($path === '' ? '' : "$path.") . $key);
        }
        return $clean;
    }

    public function value(array $field, mixed $value, string $path): mixed
    {
        $isEmpty = $value === null || $value === [] || (is_string($value) && trim($value) === '');
        if ($isEmpty) {
            if ($field['required'] ?? false) {
                $this->missing[$path] ??= "Please fill in \"{$field['label']}\".";
            }
            if ($field['type'] !== 'toggle') {
                return match (true) {
                    $field['type'] === 'rules' => $field['default'],
                    $field['nullable'] ?? false => null,
                    is_array($field['default']) => [],
                    is_string($field['default']) && in_array($field['type'], ['text', 'textarea', 'html', 'url', 'coupon', 'whatsapp_template'], true) => '',
                    default => $field['default'],
                };
            }
        }
        return match ($field['type']) {
            'text', 'coupon', 'whatsapp_template' => $this->text($field, $value, $path, false),
            'textarea' => $this->text($field, $value, $path, true),
            'html' => $this->html($field, $value, $path),
            'number', 'range' => $this->number($field, $value, $path),
            'toggle' => filter_var($value, FILTER_VALIDATE_BOOL),
            'select' => $this->select($field, $value, $path),
            'color' => is_string($value) && preg_match('/^#[0-9a-f]{6}$/i', $value) ? strtolower($value) : $this->fail($path, 'Choose a colour.'),
            'image' => $this->image($value, $path),
            'url' => $this->url($field, $value, $path),
            'time' => is_string($value) && preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $value) ? $value : $this->fail($path, 'Enter a time such as 10:00.'),
            'weekdays' => $this->integers($value, 1, 7, 7, $path),
            'category', 'collection', 'term' => $this->entry($field['type'], $value, $path),
            'products', 'categories', 'terms' => $this->integers($value, 1, PHP_INT_MAX, $field['max'] ?? 50, $path),
            'strings', 'tags', 'states' => $this->strings($field, $value, $path),
            'list' => $this->rows($field, $value, $path),
            'rules' => Rules::clean($this, $value, $path, $this->groups, $field['required'] ?? false),
        };
    }

    public function fail(string $path, string $message): null
    {
        $this->errors[$path] ??= $message;
        return null;
    }

    private function text(array $field, mixed $value, string $path, bool $lines): ?string
    {
        if (!is_scalar($value) || !mb_check_encoding((string) $value, 'UTF-8')) {
            return $this->fail($path, 'This text cannot be read.');
        }
        $text = $lines
            ? trim(preg_replace(['/\r\n?/', '/[\x00-\x08\x0B-\x1F\x7F]/'], ["\n", ''], (string) $value))
            : trim(preg_replace('/[\x00-\x1F\x7F]+/', ' ', (string) $value));
        $max = $field['max'] ?? 255;
        if (mb_strlen($text) > $max) {
            return $this->fail($path, "Please use $max characters or fewer.");
        }
        return $this->variables($text, $path);
    }

    private function html(array $field, mixed $value, string $path): ?string
    {
        $html = is_string($value) ? HtmlSanitizer::clean($value) ?? '' : '';
        if (strlen($html) > $field['max']) {
            return $this->fail($path, 'This text is too long. Please split it into two blocks.');
        }
        return $this->variables($html, $path);
    }

    /** Refuses names in {{…}} that this mail cannot fill. */
    private function variables(string $text, string $path): ?string
    {
        if ($this->variables === null) {
            return $text;
        }
        foreach (Variables::names($text) as $name) {
            if (!isset($this->variables[$name])) {
                return $this->fail($path, "{{{$name}}} is not available in this mail. Please choose one from the list.");
            }
        }
        return $text;
    }

    private function number(array $field, mixed $value, string $path): int|float|null
    {
        if (!is_numeric($value) || !is_finite((float) $value)) {
            return $this->fail($path, 'Enter a number.');
        }
        $number = round((float) $value, 2);
        if ($number < $field['min'] || $number > $field['max']) {
            return $this->fail($path, "Enter a number from {$field['min']} to {$field['max']}.");
        }
        return $number === floor($number) ? (int) $number : $number;
    }

    private function select(array $field, mixed $value, string $path): string|int|null
    {
        foreach ($field['options'] as $option) {
            if ((string) $option['value'] === (is_scalar($value) ? (string) $value : '')) {
                return $option['value'];
            }
        }
        return $value === null || $value === '' ? $field['default'] : $this->fail($path, 'Choose one of the listed options.');
    }

    private function image(mixed $value, string $path): ?string
    {
        $image = is_string($value) ? preg_replace('#^/media/#', '', $value) : '';
        return MediaPath::isValid($image) && !str_ends_with(strtolower($image), '.svg') ? $image : $this->fail($path, 'Choose a JPEG, PNG or WebP picture from the media library.');
    }

    private function url(array $field, mixed $value, string $path): ?string
    {
        $url = $this->text($field, $value, $path, false);
        return $url === null || Links::isAllowed($url) ? $url : $this->fail($path, 'Enter a full link such as https://example.com, or a page of the shop such as /offers.');
    }

    /** @return list<int>|null */
    private function integers(mixed $value, int $min, int $max, int $count, string $path): ?array
    {
        $numbers = is_array($value) ? array_values(array_unique(array_filter(array_map(static fn (mixed $v): int => is_numeric($v) ? (int) $v : 0, $value), static fn (int $n): bool => $n >= $min && $n <= $max))) : [];
        return count($numbers) > $count ? $this->fail($path, "Choose $count at most.") : $numbers;
    }

    private function entry(string $type, mixed $value, string $path): ?int
    {
        $table = ['category' => 'categories', 'collection' => 'collections', 'term' => 'terms'][$type];
        return is_numeric($value) && Db::value("SELECT 1 FROM $table WHERE id = ?", [(int) $value]) !== null ? (int) $value : $this->fail($path, 'This entry no longer exists. Please choose another.');
    }

    /** @return list<string>|null */
    private function strings(array $field, mixed $value, string $path): ?array
    {
        $texts = [];
        foreach (is_array($value) ? array_values($value) : [] as $i => $item) {
            $text = $this->text(['max' => $field['item_max'] ?? 100], $item, "$path.$i", false);
            if ($text !== null && $text !== '') {
                $texts[] = $text;
            }
        }
        return count($texts) > $field['max'] ? $this->fail($path, "Use {$field['max']} at most.") : $texts;
    }

    /** @return list<array>|null */
    private function rows(array $field, mixed $value, string $path): ?array
    {
        $rows = is_array($value) ? array_values($value) : [];
        if (count($rows) > $field['max']) {
            return $this->fail($path, "Use {$field['max']} at most.");
        }
        return array_map(fn (int $i, mixed $row): array => $this->object($field['fields'], $row, "$path.$i"), array_keys($rows), $rows);
    }
}
