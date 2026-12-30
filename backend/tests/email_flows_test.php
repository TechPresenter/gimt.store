<?php
declare(strict_types=1);

require_once __DIR__ . '/email_fixtures.php';

use Gimt\Core\Db;
use Gimt\Email\Brand;
use Gimt\Email\Design;
use Gimt\Email\Engine;
use Gimt\Email\Flows\Clock;
use Gimt\Email\Flows\FlowDoc;
use Gimt\Email\Flows\Flows;
use Gimt\Email\Flows\Runner;
use Gimt\Email\Flows\Trial;
use Gimt\Email\People;
use Gimt\Messaging\WhatsApp;
use Gimt\Store\Checkout\OrderService;
use Gimt\Support\Hooks;
use Gimt\Support\Integrations;
use Gimt\Support\Mailer;
use Gimt\Support\Settings;

$gateway = shop();
$book = makeProduct(['price' => '800.00', 'mrp' => '1000.00', 'stock_qty' => 100]);

// ── Every way in ────────────────────────────────────────────

test('account, newsletter and popup sign-ups enter their own flow, once', static function (): void {
    studio();
    $flows = ['account' => flow('account_created', [mailStep()]), 'letter' => flow('newsletter', [mailStep()]), 'popup' => flow('popup', [mailStep()]), 'other' => flow('popup', [mailStep()], ['settings' => ['popup' => 'summer']])];
    $browser = new Browser('203.0.113.40');
    same(201, $browser->send('POST', '/auth/register', ['name' => 'Ravi Kumar', 'email' => 'ravi@mail.test', 'phone' => '9811122233', 'password' => 'a-long-password-1', 'marketing_opt_in' => true])['status']);
    foreach ([['footer', 'a@mail.test'], ['popup:diwali', 'b@mail.test'], ['popup:summer', 'c@mail.test'], ['popup', 'd@mail.test']] as [$source, $email]) {
        $browser->send('POST', '/newsletter', ['email' => $email, 'source' => $source]);
        $browser->send('POST', '/newsletter', ['email' => $email, 'source' => $source]);
    }
    same([['ravi@mail.test'], ['a@mail.test'], ['b@mail.test', 'c@mail.test', 'd@mail.test'], ['c@mail.test']], array_map(static fn (int $id): array => array_column(runs($id), 'email'), array_values($flows)));
    // Registering with marketing consent may also put the address on the newsletter list, but it is no newsletter sign-up.
    Engine::run();
    same(1, count(array_filter(Db::column("SELECT to_email FROM email_outbox WHERE is_marketing = 1"), static fn (string $to): bool => $to === 'ravi@mail.test')));
});

test('orders: placed, first only, waiting for payment, shipped, delivered, e-book', static function () use ($gateway, $book): void {
    studio();
    $steps = [mailStep('Order {{order_number}}', 'service')];
    $placed = flow('order_placed', $steps);
    $first = flow('order_placed', $steps, ['settings' => ['first_only' => true]]);
    $pending = flow('payment_pending', [step('wait', ['amount' => 10, 'unit' => 'minutes']), mailStep('Please pay {{order_number}}', 'service')]);
    $shipped = flow('order_shipped', [mailStep('Track {{tracking_number}}', 'service')]);
    $delivered = flow('order_delivered', $steps);
    $ebook = flow('ebook_bought', $steps);

    $shopper = new Shopper();
    $one = $shopper->order([$book => 1], 'cod');
    $two = $shopper->order([$book => 1], 'cod');
    same([2, 1], [count(runs($placed)), count(runs($first))]);
    foreach (['processing', 'packed'] as $status) {
        OrderService::transition($one['id'], $status, null, null);
    }
    OrderService::ship($one['id'], ['courier' => 'Delhivery', 'tracking_number' => 'DL77'], null);
    OrderService::transition($one['id'], 'out_for_delivery', null, null);
    OrderService::transition($one['id'], 'delivered', null, null);
    // Staff may correct an order without telling the customer; then no flow tells it either.
    foreach (['processing', 'packed'] as $status) {
        OrderService::transition($two['id'], $status, null, null);
    }
    OrderService::ship($two['id'], ['courier' => 'Delhivery', 'tracking_number' => 'DL78'], null);
    OrderService::transition($two['id'], 'out_for_delivery', null, null, false);
    OrderService::transition($two['id'], 'delivered', null, null, false);
    same([2, 1], [count(runs($shipped)), count(runs($delivered))]);

    [$notes] = makeEbook();
    $late = new Shopper();
    $waiting = $late->order([$notes => 1]);
    same([$waiting['id']], array_map(static fn (array $run): int => json_decode($run['context'], true)['order_id'], runs($pending)));
    $paid = (new Shopper())->paidOrder($gateway, [$notes => 1]);
    same(["order:{$paid['id']}"], array_column(runs($ebook), 'subject'));
    later();
    later();
    check(in_array('Track DL77', subjects(), true), 'the tracking number is in the mail');
    check(in_array("Please pay {$waiting['order_number']}", subjects(), true) && !in_array("Please pay {$paid['order_number']}", subjects(), true), 'only the unpaid order is reminded');
    same('The order has been paid.', runs($pending)[1]['end_reason']);
});

test('quotations: received and sent, without repeating what a stranger typed', static function (): void {
    studio();
    $received = flow('quote_received', [mailStep('We have {{quote_number}}', 'service')]);
    $sent = flow('quote_sent', [mailStep('{{quote_amount}} for {{institution_name}}', 'service')]);
    $quote = ['quote_number' => 'BQ9001', 'institution_name' => 'Buy at evil.example', 'institution_type' => 'School', 'contact_name' => 'Click http://evil.example', 'email' => 'school@mail.test', 'phone' => '9876543210', 'city' => 'Agra', 'state' => 'Uttar Pradesh', 'requirement' => 'Books'];
    $quote['id'] = Db::insert('bulk_quotes', $quote);
    $row = static fn (): array => Db::one('SELECT * FROM bulk_quotes WHERE id = ?', [$quote['id']]);
    Hooks::fire('quote.received', $row());
    later();
    $mail = Db::one('SELECT * FROM email_outbox ORDER BY id DESC LIMIT 1');
    same(['We have BQ9001', null], [$mail['subject'], $mail['to_name']]);
    check(!str_contains($mail['html'] . $mail['text'], 'evil.example'), 'typed text stays out');
    Db::update('bulk_quotes', ['status' => 'quoted', 'quoted_amount' => '48500.00'], ['id' => $quote['id']]);
    Hooks::fire('quote.sent', $row());
    later();
    same([1, 1, '₹48,500 for Buy at evil.example'], [count(runs($received)), count(runs($sent)), subjects()[1]]);
    Db::update('bulk_quotes', ['status' => 'accepted'], ['id' => $quote['id']]);
});

test('abandoned carts are found after their time, once per cart and not after an order', static function () use ($book): void {
    studio();
    $flow = flow('cart_abandoned', [mailStep('{{cart_count}} items, {{cart_total}}'), step('wait'), mailStep('Again')], ['settings' => ['after_minutes' => 60, 'min_value' => 1000]]);
    [$small, $big, $fresh, $buyer] = [new Shopper(), new Shopper(), new Shopper(), new Shopper()];
    Db::exec('UPDATE users SET marketing_opt_in = 1, email_verified_at = NOW()');
    $small->fill([$book => 1]);
    $big->fill([$book => 2]);
    $fresh->fill([$book => 2]);
    $buyer->fill([$book => 2]);
    $age = static function (Shopper $who, int $minutes): void {
        Db::exec('UPDATE carts c JOIN cart_items ci ON ci.cart_id = c.id SET c.updated_at = NOW() - INTERVAL ? MINUTE, ci.created_at = NOW() - INTERVAL ? MINUTE WHERE c.user_id = ?', [$minutes, $minutes, $who->id]);
    };
    foreach ([[$small, 70], [$big, 70], [$fresh, 30], [$buyer, 70]] as [$who, $minutes]) {
        $age($who, $minutes);
    }
    makeOrder($buyer->id, [[$book, '800.00', 1, '0', null, null, '0']]);
    Engine::run();
    Engine::run();
    same([$big->email], array_column(runs($flow), 'email'));
    same(['2 items, ₹1,600'], subjects());
    // The cart is emptied before the second mail.
    Db::exec('DELETE ci FROM cart_items ci JOIN carts c ON c.id = ci.cart_id WHERE c.user_id = ?', [$big->id]);
    later();
    later();
    same([['stopped', 'The cart is empty.'], 1], [array_values(array_intersect_key(runs($flow)[0], ['status' => 1, 'end_reason' => 1])), count(subjects())]);
    // A cart left behind days before the flow was switched on stays quiet.
    $age($fresh, 60 * 24 * 3);
    Engine::run();
    same(1, count(runs($flow)));
});

test('customers without an order for a while, and coupons about to end', static function () use ($book): void {
    studio();
    $flow = flow('inactive', [step('coupon', ['days' => 5, 'prefix' => 'back!']), step('wait')], ['settings' => ['days' => 30]]);
    $reminder = flow('coupon_expiring', [mailStep('{{coupon_code}} ends {{coupon_ends}}')], ['settings' => ['days_before' => 2]]);
    [$gone, $regular, $old] = [customer(), customer(), customer()];
    $line = [[$book, '800.00', 1, '0', null, null, '0']];
    makeOrder($gone['id'], $line, ['placed_at' => date('Y-m-d H:i:s', strtotime('-30 days -1 hour'))]);
    makeOrder($regular['id'], $line, ['placed_at' => date('Y-m-d H:i:s', strtotime('-30 days -1 hour'))]);
    makeOrder($regular['id'], $line);
    makeOrder($old['id'], $line, ['placed_at' => date('Y-m-d H:i:s', strtotime('-200 days'))]);
    Engine::run();
    same([$gone['email']], array_column(runs($flow), 'email'));
    $coupon = Db::one('SELECT * FROM coupons');
    check(preg_match('/^BACK-[A-HJ-NP-Z2-9]{6}$/', $coupon['code']) === 1, $coupon['code']);
    same(0, count(runs($reminder)));
    Db::exec('UPDATE coupons SET ends_at = NOW() + INTERVAL 47 HOUR');
    Db::exec('UPDATE email_coupons SET created_at = NOW() - INTERVAL 5 DAY');
    Engine::run();
    same([[$gone['email']], 1], [array_column(runs($reminder), 'email'), count(preg_grep("/^{$coupon['code']} ends/", subjects()))]);
});

test('wishlists: cheaper by enough, back in stock, and not when it has changed again', static function (): void {
    studio();
    $cheaper = flow('wishlist_cheaper', [mailStep('{{product_old_price}} to {{product_price}}')], ['settings' => ['min_percent' => 10]]);
    $back = flow('back_in_stock', [step('wait'), mailStep('Back: {{product_name}}')]);
    $product = makeProduct(['name' => 'Atlas', 'price' => '900.00', 'mrp' => '1000.00', 'stock_qty' => 5]);
    $fans = [customer(), customer()];
    foreach ($fans as $fan) {
        Db::insert('wishlists', ['user_id' => $fan['id'], 'product_id' => $product]);
    }
    Hooks::fire('product.price_changed', $product, 100000, 95000);
    Engine::run();
    same(0, count(runs($cheaper)));
    Hooks::fire('product.price_changed', $product, 100000, 90000);
    Hooks::fire('product.price_changed', $product, 90000, 100000);
    Engine::run();
    same([array_column($fans, 'email'), ['₹1,000 to ₹900', '₹1,000 to ₹900']], [array_column(runs($cheaper), 'email'), subjects()]);
    Hooks::fire('product.restocked', $product);
    Engine::run();
    same(2, count(runs($back)));
    Db::update('products', ['stock_qty' => 0], ['id' => $product]);
    later();
    same(['stopped', 'The product cannot be bought at the moment.', 2], [runs($back)[0]['status'], runs($back)[0]['end_reason'], count(subjects())]);
    same(0, Db::value('SELECT COUNT(*) FROM email_signals'));
});

// ── Every step ──────────────────────────────────────────────

test('all steps in one walk, with branches that come together again', static function (): void {
    studio();
    Settings::update(['order_alert_email' => 'team@mail.test']);
    $steps = [
        step('wait', ['amount' => 2, 'unit' => 'hours']),
        step('tag', ['tag' => 'Reader']),
        step('coupon', ['type' => 'fixed', 'value' => 50, 'min_subtotal' => 300, 'days' => 3, 'prefix' => 'HI']),
        step('condition', ['rules' => rules('tag', 'any_of', ['Reader'])], [mailStep('Yes, {{first_name}}: {{coupon_code}} gives {{coupon_value}}')], [mailStep('No')]),
        step('condition', ['rules' => rules('orders', 'at_least', 1)], [mailStep('Buyer')], [step('notify', ['title' => 'Call {{customer_name}}', 'text' => 'Code {{coupon_code}}', 'email' => true])]),
        step('stop'),
        mailStep('Never'),
    ];
    $flow = flow('account_created', $steps);
    $user = customer(['name' => 'Meera Nair']);
    Hooks::fire('user.registered', $user, null);
    Engine::run();
    $run = runs($flow)[0];
    same([1, 'active'], [$run['is_waiting'], $run['status']]);
    check(abs(strtotime($run['due_at']) - time() - 7200) < 10, 'waits two hours');
    later();
    $code = Db::value('SELECT code FROM coupons');
    same(['wait:waited', 'tag:done', 'coupon:done', 'condition:yes', 'email:sent', 'condition:no', 'notify:done', 'stop:done'], trace($run['id'], Flows::latest($flow)['doc']['steps']));
    same(["Yes, Meera: $code gives ₹50 off", 'Call Meera Nair'], subjects());
    same(['Call Meera Nair', "Code $code\n{$user['email']}", "/admin/customers/{$user['id']}"], array_values(Db::one('SELECT title, body, link FROM notifications')));
    same(['team@mail.test', 0], array_values(Db::one("SELECT to_email, is_marketing FROM email_outbox WHERE subject LIKE 'Call%'")));
    same(['done', null], [runs($flow)[0]['status'], runs($flow)[0]['due_at']]);
});

test('WhatsApp goes out only with consent, a phone number and complete values', static function (): void {
    studio();
    $flow = flow('account_created', [
        step('whatsapp', ['template' => 'hello_offer', 'language' => 'en', 'values' => ['{{first_name|there}}', '{{store_name}}']]),
        step('whatsapp', ['template' => 'x', 'language' => 'en', 'values' => ['{{coupon_code}}']]),
    ]);
    $yes = customer(['whatsapp_marketing_opt_in' => 1, 'name' => 'Tara']);
    $everybody = [$yes, customer(), customer(['whatsapp_marketing_opt_in' => 1, 'phone' => null])];
    $outcomes = static fn (): array => array_map(static fn (array $run): array => trace($run['id'], Flows::latest($flow)['doc']['steps']), runs($flow));
    Hooks::fire('user.registered', $yes, null);
    Engine::run();
    same([['whatsapp:skipped', 'whatsapp:skipped']], $outcomes());
    Integrations::save('snapkio', ['phone_number_id' => 'n1'], ['api_key' => 'k1']);
    Db::exec('DELETE FROM email_flow_runs');
    foreach ($everybody as $user) {
        Hooks::fire('user.registered', $user, null);
    }
    Engine::run();
    same([['whatsapp:sent', 'whatsapp:skipped'], ['whatsapp:skipped', 'whatsapp:skipped'], ['whatsapp:skipped', 'whatsapp:skipped']], $outcomes());
    $message = Db::one('SELECT * FROM whatsapp_outbox');
    same(['marketing', '+91' . $yes['phone'], 'hello_offer', ['Tara', 'GIMT.Store']], [$message['purpose'], $message['phone'], $message['template'], json_decode($message['body'], true)]);
    same(1, Db::value("SELECT COUNT(*) FROM whatsapp_outbox WHERE status = 'queued'"));
    Integrations::remove('snapkio');
});

// ── Entry, goals, clock, consent ────────────────────────────

test('entry rules: once, again after days, conditions, and never two at a time for one subject', static function (): void {
    studio();
    $once = flow('newsletter', [mailStep()], ['entry' => ['limit' => 'once']]);
    $days = flow('newsletter', [mailStep()], ['entry' => ['limit' => 'days', 'days' => 10]]);
    $buyers = flow('newsletter', [mailStep()], ['entry' => ['rules' => rules('orders', 'at_least', 1)]]);
    $signUp = static function (string $day): void {
        Hooks::fire('newsletter.subscribed', 'x@mail.test', 'footer');
        Db::exec("UPDATE email_flow_runs SET subject = CONCAT('day $day ', id) WHERE subject LIKE 'newsletter:%'");
    };
    Db::insert('newsletter_subscribers', ['email' => 'x@mail.test', 'status' => 'subscribed', 'source' => 'footer', 'unsubscribe_token' => bin2hex(random_bytes(16))]);
    $signUp('1');
    $signUp('1');
    same([1, 1, 0], array_map(static fn (int $id): int => count(runs($id)), [$once, $days, $buyers]));
    Engine::run();
    Db::exec('UPDATE email_flow_runs SET created_at = created_at - INTERVAL 11 DAY');
    $signUp('2');
    same([1, 2], array_map(static fn (int $id): int => count(runs($id)), [$once, $days]));
});

test('a reached goal ends the journey and counts', static function () use ($book): void {
    studio();
    $flow = flow('account_created', [mailStep(), step('wait'), mailStep('Second')], ['goal' => 'ordered']);
    [$buyer, $other] = [customer(), customer()];
    Hooks::fire('user.registered', $buyer, null);
    Hooks::fire('user.registered', $other, null);
    Engine::run();
    makeOrder($buyer['id'], [[$book, '800.00', 1, '0', null, null, '0']], ['placed_at' => date('Y-m-d H:i:s', time() + 1)]);
    later();
    same(['goal', 'done'], array_column(runs($flow), 'status'));
    same([$other['email']], Db::column("SELECT to_email FROM email_outbox WHERE subject = 'Second'"));
});

test('quiet hours and working days', static function (): void {
    studio(['quiet' => true, 'quiet_from' => '21:00', 'quiet_to' => '09:00']);
    $at = static fn (string $time): ?DateTimeImmutable => Clock::quietUntil(new DateTimeImmutable($time));
    $say = static fn (string $time): ?string => $at($time)?->format('D H:i');
    same([null, 'Mon 09:00', 'Tue 09:00', null, null], [
        $say('2026-07-27 20:59'), $say('2026-07-27 03:00'), $say('2026-07-27 21:00'), $say('2026-07-27 09:00'), $say('2026-07-27 12:00'),
    ]);
    same('Asia/Kolkata', date_default_timezone_get());
});

test('marketing waits for the morning, service mail does not', static function () use ($book): void {
    $now = time();
    studio(['quiet' => true, 'quiet_from' => date('H:i', $now - 3600), 'quiet_to' => date('H:i', $now + 7200)]);
    $offer = flow('order_placed', [mailStep('Offer')]);
    $service = flow('order_placed', [mailStep('Service', 'service')]);
    bought(customer(), $book);
    Engine::run();
    same([['Service'], 'done', 'active'], [subjects(), runs($service)[0]['status'], runs($offer)[0]['status']]);
    check(abs(strtotime(runs($offer)[0]['due_at']) - $now - 7200) <= 90, 'until the end of the quiet hours: ' . runs($offer)[0]['due_at']);
    Brand::save('rules', ['quiet' => false, 'weekly_cap' => 20], null);
    later();
    same(['Service', 'Offer'], subjects());
});

test('the weekly cap holds across flows, service mail is free of it', static function () use ($book): void {
    studio(['weekly_cap' => 2]);
    $flow = flow('order_placed', [mailStep('One'), mailStep('Two'), mailStep('Three'), mailStep('Receipt', 'service')]);
    $user = customer();
    bought($user, $book);
    Engine::run();
    same([['One', 'Two', 'Receipt'], ['email:sent', 'email:sent', 'email:skipped', 'email:sent']], [subjects(), trace(runs($flow)[0]['id'], Flows::latest($flow)['doc']['steps'])]);
    // A week later there is room again.
    Db::exec('UPDATE email_sends SET created_at = created_at - INTERVAL 8 DAY');
    bought($user, $book);
    Engine::run();
    same(['One', 'Two', 'Receipt', 'One', 'Two', 'Receipt'], subjects());
});

test('consent counts at the moment of sending, twice: when the step runs and when the mail leaves', static function () use ($book): void {
    studio();
    $flow = flow('order_placed', [mailStep('First'), step('wait'), mailStep('Second'), mailStep('Your order', 'service')]);
    [$leaves, $stays, $never] = [customer(), customer(), customer(['marketing_opt_in' => 0])];
    foreach ([$leaves, $stays, $never] as $user) {
        bought($user, $book);
    }
    Engine::run();
    same([$leaves['email'], $stays['email']], Db::column('SELECT to_email FROM email_outbox ORDER BY id'));
    // Withdrawn after queueing: the mail is taken back, the order confirmation next to it is not.
    People::unsubscribe($leaves['email']);
    Mailer::queue($leaves['email'], null, ['subject' => 'Order', 'html' => '<p>Order</p>']);
    Mailer::sendQueued();
    same([['First', 'sent'], ['Order', 'sent']], array_map(array_values(...), Db::all('SELECT subject, status FROM email_outbox ORDER BY id')));
    same([$stays['email']], Db::column('SELECT email FROM email_sends WHERE sent_at IS NOT NULL'));
    later();
    $steps = Flows::latest($flow)['doc']['steps'];
    same([
        ['email:skipped', 'wait:waited', 'email:skipped', 'email:sent'],
        ['email:sent', 'wait:waited', 'email:sent', 'email:sent'],
        ['email:skipped', 'wait:waited', 'email:skipped', 'email:sent'],
    ], array_map(static fn (array $run): array => trace($run['id'], $steps), runs($flow)));
});

test('mail to an unconfirmed address greets nobody by name', static function (): void {
    studio();
    flow('account_created', [mailStep('Hello {{first_name|there}}')]);
    Hooks::fire('user.registered', customer(['name' => 'Win at evil.example', 'email_verified_at' => null]), null);
    Engine::run();
    $mail = Db::one('SELECT * FROM email_outbox');
    same(['Hello there', null], [$mail['subject'], $mail['to_name']]);
    check(!str_contains($mail['html'] . $mail['text'], 'evil'), 'the typed name is nowhere');
});

// ── Coupons ─────────────────────────────────────────────────

test('without coupons no coupon is made, and mails that promise one are not sent', static function (): void {
    studio();
    $block = [['coupon', ['source' => 'personal']]];
    $mail = static fn (string $subject, array $blocks): array => step('email', ['purpose' => 'marketing', 'design' => Design::compose($subject, 'Preview', $blocks)]);
    $ifFilled = ['show_if' => ['variable' => 'coupon_code', 'is' => 'filled']];
    $steps = [
        step('coupon', ['type' => 'percent', 'value' => 10, 'days' => 7, 'prefix' => 'HELLO']),
        $mail('{{coupon_value}} on your first order', [['text', ['html' => '<p>Look</p>']]]),
        $mail('It has been a while', $block),
        $mail('{{coupon_value|A last reminder}}: your cart is here', [['text', ['html' => '<p>Look</p>']], ...$block]),
        $mail('Need help?', [['text', ['html' => '<p>Call us</p>']], ['notice', ['html' => '<p>{{coupon_code}}</p>'], $ifFilled]]),
    ];
    $id = flow('account_created', $steps);
    features(['coupons' => false]);
    Hooks::fire('user.registered', customer(), null);
    Engine::run();
    same(['coupon:skipped', 'email:skipped', 'email:skipped', 'email:sent', 'email:sent'], trace(runs($id)[0]['id'], Flows::latest($id)['doc']['steps']));
    same([0, ['A last reminder: your cart is here', 'Need help?']], [Db::value('SELECT COUNT(*) FROM coupons'), subjects()]);
    same(['skipped', 'skipped', 'skipped', 'sent', 'sent'], array_column(Trial::walk(Flows::latest($id)['doc'], null, [])['steps'], 'outcome'));
    features(['coupons' => true]);
    Hooks::fire('user.registered', customer(), null);
    Engine::run();
    same(['coupon:done', 'email:sent', 'email:sent', 'email:sent', 'email:sent'], trace(runs($id)[1]['id'], Flows::latest($id)['doc']['steps']));
});

test('a personal coupon works in the checkout: once, for its owner, from its minimum', static function () use ($gateway, $book): void {
    studio();
    flow('order_delivered', [step('coupon', ['type' => 'percent', 'value' => 10, 'max_discount' => 100, 'min_subtotal' => 1000, 'days' => 7, 'prefix' => 'THANKS']), mailStep('{{coupon_code}}')]);
    [$owner, $other] = [new Shopper(), new Shopper()];
    Db::exec('UPDATE users SET marketing_opt_in = 1, email_verified_at = NOW()');
    $order = Db::one('SELECT * FROM orders WHERE id = ?', [makeOrder($owner->id, [[$book, '800.00', 1, '0', null, null, '0']], ['status' => 'delivered', 'payment_status' => 'paid', 'delivered_at' => date('Y-m-d H:i:s')])]);
    Hooks::fire('order.status', $order, 'out_for_delivery', 'delivered', true);
    Engine::run();
    $code = subjects()[0];
    $apply = static fn (Shopper $who): array => $who->send('POST', '/cart/coupon', ['code' => $code]);
    $owner->fill([$book => 1]);
    same(422, $apply($owner)['status'], 'below the minimum');
    $owner->fill([$book => 1]);
    $reply = $apply($owner);
    same(200, $reply['status'], json_encode($reply['error']));
    $order = $owner->order([], 'cod');
    same(['100.00', $code, 1], [$order['coupon_discount'], $order['coupon_code'], Db::value('SELECT used_count FROM coupons WHERE code = ?', [$code])]);
    foreach ([$owner, $other] as $who) {
        $who->fill([$book => 2]);
        check($apply($who)['status'] !== 200, 'works once');
    }
});
