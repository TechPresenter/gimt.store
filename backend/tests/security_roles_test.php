<?php
declare(strict_types=1);

require_once __DIR__ . '/admin_ops_fixtures.php';

use Gimt\Core\Db;
use Gimt\Support\Permissions;

$owner = signIn('super_admin');
$manager = signIn('manager');
$role = static fn (array $answer, string $key): ?array => array_column($answer['data'] ?? [], null, 'key')[$key] ?? null;

test('the list holds every role with its rights and people', static function () use ($owner, $role): void {
    $answer = $owner->send('GET', '/admin/roles');
    same(array_keys(Permissions::original()), array_column($answer['data'], 'key'));
    $top = $role($answer, 'super_admin');
    same([true, false, false, 1], [$top['is_fixed'], $top['is_own'], $top['is_changed'], $top['people']]);
});

test('changed rights work at once, and "reset" brings back the original ones', static function () use ($owner, $role): void {
    $clerk = signIn('support');
    $before = Permissions::for('support');
    same(403, $clerk->send('GET', '/admin/expenses')['status']);
    $answer = $owner->send('PUT', '/admin/roles/support', ['permissions' => $before + ['reports' => 'view']]);
    same([200, true], [$answer['status'], $role($answer, 'support')['is_changed']]);
    same([200, 403], [$clerk->send('GET', '/admin/expenses')['status'], $clerk->send('POST', '/admin/expenses', [])['status']]);
    same([['field' => 'Reports', 'from' => null, 'to' => 'view']], $owner->send('GET', '/admin/audit?action=role.update')['data'][0]['changes']);
    same(false, $role($owner->send('POST', '/admin/roles/support/reset'), 'support')['is_changed']);
    same([$before, 403], [Permissions::for('support'), $clerk->send('GET', '/admin/expenses')['status']]);
});

test('an own role can be made, given, renamed, and deleted when nobody has it', static function () use ($owner, $role): void {
    $answer = $owner->send('POST', '/admin/roles', ['label' => 'Night packer', 'permissions' => ['orders' => 'edit', 'shipping' => 'view']]);
    $own = array_values(array_filter($answer['data'], static fn (array $row): bool => $row['is_own']))[0];
    check(strlen($own['key']) <= 20 && preg_match('/^own_[a-z0-9_]+$/', $own['key']) === 1, $own['key']);
    same(['orders' => 'edit', 'shipping' => 'view'], $own['permissions']);
    $packer = signIn($own['key']);
    same([200, 403], [$packer->send('GET', '/admin/orders')['status'], $packer->send('GET', '/admin/staff')['status']]);
    same('Night packer', $packer->send('GET', '/admin/me')['data']['user']['role_label']);
    same(409, $owner->send('DELETE', "/admin/roles/{$own['key']}")['status'], 'somebody has it');
    same('Packer', $role($owner->send('PUT', "/admin/roles/{$own['key']}", ['label' => 'Packer', 'permissions' => ['orders' => 'view']]), $own['key'])['label']);
    same(403, $packer->send('PATCH', '/admin/orders/1', [])['status']);
    Db::exec("UPDATE users SET role = 'support' WHERE role = ?", [$own['key']]);
    same(null, $role($owner->send('DELETE', "/admin/roles/{$own['key']}"), $own['key']));
});

test('nobody gives more than they have, touches their own role or the Super Admin', static function () use ($owner, $manager): void {
    $original = Permissions::original();
    $owner->send('PUT', '/admin/roles/manager', ['permissions' => ['staff' => 'edit', 'orders' => 'view']]);
    same(422, $manager->send('POST', '/admin/roles', ['label' => 'Too much', 'permissions' => ['orders' => 'edit']])['status']);
    same(422, $manager->send('POST', '/admin/roles', ['label' => 'Too much', 'permissions' => ['settings' => 'view']])['status']);
    same(200, $manager->send('POST', '/admin/roles', ['label' => 'As much', 'permissions' => ['orders' => 'view']])['status']);
    same(403, $manager->send('PUT', '/admin/roles/manager', ['permissions' => ['staff' => 'edit']])['status']);
    same(403, $manager->send('POST', '/admin/roles/manager/reset')['status']);
    same(409, $manager->send('PUT', '/admin/roles/super_admin', ['permissions' => ['staff' => 'view']])['status']);
    same(409, $owner->send('DELETE', '/admin/roles/support')['status'], 'a role of the shop');
    $kept = $original['catalog']['permissions'];
    same(200, $manager->send('PUT', '/admin/roles/catalog', ['permissions' => $kept])['status'], 'what the role had already may stay');
    same(422, $manager->send('PUT', '/admin/roles/catalog', ['permissions' => ['dashboard' => 'view']])['status'], 'taking away would open the accounts of these colleagues');
    check($kept == Permissions::roles()['catalog']['permissions'], 'the role is as it was');
    same(200, $owner->send('POST', '/admin/roles/manager/reset')['status']);
});

test('wrong rights and names are refused with a reason', static function () use ($owner): void {
    foreach ([['orders' => 'all'], ['orders' => ['edit']], ['moon' => 'edit'], ['orders' => null], []] as $rights) {
        same(422, $owner->send('POST', '/admin/roles', ['label' => 'Wrong one', 'permissions' => $rights])['status'], json_encode($rights));
    }
    same(422, $owner->send('POST', '/admin/roles', ['label' => 'super ADMIN', 'permissions' => ['orders' => 'view']])['status']);
    same(404, $owner->send('PUT', '/admin/roles/nothing', ['permissions' => ['orders' => 'view']])['status']);
});
