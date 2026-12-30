<?php
declare(strict_types=1);

namespace Gimt\Security;

use Gimt\Core\ApiException;
use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Support\Image;
use Gimt\Support\ImageResizer;
use Gimt\Support\Uploads;
use RuntimeException;

/** The picture of a staff member. Kept apart from the media library, where everybody could delete it. */
final class Avatar
{
    private const MAX_MB = 2;
    private const SIDE = 512;

    /** Cuts the middle out as a square and writes it anew, which also drops hidden data such as the place of a photo. */
    public static function set(int $userId, array $file): void
    {
        $source = Uploads::checked($file, self::MAX_MB);
        try {
            $image = Image::open($source);
        } catch (RuntimeException $e) {
            throw ApiException::validation(['file' => $e->getMessage()]);
        }
        [$width, $height] = [imagesx($image), imagesy($image)];
        $side = min($width, $height);
        $square = imagecrop($image, ['x' => intdiv($width - $side, 2), 'y' => intdiv($height - $side, 2), 'width' => $side, 'height' => $side]);
        if ($square === false) {
            throw ApiException::validation(['file' => 'This image cannot be used. Please try another one.']);
        }
        $path = 'avatars/' . bin2hex(random_bytes(12)) . '.webp';
        Image::saveWebp(Image::fit($square, self::SIDE, self::SIDE), Config::media($path));
        self::replace($userId, $path);
    }

    public static function remove(int $userId): void
    {
        self::replace($userId, null);
    }

    private static function replace(int $userId, ?string $path): void
    {
        $old = Db::tx(static function () use ($userId, $path): ?string {
            $old = Db::value('SELECT avatar FROM users WHERE id = ? FOR UPDATE', [$userId]);
            Db::update('users', ['avatar' => $path], ['id' => $userId]);
            return $old;
        });
        // Only a file that this class made: an address elsewhere or a picture of the media library stays.
        if ($old !== null && preg_match('#^avatars/[a-f0-9]{24}\.webp$#D', $old) && Db::value('SELECT 1 FROM media WHERE path = ?', [$old]) === null) {
            @unlink(Config::media($old));
            ImageResizer::purge($old);
        }
    }
}
