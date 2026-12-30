<?php
declare(strict_types=1);

require_once __DIR__ . '/security_sign_in_fixtures.php';

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Support\Permissions;

$owner = member('super_admin', ['name' => 'Olivia Owner', 'email' => 'owner@safe.test']);
$root = signedIn($owner);
/** Somebody who may manage staff but is no Super Admin. */
Db::insert('staff_roles', ['name' => 'own_people_0001', 'label' => 'People', 'permissions' => ['staff' => 'edit', 'orders' => 'edit'], 'is_own' => 1]);
Permissions::flush();
$personOf = static fn (array $answer, int $id): array => array_values(array_filter($answer['data']['people'], static fn (array $person): bool => $person['id'] === $id))[0];

test('only people with the right for staff reach the pages', static function () use ($root): void {
    $manager = signedIn(member());
    foreach (['policy', 'users', 'history', 'sessions', 'addresses', 'emergency'] as $page) {
        same([200, 403, 401], array_map(static fn (Browser $browser): int => $browser->send('GET', "/admin/security/$page")['status'], [$root, $manager, new Browser()]), $page);
    }
    same([403, 403], [$manager->send('PUT', '/admin/security/policy', [])['status'], $manager->send('POST', '/admin/security/emergency/lockdown', ['on' => true, 'password' => PASSWORD])['status']]);
    same(200, $manager->send('GET', '/admin/profile')['status'], 'the own profile is for everybody');
});

test('the rules for signing in', static function () use ($root): void {
    $policy = $root->send('GET', '/admin/security/policy')['data'];
    same([5, 15, 120, 5, 30, 12, 5, 0, true, false, [], false], [$policy['attempts'], $policy['lock_minutes'], $policy['idle_minutes'], $policy['max_devices'], $policy['trust_days'], $policy['password_min'], $policy['password_history'], $policy['password_days'], $policy['block_address'], $policy['email_codes'], $policy['two_factor_roles'], $policy['mail_ready']]);
    same([[3, 20], ['key' => 'super_admin', 'label' => 'Super Admin']], [$policy['limits']['attempts'], $policy['roles'][0]]);
    $save = static fn (array $changes): array => $root->send('PUT', '/admin/security/policy', $changes + $policy);
    foreach (['attempts' => 2, 'lock_minutes' => 0, 'idle_minutes' => 4, 'max_devices' => 51, 'trust_days' => 91, 'password_min' => 9, 'password_history' => 25, 'password_days' => 731] as $field => $value) {
        same([$field], array_keys($save([$field => $value])['error']['fields']), $field);
    }
    same(['two_factor_roles.0'], array_keys($save(['two_factor_roles' => ['customer']])['error']['fields']));
    same(['email_codes'], array_keys($save(['email_codes' => true])['error']['fields']), 'no mail server');
    $saved = $save(['attempts' => 4, 'two_factor_roles' => ['orders', 'orders']]);
    same([200, 4, ['orders']], [$saved['status'], $saved['data']['attempts'], $saved['data']['two_factor_roles']]);
    $changes = array_column(json_decode(Db::value("SELECT data FROM audit_logs WHERE action = 'security.policy' ORDER BY id DESC LIMIT 1"), true)['changes'], 'to', 'field');
    same(['attempts' => '4', 'two_factor_roles' => 'orders'], $changes);
    foreach (['/site', '/admin/settings'] as $path) {
        check(!str_contains($root->send('GET', $path)['response']->content(), 'lock_minutes'), "$path tells the rules");
    }

    putenv('APP_KEY=');
    Config::load(Config::root());
    same(['two_factor_roles'], array_keys($save(['two_factor_roles' => ['orders']])['error']['fields']), 'nobody could set it up');
    same(409, $root->send('POST', '/admin/profile/two-factor/start', ['password' => PASSWORD])['status']);
    putenv('APP_KEY=' . str_repeat('ab', 32));
    Config::load(Config::root());
    same(200, $save(['two_factor_roles' => []])['status']);
});

test('a role that was deleted leaves the rules, so that they can be saved again', static function () use ($root): void {
    $key = array_column($root->send('POST', '/admin/roles', ['label' => 'For a while', 'permissions' => ['orders' => 'view']])['data'], 'key', 'label')['For a while'];
    policy(['two_factor_roles' => ['support', $key]]);
    same(200, $root->send('DELETE', "/admin/roles/$key")['status']);
    $policy = $root->send('GET', '/admin/security/policy')['data'];
    same(['support'], $policy['two_factor_roles']);
    same(200, $root->send('PUT', '/admin/security/policy', array_diff_key($policy, ['limits' => 1, 'roles' => 1, 'mail_ready' => 1]))['status']);
    policy(['two_factor_roles' => []]);
});

test('an attack with thousands of invented addresses does not hide the lock of a colleague', static function () use ($root): void {
    $member = member();
    $lock = static fn (string $email, int $minutes): array => ['email' => $email, 'network' => '198.51.100.1', 'ip' => '198.51.100.1', 'until' => date('Y-m-d H:i:s', time() + 60 * $minutes)];
    Db::insertMany('sign_in_locks', [$lock($member['email'], 5), ...array_map(static fn (int $i): array => $lock("invented-$i@safe.test", 60), range(1, 300))]);
    $locked = $root->send('GET', '/admin/security/users')['data']['locked'];
    same([200, $member['email']], [count($locked), $locked[0]['email']]);
    Db::exec('DELETE FROM sign_in_locks');
});

test('who has what, who is locked, and letting them try again', static function () use ($root, $personOf): void {
    $member = member('orders');
    policy(['two_factor_roles' => ['orders'], 'attempts' => 3]);
    signedIn($member);
    signedIn($member);
    for ($i = 0; $i < 3; $i++) {
        login(new Browser('198.51.100.1'), $member, 'wrong');
    }
    $answer = $root->send('GET', '/admin/security/users');
    $person = $personOf($answer, $member['id']);
    same([false, true, null, false, 2, false], [$person['two_factor'], $person['two_factor_missing'], $person['password_changed_at'], $person['must_change_password'], $person['sessions'], $person['is_self']]);
    $lock = $answer['data']['locked'][0];
    same([$member['id'], $member['email'], '198.51.100.1'], [$lock['user_id'], $lock['email'], $lock['ip']]);
    same([], $root->send('DELETE', "/admin/security/locks/{$lock['id']}")['data']['locked']);
    same(404, $root->send('DELETE', "/admin/security/locks/{$lock['id']}")['status']);
    same(200, login(new Browser('198.51.100.1'), $member)['status']);
    policy(['two_factor_roles' => [], 'attempts' => 5]);
});

test('a lost phone, a new password and signing out', static function () use ($root, $owner, $personOf): void {
    $member = member();
    $device = signedIn($member);
    giveApp($member['id']);
    $act = static fn (string $what, array $body = [], ?int $id = null): array => $root->send('POST', '/admin/security/users/' . ($id ?? $member['id']) . "/$what", $body);
    same(['password'], array_keys($act('reset-two-factor', ['password' => 'wrong'])['error']['fields']));
    same(false, $personOf($act('reset-two-factor', ['password' => PASSWORD]), $member['id'])['two_factor']);
    same(401, $device->send('GET', '/admin/me')['status']);
    check(in_array('two_factor_reset medium 1', incidents(), true), implode(', ', incidents()));
    same(409, $act('reset-two-factor', ['password' => PASSWORD])['status'], 'nothing to remove');

    $device = signedIn($member);
    same([true, 0], [($person = $personOf($act('require-password'), $member['id']))['must_change_password'], $person['sessions']]);
    same(401, $device->send('GET', '/admin/me')['status']);
    same('password', login($device, $member)['data']['security']['must']);

    same(0, $personOf($act('sign-out'), $member['id'])['sessions']);
    same([409, 409], [$act('reset-two-factor', ['password' => PASSWORD], $owner['id'])['status'], $act('require-password', [], $owner['id'])['status']], 'about oneself under "My profile"');
    $second = signedIn($owner);
    same(200, $act('sign-out', [], $owner['id'])['status']);
    same([200, 401], [$root->send('GET', '/admin/me')['status'], $second->send('GET', '/admin/me')['status']], 'the present device stays');
    same([404, 404], [$act('sign-out', [], 999_999)['status'], $act('sign-out', [], member('customer')['id'])['status']]);
});

test('nobody manages people with more rights than their own', static function () use ($owner): void {
    $helper = signedIn(member('own_people_0001'));
    $manager = member('manager');
    $clerk = member('own_people_0001');
    signedIn($manager);
    foreach ([$owner['id'], $manager['id']] as $id) {
        foreach (['reset-two-factor', 'require-password', 'sign-out'] as $what) {
            same(403, $helper->send('POST', "/admin/security/users/$id/$what", ['password' => PASSWORD])['status'], $what);
        }
        same(403, $helper->send('PUT', "/admin/staff/$id", ['email' => 'mine@safe.test'])['status']);
        same(403, $helper->send('POST', "/admin/staff/$id/invite")['status']);
        same(403, $helper->send('DELETE', "/admin/staff/$id")['status']);
        $session = Db::value("SELECT id FROM sessions WHERE user_id = ? AND scope = 'admin' LIMIT 1", [$id]);
        same(403, $helper->send('DELETE', "/admin/security/sessions/$session")['status']);
    }
    same(200, $helper->send('POST', "/admin/security/users/{$clerk['id']}/sign-out")['status']);
    foreach (['super_admin', 'manager'] as $role) {
        same(['role'], array_keys($helper->send('PUT', "/admin/staff/{$clerk['id']}", ['role' => $role])['error']['fields']), 'a role above the own one');
        same(['role'], array_keys($helper->send('POST', '/admin/staff', ['name' => 'Friend', 'email' => 'friend@safe.test', 'role' => $role])['error']['fields']));
    }
    same(200, $helper->send('PUT', "/admin/staff/{$clerk['id']}", ['name' => 'New Name'])['status']);
    same(201, $helper->send('POST', '/admin/staff', ['name' => 'Friend', 'email' => 'friend@safe.test', 'role' => 'own_people_0001'])['status']);
});

test('devices of everybody', static function () use ($root): void {
    $member = member('manager', ['name' => 'Dev Ice']);
    $device = signedIn($member);
    $list = $root->send('GET', '/admin/security/sessions')['data'];
    $rows = array_column($list, null, 'user_id');
    same(['Dev Ice', 'Manager', 'Chrome on Windows', false], [$rows[$member['id']]['user'], $rows[$member['id']]['role_label'], $rows[$member['id']]['device'], $rows[$member['id']]['is_current']]);
    same(1, count(array_filter($list, static fn (array $row): bool => $row['is_current'])));
    $own = array_values(array_filter($list, static fn (array $row): bool => $row['is_current']))[0]['id'];
    same(409, $root->send('DELETE', "/admin/security/sessions/$own")['status']);
    check(!isset(array_column($root->send('DELETE', "/admin/security/sessions/{$rows[$member['id']]['id']}")['data'], null, 'user_id')[$member['id']]), 'still in the list');
    same([401, 404], [$device->send('GET', '/admin/me')['status'], $root->send('DELETE', "/admin/security/sessions/{$rows[$member['id']]['id']}")['status']]);
});

test('the history can be searched and downloaded', static function () use ($root): void {
    $member = member('manager', ['name' => 'His Tory', 'email' => 'history@safe.test']);
    signedIn($member);
    login(new Browser('198.51.100.9'), $member, 'wrong');
    $find = static fn (string $query): array => $root->send('GET', "/admin/security/history?$query");
    $all = $find("user={$member['id']}");
    same([2, 'failed', 'ok'], [$all['meta']['total'], $all['data'][0]['result'], $all['data'][1]['result']]);
    same(['His Tory', 'history@safe.test', 'Wrong password', null, 'Chrome on Windows', '198.51.100.9'], array_values(array_diff_key($all['data'][0], ['id' => 1, 'result' => 1, 'created_at' => 1])));
    same([1, 1, 0, 2], [$find('q=history@&result=ok')['meta']['total'], $find('q=198.51.100.9')['meta']['total'], $find("user={$member['id']}&to=2020-01-01")['meta']['total'], $find('q=tory&from=' . date('Y-m-d'))['meta']['total']]);
    same(['Wrong password', ''], array_column(csvRows($root, "/admin/security/history?user={$member['id']}&format=csv"), 'Reason'));
});

test('the own profile', static function (): void {
    $member = member('manager', ['name' => 'Pro File']);
    $browser = signedIn($member);
    $saved = $browser->send('PATCH', '/admin/profile', ['name' => 'Pro Filed', 'phone' => '98111 22233', 'job_title' => 'Head of books', 'email' => 'other@safe.test', 'role' => 'super_admin'])['data'];
    same(['Pro Filed', '9811122233', 'Head of books', $member['email'], 'manager', true], [$saved['name'], $saved['phone'], $saved['job_title'], $saved['email'], $saved['role'], $saved['notify']['new_device']]);
    same('At least 12 characters, not one of your last 5 passwords.', $saved['password_rule']);
    $saved = $browser->send('PATCH', '/admin/profile', ['phone' => null, 'notify' => ['new_device' => false]])['data'];
    same([null, 'Head of books', false], [$saved['phone'], $saved['job_title'], $saved['notify']['new_device']], 'what was not sent stays');
    same(['name'], array_keys($browser->send('PATCH', '/admin/profile', ['name' => ''])['error']['fields']));

    $other = signedIn($member);
    signedIn($member);
    $sessions = $browser->send('GET', '/admin/profile')['data']['sessions'];
    same(3, count($sessions));
    $current = array_values(array_filter($sessions, static fn (array $row): bool => $row['is_current']))[0]['id'];
    same(409, $browser->send('DELETE', "/admin/profile/sessions/$current")['status']);
    $strange = signedIn(member());
    same(404, $strange->send('DELETE', "/admin/profile/sessions/$current")['status'], 'the device of somebody else');
    same(1, count($browser->send('DELETE', '/admin/profile/sessions')['data']['sessions']));
    same(401, $other->send('GET', '/admin/me')['status']);

    $activity = $browser->send('GET', '/admin/profile/activity');
    same([true, 'Pro Filed'], [$activity['meta']['total'] >= 6, $activity['data'][0]['user']]);
    same([], array_filter($activity['data'], static fn (array $row): bool => $row['user'] !== 'Pro Filed'));
});

test('the own picture is made anew and replaced', static function (): void {
    $member = member();
    $browser = signedIn($member);
    $file = Config::storage('photo.png');
    $image = imagecreatetruecolor(1200, 800);
    imagefill($image, 0, 0, imagecolorallocate($image, 200, 20, 20));
    imagepng($image, $file);
    file_put_contents($file, '<?php secret text', FILE_APPEND);
    $first = upload($browser, '/admin/profile/avatar', $file);
    same(200, $first['status'], json_encode($first['error']));
    same(1, preg_match('#^avatars/[a-f0-9]{24}\.webp$#', $first['data']['avatar']));
    $path = Config::media($first['data']['avatar']);
    same([512, 512, IMAGETYPE_WEBP], array_slice(getimagesize($path), 0, 3));
    check(!str_contains(file_get_contents($path), 'secret text'), 'the file was only copied');
    same($first['data']['avatar'], $browser->send('GET', '/admin/me')['data']['user']['avatar']);

    $second = upload($browser, '/admin/profile/avatar', $file)['data']['avatar'];
    same([false, true], [is_file($path), is_file(Config::media($second))]);
    file_put_contents($file, '<svg xmlns="http://www.w3.org/2000/svg"/>');
    same(['file'], array_keys(upload($browser, '/admin/profile/avatar', $file)['error']['fields']));
    file_put_contents($file, str_repeat('x', 2 * 1024 * 1024 + 1));
    same(['file'], array_keys(upload($browser, '/admin/profile/avatar', $file)['error']['fields']));
    same([null, false], [$browser->send('DELETE', '/admin/profile/avatar')['data']['avatar'], is_file(Config::media($second))]);
    same(0, Db::value('SELECT COUNT(*) FROM media'), 'not in the media library');
});
