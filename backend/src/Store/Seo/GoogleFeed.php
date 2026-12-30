<?php
declare(strict_types=1);

namespace Gimt\Store\Seo;

use DateTimeImmutable;
use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Support\CategoryTree;
use Gimt\Support\Isbn;
use Gimt\Support\Money;
use Gimt\Support\Pricing;
use Gimt\Support\ProductCards;
use Gimt\Support\Settings;
use XMLWriter;

/** Google Merchant Center feed: physical, visible products that have an image. Prices include GST. */
final class GoogleFeed
{
    private const NAMESPACE = 'http://base.google.com/ns/1.0';
    /** Google's own taxonomy: Media > Books. Other products are classified by Google. */
    private const BOOKS = '784';

    public static function xml(): string
    {
        $images = [];
        foreach (Db::all('SELECT product_id, path FROM product_images ORDER BY product_id, sort_order, id') as $image) {
            $images[$image['product_id']][] = $image['path'];
        }
        $shipping = Db::one("SELECT * FROM shipping_methods WHERE code = 'standard' AND is_active = 1");

        $xml = new XMLWriter();
        $xml->openMemory();
        $xml->startDocument('1.0', 'UTF-8');
        $xml->startElement('rss');
        $xml->writeAttribute('version', '2.0');
        $xml->writeAttribute('xmlns:g', self::NAMESPACE);
        $xml->startElement('channel');
        $xml->writeElement('title', Settings::get('store_name'));
        $xml->writeElement('link', Config::url('/'));
        $xml->writeElement('description', Settings::get('tagline'));
        foreach (Db::each(
            'SELECT p.id, p.sku, p.name, p.slug, p.short_description, p.description, p.image, p.mrp, ' . Pricing::PRICE . ' AS price, deal.starts_at AS deal_from, deal.ends_at AS deal_until, p.stock_qty, p.weight_grams, p.is_book, p.category_id,
                    b.name AS brand, pb.isbn13
             FROM ' . ProductCards::FROM . ' LEFT JOIN product_books pb ON pb.product_id = p.id LEFT JOIN deals deal ON deal.id = dl.deal_id
             WHERE ' . ProductCards::VISIBLE . " AND p.type = 'physical' AND p.image IS NOT NULL AND p.image <> '' ORDER BY p.id",
        ) as $row) {
            self::item($xml, $row, array_values(array_diff($images[$row['id']] ?? [], [$row['image']])), $shipping);
        }
        $xml->endElement();
        $xml->endElement();
        $xml->endDocument();
        return $xml->outputMemory();
    }

    private static function item(XMLWriter $xml, array $row, array $extraImages, ?array $shipping): void
    {
        [$mrp, $price] = [Money::paise($row['mrp']), Money::paise($row['price'])];
        $isbn = Isbn::shown($row['isbn13']);
        $text = trim(preg_replace('/\s+/u', ' ', html_entity_decode(strip_tags(str_replace('<', ' <', $row['description'] ?? '')), ENT_QUOTES | ENT_HTML5)));
        $fields = [
            'id' => $row['sku'],
            'title' => mb_substr($row['name'], 0, 150),
            'description' => mb_substr($text ?: $row['short_description'] ?: $row['name'], 0, 5000),
            'link' => Config::url("/product/{$row['slug']}"),
            'image_link' => self::image($row['image']),
            'additional_image_link' => array_map(self::image(...), array_slice($extraImages, 0, 10)),
            'availability' => $row['stock_qty'] > 0 ? 'in_stock' : 'out_of_stock',
            'condition' => 'new',
            'price' => self::price(max($mrp, $price)),
            'sale_price' => $price < $mrp ? self::price($price) : null,
            // Google keeps the last price it fetched, so it has to know when a deal is over.
            'sale_price_effective_date' => $price < $mrp && $row['deal_until'] !== null ? self::time($row['deal_from']) . '/' . self::time($row['deal_until']) : null,
            'brand' => $row['brand'],
            'gtin' => $isbn,
            'identifier_exists' => $isbn === null ? 'no' : null,
            'google_product_category' => $row['is_book'] ? self::BOOKS : null,
            'product_type' => implode(' > ', array_column(CategoryTree::breadcrumbs($row['category_id']), 'name')),
            'shipping_weight' => $row['weight_grams'] > 0 ? $row['weight_grams'] / 1000 . ' kg' : null,
        ];
        $xml->startElement('item');
        foreach ($fields as $name => $values) {
            foreach (array_filter((array) $values, 'strlen') as $value) {
                $xml->writeElement("g:$name", self::clean((string) $value));
            }
        }
        if ($shipping !== null) {
            $xml->startElement('g:shipping');
            $xml->writeElement('g:country', 'IN');
            $xml->writeElement('g:service', self::clean($shipping['name']));
            $xml->writeElement('g:price', self::price(self::shippingCharge($shipping, $row['weight_grams'], $price)));
            $xml->endElement();
        }
        $xml->endElement();
    }

    /** One piece of this product alone, sent by the standard method to an ordinary pincode. */
    private static function shippingCharge(array $method, int $weight, int $price): int
    {
        if ($method['free_above'] !== null && $price >= Money::paise($method['free_above'])) {
            return 0;
        }
        return Money::paise($method['base_charge']) + (int) ceil(max(0, $weight - $method['base_weight_grams']) / 500) * Money::paise($method['per_500g_charge']);
    }

    private static function price(int $paise): string
    {
        return Money::decimal($paise) . ' INR';
    }

    /** The form in Google's documentation: 2026-12-27T10:00+0530 */
    private static function time(string $datetime): string
    {
        return (new DateTimeImmutable($datetime))->format('Y-m-d\TH:iO');
    }

    private static function image(string $path): string
    {
        return Config::url(str_starts_with($path, '/') ? $path : "/media/$path");
    }

    /** XML 1.0 has no way to write control characters. */
    private static function clean(string $text): string
    {
        return preg_replace('/[^\x{9}\x{A}\x{D}\x{20}-\x{D7FF}\x{E000}-\x{FFFD}\x{10000}-\x{10FFFF}]/u', '', mb_scrub($text));
    }
}
