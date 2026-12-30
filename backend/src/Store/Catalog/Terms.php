<?php
declare(strict_types=1);

namespace Gimt\Store\Catalog;

use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Support\Features;
use Gimt\Support\ProductCards;

/** Classes, courses, exams, subjects, boards and languages with their number of visible products. */
final class Terms
{
    /** Types that can be switched off. */
    private const FEATURES = ['exam' => 'exams', 'class' => 'classes', 'course' => 'courses'];

    /** @return list<array> Term[] of one type, or of every type */
    public static function list(?string $type = null): array
    {
        $all = FileCache::remember('catalog:terms', 300, static fn (): array => array_map(
            static fn (array $row): array => ['is_popular' => (bool) $row['is_popular']] + $row,
            Db::all(
                'SELECT t.id, t.type, t.name, t.slug, t.tagline, t.icon, t.tint, t.is_popular, COALESCE(n.total, 0) AS product_count
                 FROM terms t LEFT JOIN (
                    SELECT pt.term_id, COUNT(*) AS total FROM product_terms pt JOIN products p ON p.id = pt.product_id JOIN categories c ON c.id = p.category_id
                    WHERE ' . ProductCards::VISIBLE . ' GROUP BY pt.term_id
                 ) n ON n.term_id = t.id WHERE t.is_active = 1 ORDER BY t.type, t.sort_order, t.name',
            ),
        ));
        return array_values(array_filter($all, static fn (array $term): bool => ($type === null || $term['type'] === $type) && self::isOn($term['type'])));
    }

    /** Can visitors shop by this type? */
    public static function isOn(string $type): bool
    {
        return !isset(self::FEATURES[$type]) || Features::on(self::FEATURES[$type]);
    }

    /** TermDetail, or null */
    public static function detail(string $type, string $slug): ?array
    {
        foreach (self::list($type) as $term) {
            if ($term['slug'] === $slug) {
                return $term + Db::one('SELECT description, seo_title, seo_description FROM terms WHERE id = ?', [$term['id']]);
            }
        }
        return null;
    }
}
