<?php
declare(strict_types=1);

namespace Gimt\Admin\Common;

use Gimt\Core\ApiException;
use Gimt\Core\Config;

/** Image fields hold "products/a.webp" (media library) or "/images/a.webp" (artwork shipped with the site), nothing else. */
final class MediaPath
{
    /**
     * Refuses anything that is not such a path; null passes.
     *
     * @param array<string, ?string> $paths field name => value
     */
    public static function check(array $paths): void
    {
        $bad = array_filter($paths, static fn (?string $path): bool => $path !== null && !self::isValid($path));
        if ($bad !== []) {
            throw ApiException::validation(array_map(static fn (): string => 'Choose an image from the media library.', $bad));
        }
    }

    /**
     * The same for texts with pictures, after HtmlSanitizer::clean(). The shop's Content-Security-Policy blocks pictures of other
     * websites, so visitors would see a broken one.
     *
     * @param array<string, ?string> $texts field name => cleaned HTML
     */
    public static function checkHtml(array $texts): void
    {
        $errors = array_filter(array_map(self::htmlProblem(...), $texts));
        if ($errors !== []) {
            throw ApiException::validation($errors);
        }
    }

    public static function htmlProblem(?string $html): ?string
    {
        preg_match_all('#<img src="(https?://[^"]+)"#i', $html ?? '', $images);
        foreach ($images[1] as $url) {
            if (!str_starts_with($url, Config::url('/'))) {
                return 'Pictures from other websites are not shown in the store. Upload this one to the media library and insert it again: ' . html_entity_decode($url);
            }
        }
        return null;
    }

    public static function isValid(string $path): bool
    {
        return !str_contains($path, '..') && preg_match('#^(/images/|[a-z0-9_-]+/)[\w./-]+\.(webp|png|jpe?g|svg)$#i', $path) === 1;
    }
}
