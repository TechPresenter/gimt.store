<?php
declare(strict_types=1);

use Gimt\Core\App;
use Gimt\Core\Config;
use Gimt\Core\Request;
use Gimt\Core\Response;

test('query helpers coerce and clamp', static function (): void {
    $r = new Request('GET', '/', ['page' => '-4', 'per_page' => '9999', 'min' => '99.5', 'bad' => 'x', 'brand' => 'a, b,,a', 'q' => "  hi\n there ", 'arr' => ['x'], 'on' => '1', 'd' => '2026-13-01']);
    same([1, 60, 99.5, 7], [$r->page(), $r->perPage(), $r->float('min'), $r->int('bad', 7)]);
    same(['a', 'b'], $r->csv('brand'));
    same(['hi  there', null, true, null, 'newest'], [str_replace("\n", ' ', $r->query('q')), $r->query('arr'), $r->bool('on'), $r->date('d'), $r->enum('q', ['newest'], 'newest')]);
});

test('X-Forwarded-For counts only behind a trusted proxy', static function (): void {
    $ip = static fn (string $remote, string $forwarded): string => (new Request('GET', '/', headers: ['x-forwarded-for' => $forwarded], remoteAddress: $remote))->ip();
    same('203.0.113.9', $ip('127.0.0.1', '203.0.113.9'));
    same('203.0.113.9', $ip('127.0.0.1', '6.6.6.6, 203.0.113.9'));
    same('198.51.100.7', $ip('198.51.100.7', '6.6.6.6'));
    same('127.0.0.1', $ip('127.0.0.1', 'garbage'));
});

test('a frontend without a fixed address is known by the secret', static function (): void {
    $secret = str_repeat('s3', 20);
    $request = static fn (array $headers, string $remote = '198.51.100.7'): Request => new Request('GET', '/api/v1/health', headers: $headers, remoteAddress: $remote);
    $forwarded = ['x-forwarded-for' => '6.6.6.6, 203.0.113.9'];
    same(['198.51.100.7', false], [$request(['x-gimt-proxy' => ''] + $forwarded)->ip(), $request(['x-gimt-proxy' => ''])->isFromFrontend()], 'without the setting nobody is believed');
    same(null, App::handle($request([]))->getHeader('X-Robots-Tag'), 'nor is anything else as it was');

    Config::override(['app.proxy_secret' => $secret]);
    $frontend = ['x-gimt-proxy' => $secret];
    same(['203.0.113.9', false], [$request($frontend + $forwarded)->ip(), $request($frontend + $forwarded)->isFromServer()], 'only the last address: the others are what the visitor wrote');
    same(['198.51.100.7', true], [$request($frontend)->ip(), $request($frontend)->isFromServer()], 'the frontend asks for itself');
    foreach ([[], ['x-gimt-proxy' => ''], ['x-gimt-proxy' => 'wrong'], ['x-gimt-proxy' => "$secret "]] as $headers) {
        same(['198.51.100.7', false], [$request($headers + $forwarded)->ip(), $request($headers + $forwarded)->isFromServer()]);
    }
    same(['noindex', 'noindex', null], [App::handle($request([]))->getHeader('X-Robots-Tag'), App::handle(new Request('GET', '/api/v1/nothing'))->getHeader('X-Robots-Tag'), App::handle($request($frontend))->getHeader('X-Robots-Tag')]);
    check(!str_contains(App::handle(new Request('GET', '/api/v1/nothing', headers: $frontend))->content(), $secret), 'it is in no answer');
    Config::override(['app.proxy_secret' => '']);
});

test('the front page of the API leads to the shop', static function (): void {
    $answer = App::handle(new Request('GET', '/'));
    same([302, 'http://localhost:3100/'], [$answer->status, $answer->getHeader('Location')]);
});

test('messages of other services come to the shop, or to the address set for them', static function (): void {
    same('http://localhost:3100/api/v1/webhooks/cashfree', Config::webhook('cashfree'));
    Config::override(['app.webhook_url' => 'https://api.shop.example']);
    same('https://api.shop.example/api/v1/webhooks/snapkio', Config::webhook('snapkio'));
    Config::override(['app.webhook_url' => '']);
});

test('a broken JSON body is a validation error', static function (): void {
    throws('validation_failed', static fn () => (new Request('POST', '/', raw: '{"a":'))->body());
    same([], (new Request('POST', '/'))->body());
});

test('files support ranges and safe names', static function (): void {
    $file = tempnam(Config::storage(), 'up');
    file_put_contents($file, '0123456789');
    $get = static fn (string $range = ''): Response => Response::file(new Request('GET', '/', headers: ['range' => $range]), $file, "a\"b\r\nX: 1/../भारत.pdf", 'application/pdf');
    same([200, '0123456789'], [$get()->status, $get()->content()]);
    same([206, '234', 'bytes 2-4/10'], [$get('bytes=2-4')->status, $get('bytes=2-4')->content(), $get('bytes=2-4')->getHeader('Content-Range')]);
    same('789', $get('bytes=-3')->content());
    same('89', $get('bytes=8-999')->content());
    same(416, $get('bytes=20-')->status);
    $disposition = $get()->getHeader('Content-Disposition');
    check(!preg_match('/[\r\n\/\\\\]/', $disposition) && str_starts_with($disposition, 'attachment; filename="') && str_ends_with($disposition, rawurlencode('भारत.pdf')), $disposition);
    unlink($file);
});

test('CSV cells cannot start a formula', static function (): void {
    $csv = Response::csv('x.csv', ['A', 'B', 'C', 'D'], [['=1+1', '@SUM(A1)', '-12.50', "+91 98"], ['हिन्दी, "q"', null, true, 5]])->content();
    same("\xEF\xBB\xBFA,B,C,D\r\n'=1+1,'@SUM(A1),-12.50,\"'+91 98\"\r\n\"हिन्दी, \"\"q\"\"\",,yes,5\r\n", $csv);
});
