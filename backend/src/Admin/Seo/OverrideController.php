<?php
declare(strict_types=1);

namespace Gimt\Admin\Seo;

use Gimt\Admin\Common\ContentChange;
use Gimt\Admin\Common\ListQuery;
use Gimt\Admin\Common\MediaPath;
use Gimt\Admin\Common\Write;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Format;

/** /admin/seo/overrides: title, description, share image and noindex per storefront path. */
final class OverrideController
{
    private const KEYS = ['uq_seo_path' => ['path', 'This page already has its own SEO settings.']];

    public function index(Request $request): Response
    {
        return ListQuery::from($request)->search('path', 'title', 'description')->sort(['path' => 'path'], 'path')->respond('*', 'seo_overrides', self::shape(...));
    }

    public function store(Request $request): Response
    {
        $row = $this->input($request);
        $id = Write::unique(self::KEYS, static fn (): int => Write::run($request, 'seo_override.create', null, "Added SEO settings for {$row['path']}", static fn (): int => Db::insert('seo_overrides', $row)));
        ContentChange::published($row['path']);
        return Response::json(self::shape(Write::find('seo_overrides', $id, 'entry')), status: 201);
    }

    public function update(Request $request, int $id): Response
    {
        $old = Write::find('seo_overrides', $id, 'entry');
        $row = $this->input($request);
        Write::unique(self::KEYS, static fn (): int => Write::run($request, 'seo_override.update', $id, "Changed SEO settings for {$row['path']}", static fn (): int => Db::update('seo_overrides', $row, ['id' => $id])));
        ContentChange::published($old['path'], $row['path']);
        return Response::json(self::shape(Write::find('seo_overrides', $id, 'entry')));
    }

    public function destroy(Request $request, int $id): Response
    {
        $path = Write::find('seo_overrides', $id, 'entry')['path'];
        Write::run($request, 'seo_override.delete', $id, "Removed SEO settings for $path", static fn (): int => Db::delete('seo_overrides', ['id' => $id]));
        ContentChange::published($path);
        return Response::json(['ok' => true]);
    }

    private function input(Request $request): array
    {
        $input = $request->validate([
            'path' => 'required|string',
            'title' => 'string|max:190',
            'description' => 'string|max:320',
            'og_image' => 'string',
            'noindex' => 'bool',
        ]);
        MediaPath::check(['og_image' => $input['og_image']]);
        return ['path' => SitePath::clean($input['path'], 'path')] + $input;
    }

    /** AdminSeoOverride */
    private static function shape(array $row): array
    {
        return ['noindex' => (bool) $row['noindex'], 'updated_at' => Format::iso($row['updated_at'])] + $row;
    }
}
