<?php
declare(strict_types=1);

require_once __DIR__ . '/security_sign_in_fixtures.php';

use Gimt\Core\Db;
use Gimt\Support\Auth;
use Gimt\Support\Permissions;

const CONTROL = '/admin/security/emergency';

$owner = member('super_admin', ['name' => 'Olivia Owner', 'email' => 'owner@safe.test']);
/** May manage staff but is no Super Admin; the first one may not switch functions either. */
foreach (['own_people_0001' => [], 'own_people_0002' => ['features' => 'edit']] as $name => $more) {
    Db::insert('staff_roles', ['name' => $name, 'label' => "People $name", 'permissions' => ['staff' => 'edit'] + $more, 'is_own' => 1]);
}
Permissions::flush();

/** A customer who has signed in to the shop. */
$shopper = static function (string $ip = '203.0.113.60'): array {
    $person = member('customer');
    $browser = new Browser($ip);
    same(200, $browser->send('POST', '/auth/login', ['email' => $person['email'], 'password' => PASSWORD])['status']);
    return [$browser, $person];
};
$isIn = static fn (Browser $browser): bool => $browser->send('GET', '/auth/me')['data']['user'] !== null;
$signOut = static fn (Browser $browser, string $who, string $password = PASSWORD): array => $browser->send('POST', CONTROL . '/sign-out', ['who' => $who, 'password' => $password]);
$lastAudit = static fn (): array => array_values(Db::one("SELECT action, summary FROM audit_logs WHERE action <> 'admin.login' ORDER BY id DESC LIMIT 1"));

test('site control shows the switches, the notice and who is signed in', static function () use ($owner, $shopper): void {
    $root = signedIn($owner);
    $state = $root->send('GET', CONTROL)['data'];
    same(['shop_open', 'buying', 'sign_in', 'registration', 'online_payment', 'cod'], array_column($state['switches'], 'key'));
    same([true, null, null, null], [$state['switches'][2]['on'], $state['switches'][2]['affects'], $state['switches'][2]['locked'], $state['switches'][3]['blocked_by']]);
    same([false, ['until', 'title', 'text'], ['customers' => 0, 'staff' => 0]], [$state['shop_closed'], array_keys($state['notice']), $state['signed_in']], 'not counting this device');

    [, $person] = $shopper();
    signedIn($owner);
    signedIn(member());
    // None of these can do anything any more.
    startSession(member('customer', ['status' => 'blocked'])['id'], Auth::STORE);
    startSession(member('manager', ['status' => 'blocked'])['id'], Auth::ADMIN);
    startSession($person['id'], Auth::STORE);
    startSession($owner['id'], Auth::ADMIN);
    Db::exec('UPDATE sessions SET expires_at = NOW() - INTERVAL 1 MINUTE ORDER BY id DESC LIMIT 2');
    same(['customers' => 1, 'staff' => 2], $root->send('GET', CONTROL)['data']['signed_in']);

    features(['shop_open' => false, 'sign_in' => false]);
    $state = $root->send('GET', CONTROL)['data'];
    $of = array_column($state['switches'], null, 'key');
    same([true, false, false], [$state['shop_closed'], $of['shop_open']['on'], $of['sign_in']['on']]);
    same([true, 'Customer sign-in', null], [$of['registration']['on'], $of['registration']['blocked_by'], $of['buying']['blocked_by']], 'on, but without effect');
    same('1 customer is signed in now', $of['sign_in']['affects']);
    features(['shop_open' => true, 'sign_in' => true]);
});

test('site control says who may switch what', static function (): void {
    $locks = static fn (string $role): array => array_column(signedIn(member($role))->send('GET', CONTROL)['data']['switches'], 'locked', 'key');
    same([true], array_values(array_unique(array_map(is_string(...), $locks('own_people_0001')))), 'every one is locked');
    $locked = array_filter($locks('own_people_0002'));
    same(['shop_open', 'sign_in', 'online_payment', 'cod'], array_keys($locked));
    same(['Only a Super Admin can switch this.'], array_values(array_unique($locked)));
});

test('every page of the panel can know that the shop is closed', static function (): void {
    $support = signedIn(member('support'));
    same(false, $support->send('GET', '/admin/me')['data']['shop_closed']);
    features(['shop_open' => false]);
    same(true, $support->send('GET', '/admin/me')['data']['shop_closed']);
    features(['shop_open' => true]);
});

test('all customers are signed out, the team is not', static function () use ($owner, $shopper, $isIn, $signOut, $lastAudit): void {
    $root = signedIn($owner);
    $colleague = signedIn(member());
    Db::exec("DELETE FROM sessions WHERE scope = 'store'");
    [[$first, $person], [$second]] = [$shopper(), $shopper('203.0.113.61')];
    same([422, ['password']], [($r = $signOut($root, 'customers', 'wrong'))['status'], array_keys($r['error']['fields'])]);
    foreach ([['password' => PASSWORD], ['who' => 'everybody', 'password' => PASSWORD]] as $body) {
        same(['who'], array_keys($root->send('POST', CONTROL . '/sign-out', $body)['error']['fields']));
    }
    same([true, true], [$isIn($first), $isIn($second)]);

    $answer = $signOut($root, 'customers');
    same([200, 0], [$answer['status'], $answer['data']['signed_in']['customers']]);
    same(array_keys($root->send('GET', CONTROL)['data']), array_keys($answer['data']));
    same([false, false, 200], [$isIn($first), $isIn($second), $colleague->send('GET', '/admin/me')['status']]);
    same(0, Db::value("SELECT COUNT(*) FROM sessions WHERE scope = 'store'"));
    same(['customer.sign_out', 'Signed all customers out of the shop on 2 devices'], $lastAudit());
    same([], incidents());
    same(200, $first->send('POST', '/auth/login', ['email' => $person['email'], 'password' => PASSWORD])['status'], 'and can come back');
});

test('the team is signed out everywhere but here, and starts again with the password', static function () use ($owner, $shopper, $isIn, $signOut, $lastAudit): void {
    $member = member('orders');
    $secret = giveApp($member['id']);
    $enter = static fn (Browser $browser, array $step, bool $trust = false): array => $browser->send('POST', '/admin/login/code', ['ticket' => $step['data']['ticket'], 'code' => appCode($member['id'], $secret), 'trust_device' => $trust], ['user-agent' => CHROME]);
    $trusted = new Browser();
    same(200, $enter($trusted, login($trusted, $member), true)['status']);
    $between = new Browser('203.0.113.8');
    $step = login($between, $member);

    $root = signedIn($owner);
    $others = [signedIn($owner), signedIn(member()), $trusted];
    [$customer] = $shopper();
    $devices = $root->send('GET', CONTROL)['data']['signed_in']['staff'];
    same(422, $signOut($root, 'staff', 'wrong')['status']);
    same([200, 200, 200], array_map(static fn (Browser $browser): int => $browser->send('GET', '/admin/me')['status'], $others));

    $answer = $signOut($root, 'staff');
    same([200, 0], [$answer['status'], $answer['data']['signed_in']['staff']]);
    same(200, $root->send('GET', '/admin/me')['status'], 'the own device stays');
    same([401, 401, 401], array_map(static fn (Browser $browser): int => $browser->send('GET', '/admin/me')['status'], $others));
    same([1, true], [Db::value("SELECT COUNT(*) FROM sessions WHERE scope = 'admin'"), $isIn($customer)]);
    same(0, Db::value('SELECT COUNT(*) FROM sign_in_tickets'));
    same(['ticket'], array_keys($enter($between, $step)['error']['fields']), 'whoever was between password and code');
    same(['staff.sign_out', "Signed the whole team out on $devices devices"], $lastAudit());
    same(['sign_out medium 1'], incidents());
    same($member['email'], login($trusted, $member)['data']['user']['email'] ?? null, 'a trusted computer still skips the code');

    Db::exec("UPDATE security_incidents SET state = 'resolved', open_key = NULL");
    $signOut($root, 'staff');
    same(['sign_out medium 1'], incidents());
    Db::exec("UPDATE security_incidents SET state = 'resolved', open_key = NULL");
    same(200, $signOut($root, 'staff')['status']);
    same([], incidents(), 'nobody else was signed in, so there is nothing to report');
});

test('two Super Admins can sign everybody out at the same moment', static function () use ($shopper): void {
    $roots = [signedIn(member('super_admin')), signedIn(member('super_admin'), '203.0.113.9')];
    $shopper();
    $jobs = [];
    foreach ($roots as $root) {
        foreach (['staff', 'customers'] as $who) {
            $jobs[] = ['cookies' => $root->cookies, 'request' => ['POST', CONTROL . '/sign-out', ['who' => $who, 'password' => PASSWORD]]];
        }
    }
    // Whoever comes second may find their own session gone.
    same([], array_diff(array_column(atOnce($jobs), 'status'), [200, 401]));
    same(0, Db::value("SELECT COUNT(*) FROM sessions WHERE scope = 'store'"));
    check(Db::value("SELECT COUNT(*) FROM sessions WHERE scope = 'admin'") <= 1, 'at most the one who came last is still in');
});

test('only a Super Admin signs everybody out', static function () use ($shopper, $isIn, $signOut): void {
    [$customer] = $shopper();
    $staff = [signedIn(member()), signedIn(member('own_people_0001')), signedIn(member('own_people_0002'))];
    foreach (['customers', 'staff'] as $who) {
        same([403, 403, 403], array_map(static fn (Browser $browser): int => $signOut($browser, $who)['status'], $staff), $who);
        same([401, 401], [$signOut($customer, $who)['status'], $signOut(new Browser(), $who)['status']], $who);
    }
    same([200, 200, 200], array_map(static fn (Browser $browser): int => $browser->send('GET', '/admin/me')['status'], $staff));
    same(true, $isIn($customer));
});
