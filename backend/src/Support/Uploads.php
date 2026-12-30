<?php
declare(strict_types=1);

namespace Gimt\Support;

use Gimt\Core\ApiException;
use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Security\VirusScan;
use RuntimeException;

/** Files sent by staff. Types are decided by content, names are random, nothing uploaded is ever executed. */
final class Uploads
{
    public const FOLDERS = ['products', 'categories', 'brands', 'authors', 'collections', 'banners', 'blog', 'pages', 'avatars', 'misc'];

    private const MAX_SIDE = 2000;
    private const MEDIA_COLUMNS = 'id, path, original_name, alt, width, height, size_bytes, created_at';

    /**
     * Re-encodes an image to WebP (at most 2000 px a side) and records it in the media library.
     *
     * @param array $file $request->file('file')
     * @return array MediaItem in admin.ts; "path" is what other tables store
     */
    public static function image(array $file, string $folder, ?int $userId = null, ?string $alt = null): array
    {
        if (!in_array($folder, self::FOLDERS, true)) {
            throw ApiException::validation(['folder' => 'Choose one of the listed folders.']);
        }
        $source = self::checked($file, Config::int('uploads.image_max_mb'));
        try {
            $image = Image::fit(Image::open($source), self::MAX_SIDE, self::MAX_SIDE);
        } catch (RuntimeException $e) {
            throw ApiException::validation(['file' => $e->getMessage()]);
        }
        $path = $folder . '/' . bin2hex(random_bytes(12)) . '.webp';
        Image::saveWebp($image, Config::media($path));

        $id = Db::insert('media', [
            'path' => $path,
            'original_name' => self::originalName($file),
            'alt' => $alt,
            'width' => imagesx($image),
            'height' => imagesy($image),
            'size_bytes' => filesize(Config::media($path)),
            'user_id' => $userId,
        ]);
        return self::mediaItem(Db::one('SELECT ' . self::MEDIA_COLUMNS . ' FROM media WHERE id = ?', [$id]));
    }

    /** MediaItem in admin.ts from a media row. */
    public static function mediaItem(array $row): array
    {
        return ['created_at' => Format::iso($row['created_at'])] + array_intersect_key($row, array_flip(explode(', ', self::MEDIA_COLUMNS)));
    }

    /** Removes a media row, its file and its resized copies. */
    public static function deleteImage(int $mediaId): void
    {
        $path = Db::value('SELECT path FROM media WHERE id = ?', [$mediaId]) ?? throw ApiException::notFound('This image no longer exists.');
        Db::delete('media', ['id' => $mediaId]);
        @unlink(Config::media($path));
        ImageResizer::purge($path);
    }

    /**
     * Stores a PDF, EPUB or ZIP outside the web root.
     *
     * @return array{storage_path: string, original_name: string, mime: string, size_bytes: int, sha256: string} columns of digital_files
     */
    public static function ebook(array $file): array
    {
        $source = self::checked($file, Config::int('uploads.ebook_max_mb'));
        [$extension, $mime] = self::ebookType($source) ?? throw ApiException::validation(['file' => 'Upload a PDF, EPUB or ZIP file.']);
        $path = bin2hex(random_bytes(20)) . ".$extension";
        $target = self::ebookPath($path);
        if (!is_dir(dirname($target))) {
            mkdir(dirname($target), 0775, true);
        }
        if (!(is_uploaded_file($source) ? move_uploaded_file($source, $target) : copy($source, $target))) {
            throw new RuntimeException('Cannot store the uploaded e-book');
        }
        return [
            'storage_path' => $path,
            'original_name' => self::originalName($file),
            'mime' => $mime,
            'size_bytes' => (int) filesize($target),
            'sha256' => hash_file('sha256', $target),
        ];
    }

    /** Absolute path of a digital_files.storage_path value. */
    public static function ebookPath(string $storagePath): string
    {
        return Config::storage('ebooks/' . basename($storagePath));
    }

    public static function deleteEbook(string $storagePath): void
    {
        @unlink(self::ebookPath($storagePath));
    }

    /** Checks a $_FILES entry, also for viruses when a scanner is connected, and returns the path of its temporary file. For other upload types such as CSV imports. */
    public static function checked(array $file, int $maxMegabytes): string
    {
        $tooLarge = "The file is too large. The limit is $maxMegabytes MB.";
        $problem = match (true) {
            in_array($file['error'], [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true) => $tooLarge,
            $file['error'] === UPLOAD_ERR_NO_FILE => 'Choose a file to upload.',
            $file['error'] !== UPLOAD_ERR_OK => 'The upload did not finish. Please try again.',
            // $_FILES cannot name another path in a web request; the console and tests pass their own files.
            PHP_SAPI !== 'cli' && !is_uploaded_file($file['tmp_name']) => 'The upload did not finish. Please try again.',
            filesize($file['tmp_name']) === 0 => 'The file is empty.',
            filesize($file['tmp_name']) > $maxMegabytes * 1024 * 1024 => $tooLarge,
            default => null,
        };
        if ($problem !== null) {
            throw ApiException::validation(['file' => $problem]);
        }
        VirusScan::check($file['tmp_name']);
        return $file['tmp_name'];
    }

    /** @return array{string, string}|null extension and MIME type */
    private static function ebookType(string $path): ?array
    {
        $head = (string) file_get_contents($path, false, null, 0, 1024);
        return match (true) {
            str_contains($head, '%PDF-') => ['pdf', 'application/pdf'],
            str_starts_with($head, "PK\x03\x04") && str_contains($head, 'mimetypeapplication/epub+zip') => ['epub', 'application/epub+zip'],
            str_starts_with($head, "PK\x03\x04") => ['zip', 'application/zip'],
            default => null,
        };
    }

    private static function originalName(array $file): string
    {
        $name = preg_replace('/[\x00-\x1F\x7F]+/', '', mb_scrub(basename(str_replace('\\', '/', $file['name']))));
        return mb_substr($name === '' ? 'file' : $name, -200);
    }
}
