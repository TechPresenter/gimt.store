<?php
declare(strict_types=1);

namespace Gimt\Store\Content;

use Gimt\Core\FileCache;
use Gimt\Support\Design\Upgrade;
use Gimt\Support\Design\Versions;
use Gimt\Support\Features;

/** The published design as visitors get it: without hidden parts and without what is outside its dates. */
final class Design
{
    private const SITE = ['theme' => 1, 'header' => 1, 'footer' => 1, 'css' => 1];

    /** Sections about a function of the shop, which leave together with it. */
    private const SECTIONS = [
        'recently_viewed' => 'recently_viewed', 'books_by_exam' => 'exams', 'brands' => 'brands', 'offers' => 'coupons', 'reviews' => 'reviews', 'newsletter' => 'newsletter', 'blog_posts' => 'blog',
    ];

    /** SiteDesign. Names of popups, sections and floating elements are notes of the staff, so visitors get them empty. */
    public static function site(): array
    {
        $doc = self::doc();
        $doc['header']['menu']['items'] = array_values(array_filter($doc['header']['menu']['items'], static fn (array $item): bool => !$item['hidden']));
        return array_intersect_key($doc, self::SITE) + ['floating' => self::floating($doc['floating']), 'popups' => Features::on('popups') ? self::promises(self::shown($doc['popups'])) : [], 'hi' => (object) $doc['hi']];
    }

    /** @return list<array> ResolvedSection[] of the homepage */
    public static function home(): array
    {
        return self::resolved('home', self::doc()['home']['sections']);
    }

    /** @return list<array> BannerItem[] of the offers page */
    public static function offerBanners(): array
    {
        return self::shown(self::doc()['offers']['banners']);
    }

    /** @return array{title: string, subtitle: string|null} */
    public static function offerTexts(): array
    {
        return array_intersect_key(self::doc()['offers'], ['title' => 1, 'subtitle' => 1]);
    }

    /** LandingPageData, or null */
    public static function page(string $slug): ?array
    {
        foreach (self::doc()['pages'] as $page) {
            if ($page['active'] && $page['slug'] === $slug) {
                return ['sections' => self::resolved("page:{$page['id']}", $page['sections'])] + $page;
            }
        }
        return null;
    }

    /** @return list<array> landing pages visitors can open, those hidden from search engines included */
    public static function pages(): array
    {
        return array_values(array_filter(self::doc()['pages'], static fn (array $page): bool => $page['active']));
    }

    /** @return list<array> landing pages for the sitemap */
    public static function publicPages(): array
    {
        return array_values(array_filter(self::pages(), static fn (array $page): bool => !$page['noindex']));
    }

    public static function hasPopup(string $id): bool
    {
        return in_array($id, array_column(self::doc()['popups'], 'id'), true);
    }

    /** Publishing drops this cache with the "content" group. */
    private static function doc(): array
    {
        return FileCache::remember('content:design:' . Upgrade::SCHEMA, 600, Versions::published(...));
    }

    /**
     * Admin changes flush it with the "catalog" group; schedules are up to a minute late. The key names the sections, too: a
     * request that read the design just before it was replaced must not store the old one for everybody after it.
     */
    private static function resolved(string $name, array $sections): array
    {
        $ready = FileCache::remember("catalog:sections:$name:" . sha1(serialize($sections)), 60, static function () use ($sections): array {
            $visible = array_values(array_filter(array_map(self::visible(...), self::shown($sections))));
            $data = SectionData::load($visible);
            return array_map(static fn (array $section): array => ['name' => null, 'data' => $data[$section['id']]] + $section, $visible);
        });
        return array_map(static fn (array $section): array => ['data' => SectionData::forJson($section['data'])] + $section, $ready);
    }

    /** The section without its hidden banners; null when nothing is left to show. */
    private static function visible(array $section): ?array
    {
        if (isset(self::SECTIONS[$section['type']]) && !Features::on(self::SECTIONS[$section['type']])) {
            return null;
        }
        foreach (['slides', 'banners'] as $list) {
            if (isset($section['settings'][$list])) {
                $section['settings'][$list] = self::shown($section['settings'][$list]);
                return $section['settings'][$list] === [] ? null : $section;
            }
        }
        $isHidden = match ($section['type']) {
            'exam_banner' => self::shown([$section['settings']['banner']]) === [],
            'countdown' => $section['settings']['hide_when_over'] && self::isOver($section['settings']['ends_at']),
            default => false,
        };
        return $isHidden ? null : $section;
    }

    /** Its elements keep their dates among their other conditions. */
    private static function floating(array $floating): array
    {
        $live = static fn (array $items): array => array_values(array_filter($items, static fn (array $item): bool => $item['active'] && self::shown([$item['rules']]) !== []));
        return [
            'items' => Features::on('floating_buttons') ? array_map(static fn (array $item): array => ['name' => ''] + $item, $live($floating['items'])) : [],
            'bars' => Features::on('announcement_bars') ? self::promises($live($floating['bars'])) : [],
        ] + $floating;
    }

    /** Popups and bars go when their countdown is over, and while their coupon cannot be used. @return list<array> */
    private static function promises(array $items): array
    {
        $hasNewsletter = Features::on('newsletter');
        $items = array_filter($items, static fn (array $item): bool => !self::isOver($item['countdown_to']) && ($hasNewsletter || ($item['form'] ?? 'none') === 'none'));
        $usable = Promotions::usable(array_values(array_filter(array_column($items, 'coupon_code'))));
        return array_values(array_map(
            static fn (array $item): array => ['name' => ''] + $item,
            array_filter($items, static fn (array $item): bool => $item['coupon_code'] === null || in_array($item['coupon_code'], $usable, true)),
        ));
    }

    /** @return list<array> the items that are switched on and inside their dates */
    private static function shown(array $items): array
    {
        return array_values(array_filter($items, static fn (array $item): bool => !($item['hidden'] ?? false)
            && ($item['active'] ?? true)
            && ($item['starts_at'] === null || self::isOver($item['starts_at']))
            && !self::isOver($item['ends_at'])));
    }

    private static function isOver(?string $localTime): bool
    {
        return $localTime !== null && $localTime !== '' && $localTime <= date('Y-m-d\TH:i');
    }
}
