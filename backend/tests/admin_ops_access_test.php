<?php
declare(strict_types=1);

use Gimt\Core\Db;
use Gimt\Core\Router;
use Gimt\Support\Auth;
use Gimt\Support\Permissions;

require_once __DIR__ . '/admin_ops_fixtures.php';

/** Start of the path => resource, as in the last column of the admin table in docs/API.md. First match wins. */
const RESOURCES = [
    '/orders/{id:int}/refund' => 'payments', '/orders' => 'orders', '/returns' => 'orders', '/customers' => 'customers', '/messages' => 'customers', '/reviews' => 'reviews',
    '/subscribers' => 'marketing', '/coupons' => 'offers', '/deals' => 'offers', '/bulk-quotes' => 'bulk_orders', '/reports' => 'reports', '/expenses' => 'reports',
    '/payments' => 'payments', '/refunds' => 'payments', '/payouts' => 'payments', '/shipping' => 'shipping', '/shipments' => 'shipping', '/cms' => 'cms',
    '/settings' => 'settings', '/staff' => 'staff', '/audit' => 'staff',
];

/** @return list<array{string, string, string}> method, path, resource of every route in routes/admin-ops.php */
function opsRoutes(): array
{
    $recorder = new class {
        public array $routes = [];
        private string $prefix = '';

        public function group(string $prefix, array $middleware, callable $define): void
        {
            [$outer, $this->prefix] = [$this->prefix, $this->prefix . $prefix];
            $define($this);
            $this->prefix = $outer;
        }

        public function __call(string $method, array $arguments): void
        {
            $this->routes[] = [strtoupper($method), $this->prefix . $arguments[0]];
        }
    };
    // The route file asks for a Router, which is final: read its source with the type removed.
    $source = str_replace(['Router $r', 'use Gimt\Core\Router;'], ['$r', ''], file_get_contents(dirname(__DIR__) . '/routes/admin-ops.php'));
    (eval('?>' . $source))($recorder);

    return array_map(static function (array $route): array {
        $path = substr($route[1], strlen('/admin'));
        foreach (RESOURCES as $start => $resource) {
            if (str_starts_with($path, $start)) {
                return [$route[0], $route[1], $resource];
            }
        }
        throw new RuntimeException("No resource known for $path");
    }, $recorder->routes);
}

$routes = opsRoutes();
$call = static fn (Browser $browser, string $method, string $path): array => $browser->send($method, str_replace('{id:int}', '999999', $path), $method === 'GET' ? null : ['status' => 'x', 'amount' => 'x', 'email' => 'x', 'cod_fee' => -1]);

test('the route list covers the operations half of the admin table', static function () use ($routes): void {
    check(count($routes) >= 75, count($routes) . ' routes');
    same([], array_values(array_diff(array_values(RESOURCES), array_column($routes, 2))));
});

test('guests and customers are turned away everywhere', static function () use ($routes, $call): void {
    $customer = signIn('customer', Auth::STORE);
    $customer->cookies['gimt_admin'] = $customer->cookies['gimt_session'];
    $asAdmin = signIn('customer'); // an admin-scope session of somebody who is no longer staff
    foreach ($routes as [$method, $path]) {
        foreach (['guest' => new Browser(), 'customer' => $customer, 'former staff' => clone $asAdmin] as $who => $browser) {
            same(401, $call($browser, $method, $path)['status'], "$who $method $path");
        }
    }
});

test('every role gets exactly what the permission table says', static function () use ($routes, $call): void {
    foreach (array_keys(Permissions::roles()) as $role) {
        $browser = signIn($role);
        foreach ($routes as [$method, $path, $resource]) {
            Db::exec('DELETE FROM rate_limits');
            $answer = $call($browser, $method, $path);
            $allowed = Permissions::can($role, $resource, $method === 'GET' ? 'view' : 'edit');
            $allowed ? check(in_array($answer['status'], [200, 404, 409, 422], true), "$role $method $path: {$answer['status']} " . json_encode($answer['error'])) : same(403, $answer['status'], "$role $method $path");
        }
    }
});

test('writes need the client header', static function (): void {
    same(403, signIn('super_admin')->send('POST', '/admin/coupons', [], ['x-gimt-client' => ''])['status']);
});
