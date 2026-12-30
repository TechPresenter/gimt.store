<?php
declare(strict_types=1);

require_once __DIR__ . '/email_fixtures.php';

use Gimt\Core\Db;
use Gimt\Email\Audience;
use Gimt\Email\Brand;
use Gimt\Email\Campaigns;
use Gimt\Email\Engine;
use Gimt\Email\People;
use Gimt\Email\Rules;
use Gimt\Email\Tracking;
use Gimt\Support\Hooks;
use Gimt\Support\Mailer;

shop();
$book = makeProduct(['price' => '800.00', 'mrp' => '1000.00', 'stock_qty' => 100]);

function campaign(array $values = []): int
{
    return Db::insert('email_campaigns', $values + ['name' => 'Autumn news', 'design' => letter('News for {{first_name|you}}'), 'rules' => Rules::EVERYBODY, 'per_minute' => 60]);
}

function state(int $id): string
{
    return Db::value('SELECT status FROM email_campaigns WHERE id = ?', [$id]);
}

test('an audience contains only people with consent, each once', static function () use ($book): void {
    studio();
    Db::exec('UPDATE users SET marketing_opt_in = 0');
    [$buyer, $new, $both, $no, $blocked] = [customer(), customer(), customer(), customer(['marketing_opt_in' => 0]), customer(['status' => 'blocked'])];
    foreach ([$both['email'], 'reader@mail.test'] as $email) {
        Db::insert('newsletter_subscribers', ['email' => $email, 'status' => 'subscribed', 'source' => 'footer', 'unsubscribe_token' => bin2hex(random_bytes(16))]);
    }
    Db::insert('newsletter_subscribers', ['email' => 'gone@mail.test', 'status' => 'unsubscribed', 'source' => 'footer', 'unsubscribe_token' => bin2hex(random_bytes(16))]);
    makeOrder($buyer['id'], [[$book, '800.00', 2, '0', null, null, '0']]);
    makeOrder($no['id'], [[$book, '800.00', 2, '0', null, null, '0']]);
    $who = static function (array $rules): array {
        $emails = array_column(Audience::sample($rules, 50), 'email');
        sort($emails);
        same(count($emails), Audience::count($rules));
        return array_map(static fn (string $email): string => strstr($email, '@', true), $emails);
    };
    $name = static fn (array $user): string => strstr($user['email'], '@', true);
    $sorted = static function (string ...$names): array {
        sort($names);
        return $names;
    };
    same($sorted($name($buyer), $name($new), $name($both), 'reader'), $who(Rules::EVERYBODY));
    same([$name($buyer)], $who(rules('orders', 'at_least', 1)));
    same($sorted($name($new), $name($both), 'reader'), $who(rules('orders', 'at_most', 0)));
    same([$name($buyer)], $who(rules('spent', 'at_least', 1600)));
    same([], $who(rules('spent', 'at_least', 1601)));
    same($sorted($name($both), 'reader'), $who(rules('newsletter')));
    same($sorted($name($buyer), 'reader'), $who(['match' => 'any', 'rules' => [...rules('orders', 'at_least', 1)['rules'], ...rules('has_account', 'no')['rules']]]));
    check(!in_array($name($blocked), $who(Rules::EVERYBODY), true) && !in_array('gone', $who(Rules::EVERYBODY), true), 'nobody without consent');
});

test('a campaign is sent in portions, to everybody once, and finishes', static function (): void {
    studio();
    Db::exec('UPDATE users SET marketing_opt_in = 0');
    foreach (range(1, 7) as $_) {
        customer();
    }
    $id = campaign(['per_minute' => 3]);
    throws('conflict', static fn () => Campaigns::pause($id));
    Campaigns::schedule($id, date('Y-m-d H:i:s', time() + 3600));
    Engine::run();
    same(['scheduled', []], [state($id), subjects()]);
    Db::exec('UPDATE email_campaigns SET scheduled_at = NOW()');
    Engine::run();
    Engine::run();
    same(['sending', 3], [state($id), count(subjects())]);
    // Somebody new belongs to the next campaign; somebody who leaves is skipped at once.
    customer();
    $leaves = Db::value("SELECT email FROM email_campaign_recipients WHERE status = 'pending' LIMIT 1");
    People::unsubscribe($leaves);
    $minute = static function (): void {
        Db::exec('UPDATE email_campaign_recipients SET handled_at = handled_at - INTERVAL 1 MINUTE');
        Engine::run();
    };
    Campaigns::pause($id);
    $minute();
    same(3, count(subjects()));
    Campaigns::resume($id);
    $minute();
    $minute();
    same(['sent', 6, 6], [state($id), count(subjects()), Db::value('SELECT COUNT(DISTINCT to_email) FROM email_outbox')]);
    same([['skipped', $leaves]], array_map(array_values(...), Db::all("SELECT status, email FROM email_campaign_recipients WHERE status <> 'sent'")));
    same('News for Asha', subjects()[0]);
    throws('conflict', static fn () => Campaigns::cancel($id));
    throws('conflict', static fn () => Campaigns::schedule($id, null));
});

test('three cron runs at once send every mail once', static function (): void {
    studio();
    Db::exec('UPDATE users SET marketing_opt_in = 0');
    foreach (range(1, 40) as $_) {
        customer();
    }
    $id = campaign(['per_minute' => 600]);
    Campaigns::schedule($id, null);
    foreach (atOnce(array_fill(0, 3, [Engine::class . '::run'])) as $result) {
        check(!isset($result['error']), json_encode($result));
    }
    Engine::run();
    same(['sent', 40, 40], [state($id), count(subjects()), Db::value('SELECT COUNT(DISTINCT to_email) FROM email_outbox')]);
});

test('quiet hours, the weekly cap and a full queue hold a campaign back', static function (): void {
    $now = time();
    studio(['quiet' => true, 'quiet_from' => date('H:i', $now - 3600), 'quiet_to' => date('H:i', $now + 3600), 'weekly_cap' => 1]);
    Db::exec('UPDATE users SET marketing_opt_in = 0');
    $user = customer();
    [$first, $second] = [campaign(), campaign(['name' => 'Second'])];
    Campaigns::schedule($first, null);
    Campaigns::schedule($second, null);
    Engine::run();
    same(['sending', []], [state($first), subjects()]);
    Brand::save('rules', ['quiet' => false, 'weekly_cap' => 1], null);
    Engine::run();
    same(['sent', 'sent', 1], [state($first), state($second), count(subjects())]);
    check(Db::value("SELECT reason FROM email_campaign_recipients WHERE status = 'skipped' AND email = ?", [$user['email']]) !== null, 'the reason is kept');
    // 500 marketing mails wait for the mail server: no more are made, service mails still pass them.
    Db::exec("INSERT INTO email_outbox (to_email, subject, html, is_marketing) SELECT CONCAT('q', seq, '@mail.test'), 'Waiting', '', 1 FROM seq_1_to_500");
    customer();
    $third = campaign();
    Campaigns::schedule($third, null);
    Engine::run();
    same(['sending', 501], [state($third), Db::value('SELECT COUNT(*) FROM email_outbox WHERE is_marketing = 1')]);
    Mailer::queue('order@mail.test', null, ['subject' => 'Order', 'html' => '<p>Order</p>']);
    same('Order', Db::value("SELECT subject FROM email_outbox WHERE status = 'queued' ORDER BY is_marketing, id LIMIT 1"));
});

test('cancelling: a planned campaign becomes a draft, a running one stops', static function (): void {
    studio();
    customer();
    $id = campaign();
    Campaigns::schedule($id, date('Y-m-d H:i:s', time() + 3600));
    Campaigns::cancel($id);
    same('draft', state($id));
    throws('validation_failed', static fn () => Campaigns::schedule($id, date('Y-m-d H:i:s', time() - 60)));
    Db::update('email_campaigns', ['rules' => rules('orders', 'at_least', 500)], ['id' => $id]);
    throws('validation_failed', static fn () => Campaigns::schedule($id, null));
    Db::update('email_campaigns', ['rules' => Rules::EVERYBODY, 'per_minute' => 1], ['id' => $id]);
    customer();
    Campaigns::schedule($id, null);
    Engine::run();
    Campaigns::cancel($id);
    Db::exec('UPDATE email_campaign_recipients SET handled_at = handled_at - INTERVAL 5 MINUTE');
    Engine::run();
    same(['cancelled', 1], [state($id), count(subjects())]);
});

test('statistics credit an order to the mail that was clicked last', static function () use ($book): void {
    studio();
    Db::exec('UPDATE users SET marketing_opt_in = 0');
    [$buyer, $reader, $silent] = [customer(), customer(), customer()];
    $id = campaign();
    Campaigns::schedule($id, null);
    Engine::run();
    Mailer::sendQueued();
    $send = static fn (array $user): int => Db::value('SELECT id FROM email_sends WHERE email = ? AND source_id = ?', [$user['email'], $id]);
    $click = static fn (array $user) => Tracking::target(basename(Tracking::link($send($user), 'http://localhost:3100/offers?utm_campaign=x')), true);
    $click($buyer);
    $click($reader);
    Tracking::opened(basename(Tracking::pixel($send($silent)), '.gif'));
    $order = bought($buyer, $book, ['created_at' => date('Y-m-d H:i:s')]);
    bought($silent, $book);
    // A click long ago earns nothing.
    Db::exec('UPDATE email_sends SET clicked_at = NOW() - INTERVAL 6 DAY WHERE email = ?', [$reader['email']]);
    bought($reader, $book);
    $owner = signIn('manager');
    $stats = $owner->send('GET', "/admin/email/campaigns/$id/stats")['data'];
    same(['queued' => 3, 'delivered' => 3, 'failed' => 0, 'opened' => 3, 'clicked' => 2, 'unsubscribed' => 0, 'orders' => 1, 'revenue' => 800], array_replace(array_fill_keys(['queued', 'delivered', 'failed', 'opened', 'clicked', 'unsubscribed', 'orders', 'revenue'], null), $stats['mails']));
    same([['url' => '/offers', 'clicks' => 2]], array_map(static fn (array $link): array => ['url' => $link['url'], 'clicks' => $link['clicks']], $stats['links']));
    // A cancelled order earns nothing either.
    Db::update('orders', ['status' => 'cancelled'], ['id' => $order['id']]);
    same(0, $owner->send('GET', "/admin/email/campaigns/$id/stats")['data']['mails']['orders']);
    same([1, 1, 2], array_map(static fn (string $filter): int => $owner->send('GET', "/admin/email/campaigns/$id/recipients?$filter")['meta']['total'], ['q=' . $buyer['email'], 'result=opened&q=' . $silent['email'], 'result=clicked']));
});

test('a design that breaks pauses the campaign instead of losing the audience', static function (): void {
    studio();
    Db::exec('UPDATE users SET marketing_opt_in = 0');
    foreach (range(1, 8) as $_) {
        customer();
    }
    $id = campaign();
    Campaigns::schedule($id, null);
    Db::exec("UPDATE email_campaigns SET design = '{\"subject\":1}' WHERE id = ?", [$id]);
    Engine::run();
    same(['paused', 8, 1], [state($id), Db::value("SELECT COUNT(*) FROM email_campaign_recipients WHERE status = 'pending'"), Db::value('SELECT COUNT(*) FROM notifications')]);
});

test('every condition is right for people who meet it and for those who do not, in both directions', static function () use ($book): void {
    studio();
    $category = Db::value('SELECT category_id FROM products WHERE id = ?', [$book]);
    $term = Db::insert('terms', ['type' => 'exam', 'name' => 'NEET', 'slug' => 'neet']);
    Db::insert('product_terms', ['product_id' => $book, 'term_id' => $term]);
    [$notes] = makeEbook();
    $coupon = makeCoupon('USED', ['used_count' => 1]);
    [$fan, $blank] = [customer(['whatsapp_marketing_opt_in' => 1]), customer(['marketing_opt_in' => 0])];
    $order = Db::one('SELECT * FROM orders WHERE id = ?', [makeOrder($fan['id'], [[$book, '800.00', 1, '0', null, null, '0'], [$notes, '199.00', 1, '0', null, null, '0']], ['payment_status' => 'paid'])]);
    $unpaid = makeOrder($blank['id'], [[makeProduct(['category_id' => makeCategory('toys')]), '10.00', 1, '0', null, null, '0']], ['status' => 'cancelled', 'ship_state' => 'Kerala']);
    Db::insert('newsletter_subscribers', ['email' => $fan['email'], 'status' => 'subscribed', 'source' => 'popup:diwali', 'unsubscribe_token' => bin2hex(random_bytes(16))]);
    Db::insert('email_tags', ['email' => $fan['email'], 'tag' => 'VIP']);
    Db::insert('email_people', ['email' => $fan['email'], 'last_open_at' => date('Y-m-d H:i:s'), 'last_click_at' => date('Y-m-d H:i:s')]);
    Db::insert('wishlists', ['user_id' => $fan['id'], 'product_id' => $book]);
    Db::insert('cart_items', ['cart_id' => Db::insert('carts', ['user_id' => $fan['id']]), 'product_id' => $book, 'qty' => 1]);
    Db::insert('reviews', ['product_id' => $book, 'user_id' => $fan['id'], 'author_name' => 'A', 'rating' => 5]);
    $quote = static fn (string $status): int => Db::insert('bulk_quotes', ['quote_number' => "Q$status", 'institution_name' => 'S', 'institution_type' => 'School', 'contact_name' => 'C', 'email' => 's@mail.test', 'phone' => '9876543210', 'city' => 'Agra', 'state' => 'Delhi', 'requirement' => 'B', 'status' => $status]);
    // One way through a flow for each of them, with a mail that was opened and clicked by the first.
    $flow = flow('order_placed', [mailStep()]);
    $way = static function (array $user, int $orderId, int $quoteId, ?int $couponId, ?string $seen, string $began) use ($flow): array {
        $run = Db::insert('email_flow_runs', ['flow_id' => $flow, 'version' => 1, 'email' => $user['email'], 'user_id' => $user['id'], 'subject' => 'x', 'status' => 'done', 'context' => []]);
        Db::insert('email_sends', ['kind' => 'flow', 'source_id' => $flow, 'step_id' => 'a', 'run_id' => $run, 'email' => $user['email'], 'is_marketing' => 1, 'subject' => 'S', 'opened_at' => $seen, 'clicked_at' => $seen]);
        return ['id' => $run, 'created_at' => $began, 'context' => ['order_id' => $orderId, 'quote_id' => $quoteId, 'coupon_id' => $couponId], 'known_order' => null];
    };
    $ways = [$way($fan, $order['id'], $quote('accepted'), $coupon, date('Y-m-d H:i:s'), date('Y-m-d H:i:s', time() - 60)), $way($blank, $unpaid, $quote('quoted'), null, null, date('Y-m-d H:i:s', time() - 60))];
    $values = ['joined' => 30, 'state' => ['Haryana'], 'tag' => ['VIP'], 'source' => ['popup'], 'orders' => 1, 'spent' => 900, 'last_order' => 30, 'bought_category' => [$category], 'bought_term' => [$term], 'bought_product' => [$book],
        'opened' => 7, 'clicked' => 7, 'order_value' => 900, 'order_category' => [$category]];
    $opposite = ['yes' => 'no', 'within' => 'before', 'any_of' => 'none_of'];
    foreach (Gimt\Email\Schema::get('conditions') as ['key' => $key, 'operators' => $operators]) {
        $value = $values[$key] ?? null;
        $ask = static fn (string $op): array => array_map(static fn (array $user, array $way): bool => Audience::includes(rules($key, $op, $value), $user['email'], $user['id'], $way), [$fan, $blank], $ways);
        $op = $operators[0]['value'];
        // Both have an account and signed up today.
        $expected = in_array($key, ['has_account', 'joined'], true) ? [true, true] : [true, false];
        same($expected, $ask($op), "$key $op");
        if (isset($opposite[$op])) {
            same(array_map(static fn (bool $is): bool => !$is, $expected), $ask($opposite[$op]), "$key {$opposite[$op]}");
        }
    }
    same([false, true], [Audience::includes(rules('bought_category', 'any_of', [999999]), $fan['email'], $fan['id']), Audience::includes(rules('bought_category', 'none_of', [999999]), $fan['email'], $fan['id'])], 'a deleted category');
    same([true, false], [Audience::includes(rules('orders', 'at_most', 1), $fan['email'], $fan['id']), Audience::includes(rules('orders', 'is', 2), $fan['email'], $fan['id'])]);
});
