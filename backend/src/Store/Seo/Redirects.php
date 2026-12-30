<?php
declare(strict_types=1);

namespace Gimt\Store\Seo;

use Gimt\Core\ApiException;
use Gimt\Core\Db;

final class Redirects
{
    /** @return array{id: int, to_path: string, code: int}|null */
    public static function find(string $path): ?array
    {
        $path = '/' . trim((string) parse_url($path, PHP_URL_PATH), '/');
        return Db::one('SELECT id, to_path, code FROM redirects WHERE from_path IN (?, ?) AND to_path <> ? LIMIT 1', [$path, "$path/", $path]);
    }

    /** The 404 for a storefront path; carries error.redirect_to when the page has moved. */
    public static function missing(string $path, string $message): ApiException
    {
        $to = self::find($path)['to_path'] ?? null;
        return ApiException::notFound($message, $to === null ? [] : ['redirect_to' => $to]);
    }
}
