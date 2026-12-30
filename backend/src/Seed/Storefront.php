<?php
declare(strict_types=1);

namespace Gimt\Seed;

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Support\Design\Versions;
use Gimt\Support\HtmlSanitizer;

/** What the shop front needs besides products: delivery, offers, the design, pages, FAQs and blog. */
final class Storefront
{
    private const BLOG_AUTHOR = 'GIMT Editorial Team';

    public static function shipping(): string
    {
        $data = Data::load('content/promotions');
        Db::insertMany('shipping_methods', $data['shipping_methods']);
        Db::insertMany('pincode_rules', self::rows(['prefix', 'label', 'is_serviceable', 'cod_available', 'extra_charge', 'extra_days'], $data['pincode_rules']));
        return count($data['shipping_methods']) . ' methods, ' . count($data['pincode_rules']) . ' PIN code rules';
    }

    public static function promotions(): string
    {
        $data = Data::load('content/promotions');
        $since = date('Y-m-d H:i:s', strtotime('today -90 days'));
        foreach ($data['coupons'] as $coupon) {
            $category = isset($coupon['category']) ? Db::value('SELECT id FROM categories WHERE slug = ?', [$coupon['category']]) : null;
            unset($coupon['category']);
            Db::insert('coupons', $coupon + ['category_id' => $category, 'starts_at' => $since, 'created_at' => $since]);
        }

        $ids = Db::pairs('SELECT sku, id FROM products');
        $deals = [];
        foreach ([$data['deal_of_day'], ...$data['deals']] as $position => [$sku, $title, $price, $startedDaysAgo, $endsInDays]) {
            $starts = date('Y-m-d H:i:s', strtotime("today -$startedDaysAgo days"));
            $deals[] = [
                'product_id' => $ids[$sku],
                'title' => $title,
                'deal_price' => $price,
                'starts_at' => $starts,
                'ends_at' => date('Y-m-d H:i:s', strtotime("today +$endsInDays days") - 1),
                'is_deal_of_day' => $position === 0,
                'renews_daily' => $position === 0,
                'created_at' => $starts,
            ];
        }
        Db::insertMany('deals', $deals);
        return count($data['coupons']) . ' coupons, ' . count($deals) . ' deals';
    }

    public static function design(): string
    {
        Versions::install();
        return 'the original design, published';
    }

    public static function pages(): string
    {
        $rows = [];
        foreach (Data::load('content/pages') as $slug => [$title, $seoTitle, $seoDescription, $body]) {
            $rows[] = ['slug' => $slug, 'title' => $title, 'seo_title' => $seoTitle, 'seo_description' => $seoDescription, 'body' => HtmlSanitizer::clean($body)];
        }
        Db::insertMany('pages', $rows);
        return count($rows) . ' pages';
    }

    public static function faqs(): string
    {
        $rows = [];
        foreach (Data::load('content/faqs') as $topic => $questions) {
            foreach ($questions as [$question, $answer]) {
                $rows[] = ['topic' => $topic, 'question' => $question, 'answer' => HtmlSanitizer::clean($answer), 'sort_order' => count($rows) + 1];
            }
        }
        Db::insertMany('faqs', $rows);
        return count($rows) . ' questions';
    }

    /** Covers come from database/seeds/artwork; a post without its picture still works. */
    public static function blog(): string
    {
        $rows = $media = [];
        foreach (Data::load('content/posts') as $post) {
            $published = date('Y-m-d H:i:s', strtotime("today -{$post['days_ago']} days 10:30"));
            $cover = "blog/{$post['slug']}.webp";
            $hasCover = is_file(Config::media($cover));
            unset($post['days_ago']);
            $rows[] = ['body' => HtmlSanitizer::clean($post['body'])] + $post + [
                'cover' => $hasCover ? $cover : null,
                'author_name' => self::BLOG_AUTHOR,
                'status' => 'published',
                'published_at' => $published,
                'created_at' => $published,
                'updated_at' => $published,
            ];
            if ($hasCover) {
                [$width, $height] = getimagesize(Config::media($cover));
                $media[] = ['path' => $cover, 'original_name' => basename($cover), 'alt' => $post['title'], 'width' => $width, 'height' => $height, 'size_bytes' => filesize(Config::media($cover)), 'created_at' => $published];
            }
        }
        Db::insertMany('blog_posts', $rows);
        Db::insertMany('media', $media);
        return count($rows) . ' posts, ' . count($media) . ' covers';
    }

    /** @param list<string> $columns @param list<list<mixed>> $rows */
    private static function rows(array $columns, array $rows): array
    {
        return array_map(static fn (array $row): array => array_combine($columns, $row), $rows);
    }
}
