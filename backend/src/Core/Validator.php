<?php
declare(strict_types=1);

namespace Gimt\Core;

use DateTimeImmutable;
use DateTimeZone;
use Gimt\Support\Isbn;
use Gimt\Support\Phone;
use InvalidArgumentException;

/**
 * Validator::check($input, [
 *     'email'          => 'required|email',
 *     'qty'            => 'int|min:1|max:20|default:1',
 *     'kind'           => 'required|in:school,college',
 *     'address'        => 'array',              // object: rules for its fields follow
 *     'address.city'   => 'required|string|max:80',
 *     'items'          => 'required|array|min:1|max:50',
 *     'items.*.qty'    => 'required|int|min:1', // list of objects
 *     'tags.*'         => 'string|max:40',      // list of values
 * ]);
 *
 * Types: string (one line, max 255 unless told otherwise), text (keeps line breaks, max 20000), raw (untouched,
 * for passwords), email, phone and own_number (see Support\Phone), pincode, gstin, isbn, slug, url (http(s) or /path), int, numeric, bool,
 * date (Y-m-d), datetime (Y-m-d H:i:s, IST), in:a,b, array.
 * min / max mean length for text, value for numbers and count for arrays.
 *
 * Returns only declared fields, cleaned. Missing or blank optional fields come back as default:x, else null
 * (false for bool, [] for lists). With $partial, fields that were not sent are left out instead.
 */
final class Validator
{
    private const MAX_INT = 2_147_483_647;
    private const MAX_DECIMAL = 99_999_999.99;
    private const LENGTHS = ['string' => 255, 'text' => 20_000, 'raw' => 255, 'email' => 190, 'url' => 255, 'slug' => 200];

    /** @var array<string, string> */
    private array $errors = [];

    private function __construct(private readonly bool $partial)
    {
    }

    /**
     * @param array<string, string|list<string>> $rules a list form allows "|" inside a rule
     * @throws ApiException validation_failed with one message per bad field, keyed like "items.0.qty"
     */
    public static function check(array $input, array $rules, bool $partial = false): array
    {
        $validator = new self($partial);
        $clean = $validator->object(self::tree($rules)['fields'], $input, '');
        if ($validator->errors !== []) {
            throw ApiException::validation($validator->errors);
        }
        return $clean;
    }

    /** Groups "a.*.b" paths into nodes of {rules, fields, each}. */
    private static function tree(array $rules): array
    {
        $new = ['rules' => [], 'fields' => [], 'each' => null];
        $root = $new;
        foreach ($rules as $path => $spec) {
            $node = &$root;
            foreach (explode('.', $path) as $segment) {
                if ($segment === '*') {
                    $node['each'] ??= $new;
                    $node = &$node['each'];
                } else {
                    $node['fields'][$segment] ??= $new;
                    $node = &$node['fields'][$segment];
                }
            }
            foreach (is_array($spec) ? $spec : explode('|', $spec) as $rule) {
                [$name, $argument] = explode(':', $rule, 2) + [1 => ''];
                $node['rules'][$name] = $argument;
            }
            unset($node);
        }
        return $root;
    }

    private function object(array $fields, array $input, string $prefix): array
    {
        $clean = [];
        foreach ($fields as $name => $node) {
            if (!$this->partial || array_key_exists($name, $input)) {
                $clean[$name] = $this->value($node, $input[$name] ?? null, $prefix . $name);
            }
        }
        return $clean;
    }

    private function value(array $node, mixed $value, string $path): mixed
    {
        ['rules' => $rules, 'fields' => $fields, 'each' => $each] = $node;
        $isArray = $fields !== [] || $each !== null || isset($rules['array']);

        if ($value === null || $value === [] || (is_string($value) && trim($value) === '')) {
            if (isset($rules['required'])) {
                return $this->fail($path, 'This field is required.');
            }
            return match (true) {
                isset($rules['default']) => $this->typed(array_diff_key($rules, ['default' => 1]), $rules['default'], $path),
                isset($rules['bool']) => false,
                $isArray && $fields === [] => [],
                default => null,
            };
        }
        if (!$isArray) {
            return $this->typed($rules, $value, $path);
        }
        if (!is_array($value)) {
            return $this->fail($path, 'This value is not valid.');
        }
        if ($fields !== []) {
            return $this->object($fields, $value, "$path.");
        }
        return $this->items($rules, $each, $value, $path);
    }

    private function items(array $rules, ?array $each, array $value, string $path): ?array
    {
        $count = count($value);
        if ($count < (int) ($rules['min'] ?? 0)) {
            return $this->fail($path, "Add at least {$rules['min']}.");
        }
        $max = (int) ($rules['max'] ?? 500);
        if ($count > $max) {
            return $this->fail($path, "No more than $max are allowed.");
        }
        if ($each === null) {
            return $value;
        }
        if ($each['fields'] !== []) {
            $each['rules'] += ['required' => ''];
        }
        $clean = [];
        foreach (array_values($value) as $i => $item) {
            $clean[] = $this->value($each, $item, "$path.$i");
        }
        return $clean;
    }

    private function typed(array $rules, mixed $value, string $path): mixed
    {
        if (isset($rules['bool'])) {
            return filter_var($value, FILTER_VALIDATE_BOOL, FILTER_NULL_ON_FAILURE) ?? $this->fail($path, 'Choose yes or no.');
        }
        if (!is_scalar($value) || is_bool($value)) {
            return $this->fail($path, 'This value is not valid.');
        }
        if (isset($rules['int']) || isset($rules['numeric'])) {
            return $this->number($rules, $value, $path);
        }
        $text = (string) $value;
        if (!mb_check_encoding($text, 'UTF-8')) {
            return $this->fail($path, 'This value contains characters we cannot read.');
        }
        if (isset($rules['raw'])) {
            return $this->length($rules, 'raw', $text, $path);
        }
        $text = isset($rules['text'])
            ? trim(preg_replace(['/\r\n?/', '/[\x00-\x08\x0B-\x1F\x7F]/'], ["\n", ''], $text))
            : trim(preg_replace('/[\x00-\x1F\x7F]+/', ' ', $text));

        foreach (array_keys($rules) as $rule) {
            $text = match ($rule) {
                'email' => $this->email($text, $path),
                'phone' => Phone::parse($text) ?? $this->fail($path, Phone::problem($text)),
                'own_number' => Phone::ownNumber($text) ?? $this->fail($path, 'Enter a number with 10 digits, or choose another country.'),
                'pincode' => preg_match('/^[1-9]\d{5}$/', $pin = str_replace(' ', '', $text)) ? $pin : $this->fail($path, 'Enter a 6-digit PIN code.'),
                'gstin' => $this->gstin($text, $path),
                'isbn' => Isbn::normalise($text) ?? $this->fail($path, 'Enter a valid 10 or 13 digit ISBN.'),
                'slug' => preg_match('/^[a-z0-9]+(-[a-z0-9]+)*$/', $text) ? $text : $this->fail($path, 'Use small letters, numbers and hyphens only.'),
                'url' => $this->url($text, $path),
                'date' => $this->date($text, 'Y-m-d', $path),
                'datetime' => $this->date($text, 'Y-m-d H:i:s', $path),
                'in' => in_array($text, explode(',', $rules['in']), true) ? $text : $this->fail($path, 'Choose one of the listed options.'),
                'required', 'default', 'min', 'max', 'string', 'text' => $text,
                default => throw new InvalidArgumentException("Unknown validation rule: $rule"),
            };
            if ($text === null) {
                return null;
            }
        }
        $type = array_key_first(array_intersect_key(self::LENGTHS, $rules)) ?? 'string';
        return $this->length($rules, $type, $text, $path);
    }

    private function number(array $rules, mixed $value, string $path): int|float|null
    {
        $isInt = isset($rules['int']);
        $number = is_string($value) ? str_replace(',', '', trim($value)) : $value;
        if (!is_numeric($number) || !is_finite((float) $number) || ($isInt && (float) $number !== floor((float) $number))) {
            return $this->fail($path, $isInt ? 'Enter a whole number.' : 'Enter a number.');
        }
        $limit = $isInt ? self::MAX_INT : self::MAX_DECIMAL;
        $min = (float) ($rules['min'] ?? -$limit);
        $max = (float) ($rules['max'] ?? $limit);
        if ($number < $min) {
            return $this->fail($path, "Must be $min or more.");
        }
        if ($number > $max) {
            return $this->fail($path, "Must be $max or less.");
        }
        return $isInt ? (int) $number : (float) $number;
    }

    private function length(array $rules, string $type, string $text, string $path): ?string
    {
        $length = mb_strlen($text);
        $max = (int) ($rules['max'] ?? self::LENGTHS[$type]);
        return match (true) {
            $length < (int) ($rules['min'] ?? 0) => $this->fail($path, "Must be at least {$rules['min']} characters."),
            $length > $max => $this->fail($path, "Must be $max characters or fewer."),
            default => $text,
        };
    }

    private function email(string $text, string $path): ?string
    {
        $email = mb_strtolower($text);
        // A quoted local part ("a,b"@x.in) may hold commas, which some mail programs read as more recipients.
        return filter_var($email, FILTER_VALIDATE_EMAIL) && !str_contains($email, '"') ? $email : $this->fail($path, 'Enter a valid e-mail address.');
    }

    private function gstin(string $text, string $path): ?string
    {
        $gstin = strtoupper(str_replace(' ', '', $text));
        if (preg_match('/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/', $gstin)) {
            $alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
            $sum = 0;
            for ($i = 0; $i < 14; $i++) {
                $product = strpos($alphabet, $gstin[$i]) * ($i % 2 + 1);
                $sum += intdiv($product, 36) + $product % 36;
            }
            if ($alphabet[(36 - $sum % 36) % 36] === $gstin[14]) {
                return $gstin;
            }
        }
        return $this->fail($path, 'Enter a valid 15-character GSTIN.');
    }

    private function url(string $text, string $path): ?string
    {
        $isPath = preg_match('#^/(?![/\\\\])[^\s<>"\\\\]*$#', $text) === 1;
        $isWeb = preg_match('#^https?://#i', $text) === 1 && filter_var($text, FILTER_VALIDATE_URL) !== false;
        return $isPath || $isWeb ? $text : $this->fail($path, 'Enter a full link such as https://example.com, or a path such as /offers.');
    }

    private function date(string $text, string $format, string $path): ?string
    {
        $isDateFirst = preg_match('/^(\d{4})-(\d\d)-(\d\d)(?:$|[T ]\d\d:\d\d)/', $text, $m) && checkdate((int) $m[2], (int) $m[3], (int) $m[1]);
        $ist = new DateTimeZone('Asia/Kolkata');
        try {
            return $isDateFirst ? (new DateTimeImmutable($text, $ist))->setTimezone($ist)->format($format) : $this->fail($path, 'Enter a valid date.');
        } catch (\Exception) {
            return $this->fail($path, 'Enter a valid date.');
        }
    }

    private function fail(string $path, string $message): null
    {
        $this->errors[$path] = $message;
        return null;
    }
}
