<?php
declare(strict_types=1);

namespace Gimt\Support;

use Gimt\Core\ApiException;
use Gimt\Core\Config;
use Gimt\Core\Logger;
use Gimt\Core\Request;
use Gimt\Core\Response;
use RuntimeException;

/**
 * GET /media/w{width}/{path}: a WebP copy of a media image, at most {width} pixels wide.
 * The copy is stored as media/cache/w{width}/{path}.webp, which .htaccess serves without PHP next time.
 */
final class ImageResizer
{
    private const WIDTHS = [160, 320, 480, 640, 960, 1280];
    private const PATH = '#^[A-Za-z0-9_-]+(?:/[A-Za-z0-9_-]+)*/[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*\.(?:webp|jpe?g|png)$#D';

    public function serve(Request $request, int $width, string $path): Response
    {
        $source = Config::media($path);
        // Only library folders: a copy of a copy in cache/ (or Cache/ on Windows) could be made without end.
        $isLibrary = in_array(strstr($path, '/', true), Uploads::FOLDERS, true);
        if (!in_array($width, self::WIDTHS, true) || !$isLibrary || !preg_match(self::PATH, $path) || !is_file($source)) {
            throw ApiException::notFound('This image does not exist.');
        }
        $copy = Config::media("cache/w$width/$path.webp");
        if (!is_file($copy) || filemtime($copy) < filemtime($source)) {
            try {
                Image::saveWebp(Image::fit(Image::open($source), $width), $copy, 80);
            } catch (RuntimeException $e) {
                // Another request may have written the same copy a moment earlier; on Windows it is then locked.
                if (!is_file($copy)) {
                    Logger::exception($e, ['path' => $path]);
                    throw ApiException::notFound('This image is not available.');
                }
            }
        }
        return Response::file($request, $copy, basename($copy), 'image/webp', true)
            ->header('Cache-Control', 'public, max-age=2592000, stale-while-revalidate=86400');
    }

    /** Deletes the resized copies of one image. Call it when a file is replaced or removed. */
    public static function purge(string $path): void
    {
        foreach (self::WIDTHS as $width) {
            @unlink(Config::media("cache/w$width/$path.webp"));
        }
    }
}
