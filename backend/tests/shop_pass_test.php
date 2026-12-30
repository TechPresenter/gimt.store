<?php
declare(strict_types=1);

use Gimt\Core\Crypto;

require_once __DIR__ . '/admin_ops_fixtures.php';

test('staff get a pass that the Next server can check, nobody else does', static function (): void {
    $visitor = new Browser();
    same(401, $visitor->send('POST', '/admin/shop-pass')['status']);
    $answer = signIn('support')->send('POST', '/admin/shop-pass');
    same(200, $answer['status']);
    $pass = $answer['data']['pass'];
    same([200, ['ok' => true]], [$visitor->send('POST', '/shop-pass', ['pass' => $pass])['status'], $visitor->send('POST', '/shop-pass', ['pass' => $pass])['data']]);
    foreach ([substr($pass, 0, -1) . 'x', (time() + 500) . strstr($pass, '.'), 'nonsense', '.'] as $wrong) {
        same(403, $visitor->send('POST', '/shop-pass', ['pass' => $wrong])['status'], $wrong);
    }
    same(422, $visitor->send('POST', '/shop-pass', [])['status']);
});

test('a pass to look at the closed shop lasts twelve hours', static function (): void {
    $staff = signIn('support');
    $lasts = static fn (?array $body): int => (int) strtok($staff->send('POST', '/admin/shop-pass', $body)['data']['pass'], '.') - time();
    check(abs($lasts(['look' => true]) - 12 * 3600) <= 2 && $lasts(null) <= 60, 'only when it was asked for');
    same(200, (new Browser())->send('POST', '/shop-pass', ['pass' => $staff->send('POST', '/admin/shop-pass', ['look' => true])['data']['pass']])['status']);
});

test('a pass ends after a minute and does not stand in for another signature', static function (): void {
    $visitor = new Browser();
    $old = (string) (time() - 1);
    same(403, $visitor->send('POST', '/shop-pass', ['pass' => "$old." . Crypto::sign($old, 'shop-pass')])['status']);
    $soon = (string) (time() + 30);
    same(403, $visitor->send('POST', '/shop-pass', ['pass' => "$soon." . Crypto::sign($soon, 'another-purpose')])['status']);
});
