<?php
declare(strict_types=1);

use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Core\Router;

$router = new Router();
$answer = static fn (string $name): Closure => static fn (Request $r, mixed ...$p): Response => Response::json([$name, ...$p]);
$tag = static fn (string $name): Closure => static function (Request $r, callable $next) use ($name): Response {
    $response = $next($r);
    return $response->header('X-Trail', $name . ($response->getHeader('X-Trail') ?? ''));
};
$router->get('/products/{slug}', $answer('one'));
$router->get('/products/by-ids', $answer('by-ids'));
$router->get('/media/w{width:int}/{path:any}', $answer('media'));
$router->group('/admin', [$tag('a')], static function (Router $r) use ($answer, $tag): void {
    $r->group('/orders', [$tag('b')], static function (Router $r) use ($answer, $tag): void {
        $r->get('/{id:int}', $answer('order'), [$tag('c')]);
        $r->post('/{id:int}/ship', $answer('ship'));
    });
    $r->get('/last', $answer('last'));
});
$go = static fn (string $method, string $path): Response => $router->dispatch(new Request($method, $path));
$json = static fn (Response $r): array => json_decode($r->content(), true)['data'];

test('literal paths win over patterns', static function () use ($go, $json): void {
    same(['by-ids'], $json($go('GET', '/products/by-ids')));
    same(['one', 'indian-polity'], $json($go('GET', '/products/indian-polity/')));
    same(['one', 'सामान्य'], $json($go('GET', '/products/' . rawurlencode('सामान्य'))));
});

test('typed and greedy parameters', static function () use ($go, $json): void {
    same(['media', 320, 'products/a.webp'], $json($go('GET', '/media/w320/products/a.webp')));
    same(['order', 12], $json($go('GET', '/admin/orders/12')));
    throws('not_found', static fn () => $go('GET', '/admin/orders/abc'));
    throws('not_found', static fn () => $go('GET', '/products/a%00b'));
});

test('middleware runs outermost first and stays in its group', static function () use ($go): void {
    same('abc', $go('GET', '/admin/orders/12')->getHeader('X-Trail'));
    same('a', $go('GET', '/admin/last')->getHeader('X-Trail'));
    same(null, $go('GET', '/products/x')->getHeader('X-Trail'));
});

test('HEAD, 404 and 405', static function () use ($go): void {
    same(200, $go('HEAD', '/products/x')->status);
    throws('not_found', static fn () => $go('GET', '/nope'));
    same('POST', throws('method_not_allowed', static fn () => $go('GET', '/admin/orders/1/ship'))->headers['Allow']);
    same('GET', throws('method_not_allowed', static fn () => $go('DELETE', '/products/by-ids'))->headers['Allow']);
});
