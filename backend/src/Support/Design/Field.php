<?php
declare(strict_types=1);

namespace Gimt\Support\Design;

/**
 * Describes one editable field of the design document: FieldSchema in design.ts, plus keys only the server uses:
 * default (value of a new or missing field), id (a group with its own id), pattern ([regular expression, message]) and
 * internal (part of the document that has no effect in this place, so the editor does not offer it).
 *
 * Field::text('title', 'Title', max: 80, help: 'Short titles work best.', when: ['key' => 'type', 'in' => ['image']])
 */
final class Field
{
    private const SERVER_KEYS = ['default' => 1, 'id' => 1, 'pattern' => 1, 'internal' => 1];
    public const BACKGROUND = ['type' => 'none', 'color' => null, 'from' => null, 'to' => null, 'angle' => 90, 'image' => null, 'overlay' => null, 'overlay_opacity' => 0];
    public const SOURCE = ['type' => 'bestsellers', 'slug' => null, 'ids' => [], 'sort' => 'default', 'limit' => 12];

    public static function text(string $key, string $label, mixed ...$more): array
    {
        return self::make('text', $key, $label, $more + ['max' => 120]);
    }

    public static function textarea(string $key, string $label, mixed ...$more): array
    {
        return self::make('textarea', $key, $label, $more + ['max' => 400]);
    }

    public static function html(string $key, string $label, mixed ...$more): array
    {
        return self::make('html', $key, $label, $more + ['max' => 60_000]);
    }

    /** Whole numbers unless "step" is a fraction. */
    public static function number(string $key, string $label, int $min, int $max, mixed ...$more): array
    {
        return self::make('number', $key, $label, ['min' => $min, 'max' => $max] + $more);
    }

    public static function range(string $key, string $label, int $min, int $max, mixed ...$more): array
    {
        return self::make('range', $key, $label, ['min' => $min, 'max' => $max] + $more);
    }

    public static function toggle(string $key, string $label, mixed ...$more): array
    {
        return self::make('toggle', $key, $label, $more);
    }

    /** @param array<string|int, string> $options value => label */
    public static function select(string $key, string $label, array $options, mixed ...$more): array
    {
        $list = array_map(static fn (string|int $value, string $text): array => ['value' => $value, 'label' => $text], array_keys($options), $options);
        return self::make('select', $key, $label, ['options' => $list] + $more);
    }

    public static function color(string $key, string $label, mixed ...$more): array
    {
        return self::make('color', $key, $label, $more + ['default' => isset($more['nullable']) ? null : '#ffffff']);
    }

    public static function image(string $key, string $label, mixed ...$more): array
    {
        return self::make('image', $key, $label, $more);
    }

    public static function icon(string $key, string $label, mixed ...$more): array
    {
        return self::make('icon', $key, $label, $more);
    }

    public static function url(string $key, string $label, mixed ...$more): array
    {
        return self::make('url', $key, $label, $more + ['max' => 500]);
    }

    public static function datetime(string $key, string $label, mixed ...$more): array
    {
        return self::make('datetime', $key, $label, $more);
    }

    public static function font(string $key, string $label, mixed ...$more): array
    {
        return self::make('font', $key, $label, $more);
    }

    public static function coupon(string $key, string $label, mixed ...$more): array
    {
        return self::make('coupon', $key, $label, $more + ['nullable' => true, 'max' => 40]);
    }

    public static function anchor(string $key, string $label, mixed ...$more): array
    {
        return self::make('html_id', $key, $label, $more + ['nullable' => true, 'max' => 60]);
    }

    /** @param array $preset overrides of BACKGROUND for a new field */
    public static function background(string $key, string $label, array $preset = [], mixed ...$more): array
    {
        return self::make('background', $key, $label, $more + ['default' => isset($more['nullable']) ? null : $preset + self::BACKGROUND]);
    }

    public static function button(string $key, string $label, mixed ...$more): array
    {
        return self::make('link_button', $key, $label, $more + ['nullable' => true]);
    }

    public static function products(string $key, string $label, mixed ...$more): array
    {
        return self::make('product_source', $key, $label, $more + ['default' => self::SOURCE]);
    }

    /** @param int $max number of entries */
    public static function strings(string $key, string $label, int $max, mixed ...$more): array
    {
        return self::make('strings', $key, $label, ['max' => $max] + $more);
    }

    /**
     * @param list<array> $fields
     * @param array $item what a new row starts with, beyond the defaults of its fields
     */
    public static function list(string $key, string $label, int $max, string $titleKey, array $fields, array $item = [], mixed ...$more): array
    {
        return self::make('list', $key, $label, ['max' => $max, 'title_key' => $titleKey, 'fields' => $fields, 'new_item' => $item + self::defaults($fields)] + $more);
    }

    /** @param list<array> $fields */
    public static function group(string $key, string $label, array $fields, mixed ...$more): array
    {
        return self::make('group', $key, $label, ['fields' => $fields] + $more + (isset($more['nullable']) ? ['new_item' => self::defaults($fields)] : []));
    }

    /**
     * One value each for computers, tablets and phones.
     *
     * @param callable(string, string, mixed): array $field makes the field of one device from its key, its name and the default
     * @param array{mixed, mixed, mixed} $defaults
     */
    public static function perDevice(string $key, string $label, callable $field, array $defaults, mixed ...$more): array
    {
        return self::group($key, $label, [$field('desktop', 'Computers', $defaults[0]), $field('tablet', 'Tablets', $defaults[1]), $field('phone', 'Phones', $defaults[2])], ...$more, per_device: true);
    }

    /** Numbers of weekdays, 1 = Monday. */
    public static function days(string $key, string $label, mixed ...$more): array
    {
        return self::make('days', $key, $label, $more + ['default' => []]);
    }

    /** "18:30" */
    public static function time(string $key, string $label, mixed ...$more): array
    {
        return self::make('time', $key, $label, $more);
    }

    /** @param list<array> $fields @return array<string, mixed> field key => default */
    public static function defaults(array $fields): array
    {
        return array_combine(array_column($fields, 'key'), array_map(self::defaultOf(...), $fields));
    }

    public static function defaultOf(array $field): mixed
    {
        return match (true) {
            array_key_exists('default', $field) => $field['default'],
            isset($field['nullable']) => null,
            $field['type'] === 'group' => self::defaults($field['fields']),
            $field['type'] === 'toggle' => false,
            $field['type'] === 'select' => $field['options'][0]['value'],
            in_array($field['type'], ['number', 'range'], true) => $field['min'],
            in_array($field['type'], ['strings', 'list'], true) => [],
            $field['type'] === 'link_button' => ['label' => '', 'url' => ''],
            default => '',
        };
    }

    /** Marks fields that exist in the document but have no effect in this place. */
    public static function hide(array $fields, string ...$keys): array
    {
        return array_map(static fn (array $field): array => in_array($field['key'], $keys, true) ? ['internal' => true] + $field : $field, $fields);
    }

    /** Puts fields on another tab of the inspector. */
    public static function on(string $tab, array ...$fields): array
    {
        return array_map(static fn (array $field): array => $field + ['tab' => $tab], $fields);
    }

    /** The fields as the editor gets them. */
    public static function forEditor(array $fields): array
    {
        $visible = array_values(array_filter($fields, static fn (array $field): bool => !isset($field['internal'])));
        return array_map(static function (array $field): array {
            $field = array_diff_key($field, self::SERVER_KEYS);
            return isset($field['fields']) ? ['fields' => self::forEditor($field['fields'])] + $field : $field;
        }, $visible);
    }

    private static function make(string $type, string $key, string $label, array $more): array
    {
        return ['key' => $key, 'type' => $type, 'label' => $label] + $more;
    }
}
