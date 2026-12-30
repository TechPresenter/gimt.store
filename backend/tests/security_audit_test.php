<?php
declare(strict_types=1);

require_once __DIR__ . '/admin_ops_fixtures.php';

use Gimt\Core\Config;
use Gimt\Core\Crypto;
use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Security\AuditSeal;
use Gimt\Support\Audit;

$owner = signIn('super_admin');
/** @return array<string, array{?string, ?string}> field => [from, to] of the newest entry of this action */
$changes = static function (string $action) use ($owner): array {
    $list = [];
    foreach ($owner->send('GET', "/admin/audit?action=$action")['data'][0]['changes'] as $change) {
        $list[$change['field']] = [$change['from'], $change['to']];
    }
    return $list;
};
/** Entries as if they were written an hour ago, so that they are old enough to be sealed. */
$age = static fn (): int => Db::exec('UPDATE audit_logs SET created_at = created_at - INTERVAL 1 HOUR WHERE id NOT IN (SELECT audit_id FROM audit_seals)');

test('every entity that is compared has its table', static function (): void {
    $tables = (new ReflectionClassConstant(Audit::class, 'TABLES'))->getValue();
    foreach (array_unique($tables) as $table) {
        same(['id'], Db::column("SELECT column_name FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = 'id'", [$table]), $table);
    }
});

test('a change shows old and new values without the help of its controller', static function () use ($owner, $changes): void {
    $faq = $owner->send('POST', '/admin/cms/faqs', ['question' => 'Do you deliver?', 'answer' => 'Yes.', 'topic' => 'delivery', 'is_active' => true])['data'] ?? null;
    check($faq !== null, 'an FAQ is there');
    same([null, 'Do you deliver?'], $changes('faq.create')['Question']);
    $owner->send('PUT', "/admin/cms/faqs/{$faq['id']}", ['question' => 'Do you deliver to Leh?', 'is_active' => false] + $faq);
    $update = $changes('faq.update');
    same(['Do you deliver?', 'Do you deliver to Leh?'], $update['Question']);
    same(['yes', 'no'], $update['Active']);
    check(!isset($update['Answer']), 'what stayed the same is not listed');
    $owner->send('DELETE', "/admin/cms/faqs/{$faq['id']}");
    same(['Do you deliver to Leh?', null], $changes('faq.delete')['Question']);
});

test('settings are compared field by field, and secrets only say that they changed', static function () use ($owner, $changes): void {
    $settings = $owner->send('GET', '/admin/settings')['data'];
    $owner->send('PUT', '/admin/settings', ['seller' => ['name' => 'New seller name'] + $settings['seller']]);
    same([$settings['seller']['name'], 'New seller name'], $changes('settings.update')['Seller › name']);
    same(1, count($changes('settings.update')));

    $product = makeProduct();
    Db::watch(null);
    $before = Db::value('SELECT COUNT(*) FROM audit_logs');
    Audit::log(null, 'test.quiet', 'product', $product, 'From the console', ['password' => 'secret-value-1']);
    check(!str_contains(json_encode(Db::all('SELECT * FROM audit_logs WHERE id > ?', [$before])), 'secret-value-1'), 'secret-looking keys are removed');
});

test('stock and orders, which are written in their own ways, are compared too', static function () use ($owner, $changes): void {
    $product = makeProduct();
    $stock = (int) Db::value('SELECT stock_qty FROM products WHERE id = ?', [$product]);
    same(200, $owner->send('POST', '/admin/inventory/adjust', ['product_id' => $product, 'mode' => 'add', 'qty' => 3])['status']);
    same(['Stock qty' => [(string) $stock, (string) ($stock + 3)]], $changes('inventory.adjust'));
    same(200, $owner->send('PATCH', "/admin/inventory/$product", ['low_stock_threshold' => 77])['status']);
    same('77', $changes('inventory.threshold')['Low stock threshold'][1]);

    $order = makeOrder(userOf(signIn('customer', Gimt\Support\Auth::STORE)), [[$product, '100.00', 1, '0', '4901', '50.00', '0']], ['status' => 'placed', 'payment_method' => 'cod']);
    same(200, $owner->send('POST', "/admin/orders/$order/status", ['status' => 'processing'])['status']);
    same(['placed', 'processing'], $changes('order.status')['Status']);
});

test('long texts are cut to the place where they differ', static function () use ($owner, $changes): void {
    $faq = $owner->send('POST', '/admin/cms/faqs', ['question' => 'Long one', 'answer' => str_repeat('अ ', 900) . 'old end', 'topic' => 'delivery', 'is_active' => true])['data'];
    $owner->send('PUT', "/admin/cms/faqs/{$faq['id']}", ['answer' => str_repeat('अ ', 900) . 'new end'] + $faq);
    [$from, $to] = $changes('faq.update')['Answer'];
    check(str_ends_with(strip_tags($from), 'old end') && str_contains($to, 'new end') && mb_strlen($from) < 310, "$from | $to");
});

test('filters by module, action, person and time, and a CSV with the changes', static function () use ($owner): void {
    $all = $owner->send('GET', '/admin/audit')['meta'];
    check(in_array('faq', $all['modules'], true) && in_array('faq.create', $all['actions'], true), 'the choices of the filters');
    $faq = $owner->send('GET', '/admin/audit?module=faq');
    same(['faq'], array_values(array_unique(array_map(static fn (array $row): string => explode('.', $row['action'])[0], $faq['data']))));
    same(0, $owner->send('GET', '/admin/audit?module=fa_')['meta']['total'], 'no wildcards');
    same($all['total'] - 1, $owner->send('GET', '/admin/audit?user=' . userOf($owner))['meta']['total'], 'all but the one of the console');
    same(0, $owner->send('GET', '/admin/audit?to=2020-01-01')['meta']['total']);
    $rows = csvRows($owner, '/admin/audit?action=faq.update&format=csv');
    check(str_contains($rows[1]['Changes'], 'Question: Do you deliver? → Do you deliver to Leh?'), $rows[1]['Changes']);
});

test('entries are sealed after a while, all old ones the first time', static function () use ($owner, $age): void {
    same(0, AuditSeal::run(), 'new entries wait');
    same('none', AuditSeal::verify()['state']);
    $entries = $age();
    same($entries, AuditSeal::run());
    same(['intact', $entries, null], array_values(AuditSeal::verify()));
    foreach (range(1, 1203) as $n) {
        $rows[] = ['action' => 'test.many', 'summary' => "Entry $n", 'data' => $n % 2 ? null : ['n' => $n]];
    }
    Db::insertMany('audit_logs', $rows);
    $age();
    same(1203, AuditSeal::run(), 'more than one batch');
    FileCache::flush('security');
    $state = static fn (): array => $owner->send('GET', '/admin/audit')['meta']['seal'];
    same(['state' => 'intact', 'entries' => $entries + 1203, 'broken_at' => null], $state());
    // Once the whole log was read, the page reads only the newest entries again.
    same($entries + 1203, $state()['entries']);
    Db::exec("UPDATE audit_logs SET action = 'test.other' ORDER BY id DESC LIMIT 1");
    same('broken', $state()['state']);
    Db::exec("UPDATE audit_logs SET action = 'test.many' ORDER BY id DESC LIMIT 1");
    same('intact', $state()['state']);
});

test('every kind of tampering shows', static function (): void {
    $try = static function (string $what, callable $tamper): void {
        Db::pdo()->beginTransaction();
        try {
            $tamper();
            same('broken', AuditSeal::verify()['state'], $what);
        } finally {
            Db::pdo()->rollBack();
        }
        same('intact', AuditSeal::verify()['state']);
    };
    $middle = Db::value("SELECT MIN(id) + 600 FROM audit_logs WHERE action = 'test.many'");
    $last = Db::value('SELECT MAX(audit_id) FROM audit_seals');
    $try('changed text', static fn () => Db::exec("UPDATE audit_logs SET summary = 'Nothing happened' WHERE id = ?", [$middle]));
    $try('another person', static fn () => Db::exec('UPDATE audit_logs SET user_id = (SELECT MIN(id) FROM users) WHERE id = ?', [$middle]));
    $try('a person taken out', static fn () => Db::exec('UPDATE audit_logs SET user_id = NULL WHERE user_id IS NOT NULL LIMIT 1'));
    $try('one deleted', static fn () => Db::exec('DELETE FROM audit_logs WHERE id = ?', [$middle]));
    $try('one deleted with its seal', static fn () => [Db::exec('DELETE FROM audit_logs WHERE id = ?', [$middle]), Db::exec('DELETE FROM audit_seals WHERE audit_id = ?', [$middle])]);
    $try('the newest ones deleted', static fn () => Db::exec('DELETE FROM audit_logs WHERE id > ?', [$last - 5]));
    $try('the newest ones deleted with their seals', static fn () => [Db::exec('DELETE FROM audit_logs WHERE id > ?', [$last - 5]), Db::exec('DELETE FROM audit_seals WHERE audit_id > ?', [$last - 5])]);
    $try('everything deleted', static fn () => [Db::exec('DELETE FROM audit_logs'), Db::exec('DELETE FROM audit_seals')]);
    $try('an entry put in between', static fn () => [Db::exec('DELETE FROM audit_logs WHERE id = ?', [$middle]), Db::exec('DELETE FROM audit_seals WHERE audit_id = ?', [$middle]), Db::insert('audit_logs', ['id' => $middle, 'action' => 'test.many', 'created_at' => '2026-01-01 10:00:00'])]);
});

test('an entry with a date in the future does not stop the seals', static function () use ($age): void {
    Db::insert('audit_logs', ['action' => 'test.future', 'created_at' => '2037-01-01 00:00:00']);
    $id = Db::insert('audit_logs', ['action' => 'test.after']);
    $age();
    AuditSeal::run();
    same($id, Db::value('SELECT MAX(audit_id) FROM audit_seals'));
    same('intact', AuditSeal::verify()['state']);
    Db::exec("UPDATE audit_logs SET summary = 'Something else' WHERE id = ?", [$id]);
    same('broken', AuditSeal::verify()['state']);
    Db::exec('UPDATE audit_logs SET summary = NULL WHERE id = ?', [$id]);
    same('intact', AuditSeal::verify()['state']);
});

test('a chain that was cut off is not continued as if nothing had happened', static function () use ($age): void {
    $age();
    AuditSeal::run();
    $last = Db::value('SELECT MAX(audit_id) FROM audit_seals');
    $kept = Db::one('SELECT * FROM audit_seals WHERE audit_id = ?', [$last]);
    Db::delete('audit_seals', ['audit_id' => $last]);
    same([0, 'broken'], [AuditSeal::run(), AuditSeal::verify()['state']]);
    Db::insert('audit_seals', $kept);
    same('intact', AuditSeal::verify()['state']);
});

test('after APP_KEY was changed, the console seals the log anew', static function (): void {
    Db::exec('UPDATE audit_seals SET seal = ? ORDER BY audit_id LIMIT 1', [hash_hmac('sha256', 'x', Crypto::derive('another'))]);
    same('broken', AuditSeal::verify()['state']);
    AuditSeal::restart();
    same('intact', AuditSeal::verify()['state']);
    check(is_file(Config::storage('audit-end-' . Config::str('db.name') . '.json')), 'the end is remembered');
});

test('two processes never seal at the same time', static function () use ($age): void {
    Db::insert('audit_logs', ['action' => 'test.lock']);
    $age();
    $other = Db::connect(Config::str('db.name'));
    $name = 'gimt-audit-seal-' . substr(hash('sha256', Config::str('db.name')), 0, 16);
    same(1, $other->query("SELECT GET_LOCK('$name', 0)")->fetchColumn());
    same(0, AuditSeal::run());
    $other->query("SELECT RELEASE_LOCK('$name')")->fetchColumn();
    same(1, AuditSeal::run());
});
