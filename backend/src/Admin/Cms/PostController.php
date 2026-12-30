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
use Gimt\Support\Format;
use Gimt\Support\HtmlSanitizer;
use Gimt\Support\Slug;

/** /admin/cms/posts: blog articles. A future published_at schedules the article. */
final class PostController
{
    private const KEYS = ['uq_blog_slug' => ['slug', 'Another article already uses this address.']];

    public function index(Request $request): Response
    {
        return ListQuery::from($request)
            ->search('title', 'topic', 'author_name')
            ->filter('status', $request->enum('status', ['draft', 'published']))
            ->filter('topic', $request->query('topic'))
            ->sort(['newest' => 'COALESCE(published_at, created_at) DESC, id DESC', 'updated' => 'updated_at DESC, id DESC', 'title' => 'title, id'], 'newest')
            ->respond('*', 'blog_posts', self::shape(...));
    }

    public function store(Request $request): Response
    {
        $row = $this->input($request);
        $row['slug'] ??= Slug::unique('blog_posts', $row['title']);
        $row['published_at'] ??= $row['status'] === 'published' ? date('Y-m-d H:i:s') : null;
        $id = Write::unique(self::KEYS, static fn (): int => Write::run($request, 'post.create', null, "Created the article {$row['title']}", static fn (): int => Db::insert('blog_posts', $row)));
        return $this->saved($id, 201);
    }

    public function update(Request $request, int $id): Response
    {
        $post = Write::find('blog_posts', $id, 'article');
        $row = $this->input($request->fill($post));
        $row['slug'] ??= $post['slug'];
        $row['published_at'] ??= $post['published_at'] ?? ($row['status'] === 'published' ? date('Y-m-d H:i:s') : null);
        Write::unique(self::KEYS, static fn () => Write::run($request, 'post.update', $id, "Changed the article {$row['title']}", static function () use ($row, $id, $post): void {
            Db::update('blog_posts', $row, ['id' => $id]);
            if ($post['status'] === 'published') {
                ContentChange::moved("/blog/{$post['slug']}", "/blog/{$row['slug']}");
            }
        }));
        return $this->saved($id, was: $post);
    }

    public function destroy(Request $request, int $id): Response
    {
        $post = Write::find('blog_posts', $id, 'article');
        Write::run($request, 'post.delete', $id, "Deleted the article {$post['title']}", static fn (): int => Db::delete('blog_posts', ['id' => $id]));
        ContentChange::published(...self::paths($post));
        return Response::json(['ok' => true]);
    }

    private function input(Request $request): array
    {
        $input = $request->validate([
            'slug' => 'slug|max:190',
            'title' => 'required|string|max:200',
            'excerpt' => 'string|max:400',
            'body' => 'required|text|max:200000',
            'cover' => 'string',
            'topic' => 'string|max:60',
            'author_name' => 'string|max:120',
            'status' => 'required|in:draft,published',
            'published_at' => 'datetime',
            'seo_title' => 'string|max:190',
            'seo_description' => 'string|max:320',
        ]);
        MediaPath::check(['cover' => $input['cover']]);
        $input['body'] = HtmlSanitizer::clean($input['body']) ?? throw ApiException::validation(['body' => 'Write some text for this article.']);
        MediaPath::checkHtml(['body' => $input['body']]);
        return $input;
    }

    private function saved(int $id, int $status = 200, ?array $was = null): Response
    {
        $post = Write::find('blog_posts', $id, 'article');
        ContentChange::published(...self::paths($post), ...($was === null ? [] : self::paths($was)));
        return Response::json(self::shape($post), status: $status);
    }

    /** Pages that show this article; none for a draft. @return list<string> */
    private static function paths(array $post): array
    {
        return $post['status'] === 'published' ? ["/blog/{$post['slug']}", '/blog'] : [];
    }

    /** AdminBlogPost */
    private static function shape(array $row): array
    {
        unset($row['created_at']);
        return ['published_at' => Format::iso($row['published_at']), 'updated_at' => Format::iso($row['updated_at'])] + $row;
    }
}
