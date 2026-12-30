<?php
declare(strict_types=1);

use Gimt\Core\App;
use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Support\Csv;
use Gimt\Support\Uploads;

$upload = static function (string $content, string $name = 'photo.jpg'): array {
    $path = tempnam(Config::storage(), 'up');
    file_put_contents($path, $content);
    return ['name' => $name, 'type' => 'image/jpeg', 'tmp_name' => $path, 'error' => UPLOAD_ERR_OK, 'size' => strlen($content)];
};
$picture = static function (int $width, int $height, string $format): string {
    $image = imagecreatetruecolor($width, $height);
    imagefill($image, 0, 0, imagecolorallocate($image, 90, 20, 200));
    ob_start();
    ('image' . $format)($image);
    return ob_get_clean();
};
$fetch = static fn (string $path): Gimt\Core\Response => App::handle(new Request('GET', $path));
$stored = '';

test('images are re-encoded, renamed, scaled and recorded', static function () use ($upload, $picture, &$stored): void {
    $item = Uploads::image($upload($picture(3000, 1500, 'jpeg') . '<?php echo 1;', '../../My Photo.php.jpg'), 'products', null, 'Alt');
    $stored = $item['path'];
    check(preg_match('#^products/[0-9a-f]{24}\.webp$#', $stored) === 1, $stored);
    same([2000, 1000, 'My Photo.php.jpg', 'Alt'], [$item['width'], $item['height'], $item['original_name'], $item['alt']]);
    same(IMAGETYPE_WEBP, getimagesize(Config::media($stored))[2]);
    check(!str_contains(file_get_contents(Config::media($stored)), '<?php'), 'trailing code survived');
    same($item['size_bytes'], Db::value('SELECT size_bytes FROM media WHERE id = ?', [$item['id']]));
    same(IMAGETYPE_WEBP, getimagesize(Config::media(Uploads::image($upload($picture(20, 20, 'png')), 'misc')['path']))[2]);
});

test('anything that is not an image is refused', static function () use ($upload, $picture): void {
    foreach (['<?php echo 1;', 'GIF89a' . str_repeat('x', 50), '<svg xmlns="http://www.w3.org/2000/svg"/>', substr($picture(50, 50, 'png'), 0, 60), ''] as $bad) {
        throws('validation_failed', static fn () => Uploads::image($upload($bad), 'products'));
    }
    throws('validation_failed', static fn () => Uploads::image($upload($picture(5, 5, 'png')), '../products'));
    throws('validation_failed', static fn () => Uploads::image(['error' => UPLOAD_ERR_INI_SIZE, 'tmp_name' => '', 'name' => 'x'], 'products'));
    throws('validation_failed', static fn () => Uploads::image($upload(str_repeat('x', 8 * 1024 * 1024 + 1)), 'products'));
    // A tiny file that claims to be 30000 x 30000 pixels
    $bomb = $picture(5, 5, 'png');
    throws('validation_failed', static fn () => Uploads::image($upload(substr_replace($bomb, pack('NN', 30000, 30000), 16, 8)), 'products'));
});

test('resizer scales down, caches and never enlarges', static function () use ($fetch, &$stored): void {
    $r = $fetch("/media/w320/$stored");
    same([200, 'image/webp'], [$r->status, $r->getHeader('Content-Type')]);
    same([320, 160], array_slice(getimagesizefromstring($r->content()), 0, 2));
    check(is_file(Config::media("cache/w320/$stored.webp")), 'the copy was not stored');
    $small = Db::value("SELECT path FROM media WHERE path LIKE 'misc/%'");
    same(20, getimagesizefromstring($fetch("/media/w1280/$small")->content())[0]);
});

test('resizer refuses other sizes and paths', static function () use ($fetch, &$stored): void {
    file_put_contents(Config::storage('secret.png'), 'x');
    foreach (["w321/$stored", 'w320/products/none.webp', 'w320/../../storage/secret.png', 'w320/products/..%2f..%2f..%2fstorage%2fsecret.png', 'w320/products/%2e%2e/%2e%2e/storage/secret.png',
        "w320/cache/w320/$stored.webp", 'w320//etc/passwd', 'w320/products/a%00.webp', 'w320/products/x.php', 'w320/C:/secret.png'] as $path) {
        same(404, $fetch("/media/$path")->status, $path);
    }
});

test('deleting an image removes its copies', static function () use (&$stored): void {
    Uploads::deleteImage(Db::value('SELECT id FROM media WHERE path = ?', [$stored]));
    check(!is_file(Config::media($stored)) && !is_file(Config::media("cache/w320/$stored.webp")), 'files were left behind');
    throws('not_found', static fn () => Uploads::deleteImage(999999));
});

test('e-books are recognised by content', static function () use ($upload): void {
    $pdf = "%PDF-1.7\n1 0 obj\nendobj";
    $file = Uploads::ebook($upload($pdf, 'Polity.pdf'));
    same(['Polity.pdf', 'application/pdf', strlen($pdf), hash('sha256', $pdf)], [$file['original_name'], $file['mime'], $file['size_bytes'], $file['sha256']]);
    check(is_file(Uploads::ebookPath($file['storage_path'])) && !str_contains($file['storage_path'], 'Polity'), 'not stored under a random name');
    same('application/epub+zip', Uploads::ebook($upload("PK\x03\x04" . str_repeat("\0", 26) . 'mimetypeapplication/epub+zip'))['mime']);
    same('application/zip', Uploads::ebook($upload("PK\x03\x04" . str_repeat("\0", 40)))['mime']);
    throws('validation_failed', static fn () => Uploads::ebook($upload('MZ this is an exe', 'book.pdf')));
    Uploads::deleteEbook($file['storage_path']);
    check(!is_file(Uploads::ebookPath($file['storage_path'])), 'not deleted');
});

test('CSV reader copes with Excel files', static function () use ($upload): void {
    $rows = static fn (string $csv, array $required = []): array => iterator_to_array(Csv::rows($upload($csv)['tmp_name'], $required));
    same([2 => ['sku' => 'A1', 'selling_price' => '99', 'name' => 'गणित, "x"'], 4 => ['sku' => 'B2', 'selling_price' => '', 'name' => '']], $rows("\xEF\xBB\xBFSKU,Selling Price,Name\r\nA1,99,\"गणित, \"\"x\"\"\"\r\n,,\r\nB2\r\n"));
    same([2 => ['a' => '1', 'b' => 'Café']], $rows("a;b\n1;Caf\xE9\n"));
    throws('validation_failed', static fn () => $rows("a,b\n1,2", ['sku']));
});
