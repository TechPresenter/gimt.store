<?php
declare(strict_types=1);

namespace Gimt\Admin\Seo;

use Gimt\Core\ApiException;

/** Storefront paths typed by staff: "/offers". No trailing slash, no address of the admin panel or the API. */
final class SitePath
{
    /** @param bool $allowQuery keeps "?..." and "#..." (redirect targets) */
    public static function clean(string $path, string $field, bool $allowQuery = false): string
    {
        preg_match('/^([^?#]*)(.*)$/s', $path, $parts);
        [, $page, $suffix] = $parts;
        $page = '/' . trim($page, '/');
        $problem = match (true) {
            !str_starts_with($path, '/') || str_starts_with($path, '//') => 'Enter a path on this store, such as /offers.',
            !$allowQuery && $suffix !== '' => 'Leave out everything from "?" or "#".',
            preg_match('#[\s\\\\<>"]|//|(?:^|/)\.\.?(?:/|$)#', $page . $suffix) === 1 => 'This path contains characters that are not allowed.',
            preg_match('#^/(?:admin|api|media)(?:/|$)#i', $page) === 1 => 'Admin, API and media addresses cannot be used here.',
            default => null,
        };
        return $problem === null ? $page . $suffix : throw ApiException::validation([$field => $problem]);
    }
}
