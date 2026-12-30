<?php
declare(strict_types=1);

namespace Gimt\Admin\Seo;

use Gimt\Admin\Common\ContentChange;
use Gimt\Admin\Common\ListQuery;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Core\Validator;
use Gimt\Seo\InternalLinks;
use Gimt\Seo\Records;
use Gimt\Support\Audit;
use Gimt\Support\Format;

/** /admin/seo/links and /admin/seo/images */
final class LinkController
{
    private const MAX_BULK = 200;
    /** Pictures of the shop that can carry an alternative text; the number of the picture belongs to its product. */
    private const IMAGES = "(
        SELECT 'product' AS kind, i.id, i.path, i.alt, p.name, p.id AS product_id, (SELECT COUNT(*) FROM product_images o WHERE o.product_id = i.product_id AND (o.sort_order, o.id) <= (i.sort_order, i.id)) AS place
        FROM product_images i JOIN products p ON p.id = i.product_id WHERE p.status = 'active'
        UNION ALL
        SELECT 'media', id, path, alt, COALESCE(original_name, path), NULL, 1 FROM media WHERE path NOT LIKE 'products/%'
    ) i";

    /** SeoWeakPage[]: search pages that fewer than InternalLinks::FEW texts and lists link to */
    public function links(Request $request): Response
    {
        $audit = Db::one("SELECT id, finished_at FROM seo_audits WHERE status IN ('finished', 'stopped') AND EXISTS (SELECT 1 FROM seo_audit_pages p WHERE p.audit_id = seo_audits.id) ORDER BY id DESC LIMIT 1");
        $meta = [
            'checked_at' => Format::iso($audit['finished_at'] ?? null),
            'is_partial' => Db::one("SELECT id FROM seo_audit_pages WHERE audit_id = ? AND state = 'waiting' LIMIT 1", [$audit['id'] ?? 0]) !== null,
            'few' => InternalLinks::FEW,
        ];
        $list = ListQuery::from($request)
            ->where("p.audit_id = ? AND p.indexable = 1 AND p.content_links < ? AND p.path <> '/' AND p.path NOT LIKE '%?%'", [$audit['id'] ?? 0, InternalLinks::FEW])
            ->search('p.path', 'p.title')
            ->sort(['fewest' => 'p.content_links, p.inlinks, p.path', 'most' => 'p.content_links DESC, p.inlinks DESC, p.path', 'path' => 'p.path', 'depth' => 'p.depth DESC, p.path'], 'fewest');
        $rows = array_map(static fn (array $row): array => $row + ['name' => null, 'keyword' => null], $list->rows('p.id, p.path, p.title, p.inlinks, p.content_links, p.depth', 'seo_audit_pages p'));
        foreach ($rows as $i => $row) {
            $record = Records::byPath($row['path']);
            $rows[$i] = ['name' => $record['name'] ?? null, 'keyword' => $record['focus_keyword'] ?? null] + $row;
        }
        $suggestions = InternalLinks::suggestions($rows);
        return $list->page(array_map(static fn (array $row): array => [
            'path' => $row['path'],
            'name' => $row['name'] ?? $row['title'] ?? $row['path'],
            'links' => $row['content_links'],
            'all_links' => $row['inlinks'],
            'depth' => $row['depth'],
            'suggestions' => $suggestions[$row['path']],
        ], $rows), $list->count('seo_audit_pages p'), $meta);
    }

    /** SeoImage[]; ?state=missing|done ?kind=product|media */
    public function images(Request $request): Response
    {
        $missing = "COALESCE(i.alt, '') = ''";
        return ListQuery::from($request)
            ->filter('i.kind', $request->enum('kind', ['product', 'media']))
            ->where(match ($request->query('state')) {
                'missing' => $missing,
                'done' => "NOT ($missing)",
                default => '1',
            })
            ->search('i.name', 'i.alt', 'i.path')
            ->sort(['name' => 'i.kind DESC, i.name, i.place, i.id', 'newest' => 'i.id DESC, i.kind'], 'name')
            ->respond('i.*', self::IMAGES, self::image(...), ['missing' => Db::value('SELECT COUNT(*) FROM ' . self::IMAGES . " WHERE $missing")]);
    }

    /** PUT /images {rows: [{kind, id, alt}]} */
    public function saveImages(Request $request): Response
    {
        $rows = Validator::check($request->body(), ['rows' => 'required|array|min:1|max:' . self::MAX_BULK, 'rows.*.kind' => 'required|in:product,media', 'rows.*.id' => 'required|int|min:1', 'rows.*.alt' => 'string|max:200'])['rows'];
        $changed = Db::tx(static function () use ($request, $rows): int {
            $changed = 0;
            foreach ($rows as $row) {
                $changed += Db::update($row['kind'] === 'product' ? 'product_images' : 'media', ['alt' => $row['alt']], ['id' => $row['id']]);
            }
            Audit::log($request, 'seo_images.update', 'seo_images', null, 'Changed the alternative text of ' . count($rows) . (count($rows) === 1 ? ' picture' : ' pictures'));
            return $changed;
        });
        ContentChange::published();
        return Response::json(['changed' => $changed]);
    }

    private static function image(array $row): array
    {
        $isProduct = $row['kind'] === 'product';
        $name = $isProduct ? $row['name'] : trim(preg_replace('/[\s_-]+/', ' ', pathinfo($row['name'], PATHINFO_FILENAME)));
        return [
            'kind' => $row['kind'],
            'id' => $row['id'],
            'path' => $row['path'],
            'alt' => $row['alt'],
            'name' => $row['name'],
            'edit_url' => $isProduct ? "/admin/products/{$row['product_id']}" : '/admin/cms/media',
            // A random file name says nothing; then nothing is suggested.
            'suggestion' => match (true) {
                $isProduct => mb_substr($name, 0, 170) . ($row['place'] > 1 ? ", picture {$row['place']}" : ''),
                preg_match('/^[\p{L} ]{8,}$/u', $name) === 1 => mb_convert_case(mb_substr($name, 0, 1), MB_CASE_UPPER) . mb_substr($name, 1, 180),
                default => null,
            },
        ];
    }
}
