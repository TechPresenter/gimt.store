<?php
declare(strict_types=1);

namespace Gimt\Store\Content;

use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Store\Seo\Redirects;
use Gimt\Store\Seo\Sitemap;
use Gimt\Support\Format;

final class ContentController
{
    /** HomeData in design.ts */
    public function home(): Response
    {
        return Response::json(['sections' => Design::home()])->cachePublic();
    }

    /** PublicCoupon[], for the product page and the cart: they work without the offers page */
    public function coupons(): Response
    {
        return Response::json(Promotions::coupons())->cachePublic();
    }

    public function offers(): Response
    {
        return Response::json([
            'coupons' => Promotions::coupons(),
            'deals' => Promotions::deals(),
            'deal_of_day' => Promotions::dealOfDay(),
            ...Design::offerTexts(),
            'banners' => Design::offerBanners(),
        ])->cachePublic();
    }

    public function page(Request $request, string $slug): Response
    {
        $page = Db::one('SELECT slug, title, body, seo_title, seo_description, updated_at FROM pages WHERE slug = ? AND is_active = 1', [$slug])
            ?? throw Redirects::missing(Sitemap::PAGE_PATHS[$slug] ?? "/$slug", 'This page does not exist.');
        return Response::json(['updated_at' => Format::iso($page['updated_at'])] + $page)->cachePublic();
    }

    public function posts(Request $request): Response
    {
        [$page, $perPage] = [$request->page(), $request->perPage(12)];
        $topic = $request->query('topic');
        $where = Posts::PUBLISHED . ($topic === null ? '' : ' AND topic = ?');
        $params = $topic === null ? [] : [$topic];
        return Response::paginated(
            Posts::cards("$where ORDER BY published_at DESC, id DESC LIMIT ? OFFSET ?", [...$params, $perPage, ($page - 1) * $perPage]),
            Db::value("SELECT COUNT(*) FROM blog_posts WHERE $where", $params),
            $page,
            $perPage,
        )->cachePublic();
    }

    public function post(Request $request, string $slug): Response
    {
        $post = Db::one('SELECT ' . Posts::CARD . ', body, seo_title, seo_description, updated_at FROM blog_posts WHERE slug = ? AND ' . Posts::PUBLISHED, [$slug])
            ?? throw Redirects::missing("/blog/$slug", 'This article does not exist.');
        return Response::json([
            'updated_at' => Format::iso($post['updated_at']),
            'related' => Posts::cards(Posts::PUBLISHED . ' AND slug <> ? ORDER BY topic <=> ? DESC, published_at DESC, id DESC LIMIT 3', [$slug, $post['topic']]),
        ] + Posts::card($post))->cachePublic();
    }

    /** FaqGroup[]; topics follow the order of their first question. */
    public function faqs(Request $request): Response
    {
        $groups = [];
        foreach (Db::all('SELECT id, topic, question, answer FROM faqs WHERE is_active = 1 ORDER BY sort_order, id LIMIT 500') as $faq) {
            $groups[$faq['topic']] ??= ['topic' => $faq['topic'], 'items' => []];
            $groups[$faq['topic']]['items'][] = ['id' => $faq['id'], 'question' => $faq['question'], 'answer' => $faq['answer']];
        }
        return Response::json(array_values($groups))->cachePublic();
    }
}
