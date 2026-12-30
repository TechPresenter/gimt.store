<?php
declare(strict_types=1);

namespace Gimt\Seed;

use Gimt\Core\Db;
use Gimt\Support\HtmlSanitizer;

/** Categories, terms, brands, authors and collections. */
final class Taxonomy
{
    private const LESS_POPULAR = ['other-exams', 'management', 'diploma-iti', 'ca'];

    public static function run(): string
    {
        return implode(', ', [
            self::categories() . ' categories',
            self::terms() . ' terms',
            self::brands() . ' brands',
            self::authors() . ' authors',
            self::collections() . ' collections',
        ]);
    }

    private static function categories(): int
    {
        $count = 0;
        foreach (Data::load('content/categories') as $position => $parent) {
            $children = $parent['children'];
            unset($parent['children']);
            $parentId = Db::insert('categories', ['sort_order' => $position + 1, 'seo_content' => HtmlSanitizer::clean($parent['seo_content'])] + $parent);
            foreach ($children as $order => [$slug, $name, $tagline, $icon, $seoTitle, $seoDescription, $seoContent]) {
                Db::insert('categories', [
                    'parent_id' => $parentId,
                    'slug' => $slug,
                    'name' => $name,
                    'tagline' => $tagline,
                    'icon' => $icon,
                    'image' => $parent['image'],
                    'tint' => $parent['tint'],
                    'description' => $seoDescription,
                    'sort_order' => $order + 1,
                    'seo_title' => $seoTitle,
                    'seo_description' => $seoDescription,
                    'seo_content' => HtmlSanitizer::clean($seoContent),
                ]);
            }
            $count += 1 + count($children);
        }
        return $count;
    }

    private static function terms(): int
    {
        $rows = [];
        foreach (Data::load('content/terms') as $type => $terms) {
            foreach ($terms as $order => $term) {
                [$slug, $name, $tagline, $icon, $tint, $seoTitle, $seoDescription, $description] = $term + array_fill(0, 8, null);
                $rows[] = [
                    'type' => $type,
                    'slug' => $slug,
                    'name' => $name,
                    'tagline' => $tagline,
                    'icon' => $icon,
                    'tint' => $tint,
                    'seo_title' => $seoTitle,
                    'seo_description' => $seoDescription,
                    'description' => $description,
                    'is_popular' => $icon !== null && !in_array($slug, self::LESS_POPULAR, true),
                    'sort_order' => $order + 1,
                ];
            }
        }
        Db::insertMany('terms', $rows);
        return count($rows);
    }

    private static function brands(): int
    {
        $rows = [];
        foreach ([...Data::load('taxonomy-books')['brands'], ...Data::load('taxonomy-goods')['brands']] as $order => [$slug, $name, $kind, $description, $featured, $logo]) {
            $rows[] = ['slug' => $slug, 'name' => $name, 'kind' => $kind, 'description' => $description, 'is_featured' => $featured, 'logo' => $logo, 'sort_order' => $order + 1];
        }
        Db::insertMany('brands', $rows);
        return count($rows);
    }

    private static function authors(): int
    {
        $rows = array_map(static fn (array $author): array => array_combine(['name', 'slug', 'bio'], $author), Data::load('taxonomy-books')['authors']);
        Db::insertMany('authors', $rows);
        return count($rows);
    }

    private static function collections(): int
    {
        $rows = [];
        foreach (Data::load('content/collections') as $order => [$slug, $name, $tagline, $icon, $tint, $inMenu, $rules, $seoTitle, $seoDescription, $description]) {
            $rows[] = [
                'slug' => $slug,
                'name' => $name,
                'tagline' => $tagline,
                'icon' => $icon,
                'tint' => $tint,
                'show_in_menu' => $inMenu,
                'mode' => 'rule',
                'rules' => $rules,
                'seo_title' => $seoTitle,
                'seo_description' => $seoDescription,
                'description' => $description,
                'sort_order' => $order + 1,
            ];
        }
        Db::insertMany('collections', $rows);
        return count($rows);
    }
}
