<?php
declare(strict_types=1);

require_once __DIR__ . '/email_fixtures.php';

use Gimt\Core\Db;
use Gimt\Email\Engine;
use Gimt\Email\Presets;
use Gimt\Email\Rules;
use Gimt\Support\MailTemplates;
use Gimt\Support\Mailer;

shop();
$book = makeProduct(['price' => '800.00', 'mrp' => '1000.00', 'stock_qty' => 100]);
$owner = signIn('super_admin');
$campaignUse = ['type' => 'campaign', 'key' => null, 'is_service' => false];

/** @return mixed data of a request that must succeed */
function call(Browser $browser, string $method, string $path, ?array $body = null, int $status = 200): mixed
{
    $reply = $browser->send($method, "/admin/email$path", $body);
    same($status, $reply['status'], "$method $path " . json_encode($reply['error']));
    return $reply['data'];
}

test('only staff with the right may look, change or send', static function (): void {
    studio();
    $guest = new Browser();
    foreach ([['GET', '/schema'], ['GET', '/flows'], ['PUT', '/rules'], ['POST', '/test'], ['POST', '/campaigns'], ['DELETE', '/templates/welcome'], ['POST', '/audience']] as [$method, $path]) {
        same(401, $guest->send($method, "/admin/email$path", $method === 'GET' ? null : [])['status'], $path);
    }
    foreach (['support', 'orders', 'catalog'] as $role) {
        $browser = signIn($role);
        same([403, 403], [$browser->send('GET', '/admin/email/flows')['status'], $browser->send('POST', '/admin/email/audience', ['rules' => Rules::EVERYBODY])['status']], $role);
    }
    // Writing needs our header, so that no other website can do it in the name of the owner.
    same(403, signIn('manager')->send('PUT', '/admin/email/rules', ['rules' => []], ['x-gimt-client' => ''])['status']);
});

test('the schema has everything the forms need', static function () use ($owner): void {
    $schema = call($owner, 'GET', '/schema');
    same([], array_diff(['brand', 'brand_presets', 'rules', 'variables', 'blocks', 'block_style', 'templates', 'triggers', 'steps', 'goals', 'entry_limits', 'conditions'], array_keys($schema)));
    $fields = [...$schema['brand'], ...$schema['rules'], ...$schema['block_style']];
    foreach (['blocks', 'triggers', 'steps'] as $part) {
        foreach ($schema[$part] as $item) {
            check(isset($item['key'], $item['label'], $item['description'], $item['icon']), json_encode($item));
            array_push($fields, ...$item['fields']);
        }
    }
    foreach ($fields as $field) {
        check(isset($field['key'], $field['type'], $field['label']) && array_key_exists('default', $field), json_encode($field));
        check(($field['type'] !== 'select' && $field['type'] !== 'multiselect') || $field['options'] !== [], $field['key']);
    }
    same([15, 8], [count($schema['triggers']), count($schema['steps'])]);
});

test('mails of the shop: change, conflict, versions, reset', static function () use ($owner, $book): void {
    studio();
    $template = call($owner, 'GET', '/templates/order_placed');
    same([false, 0], [$template['is_changed'], $template['revision']]);
    $design = ['subject' => 'We have it, {{first_name|friend}}'] + $template['design'];
    $saved = call($owner, 'PUT', '/templates/order_placed', ['design' => $design, 'revision' => 0]);
    same([true, 1, $design['subject']], [$saved['is_changed'], $saved['revision'], $saved['subject']]);
    call($owner, 'PUT', '/templates/order_placed', ['design' => $design, 'revision' => 0], 409);
    call($owner, 'PUT', '/templates/order_placed', ['design' => ['subject' => 'Second'] + $design, 'revision' => 1]);
    // The next order uses the new words.
    $order = Db::one('SELECT * FROM orders WHERE id = ?', [makeOrder(customer()['id'], [[$book, '800.00', 1, '0', null, null, '0']], ['contact_name' => 'Zoya Khan'])]);
    same('Second', MailTemplates::orderPlaced($order, [])['subject']);
    $versions = call($owner, 'GET', '/templates/order_placed/versions');
    same(['Second', $design['subject']], array_map(static fn (array $version): string => $version['design']['subject'], $versions));
    call($owner, 'POST', "/templates/order_placed/versions/{$versions[1]['id']}/restore", []);
    same('We have it, Zoya', MailTemplates::orderPlaced($order, [])['subject']);
    same(false, call($owner, 'DELETE', '/templates/order_placed')['is_changed']);
    same($template['design']['subject'], call($owner, 'GET', '/templates/order_placed')['subject']);
    // Advertising does not belong into an order mail, the secure button does belong into its mail.
    call($owner, 'PUT', '/templates/order_placed', ['design' => Gimt\Email\Design::compose('S', 'P', [['products']]), 'revision' => 0], 422);
    $reset = call($owner, 'PUT', '/templates/reset_password', ['design' => letter('Reset'), 'revision' => 0]);
    check(in_array('action', array_column($reset['design']['blocks'], 'type'), true), 'the button cannot be lost');
    call($owner, 'GET', '/templates/nothing', null, 404);
    check(Db::value("SELECT COUNT(*) FROM audit_logs WHERE action LIKE 'email_template.%'") >= 5, 'written into the log');
});

test('look and limits: checked, shared by all mails, visible in a preview before saving', static function () use ($owner, $campaignUse): void {
    studio();
    $look = call($owner, 'GET', '/brand');
    $html = call($owner, 'POST', '/preview', ['design' => letter(), 'use' => $campaignUse, 'look' => ['band_from' => '#123456'] + $look])['html'];
    check(str_contains($html, '#123456'), 'the preview has the new colour');
    check(!str_contains(call($owner, 'POST', '/preview', ['design' => letter(), 'use' => $campaignUse])['html'], '#123456'), 'nothing was saved');
    same('#123456', call($owner, 'PUT', '/brand', ['look' => ['band_from' => '#123456'] + $look])['band_from']);
    check(str_contains(MailTemplates::vendorApplied()['html'], '#123456'), 'service mails too');
    call($owner, 'PUT', '/brand', ['look' => ['band_from' => 'red"><script>'] + $look], 422);
    call($owner, 'PUT', '/brand', ['look' => ['logo' => 'https://evil.example/x.svg'] + $look], 422);
    call($owner, 'PUT', '/rules', ['rules' => ['quiet' => true, 'quiet_from' => '25:00']], 422);
    same(['22:00', 3], array_values(array_intersect_key(call($owner, 'PUT', '/rules', ['rules' => ['quiet' => true, 'quiet_from' => '22:00', 'quiet_to' => '08:00', 'weekly_cap' => 3, 'credit_days' => 7]]), ['quiet_from' => 1, 'weekly_cap' => 1])));
});

test('preview and test mail', static function () use ($owner, $campaignUse, $book): void {
    studio();
    $user = customer(['name' => 'Lata Rao']);
    $flowUse = ['type' => 'flow', 'key' => 'order_placed', 'is_service' => true];
    $body = ['design' => letter('{{first_name}}: {{order_number}}'), 'use' => $flowUse];
    $example = call($owner, 'POST', '/preview', $body);
    check($example['uses_example'] && str_starts_with($example['subject'], 'Asha: '), $example['subject']);
    $order = bought($user, $book, ['contact_name' => 'Lata Rao']);
    $real = call($owner, 'POST', '/preview', $body + ['email' => $user['email']]);
    same([false, "Lata: {$order['order_number']}"], [$real['uses_example'], $real['subject']]);
    foreach (['order_placed', 'order_shipped'] as $key) {
        $shop = ['use' => ['type' => 'template', 'key' => $key]] + $body;
        $own = call($owner, 'POST', '/preview', $shop + ['email' => $user['email']]);
        same([false, "Lata: {$order['order_number']}"], [$own['uses_example'], $own['subject']], $key);
        $stranger = call($owner, 'POST', '/preview', $shop + ['email' => customer(['name' => 'Omar Khan'])['email']]);
        check($stranger['uses_example'] && str_starts_with($stranger['subject'], 'Omar: GIMT'), 'a customer without an order');
    }
    call($owner, 'POST', '/preview', ['design' => letter('{{order_number}}'), 'use' => $campaignUse], 422);
    call($owner, 'POST', '/preview', ['design' => letter(), 'use' => ['type' => 'x']], 422);
    $reply = call($owner, 'POST', '/test', ['design' => letter(), 'use' => $campaignUse, 'to' => 'owner@mail.test']);
    check(str_contains($reply['message'], 'log'), $reply['message']);
    same(0, Db::value('SELECT COUNT(*) FROM email_sends'));
});

test('the preview marks blocks and columns for the editor, and only for it', static function () use ($owner, $campaignUse): void {
    studio();
    $design = Gimt\Email\Design::compose('Hello', 'Preview', [
        ['columns', ['layout' => '1-1'], ['columns' => [[['heading', ['text' => 'Left']]], []]]],
        ['text', ['html' => '<p>For people without a name</p>'], ['show_if' => ['variable' => 'first_name', 'is' => 'empty']]],
        ['footer'],
    ]);
    [$columns, $hidden, $footer] = $design['blocks'];
    $body = ['design' => $design, 'use' => $campaignUse];
    $plain = call($owner, 'POST', '/preview', $body);
    $marked = call($owner, 'POST', '/preview', $body + ['marks' => true]);
    check(!str_contains($plain['html'], 'data-block') && !str_contains($plain['html'], 'data-column'), 'mails have no marks');
    foreach (["<tr data-block=\"{$columns['id']}\"", "<div data-block=\"{$columns['columns'][0][0]['id']}\"", "data-column=\"{$columns['id']}.0\"", "data-column=\"{$columns['id']}.1\"", "<tr data-block=\"{$hidden['id']}\" data-empty", "<tr data-block=\"{$footer['id']}\""] as $mark) {
        same(1, substr_count($marked['html'], $mark), $mark);
    }
    same([$plain['bytes'], $plain['text']], [$marked['bytes'], $marked['text']]);
});

test('the log shows every mail, but no link that signs somebody in', static function () use ($owner): void {
    studio();
    Mailer::queue('lost@mail.test', null, MailTemplates::resetPassword('Asha', 'http://shop.test/reset-password?token=secret-token-123'));
    flow('newsletter', [mailStep('Hello fan')], ['name' => 'Fans']);
    (new Browser('203.0.113.78'))->send('POST', '/newsletter', ['email' => 'fan@mail.test']);
    Engine::run();
    $log = call($owner, 'GET', '/log');
    same([['flow', 'Fans', 'Hello fan'], ['shop', null, 'Reset your password']], array_map(static fn (array $mail): array => [$mail['kind'], $mail['source']['name'] ?? null, $mail['subject']], $log));
    same(1, count(call($owner, 'GET', '/log?kind=shop')));
    same(1, count(call($owner, 'GET', '/log?kind=flow&q=fan')));
    same(0, count(call($owner, 'GET', '/log?status=failed')));
    $mail = call($owner, 'GET', "/log/{$log[1]['id']}");
    check(str_contains($mail['html'], 'token=removed') && !str_contains($mail['html'] . $mail['text'], 'secret-token-123'), 'the password link is secret');
    $flowMail = call($owner, 'GET', "/log/{$log[0]['id']}");
    check(str_contains((string) Db::value('SELECT html FROM email_outbox WHERE id = ?', [$log[0]['id']]), '/email/o/'), 'the mail counts its readers');
    check(!str_contains($flowMail['html'], '/email/o/'), 'the log does not count as a reader');
    call($owner, 'GET', '/log/999999', null, 404);
    same(403, signIn('support')->send('GET', '/admin/email/log')['status']);
});

test('flows: presets wait switched off, then the whole life of one', static function () use ($owner): void {
    studio();
    $flows = call($owner, 'GET', '/flows');
    same([count(Presets::flows()), ['paused']], [count($flows), array_values(array_unique(array_column($flows, 'status')))]);
    call($owner, 'DELETE', "/flows/{$flows[0]['id']}");
    same(count($flows) - 1, count(call($owner, 'GET', '/flows')), 'a deleted one does not come back');

    $flow = call($owner, 'POST', '/flows', ['name' => 'Mine', 'trigger' => 'newsletter'], 201);
    check($flow['problems'] !== [], 'an empty flow cannot start');
    call($owner, 'POST', "/flows/{$flow['id']}/activate", [], 422);
    $doc = ['steps' => [mailStep('Hi'), step('wait'), step('condition', ['rules' => rules('orders', 'at_least', 1)], [mailStep('Yes')], [step('coupon')])]] + $flow['doc'];
    $flow = call($owner, 'PUT', "/flows/{$flow['id']}", ['name' => 'Mine', 'doc' => $doc, 'revision' => $flow['revision']]);
    call($owner, 'PUT', "/flows/{$flow['id']}", ['name' => 'Mine', 'doc' => $doc, 'revision' => $flow['revision'] - 1], 409);
    same([], $flow['problems']);
    $trial = call($owner, 'POST', '/trial', ['doc' => $doc, 'choices' => [$doc['steps'][2]['id'] => 'no']]);
    same(['email', 'wait', 'condition', 'coupon'], array_column($trial['steps'], 'type'));
    same('active', call($owner, 'POST', "/flows/{$flow['id']}/activate", [])['status']);
    call($owner, 'DELETE', "/flows/{$flow['id']}", null, 409);

    (new Browser('203.0.113.77'))->send('POST', '/newsletter', ['email' => 'fan@mail.test']);
    Engine::run();
    $people = $owner->send('GET', "/admin/email/flows/{$flow['id']}/people?status=active");
    same([1, 'fan@mail.test', true], [$people['meta']['total'], $people['data'][0]['email'], $people['data'][0]['is_waiting']]);
    $journey = call($owner, 'GET', "/flows/{$flow['id']}/people/{$people['data'][0]['id']}");
    same([['email', 'sent', 'Hi']], array_map(static fn (array $entry): array => ['email', $entry['outcome'], $entry['mail']['subject']], $journey['log']));
    // People inside do not fit another trigger.
    call($owner, 'PUT', "/flows/{$flow['id']}", ['name' => 'Mine', 'doc' => ['trigger' => ['type' => 'account_created', 'settings' => []]] + $doc, 'revision' => $flow['revision']], 422);
    same('stopped', call($owner, 'POST', "/flows/{$flow['id']}/people/{$journey['id']}/stop", [])['status']);
    $stats = call($owner, 'GET', "/flows/{$flow['id']}/stats?days=30");
    same([1, 1, 30], [$stats['people']['stopped'], $stats['mails']['queued'], count($stats['timeline'])]);
    $copy = call($owner, 'POST', "/flows/{$flow['id']}/duplicate", [], 201);
    same(['Copy of Mine', 'paused'], [$copy['name'], $copy['status']]);
    call($owner, 'POST', "/flows/{$flow['id']}/pause", []);
    call($owner, 'DELETE', "/flows/{$flow['id']}");
    same(0, Db::value('SELECT COUNT(*) FROM email_flow_runs'));
});

test('campaigns and audiences', static function () use ($owner): void {
    studio();
    Db::exec('UPDATE users SET marketing_opt_in = 0');
    customer(['name' => 'Isha Jain']);
    $count = call($owner, 'POST', '/audience', ['rules' => Rules::EVERYBODY]);
    same([1, 1], [$count['count'], count($count['sample'])]);
    call($owner, 'POST', '/audience', ['rules' => rules('nonsense')], 422);
    call($owner, 'POST', '/audience', ['rules' => rules('clicked_last')], 422);
    $segment = call($owner, 'POST', '/segments', ['name' => 'All', 'rules' => Rules::EVERYBODY], 201);
    same(1, $segment['count']);

    check(count(call($owner, 'GET', '/campaign-starters')) >= 8, 'starters');
    $campaign = call($owner, 'POST', '/campaigns', ['name' => 'Letter', 'starter' => 'letter'], 201);
    $body = ['name' => 'Letter', 'design' => letter('For {{first_name|you}}'), 'segment_id' => $segment['id'], 'rules' => Rules::EVERYBODY, 'per_minute' => 60, 'revision' => $campaign['revision']];
    $campaign = call($owner, 'PUT', "/campaigns/{$campaign['id']}", $body);
    call($owner, 'PUT', "/campaigns/{$campaign['id']}", $body, 409);
    call($owner, 'DELETE', "/segments/{$segment['id']}", null, 409);
    same([1, 'draft'], [$campaign['audience'], $campaign['status']]);
    call($owner, 'POST', "/campaigns/{$campaign['id']}/schedule", ['at' => '2020-01-01T10:00'], 422);
    same('scheduled', call($owner, 'POST', "/campaigns/{$campaign['id']}/schedule", ['at' => date('Y-m-d\TH:i', time() + 7200)])['status']);
    call($owner, 'PUT', "/campaigns/{$campaign['id']}", ['revision' => $campaign['revision']] + $body, 409);
    call($owner, 'DELETE', "/campaigns/{$campaign['id']}", null, 409);
    call($owner, 'POST', "/campaigns/{$campaign['id']}/cancel", []);
    call($owner, 'POST', "/campaigns/{$campaign['id']}/schedule", []);
    Engine::run();
    same(['For Isha'], subjects());
    $row = $owner->send('GET', '/admin/email/campaigns?status=sent')['data'][0];
    same([$campaign['id'], 1, 1], [$row['id'], $row['recipients'], $row['mails']['queued']]);
    same('draft', call($owner, 'POST', "/campaigns/{$campaign['id']}/duplicate", [], 201)['status']);
    same(1, call($owner, 'GET', '/overview')['mails']['queued']);
    call($owner, 'DELETE', "/campaigns/{$campaign['id']}");
    call($owner, 'GET', "/campaigns/{$campaign['id']}", null, 404);
});
