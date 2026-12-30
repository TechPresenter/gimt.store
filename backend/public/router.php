<?php
declare(strict_types=1);

/** For "php -S 127.0.0.1:8101 -t backend/public backend/public/router.php": does what .htaccess does under Apache. */
$path = rawurldecode((string) parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH));
$isMedia = preg_match('#^/media/(?!.*(?:^|/)\.)[^\\\\]+\.(?:webp|png|jpe?g|svg)$#', $path) === 1;

if ($isMedia && is_file(__DIR__ . $path)) {
    return false;
}
require __DIR__ . '/index.php';
