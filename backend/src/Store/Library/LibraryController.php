<?php
declare(strict_types=1);

namespace Gimt\Store\Library;

use Gimt\Core\ApiException;
use Gimt\Core\App;
use Gimt\Core\Db;
use Gimt\Core\Logger;
use Gimt\Core\RateLimiter;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Auth;
use Gimt\Support\Format;
use Gimt\Support\Uploads;

/**
 * Purchased files. A link is good for 10 minutes and one download, by the customer it was made for.
 *
 * The first request uses the link up and counts one download. PDF readers and download managers then fetch the rest
 * in pieces, and broken downloads are resumed: such Range requests with the same link keep working for an hour after
 * the first one, for the same customer, without counting again. A request without a Range header does not.
 */
final class LibraryController
{
    private const LINK_TTL = 600;
    private const RESUME_TTL = 3600;
    private const MAX_ITEMS = 500;
    private const FORMATS = ['application/pdf' => 'PDF', 'application/epub+zip' => 'EPUB', 'application/zip' => 'ZIP'];

    /** GET /account/library */
    public function index(Request $request): Response
    {
        $rows = Db::all(
            'SELECT de.*, p.name, p.slug, p.image, o.order_number FROM digital_entitlements de
             JOIN products p ON p.id = de.product_id JOIN orders o ON o.id = de.order_id
             WHERE de.user_id = ? AND de.revoked_at IS NULL ORDER BY de.created_at DESC, de.id DESC LIMIT ' . self::MAX_ITEMS,
            [$request->user['id']],
        );
        $productIds = array_values(array_unique(array_column($rows, 'product_id')));
        $authors = $files = [];
        if ($productIds !== []) {
            foreach (Db::all('SELECT pa.product_id, a.name FROM product_authors pa JOIN authors a ON a.id = pa.author_id WHERE pa.product_id IN (' . Db::in($productIds) . ') ORDER BY pa.sort_order, a.name', $productIds) as $author) {
                $authors[$author['product_id']][] = $author['name'];
            }
            foreach (Db::all(
                'SELECT fo.owner_id, f.id, f.title, f.mime, f.size_bytes FROM ' . PaidFiles::FROM . ' WHERE fo.owner_id IN (' . Db::in($productIds) . ') ORDER BY f.product_id, f.sort_order, f.id',
                $productIds,
            ) as $file) {
                $files[$file['owner_id']][] = ['id' => $file['id'], 'title' => $file['title'], 'format' => self::FORMATS[$file['mime']] ?? 'FILE', 'size_bytes' => $file['size_bytes']];
            }
        }
        $limits = array_map(static fn (array $row): int => PaidFiles::limit(count($files[$row['product_id']] ?? []), $row['max_downloads']), $rows);
        return Response::json(array_map(static fn (array $row, int $limit): array => [
            'entitlement_id' => $row['id'],
            'product' => ['name' => $row['name'], 'slug' => $row['slug'], 'image' => $row['image'], 'authors' => $authors[$row['product_id']] ?? []],
            'order_number' => $row['order_number'],
            'purchased_at' => Format::iso($row['created_at']),
            'downloads_left' => max(0, $limit - $row['download_count']),
            'max_downloads' => $limit,
            'files' => $files[$row['product_id']] ?? [],
        ], $rows, $limits));
    }

    /** POST /account/library/{entitlement_id}/files/{file_id}/link */
    public function link(Request $request, int $entitlementId, int $fileId): Response
    {
        $userId = $request->user['id'];
        RateLimiter::hit('download-link', (string) $userId, 60, 600);
        $row = Db::one(
            'SELECT de.product_id, de.max_downloads, de.download_count FROM digital_entitlements de
             JOIN (' . PaidFiles::FROM . ') ON fo.owner_id = de.product_id
             WHERE de.id = ? AND de.user_id = ? AND de.revoked_at IS NULL AND f.id = ?',
            [$entitlementId, $userId, $fileId],
        ) ?? throw ApiException::notFound('This file is not in your library.');
        self::refuseUsedUp($row);
        $token = Auth::newToken();
        $expires = date('Y-m-d H:i:s', time() + self::LINK_TTL);
        Db::insert('download_tokens', [
            'token_hash' => hash('sha256', $token),
            'entitlement_id' => $entitlementId,
            'file_id' => $fileId,
            'user_id' => $userId,
            'expires_at' => $expires,
        ]);
        return Response::json(['url' => App::API . "/downloads/$token", 'expires_at' => Format::iso($expires)]);
    }

    /** GET /downloads/{token} */
    public function download(Request $request, string $token): Response
    {
        $link = Db::one(
            'SELECT dt.id, dt.used_at, dt.expires_at, dt.entitlement_id, f.id AS file_id, f.title, f.storage_path, f.mime, f.is_active, de.revoked_at
             FROM download_tokens dt JOIN digital_files f ON f.id = dt.file_id JOIN digital_entitlements de ON de.id = dt.entitlement_id
             WHERE dt.token_hash = ? AND dt.user_id = ?',
            [hash('sha256', $token), $request->user['id']],
        );
        if ($link === null || $link['revoked_at'] !== null || !$link['is_active']) {
            throw self::deadLink();
        }
        $path = Uploads::ebookPath($link['storage_path']);
        if (!is_file($path)) {
            Logger::error('E-book file is missing', ['file' => $link['file_id']]);
            throw ApiException::notFound('This file is not available at the moment. Please contact support.');
        }
        $isResume = $link['used_at'] !== null && $request->header('range') !== null && strtotime($link['used_at']) > time() - self::RESUME_TTL;
        if (!$isResume && $request->method !== 'HEAD') {
            $this->useUp($link, $request);
        }
        return Response::file($request, $path, $link['title'] . '.' . pathinfo($link['storage_path'], PATHINFO_EXTENSION), $link['mime']);
    }

    private function useUp(array $link, Request $request): void
    {
        Db::tx(static function () use ($link, $request): void {
            $entitlement = Db::one('SELECT product_id, max_downloads, download_count FROM digital_entitlements WHERE id = ? AND revoked_at IS NULL FOR UPDATE', [$link['entitlement_id']]) ?? throw self::deadLink();
            self::refuseUsedUp($entitlement);
            if (Db::exec('UPDATE download_tokens SET used_at = NOW(), ip = ? WHERE id = ? AND used_at IS NULL AND expires_at > NOW()', [$request->ip(), $link['id']]) !== 1) {
                throw self::deadLink();
            }
            Db::exec('UPDATE digital_entitlements SET download_count = download_count + 1 WHERE id = ?', [$link['entitlement_id']]);
        });
    }

    private static function deadLink(): ApiException
    {
        return ApiException::notFound('This download link has expired or was already used. Please open your library and download the file again.');
    }

    /** @param array{product_id: int, max_downloads: int, download_count: int} $entitlement */
    private static function refuseUsedUp(array $entitlement): void
    {
        $max = PaidFiles::limit(PaidFiles::count($entitlement['product_id']), $entitlement['max_downloads']);
        if ($entitlement['download_count'] >= $max) {
            throw ApiException::conflict("You have used all $max downloads of this product. Please contact support if you need another copy.");
        }
    }
}
