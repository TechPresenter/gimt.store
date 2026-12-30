<?php
declare(strict_types=1);

use Gimt\Admin\ShopPass;
use Gimt\Core\Router;
use Gimt\Support\Auth;

return static function (Router $r): void {
    $r->post('/shop-pass', [ShopPass::class, 'check']);
    $r->group('/admin', [Auth::requireAdmin()], static fn (Router $r) => $r->post('/shop-pass', [ShopPass::class, 'issue']));
};
