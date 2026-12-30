<?php
declare(strict_types=1);

namespace Gimt\Support;

use GdImage;
use RuntimeException;

/** GD helpers shared by uploads and the on-demand resizer. */
final class Image
{
    public const MAX_PIXELS = 40_000_000;

    private const READERS = [
        IMAGETYPE_JPEG => 'imagecreatefromjpeg',
        IMAGETYPE_PNG => 'imagecreatefrompng',
        IMAGETYPE_WEBP => 'imagecreatefromwebp',
    ];

    /** Decodes a JPEG, PNG or WebP by content, upright; the message of the exception is safe to show. */
    public static function open(string $path): GdImage
    {
        [$width, $height, $type] = @getimagesize($path) ?: [0, 0, 0];
        $reader = self::READERS[$type] ?? throw new RuntimeException('Upload a JPEG, PNG or WebP image.');
        if ($width < 1 || $height < 1 || $width * $height > self::MAX_PIXELS) {
            throw new RuntimeException('The image is too large. Use one below 40 megapixels.');
        }
        self::raiseMemoryLimit();
        $image = @$reader($path);
        if ($image === false) {
            throw new RuntimeException('This image is damaged or uses a format we cannot read.');
        }
        imagepalettetotruecolor($image);
        return $type === IMAGETYPE_JPEG ? self::upright($image, $path) : $image;
    }

    /** Scales down to fit the box; never enlarges. */
    public static function fit(GdImage $image, int $maxWidth, int $maxHeight = PHP_INT_MAX): GdImage
    {
        [$width, $height] = [imagesx($image), imagesy($image)];
        $scale = min(1, $maxWidth / $width, $maxHeight / $height);
        if ($scale === 1) {
            return $image;
        }
        [$newWidth, $newHeight] = [max(1, (int) round($width * $scale)), max(1, (int) round($height * $scale))];
        $resized = imagecreatetruecolor($newWidth, $newHeight);
        imagealphablending($resized, false);
        imagecopyresampled($resized, $image, 0, 0, 0, 0, $newWidth, $newHeight, $width, $height);
        return $resized;
    }

    /** Writes a WebP through a temporary file, so nobody ever reads half an image. */
    public static function saveWebp(GdImage $image, string $path, int $quality = 82): void
    {
        if (!is_dir(dirname($path)) && !@mkdir(dirname($path), 0775, true) && !is_dir(dirname($path))) {
            throw new RuntimeException('Cannot create ' . dirname($path));
        }
        imagealphablending($image, false);
        imagesavealpha($image, true);
        $temporary = $path . '.' . bin2hex(random_bytes(4)) . '.tmp';
        if (!@imagewebp($image, $temporary, $quality) || !@rename($temporary, $path)) {
            @unlink($temporary);
            throw new RuntimeException("Cannot write $path");
        }
    }

    /** Phones store photos sideways and note the rotation in EXIF, which re-encoding drops. */
    private static function upright(GdImage $image, string $path): GdImage
    {
        $orientation = function_exists('exif_read_data') ? (@exif_read_data($path)['Orientation'] ?? 1) : 1;
        $angle = [3 => 180, 6 => 270, 8 => 90][$orientation] ?? 0;
        return $angle === 0 ? $image : imagerotate($image, $angle, 0);
    }

    /** A 40 megapixel image needs about 160 MB, twice that while scaling. */
    private static function raiseMemoryLimit(): void
    {
        $limit = ini_parse_quantity((string) ini_get('memory_limit'));
        if ($limit !== -1 && $limit < 512 * 1024 * 1024) {
            @ini_set('memory_limit', '512M');
        }
    }
}
