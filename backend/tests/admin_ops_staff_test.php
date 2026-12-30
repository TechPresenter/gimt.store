<?php
declare(strict_types=1);

use Gimt\Core\Db;

require_once __DIR__ . '/admin_ops_fixtures.php';

$root = signIn('super_admin');
$rootId = userOf($root);
Db::exec("UPDATE users SET role = 'manager' WHERE role = 'super_admin' AND id <> ?", [$rootId]); // left over from other files

test('new staff choose their own password through a link', static function () use ($root): void {
    $answer = $root->send('POST', '/admin/staff', ['name' => 'Asha Rao', 'email' => 'Asha@ops.test', 'phone' => '9811122233', 'role' => 'orders']);
    same([201, 'asha@ops.test', 'orders', 'active', null], [$answer['status'], $answer['data']['email'], $answer['data']['role'], $answer['data']['status'], $answer['data']['last_login_at']]);
    check(!str_contains(json_encode($answer['data']), 'password'), 'no password in the answer');
    $mail = Db::value("SELECT html FROM email_outbox WHERE to_email = 'asha@ops.test' ORDER BY id DESC LIMIT 1");
    check(preg_match('#/reset-password\?token=([\w-]{43})#', $mail, $m) === 1, 'the mail has the link');
    check(!str_contains(json_encode(Db::all("SELECT summary, data FROM audit_logs WHERE action = 'staff.create'")), $m[1]), 'the link is not in the audit log');
    $browser = new Browser();
    same(200, $browser->send('POST', '/auth/reset-password', ['token' => $m[1], 'password' => 'long enough 1'])['status']);
    same('orders', $browser->send('POST', '/admin/login', ['email' => 'asha@ops.test', 'password' => 'long enough 1'])['data']['user']['role']);
});

test('an existing customer account is never turned into staff', static function () use ($root): void {
    Db::insert('users', ['name' => 'C', 'email' => 'c@ops.test', 'password_hash' => '!']);
    same(['email'], array_keys($root->send('POST', '/admin/staff', ['name' => 'Fake', 'email' => 'c@ops.test', 'role' => 'manager'])['error']['fields']));
    same(['role'], array_keys($root->send('POST', '/admin/staff', ['name' => 'Fake', 'email' => 'd@ops.test', 'role' => 'customer'])['error']['fields']));
    $customer = Db::value("SELECT id FROM users WHERE email = 'c@ops.test'");
    same(404, $root->send('PUT', "/admin/staff/$customer", ['role' => 'manager'])['status']);
});

test('nobody can lock themselves out', static function () use ($root, $rootId): void {
    same(409, $root->send('PUT', "/admin/staff/$rootId", ['role' => 'manager'])['status']);
    same(409, $root->send('PUT', "/admin/staff/$rootId", ['status' => 'blocked'])['status']);
    same('New name', $root->send('PUT', "/admin/staff/$rootId", ['name' => 'New name', 'role' => 'super_admin', 'status' => 'active'])['data']['name'], 'other changes are fine');
});

test('blocking ends the sessions at once', static function () use ($root): void {
    $member = signIn('support');
    same(200, $member->send('GET', '/admin/customers')['status']);
    $saved = $root->send('PUT', '/admin/staff/' . userOf($member), ['status' => 'blocked']);
    same('blocked', $saved['data']['status']);
    same(0, Db::value('SELECT COUNT(*) FROM sessions WHERE user_id = ?', [$saved['data']['id']]));
    same(401, $member->send('GET', '/admin/customers')['status']);
});

test('one super admin always remains', static function () use ($root, $rootId): void {
    $second = signIn('super_admin');
    same('manager', $root->send('PUT', '/admin/staff/' . userOf($second), ['role' => 'manager'])['data']['role']);
    same(403, $second->send('PUT', "/admin/staff/$rootId", ['role' => 'manager'])['status'], 'a demoted admin cannot answer back');
    same([$rootId], Db::column("SELECT id FROM users WHERE role = 'super_admin' AND status = 'active'"));
});

test('the audit log can be searched', static function () use ($root, $rootId): void {
    $entries = $root->send('GET', "/admin/audit?entity=staff&user_id=$rootId&q=asha");
    same([1, 'staff.create', 'New name', 'Added Asha Rao as Orders'], [$entries['meta']['total'], $entries['data'][0]['action'], $entries['data'][0]['user'], $entries['data'][0]['summary']]);
});
