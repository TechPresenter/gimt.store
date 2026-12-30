<?php
declare(strict_types=1);

require_once __DIR__ . '/security_sign_in_fixtures.php';

use Gimt\Core\Config;
use Gimt\Security\Totp;

$owner = member('super_admin');

test('every answer about signing in has the shape of its interface in security.ts', static function () use ($owner): void {
    $member = member('orders');
    policy(['two_factor_roles' => ['orders'], 'attempts' => 3]);
    signedIn($member);
    for ($i = 0; $i < 3; $i++) {
        login(new Browser('198.51.100.1'), $member, 'wrong');
    }
    login(new Browser('198.51.100.1'), ['email' => 'nobody@safe.test'], 'wrong');
    $secret = giveApp($owner['id']);
    $browser = new Browser();
    $step = login($browser, $owner);
    $me = $browser->send('POST', '/admin/login/code', ['ticket' => $step['data']['ticket'], 'code' => appCode($owner['id'], $secret), 'trust_device' => true], ['user-agent' => CHROME]);
    $answers = [['SignInAnswer', $step], ['SignInAnswer', $me], ['SignInAnswer', $browser->send('GET', '/admin/me')]];
    $sent = static function (string $type, string $method, string $path, ?array $body = null, string $meta = 'Record<string, never>') use (&$answers, $browser): array {
        $answers[] = [$type, $answer = $browser->send($method, $path, $body), $meta];
        return $answer['data'] ?? [];
    };

    $sent('SessionLeft', 'POST', '/admin/session/keep');
    same([1, 1], [count(($profile = $sent('OwnProfile', 'GET', '/admin/profile'))['sessions']), count($profile['trusted_devices'])]);
    $sent('OwnProfile', 'PATCH', '/admin/profile', ['job_title' => 'Owner', 'phone' => '9811122233']);
    $setup = $sent('TwoFactorSetup', 'POST', '/admin/profile/two-factor/start', ['password' => PASSWORD]);
    $secret = str_replace(' ', '', $setup['secret']);
    $sent('RecoveryCodes', 'POST', '/admin/profile/two-factor/confirm', ['code' => Totp::code($secret, Totp::step(time()))]);
    $sent('RecoveryCodes', 'POST', '/admin/profile/two-factor/recovery-codes', ['password' => PASSWORD]);
    $sent('OwnProfile', 'POST', '/admin/profile/two-factor/off', ['password' => PASSWORD, 'code' => appCode($owner['id'], $secret)]);
    $sent('OwnProfile', 'DELETE', '/admin/profile/sessions');
    $sent('AuditEntry[]', 'GET', '/admin/profile/activity', meta: 'PageMeta');

    $policy = $sent('SecurityPolicy', 'GET', '/admin/security/policy');
    $sent('SecurityPolicy', 'PUT', '/admin/security/policy', $policy);
    $users = $sent('SecurityUsers', 'GET', '/admin/security/users');
    same(2, count($users['locked']) + (int) ($users['people'][0]['two_factor_missing'] || $users['people'][1]['two_factor_missing']));
    $sent('SecurityUsers', 'POST', "/admin/security/users/{$member['id']}/require-password");
    $sent('SecurityUsers', 'DELETE', "/admin/security/locks/{$users['locked'][0]['id']}");
    same(6, count($sent('SignInEntry[]', 'GET', '/admin/security/history', meta: 'PageMeta')));
    $sent('StaffSession[]', 'GET', '/admin/security/sessions');
    $sent('AddressRules', 'POST', '/admin/security/addresses', ['type' => 'allow', 'range' => '203.0.113.5']);
    $sent('AddressRules', 'POST', '/admin/security/addresses', ['type' => 'block', 'range' => '2001:db8::/32', 'note' => 'Spam', 'hours' => 24]);
    $sent('AddressRules', 'PUT', '/admin/security/addresses/allow-only', ['on' => true]);
    features(['shop_open' => false, 'sign_in' => false]);
    $sent('EmergencyState', 'GET', '/admin/security/emergency');
    foreach (['customers', 'staff'] as $who) {
        $sent('EmergencyState', 'POST', '/admin/security/emergency/sign-out', ['who' => $who, 'password' => PASSWORD]);
    }
    features(['shop_open' => true, 'sign_in' => true]);
    $sent('EmergencyState', 'POST', '/admin/security/emergency/lockdown', ['on' => true, 'password' => PASSWORD]);

    $frontend = strtr(dirname(__DIR__, 2), '\\', '/') . '/frontend';
    $code = "import type { PageMeta } from '$frontend/src/types/api';\nimport type { AuditEntry } from '$frontend/src/types/admin';\nimport type * as S from '$frontend/src/types/security';\n";
    foreach ($answers as $n => $row) {
        [$type, $answer, $meta] = $row + [2 => 'Record<string, never>'];
        check($answer['status'] === 200, "$n $type: {$answer['status']} " . json_encode($answer['error']));
        $type = $type === 'AuditEntry[]' ? $type : "S.$type";
        $code .= "export const r$n: { data: $type; meta: $meta } = {$answer['response']->content()};\n";
    }
    $file = Config::storage('sign-in-contract.ts');
    file_put_contents($file, $code);
    exec('node ' . escapeshellarg("$frontend/node_modules/typescript/bin/tsc") . ' --noEmit --strict --skipLibCheck --types "" --module esnext --moduleResolution bundler ' . escapeshellarg($file) . ' 2>&1', $output, $exit);
    check($exit === 0, "tsc:\n" . implode("\n", array_slice($output, 0, 30)));
});
