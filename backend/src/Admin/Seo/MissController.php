<?php
declare(strict_types=1);

namespace Gimt\Admin\Seo;

use Gimt\Admin\Common\ListQuery;
use Gimt\Admin\Common\Write;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Seo\Misses;
use Gimt\Support\Format;

/** /admin/seo/misses: addresses that answered "not found", with the page that was probably meant. */
final class MissController
{
    /** SeoMiss[]; ?state=open|ignored */
    public function index(Request $request): Response
    {
        $isIgnored = $request->query('state') === 'ignored';
        $list = ListQuery::from($request)->filter('is_ignored', (int) $isIgnored)->search('path', 'referrer')
            ->sort(['hits' => 'hits DESC, id DESC', 'newest' => 'last_seen_at DESC, id DESC', 'path' => 'path'], 'hits');
        $rows = $list->rows('*', 'seo_misses');
        $suggestions = $isIgnored ? [] : Misses::suggestions(array_column($rows, 'path'));
        return $list->page(array_map(static fn (array $row): array => [
            'id' => $row['id'],
            'path' => $row['path'],
            'hits' => $row['hits'],
            'referrer' => $row['referrer'],
            'is_ignored' => (bool) $row['is_ignored'],
            'first_seen_at' => Format::iso($row['first_seen_at']),
            'last_seen_at' => Format::iso($row['last_seen_at']),
            'suggestion' => $suggestions[$row['path']] ?? null,
        ], $rows), $list->count('seo_misses'));
    }

    /** PATCH {is_ignored}: ignored addresses are still counted, but leave the list */
    public function update(Request $request, int $id): Response
    {
        $row = Write::find('seo_misses', $id, 'address');
        ['is_ignored' => $isIgnored] = $request->validate(['is_ignored' => 'bool']);
        Write::run($request, 'seo_miss.update', $id, ($isIgnored ? 'Ignored' : 'Watches again') . " the missing address {$row['path']}", static fn (): int => Db::update('seo_misses', ['is_ignored' => $isIgnored], ['id' => $id]));
        return Response::json(['ok' => true]);
    }

    public function destroy(Request $request, int $id): Response
    {
        $row = Write::find('seo_misses', $id, 'address');
        Write::run($request, 'seo_miss.delete', $id, "Removed the missing address {$row['path']} from the list", static fn (): int => Db::delete('seo_misses', ['id' => $id]));
        return Response::json(['ok' => true]);
    }
}
