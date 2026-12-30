<?php
declare(strict_types=1);

namespace Gimt\Seo;

use Gimt\Core\Db;
use Gimt\Support\Settings;

/**
 * The title, description, picture and noindex a page is shown with. From strong to weak: the entry in seo_overrides,
 * the record's own text, the pattern of its type. What is null is decided by the page itself.
 */
final class Meta
{
    /**
     * GET /seo/meta: ready to print, the store name included.
     *
     * @return array{title: ?string, description: ?string, image: ?string, noindex: bool}
     */
    public static function forPath(string $path): array
    {
        $row = Records::byPath($path);
        if ($row !== null) {
            $shown = self::effective([$row])[0];
            return [
                'title' => $shown['title_from'] === 'page' ? null : $shown['title'],
                'description' => $shown['description_from'] === 'page' ? null : $shown['description'],
                'image' => $shown['image'],
                'noindex' => $shown['noindex'],
            ];
        }
        $override = Db::one('SELECT title, description, og_image, noindex FROM seo_overrides WHERE path = ?', [$path]);
        return [
            'title' => $override['title'] ?? null,
            'description' => $override['description'] ?? null,
            'image' => $override['og_image'] ?? null,
            'noindex' => (bool) ($override['noindex'] ?? false),
        ];
    }

    /**
     * What pages show and where it comes from.
     *
     * @param list<array> $rows from Records
     * @return list<array{title: ?string, description: ?string, image: ?string, noindex: bool, title_from: string, description_from: string}>
     */
    public static function effective(array $rows): array
    {
        $patterns = SeoSettings::get('patterns');
        $store = Settings::get('store_name');
        $texts = array_map(static fn (string $type): string => implode(' ', $patterns[$type] ?? []) . (Patterns::FALLBACK[$type] ?? ''), array_unique(array_column($rows, 'type')));
        $values = Records::values($rows, Patterns::used(implode(' ', $texts)), $store);
        return array_map(static function (array $row, array $values) use ($patterns, $store): array {
            $pattern = $patterns[$row['type']] ?? null;
            [$title, $titleFrom] = match (true) {
                $row['override_title'] !== null => [$row['override_title'], 'override'],
                $row['seo_title'] !== null => [$row['type'] === 'route' ? $row['seo_title'] : self::withStore($row['seo_title'], $store), 'own'],
                $pattern !== null => [Patterns::title($pattern['title'], $values), 'pattern'],
                default => [$row['page_title'] === null ? null : self::withStore($row['page_title'], $store), 'page'],
            };
            [$description, $descriptionFrom] = match (true) {
                $row['override_description'] !== null => [$row['override_description'], 'override'],
                $row['seo_description'] !== null => [$row['seo_description'], 'own'],
                $pattern !== null => [Patterns::description($pattern['description'], $values) ?: Patterns::description(Patterns::FALLBACK[$row['type']], $values), 'pattern'],
                default => [$row['page_description'], 'page'],
            };
            return [
                'title' => $title,
                'description' => $description,
                'image' => $row['override_image'] ?? $row['share_image'],
                'noindex' => $row['override_noindex'] || $row['noindex'],
                'title_from' => $titleFrom,
                'description_from' => $descriptionFrom,
            ];
        }, $rows, $values);
    }

    /** Own titles are written without the store name; it is added when it fits. */
    public static function withStore(string $title, string $store): string
    {
        $long = "$title | $store";
        return mb_stripos($title, $store) !== false || TextWidth::title($long) > TextWidth::TITLE_MAX ? $title : $long;
    }
}
