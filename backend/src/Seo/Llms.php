<?php
declare(strict_types=1);

namespace Gimt\Seo;

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Store\Catalog\Collections;
use Gimt\Support\CategoryTree;
use Gimt\Support\Features;
use Gimt\Support\Settings;

/** llms.txt: a short map of the shop for AI assistants (llmstxt.org). Google does not use it. */
final class Llms
{
    /** @param array{is_active: bool, intro: string, notes: string}|null $settings null = the saved ones */
    public static function text(?array $settings = null): ?string
    {
        $settings ??= SeoSettings::get('llms');
        if (!$settings['is_active']) {
            return null;
        }
        $shop = Settings::all();
        $intro = $settings['intro'] !== '' ? $settings['intro'] : "{$shop['tagline']}. Online store in India for books, e-books, stationery, exam preparation, student essentials, electronics, STEM kits and office supplies.";
        $free = $shop['free_shipping_above'] > 0 ? " Free standard delivery on orders above ₹{$shop['free_shipping_above']}." : '';
        $sections = [
            'Shop by category' => array_merge(...array_map(
                static fn (array $c): array => [self::link($c['name'], $c['url'], $c['tagline']), ...array_map(static fn (array $child): string => '  ' . self::link($child['name'], $child['url']), $c['children'])],
                CategoryTree::tree(menuOnly: true),
            )),
            'Exam preparation' => [
                self::link('All exams', '/exams'),
                ...array_map(
                    static fn (array $exam): ?string => self::link($exam['name'], "/exam/{$exam['slug']}"),
                    Db::all("SELECT name, slug FROM terms WHERE type = 'exam' AND is_active = 1 ORDER BY sort_order, name LIMIT 30"),
                ),
            ],
            'Collections' => array_map(
                static fn (array $c): ?string => self::link($c['name'], "/collection/{$c['slug']}", $c['tagline']),
                array_values(array_filter(Collections::list(), static fn (array $c): bool => $c['product_count'] > 0)),
            ),
            'Schools, colleges and suppliers' => [self::link('Bulk orders and quotes', '/bulk-order'), self::link('School and college partnership', '/partnership'), self::link('Become a vendor', '/become-a-vendor')],
            'Help and policies' => [
                self::link('Help center', '/help'), self::link('Track an order', '/track-order'), self::link('Shipping policy', '/policies/shipping'), self::link('Returns policy', '/policies/returns'),
                self::link('Terms', '/policies/terms'), self::link('Privacy', '/policies/privacy'), self::link('About', '/about'),
                self::link('Contact', '/contact', "{$shop['support_phone']}, {$shop['support_email']}, {$shop['support_hours']}"),
            ],
            'Data' => [self::link('Sitemap', '/sitemap.xml'), Features::on('google_feed') ? self::link('Product feed', '/feeds/google.xml') : null, self::link('Blog', '/blog'), self::link('Blog feed', '/blog/rss.xml')],
        ];
        $text = "# {$shop['store_name']}\n\n> $intro Prices are in Indian Rupees and include " . (Settings::get('seller.gstin') !== '' ? 'GST' : 'all taxes') . ".$free\n" . ($settings['notes'] === '' ? '' : "\n{$settings['notes']}\n");
        foreach (array_filter(array_map(array_filter(...), $sections)) as $title => $lines) {
            $text .= "\n## $title\n" . implode("\n", $lines) . "\n";
        }
        return $text;
    }

    /** Null for a page that is switched off. */
    private static function link(string $name, string $path, ?string $note = null): ?string
    {
        return !Features::pathIsOn($path) ? null : "- [$name](" . Config::url($path) . ')' . (($note ?? '') === '' ? '' : ": $note");
    }
}
