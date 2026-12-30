<?php
declare(strict_types=1);

namespace Gimt\Api;

use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Logger;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Store\Content\Design;
use Gimt\Support\CategoryTree;
use Gimt\Support\Features;
use Gimt\Support\Settings;
use PDOException;

final class SiteController
{
    /** Reads a real table: a database with lost or missing tables still answers SELECT 1. */
    public function health(): Response
    {
        try {
            Db::value('SELECT setting_key FROM settings LIMIT 1');
            return Response::json(['status' => 'ok']);
        } catch (PDOException $e) {
            Logger::exception($e);
            return Response::json(['status' => 'unavailable'], status: 503);
        }
    }

    /** SiteBootstrap */
    public function site(): Response
    {
        return Response::json([
            'settings' => Settings::site(),
            'design' => Design::site(),
            'categories' => CategoryTree::tree(menuOnly: true),
            'collections' => !Features::on('collections') ? [] : Db::all('SELECT name, slug, icon, tagline FROM collections WHERE is_active = 1 AND show_in_menu = 1 ORDER BY sort_order, name'),
            'popular_exams' => !Features::on('exams') ? [] : Db::all("SELECT name, slug, icon FROM terms WHERE type = 'exam' AND is_active = 1 AND is_popular = 1 ORDER BY sort_order, name"),
            'features' => (object) Features::site(),
            'maintenance' => Features::maintenance(),
        ])->cachePublic();
    }

    public function categories(): Response
    {
        return Response::json(CategoryTree::tree())->cachePublic();
    }

    /** CategoryDetail */
    public function category(Request $request, string $slug): Response
    {
        $node = CategoryTree::node($slug) ?? throw ApiException::notFound('This category does not exist.');
        $parent = $node['parent_id'] === null ? null : CategoryTree::find($node['parent_id']);
        $detail = Db::one('SELECT description, seo_title, seo_description, seo_content FROM categories WHERE id = ?', [$node['id']]);
        return Response::json($node + $detail + [
            'parent' => $parent === null ? null : ['name' => $parent['name'], 'slug' => $parent['slug'], 'url' => $parent['url']],
        ])->cachePublic();
    }
}
