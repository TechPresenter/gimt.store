<?php
declare(strict_types=1);

namespace Gimt\Admin\Media;

use Gimt\Admin\Common\ListQuery;
use Gimt\Admin\Common\Write;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Audit;
use Gimt\Support\Design\References;
use Gimt\Support\Uploads;

final class MediaController
{
    private const PAST_ORDER = 'past order of';

    /** Where an image may be in use: label, table, name column, image column, and whether the column holds HTML. */
    private const USES = [
        ['product', 'products', 'name', 'image', false],
        ['product', 'products', 'name', 'description', true],
        ['category', 'categories', 'name', 'image', false],
        ['category', 'categories', 'name', 'seo_content', true],
        ['brand', 'brands', 'name', 'logo', false],
        ['author', 'authors', 'name', 'photo', false],
        ['collection', 'collections', 'name', 'image', false],
        ['blog post', 'blog_posts', 'title', 'cover', false],
        ['blog post', 'blog_posts', 'title', 'body', true],
        ['page', 'pages', 'title', 'body', true],
        ['question', 'faqs', 'question', 'answer', true],
        ['SEO entry', 'seo_overrides', 'path', 'og_image', false],
        ['user', 'users', 'name', 'avatar', false],
        [self::PAST_ORDER, 'order_items', 'name', 'image', false],
    ];

    public function index(Request $request): Response
    {
        $folder = $request->enum('folder', Uploads::FOLDERS);
        return ListQuery::from($request)
            ->search('m.original_name', 'm.alt', 'm.path')
            ->where($folder === null ? '1' : "m.path LIKE '$folder/%'")
            ->sort(['newest' => 'm.id DESC', 'name' => 'm.original_name, m.id', 'size' => 'm.size_bytes DESC, m.id'], 'newest')
            ->respond('m.*', 'media m', Uploads::mediaItem(...));
    }

    public function store(Request $request): Response
    {
        $file = $request->file('file') ?? throw ApiException::validation(['file' => 'Choose an image to upload.']);
        $input = $request->validate(['folder' => 'string|default:misc', 'alt' => 'string|max:200']);
        $item = Uploads::image($file, $input['folder'], $request->admin['id'], $input['alt']);
        Audit::log($request, 'media.upload', 'media', $item['id'], "Uploaded {$item['original_name']}");
        return Response::json($item, status: 201);
    }

    public function destroy(Request $request, int $id): Response
    {
        $media = Write::find('media', $id, 'image');
        $design = References::pictureUse($media['path']);
        if ($design !== null) {
            throw ApiException::conflict("$design shows this image. Choose another image there first.");
        }
        $use = self::firstUse($media['path']);
        if ($use !== null) {
            throw ApiException::conflict($use['label'] === self::PAST_ORDER
                ? "Customers see this image in their orders of \"{$use['name']}\", so it has to stay."
                : "The {$use['label']} \"{$use['name']}\" shows this image. Choose another image there first.");
        }
        Uploads::deleteImage($id);
        Audit::log($request, 'media.delete', 'media', $id, 'Deleted ' . ($media['original_name'] ?? $media['path']));
        return Response::json(['ok' => true]);
    }

    /** @return array{label: string, name: string}|null */
    private static function firstUse(string $path): ?array
    {
        $queries = ["(SELECT 'product' AS label, p.name FROM product_images i JOIN products p ON p.id = i.product_id WHERE i.path = ? LIMIT 1)"];
        $params = [$path];
        foreach (self::USES as [$label, $table, $name, $column, $isHtml]) {
            $queries[] = "(SELECT '$label', $name FROM $table WHERE $column " . ($isHtml ? 'LIKE' : '=') . ' ? LIMIT 1)';
            $params[] = $isHtml ? ListQuery::like($path) : $path;
        }
        return Db::one(implode(' UNION ALL ', $queries) . ' LIMIT 1', $params);
    }
}
