<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    exit;
}
require dirname(__DIR__) . '/src/bootstrap.php';

exit(Gimt\Console\Console::run(array_slice($argv, 1)));
