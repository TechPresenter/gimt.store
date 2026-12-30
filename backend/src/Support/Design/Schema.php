<?php
declare(strict_types=1);

namespace Gimt\Support\Design;

use Gimt\Core\Config;

/** The description of all editable fields, from config/design.php. */
final class Schema
{
    private static ?array $config = null;

    /** Fields of theme, header, footer, floating, offers, page, section_base or section_style. @return list<array> */
    public static function fields(string $part): array
    {
        return self::config()[$part];
    }

    /** @return list<array> */
    public static function popup(): array
    {
        return self::config()['popup']['fields'];
    }

    /** @return array{label: string, description: string, icon: string, group: string, repeatable: bool, fields: list<array>, blank: array}|null */
    public static function section(string $type): ?array
    {
        return self::config()['sections'][$type] ?? null;
    }

    /** @return array{label: string, fields: list<array>, blank: array}|null */
    public static function column(string $type): ?array
    {
        return self::config()['footer_columns'][$type] ?? null;
    }

    /** DesignSchema in design.ts: what the editor builds its forms and its library from. */
    public static function forEditor(): array
    {
        $config = self::config();
        $schema = [];
        foreach (['theme', 'header', 'footer', 'floating', 'offers', 'page', 'section_base', 'section_style'] as $part) {
            $schema[$part] = Field::forEditor($config[$part]);
        }
        foreach ($config['footer_columns'] as $type => $column) {
            $schema['footer_columns'][$type] = ['fields' => Field::forEditor($column['fields']), 'blank' => Document::column(['type' => $type] + $column['blank'])] + $column;
        }
        foreach ($config['sections'] as $type => $section) {
            $schema['sections'][] = ['type' => $type, 'fields' => Field::forEditor($section['fields']), 'blank' => Document::section(['type' => $type] + $section['blank'])] + $section;
        }
        $schema['popup'] = ['fields' => Field::forEditor($config['popup']['fields']), 'templates' => []];
        foreach ($config['popup']['templates'] as $key => ['label' => $label, 'popup' => $popup]) {
            $schema['popup']['templates'][] = ['key' => $key, 'label' => $label, 'popup' => Document::popup($popup)];
        }
        foreach (['items' => 'item', 'bars' => 'bar'] as $list => $part) {
            foreach ($config['floating_templates'][$list] as $key => $template) {
                $schema['floating_templates'][$list][] = ['key' => $key, $part => Document::floatingPart($list, $template[$part])] + $template;
            }
        }
        foreach ($config['theme_presets'] as $key => $preset) {
            $schema['theme_presets'][] = ['key' => $key, 'theme' => Document::theme($preset['theme'])] + $preset;
        }
        foreach ($config['cart_presets'] as $key => $preset) {
            $schema['cart_presets'][] = ['key' => $key, 'cart' => Document::theme(['cart' => $preset['cart']])['cart']] + $preset;
        }
        foreach ($config['layout_presets'] as $key => $preset) {
            $schema['layout_presets'][] = ['key' => $key, 'layout' => Document::theme(['layout' => $preset['layout']])['layout']] + $preset;
        }
        return $schema;
    }

    private static function config(): array
    {
        return self::$config ??= require Config::root('config/design.php');
    }
}
