<?php
declare(strict_types=1);

namespace Gimt\Email\Render;

use GdImage;
use Gimt\Core\Config;
use Gimt\Core\Logger;
use Gimt\Support\Image;
use RuntimeException;

/**
 * Pictures for mails. Media files are WebP, which Outlook for Windows does not show, so mails use JPEG or PNG copies
 * in media/cache/mail. They are made the first time a mail needs them.
 */
final class Images
{
    /** Shown instead of a picture that is missing. */
    private const MISSING = '/images/email/picture.png';

    /**
     * @param ?string $path "products/a.webp" or "/images/a.png"
     * @param int $width in pixels of the mail; the copy has twice as many
     * @param bool $square product pictures: on white, all of the same shape
     * @return array{url: string, width: int, height: int} the size it has when it is $width wide, 0 when unknown
     */
    public static function find(?string $path, int $width, bool $square = false): array
    {
        if ($path === null || str_starts_with($path, '/')) {
            return ['url' => Config::url($path ?? self::MISSING), 'width' => $width, 'height' => $square ? $width : 0];
        }
        $source = Config::media($path);
        $name = 'cache/mail/' . $width . ($square ? 's' : '') . "/$path";
        foreach (['jpg', 'png'] as $extension) {
            $copy = Config::media("$name.$extension");
            if (is_file($copy) && filemtime($copy) >= (int) @filemtime($source)) {
                [$pixels, $height] = getimagesize($copy) ?: [1, 0];
                return ['url' => Config::url("/media/$name.$extension"), 'width' => $width, 'height' => (int) round($height * $width / $pixels)];
            }
        }
        try {
            $image = Image::open($source);
            $image = $square ? self::square($image, 2 * $width) : Image::fit($image, 2 * $width);
            $extension = !$square && self::isTransparent($image) ? 'png' : 'jpg';
            self::save($image, Config::media("$name.$extension"), $extension);
            return ['url' => Config::url("/media/$name.$extension"), 'width' => $width, 'height' => (int) round(imagesy($image) * $width / imagesx($image))];
        } catch (RuntimeException $e) {
            Logger::warning('Picture for a mail not available', ['path' => $path, 'error' => $e->getMessage()]);
            return self::find(null, $width, $square);
        }
    }

    private static function square(GdImage $image, int $size): GdImage
    {
        $image = Image::fit($image, $size, $size);
        $canvas = imagecreatetruecolor($size, $size);
        imagefill($canvas, 0, 0, imagecolorallocate($canvas, 255, 255, 255));
        imagealphablending($canvas, true);
        imagecopy($canvas, $image, intdiv($size - imagesx($image), 2), intdiv($size - imagesy($image), 2), 0, 0, imagesx($image), imagesy($image));
        return $canvas;
    }

    /** Looks at a raster of points; cut-out pictures have large transparent areas. */
    private static function isTransparent(GdImage $image): bool
    {
        [$width, $height] = [imagesx($image), imagesy($image)];
        for ($x = 0; $x < 24; $x++) {
            for ($y = 0; $y < 24; $y++) {
                if ((imagecolorat($image, intdiv($x * ($width - 1), 23), intdiv($y * ($height - 1), 23)) >> 24 & 127) > 8) {
                    return true;
                }
            }
        }
        return false;
    }

    private static function save(GdImage $image, string $path, string $extension): void
    {
        if (!is_dir(dirname($path)) && !@mkdir(dirname($path), 0775, true) && !is_dir(dirname($path))) {
            throw new RuntimeException('Cannot create ' . dirname($path));
        }
        $temporary = $path . '.' . bin2hex(random_bytes(4)) . '.tmp';
        if ($extension === 'png') {
            imagealphablending($image, false);
            imagesavealpha($image, true);
            $isWritten = @imagepng($image, $temporary, 9);
        } else {
            imageinterlace($image, true);
            $isWritten = @imagejpeg($image, $temporary, 80);
        }
        if (!$isWritten || !@rename($temporary, $path)) {
            @unlink($temporary);
            throw new RuntimeException("Cannot write $path");
        }
    }
}
