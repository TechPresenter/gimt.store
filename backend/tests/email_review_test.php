<?php
declare(strict_types=1);

require_once __DIR__ . '/email_fixtures.php';
require_once __DIR__ . '/integrations_fixtures.php';

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Email\Audience;
use Gimt\Email\Brand;
use Gimt\Email\Campaigns;
use Gimt\Email\Engine;
use Gimt\Email\Flows\Flows;
use Gimt\Email\People;
use Gimt\Email\Presets;
use Gimt\Email\Rules;
use Gimt\Email\Tracking;
use Gimt\Support\Hooks;
use Gimt\Support\Integrations;
use Gimt\Support\Mailer;

/** Mistakes found in a review of the mail engine. */
$folder = Config::storage('smtp-review');
@mkdir($folder, 0775, true);
$behave = static function (array $behaviour) use ($folder): void {
    file_put_contents("$folder/behaviour.json", json_encode((object) $behaviour));
    file_put_contents("$folder/heard.log", '');
};
$heard = static fn (string $command): int => substr_count(file_get_contents("$folder/heard.log"), "plain $command");
$behave([]);
$port = startStub(static fn (int $port): array => [__DIR__ . '/integrations_smtp_stub.php', (string) $port, $folder]);
shop();
$connect = static fn () => Integrations::save('smtp', ['host' => '127.0.0.1', 'port' => $port, 'encryption' => 'none', 'user' => 'u', 'from' => 'shop@gimt.test', 'from_name' => 'Shop'], ['pass' => 'right']);
$book = makeProduct(['price' => '800.00', 'mrp' => '1000.00', 'stock_qty' => 100]);

$studio = static function (array $rules = []): void {
    studio($rules);
    Db::exec('UPDATE users SET marketing_opt_in = 0');
};
/** A campaign to everybody whose first portion waits in the queue. */
$campaign = static function (array $values = []): int {
    $id = Db::insert('email_campaigns', $values + ['name' => 'News', 'design' => letter('News'), 'rules' => Rules::EVERYBODY, 'per_minute' => 60]);
    Campaigns::schedule($id, null);
    Engine::run();
    return $id;
};
$queue = static fn (string $subject = 'Order'): int => Mailer::queue('buyer@mail.test', null, ['subject' => $subject, 'html' => '<p>x</p>']);
$mail = static fn (int $id): array => array_values(Db::one('SELECT status, attempts FROM email_outbox WHERE id = ?', [$id]));
$states = static fn (int $campaign): array => Db::pairs('SELECT status, COUNT(*) FROM email_campaign_recipients WHERE campaign_id = ? GROUP BY status', [$campaign]);

// ── The queue ───────────────────────────────────────────────

test('a mail that is being delivered belongs to one process, also after a long wait', static function () use ($studio, $queue, $mail): void {
    $studio();
    $id = $queue();
    Db::exec('UPDATE email_outbox SET created_at = NOW() - INTERVAL 3 HOUR, attempts = 1, next_at = NOW() + INTERVAL 10 MINUTE');
    same(['sent' => 0, 'failed' => 0], Mailer::sendQueued());
    // The process died: the claim runs out.
    Db::exec('UPDATE email_outbox SET next_at = NOW()');
    same([['sent' => 1, 'failed' => 0], ['sent', 2]], [Mailer::sendQueued(), $mail($id)]);
});

test('the pauses count from the last attempt, not from the day the mail was written', static function () use ($studio, $connect, $behave, $queue, $mail): void {
    $studio();
    $connect();
    $behave(['refuse_recipient' => '451 4.7.1 Greylisted, try again in 5 minutes']);
    $id = $queue();
    Db::exec('UPDATE email_outbox SET created_at = NOW() - INTERVAL 30 HOUR');
    $pauses = [];
    for ($i = 1; $i <= 5; $i++) {
        Mailer::sendQueued();
        Mailer::sendQueued();
        same(['queued', $i], $mail($id));
        $pauses[] = (int) round(Db::value('SELECT TIMESTAMPDIFF(SECOND, NOW(), next_at) FROM email_outbox') / 60);
        Db::exec('UPDATE email_outbox SET next_at = NOW()');
    }
    same([1, 10, 50, 300, 1200], $pauses);
    Mailer::sendQueued();
    same(['failed', 6], $mail($id));
    $behave([]);
    same([1, ['sent' => 1, 'failed' => 0]], [Mailer::retryFailed(7), Mailer::sendQueued()]);
});

test('a server that refuses the shop as the sender costs no attempts and shuts nobody out', static function () use ($studio, $connect, $behave, $queue, $mail, $campaign): void {
    $studio();
    $connect();
    $user = customer();
    $behave(['refuse_sender' => true]);
    $id = $queue();
    $campaign();
    Db::exec('UPDATE email_outbox SET created_at = NOW() - INTERVAL 3 DAY');
    for ($i = 0; $i < 8; $i++) {
        same(['sent' => 0, 'failed' => 1], Mailer::sendQueued());
    }
    same([['queued', 0], 1, 1], [$mail($id), Audience::count(Rules::EVERYBODY), Db::value("SELECT COUNT(*) FROM notifications WHERE title = 'E-mails are not being sent'")]);
    // A quota or missing right is a matter of the shop as well: the mail fails in the end, but not because of the person.
    $behave(['refuse_recipient' => '550 5.4.5 Daily user sending quota exceeded']);
    Db::exec('UPDATE email_outbox SET attempts = 5');
    Mailer::sendQueued();
    same([['failed', 6], 0], [$mail($id), Db::value('SELECT failures FROM email_people WHERE email = ?', [$user['email']])]);
    $behave(['refuse_recipient' => '550 No such user here']);
    $campaign();
    Db::exec("UPDATE email_outbox SET attempts = 5 WHERE status = 'queued'");
    Mailer::sendQueued();
    same(1, Db::value('SELECT failures FROM email_people WHERE email = ?', [$user['email']]));
});

test('many mails share a connection, and a new one is opened when the server ends it', static function () use ($studio, $connect, $behave, $heard, $queue): void {
    $studio();
    $connect();
    $behave(['mails' => 3]);
    for ($i = 1; $i <= 7; $i++) {
        $queue("Order $i");
    }
    same(['sent' => 7, 'failed' => 0], Mailer::sendQueued());
    same([3, 7, 1], [$heard('EHLO'), $heard('DATA'), $heard('QUIT')]);
    Integrations::remove('smtp');
});

test('one run is not limited to 100 mails', static function () use ($studio): void {
    $studio();
    Db::exec("INSERT INTO email_outbox (to_email, subject, html) SELECT CONCAT('q', seq, '@mail.test'), 'Order', '<p>x</p>' FROM seq_1_to_120");
    same(['sent' => 120, 'failed' => 0], Mailer::sendQueued());
});

// ── Mails that wait ─────────────────────────────────────────

test('marketing that waits stays in the queue during the quiet hours, order mails leave', static function () use ($studio, $campaign, $queue): void {
    $studio();
    customer();
    $campaign();
    $queue();
    $now = time();
    Brand::save('rules', ['quiet' => true, 'quiet_from' => date('H:i', $now - 3600), 'quiet_to' => date('H:i', $now + 7200)], null);
    same(['sent' => 1, 'failed' => 0], Mailer::sendQueued());
    same(['News' => 'queued', 'Order' => 'sent'], Db::pairs('SELECT subject, status FROM email_outbox ORDER BY subject'));
    Brand::save('rules', ['quiet' => false], null);
    same(['sent' => 1, 'failed' => 0], Mailer::sendQueued());
});

test('mails of a stopped campaign do not leave the queue any more', static function () use ($studio, $campaign, $states): void {
    $studio();
    [customer(), customer(), customer()];
    $id = $campaign(['per_minute' => 2]);
    Campaigns::cancel($id);
    same([['sent' => 0, 'failed' => 0], [], 0], [Mailer::sendQueued(), subjects(), Db::value('SELECT COUNT(*) FROM email_sends')]);
    same([['pending' => 1, 'skipped' => 2], 'The campaign was cancelled.'], [$states($id), Db::value("SELECT DISTINCT reason FROM email_campaign_recipients WHERE status = 'skipped'")]);

    // Paused: nothing leaves, and nobody is forgotten or written to twice when it goes on.
    $id = $campaign(['per_minute' => 2]);
    Campaigns::pause($id);
    same([['sent' => 0, 'failed' => 0], ['pending' => 3]], [Mailer::sendQueued(), $states($id)]);
    Campaigns::resume($id);
    Db::update('email_campaigns', ['per_minute' => 60], ['id' => $id]);
    Engine::run();
    same([['sent' => 3, 'failed' => 0], ['sent' => 3], 3], [Mailer::sendQueued(), $states($id), Db::value('SELECT COUNT(DISTINCT to_email) FROM email_outbox')]);
});

// ── Consent ─────────────────────────────────────────────────

test('unsubscribe links work after the campaign or flow was deleted', static function () use ($studio, $campaign): void {
    $owner = signIn('super_admin');
    foreach (['campaign', 'flow'] as $kind) {
        $studio();
        $user = customer();
        if ($kind === 'campaign') {
            $id = $campaign();
        } else {
            $id = flow('account_created', [mailStep('Hi')]);
            Hooks::fire('user.registered', $user, null);
            Engine::run();
            Flows::pause($id);
        }
        Mailer::sendQueued();
        $token = Tracking::unsubscribeToken(Db::value('SELECT id FROM email_sends'));
        same(200, $owner->send('DELETE', "/admin/email/{$kind}s/$id")['status']);
        same(['is_subscribed' => true], array_intersect_key((new Browser())->send('GET', "/email/unsubscribe?token=$token")['data'], ['is_subscribed' => 1]));
        same(200, (new Browser())->send('POST', "/webhooks/unsubscribe/$token")['status']);
        check(!People::hasConsent($user['email']), "no offers after the $kind was deleted");
    }
});

test('unticking the box in the profile ends the newsletter too, saving other details does not', static function () use ($studio): void {
    $studio();
    $shopper = new Shopper();
    $save = static fn (array $values): int => $shopper->browser->send('PATCH', '/account', $values)['status'];
    Db::insert('newsletter_subscribers', ['email' => $shopper->email, 'source' => 'footer', 'unsubscribe_token' => str_repeat('a', 40)]);
    // The form sends the box every time; it was off already.
    same([200, true], [$save(['name' => 'Asha Rao', 'marketing_opt_in' => false]), People::hasConsent($shopper->email)]);
    same([200, 200, false], [$save(['marketing_opt_in' => true]), $save(['marketing_opt_in' => false]), People::hasConsent($shopper->email)]);
});

test('the password mail repeats the typed name only to confirmed addresses', static function () use ($studio): void {
    $studio();
    $ask = static function (?string $verified): array {
        Db::exec('DELETE FROM email_outbox');
        $user = customer(['name' => 'https://evil.example/refund waits', 'email_verified_at' => $verified]);
        (new Browser())->send('POST', '/auth/forgot-password', ['email' => $user['email']]);
        $mail = Db::one('SELECT * FROM email_outbox');
        return [$mail['to_name'] !== null, str_contains($mail['html'] . $mail['text'], 'evil.example')];
    };
    same([[false, false], [true, true]], [$ask(null), $ask(date('Y-m-d H:i:s'))]);
});

// ── Flows ───────────────────────────────────────────────────

test('an order after registering ends a flow that began with a sign-up', static function () use ($studio, $book): void {
    $studio();
    $flow = flow('popup', [mailStep('Your code'), step('wait'), mailStep('Order now')], ['goal' => 'ordered']);
    Db::insert('newsletter_subscribers', ['email' => 'new@mail.test', 'source' => 'popup', 'unsubscribe_token' => str_repeat('b', 40)]);
    Hooks::fire('newsletter.subscribed', 'new@mail.test', 'popup');
    Engine::run();
    same(201, (new Browser())->send('POST', '/auth/register', ['name' => 'New Reader', 'email' => 'new@mail.test', 'phone' => '9811122233', 'password' => 'a-long-password-1'])['status']);
    bought(Db::one("SELECT * FROM users WHERE email = 'new@mail.test'"), $book, ['placed_at' => date('Y-m-d H:i:s', time() + 1)]);
    later();
    same('goal', runs($flow)[0]['status']);
    check(!in_array('Order now', subjects(), true), 'no reminder after the order');
});

test('mails about a quotation go where the quotation went', static function () use ($studio): void {
    $studio();
    $flow = flow('quote_sent', [mailStep('Questions about {{quote_number}}?', 'service')]);
    $user = customer(['email' => 'private@mail.test']);
    $quote = Db::insert('bulk_quotes', ['quote_number' => 'BQ9001', 'user_id' => $user['id'], 'kind' => 'bulk_order', 'institution_name' => 'School', 'institution_type' => 'School', 'contact_name' => 'Head', 'email' => 'principal@school.test', 'phone' => '9811122233', 'city' => 'X', 'state' => 'Delhi', 'requirement' => 'Books', 'status' => 'quoted', 'quoted_amount' => '500.00']);
    Hooks::fire('quote.sent', Db::one('SELECT * FROM bulk_quotes WHERE id = ?', [$quote]));
    Engine::run();
    same([['principal@school.test'], null], [Db::column('SELECT to_email FROM email_outbox'), runs($flow)[0]['user_id']]);
});

test('carts below the minimum do not hide the later ones', static function () use ($studio, $book): void {
    $studio();
    $cheap = makeProduct(['price' => '50.00', 'mrp' => '60.00', 'stock_qty' => 1000]);
    $flow = flow('cart_abandoned', [mailStep()], ['settings' => ['after_minutes' => 60, 'min_value' => 500]]);
    Db::exec("INSERT INTO users (name, email, password_hash, marketing_opt_in) SELECT 'Many', CONCAT('many', seq, '@mail.test'), '!', 1 FROM seq_1_to_201");
    Db::exec("INSERT INTO carts (user_id, updated_at) SELECT id, NOW() - INTERVAL 3 HOUR FROM users WHERE email LIKE 'many%'");
    Db::exec('INSERT INTO cart_items (cart_id, product_id, qty, created_at) SELECT id, ?, 1, NOW() - INTERVAL 3 HOUR FROM carts', [$cheap]);
    $user = customer();
    $cart = Db::insert('carts', ['user_id' => $user['id'], 'updated_at' => date('Y-m-d H:i:s', time() - 7200)]);
    Db::insert('cart_items', ['cart_id' => $cart, 'product_id' => $book, 'qty' => 1, 'created_at' => date('Y-m-d H:i:s', time() - 7200)]);
    same([0, 1], [Engine::run()['entered'], Engine::run()['entered']]);
    same([$user['email']], array_column(runs($flow), 'email'));
    same('The cart is worth less than ₹500.', Db::value("SELECT DISTINCT end_reason FROM email_flow_runs WHERE status = 'refused'"));
});

test('a sale on five wishes writes one mail with the ready-made flow', static function () use ($studio): void {
    foreach (['wishlist' => 'product.price_changed', 'back_in_stock' => 'product.restocked'] as $preset => $event) {
        $studio(['weekly_cap' => 4]);
        $id = Flows::create($preset, Presets::flows()[$preset][3], null, $preset);
        Flows::activate($id);
        $user = customer();
        for ($i = 0; $i < 5; $i++) {
            $product = makeProduct(['price' => '100.00', 'mrp' => '200.00', 'stock_qty' => 5]);
            Db::insert('wishlists', ['user_id' => $user['id'], 'product_id' => $product]);
            Hooks::fire($event, ...($preset === 'wishlist' ? [$product, 15000, 10000] : [$product]));
        }
        Engine::run();
        same(1, count(subjects()), $preset);
        check(str_contains(Db::value('SELECT text FROM email_outbox'), 'whole wishlist'), 'leads to the others');
    }
});

// ── Results and coupons ─────────────────────────────────────

test('an order counts for the mail clicked before it was paid, also when it was placed earlier', static function () use ($studio, $campaign, $book): void {
    $studio();
    $user = customer();
    $campaign();
    Mailer::sendQueued();
    Db::exec('UPDATE email_sends SET clicked_at = NOW() - INTERVAL 1 MINUTE');
    $order = bought($user, $book, ['created_at' => date('Y-m-d H:i:s', time() - 600)]);
    same([$order['id']], Db::column('SELECT order_id FROM email_orders'));
});

test('a personal coupon works only for the person it was made for', static function () use ($studio, $book): void {
    $studio();
    flow('account_created', [step('coupon', ['type' => 'fixed', 'value' => 100, 'days' => 7, 'prefix' => 'ONLY']), mailStep('{{coupon_code}}')]);
    [$owner, $other] = [new Shopper(), new Shopper()];
    Db::exec('UPDATE users SET marketing_opt_in = 1');
    Hooks::fire('user.registered', Db::one('SELECT * FROM users WHERE id = ?', [$owner->id]), null);
    Engine::run();
    $apply = static function (Shopper $who) use ($book): array {
        $who->fill([$book => 1]);
        return $who->send('POST', '/cart/coupon', ['code' => subjects()[0]]);
    };
    $refused = $apply($other);
    same(422, $refused['status']);
    check(str_contains(json_encode($refused['error']), 'personal coupon'), json_encode($refused['error']));
    same(200, $apply($owner)['status']);
});

test('an audience can be deleted once its campaigns are over', static function () use ($studio): void {
    $studio();
    customer();
    $owner = signIn('super_admin');
    $segment = Db::insert('email_segments', ['name' => 'All', 'rules' => rules('consent')]);
    $id = Db::insert('email_campaigns', ['name' => 'News', 'design' => letter('News'), 'segment_id' => $segment, 'rules' => Rules::EVERYBODY]);
    same(409, $owner->send('DELETE', "/admin/email/segments/$segment")['status'], 'a draft still needs it');
    Campaigns::schedule($id, null);
    Engine::run();
    same(200, $owner->send('DELETE', "/admin/email/segments/$segment")['status']);
    $campaign = $owner->send('GET', "/admin/email/campaigns/$id")['data'];
    same(['sent', null, 'consent', 1], [$campaign['status'], $campaign['segment_id'], $campaign['rules']['rules'][0]['rule'], $campaign['recipients']]);
});
