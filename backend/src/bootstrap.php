<?php
declare(strict_types=1);

/** Shared start-up for the web front controller, the console and the tests. */
require __DIR__ . '/polyfills.php';
spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'Gimt\\')) {
        $file = __DIR__ . '/' . strtr(substr($class, 5), '\\', '/') . '.php';
        if (is_file($file)) {
            require $file;
        }
    }
});

mb_internal_encoding('UTF-8');
date_default_timezone_set('Asia/Kolkata');
ini_set('serialize_precision', '-1');
ini_set('zend.exception_ignore_args', '1'); // keeps passwords and tokens out of logged stack traces

Gimt\Core\Config::load(dirname(__DIR__));
Gimt\Core\ErrorHandler::register();
