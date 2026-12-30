<?php
declare(strict_types=1);

namespace Gimt\Admin\Cms;

use Gimt\Admin\Common\ContentChange;
use Gimt\Admin\Common\ListQuery;
use Gimt\Admin\Common\MediaPath;
use Gimt\Admin\Common\Write;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Store\Seo\Sitemap;
use Gimt\Support\Format;
use Gimt\Support\HtmlSanitizer;
use Gimt\Support\Slug;

/** /admin/cms/pages. The pages the storefront links to (Sitemap::PAGE_PATHS) keep their slug and cannot be deleted. */
final class PageController
{
    private const KEYS = ['uq_pages_slug' => ['slug', 'Another page already uses this address.']];

    public function index(Request $request): Response
    {
        return ListQuery::from($request)->search('title', 'slug')->sort(['title' => 'title, id'], 'title')->respond('*', 'pages', self::shape(...));
    }

    public function store(Request $request): Response
    {
        $row = $this->input($request);
        $row['slug'] ??= Slug::unique('pages', $row['title']);
        $id = Write::unique(self::KEYS, static fn (): int => Write::run($request, 'page.create', null, "Created the page {$row['title']}", static fn (): int => Db::insert('pages', $row)));
        return $this->saved($id, 201);
    }

    public function update(Request $request, int $id): Response
    {
        $page = Write::find('pages', $id, 'page');
        $row = $this->input($request->fill($page));
        $row['slug'] ??= $page['slug'];
        if ($row['slug'] !== $page['slug'] && isset(Sitemap::PAGE_PATHS[$page['slug']])) {
            throw ApiException::validation(['slug' => 'The store links to this page, so its address cannot change.']);
        }
        Write::unique(self::KEYS, static fn (): int => Write::run($request, 'page.update', $id, "Changed the page {$row['title']}", static fn (): int => Db::update('pages', $row, ['id' => $id])));
        return $this->saved($id);
    }

    public function destroy(Request $request, int $id): Response
    {
        $page = Write::find('pages', $id, 'page');
        if (isset(Sitemap::PAGE_PATHS[$page['slug']])) {
            throw ApiException::conflict('The store links to this page. Switch it off instead of deleting it.');
        }
        Write::run($request, 'page.delete', $id, "Deleted the page {$page['title']}", static fn (): int => Db::delete('pages', ['id' => $id]));
        ContentChange::published();
        return Response::json(['ok' => true]);
    }

    private function input(Request $request): array
    {
        $input = $request->validate([
            'slug' => 'slug|max:120',
            'title' => 'required|string|max:160',
            'body' => 'required|text|max:200000',
            'seo_title' => 'string|max:190',
            'seo_description' => 'string|max:320',
            'is_active' => 'bool',
        ]);
        $input['body'] = HtmlSanitizer::clean($input['body']) ?? throw ApiException::validation(['body' => 'Write some text for this page.']);
        MediaPath::checkHtml(['body' => $input['body']]);
        return $input;
    }

    private function saved(int $id, int $status = 200): Response
    {
        $page = Write::find('pages', $id, 'page');
        $path = Sitemap::PAGE_PATHS[$page['slug']] ?? null;
        ContentChange::published(...($path === null ? [] : [$path]));
        return Response::json(self::shape($page), status: $status);
    }

    /** AdminPage */
    private static function shape(array $row): array
    {
        return ['is_active' => (bool) $row['is_active'], 'updated_at' => Format::iso($row['updated_at'])] + $row;
    }
}
