<?php
declare(strict_types=1);

// The private part is the folder around this one, or on shared hosting the folder "backend" beside it.
$private = dirname(__DIR__);
require (is_dir("$private/src") ? $private : "$private/backend") . '/src/bootstrap.php';

Gimt\Core\App::run();
