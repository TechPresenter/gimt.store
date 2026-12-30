<?php
declare(strict_types=1);

require_once __DIR__ . '/email_fixtures.php';

use Gimt\Core\ApiException;
use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Email\Brand;
use Gimt\Email\Context;
use Gimt\Email\Design;
use Gimt\Email\Engine;
use Gimt\Email\Flows\FlowDoc;
use Gimt\Email\Links;
use Gimt\Email\People;
use Gimt\Email\Presets;
use Gimt\Email\Preview;
use Gimt\Email\Render\Renderer;
use Gimt\Email\Schema;
use Gimt\Email\Templates;
use Gimt\Email\Tracking;
use Gimt\Support\Hooks;

shop();
makeCategory('books');
for ($i = 1; $i <= 8; $i++) {
    makeProduct(['name' => "Book \"$i\" & <friends>", 'price' => '450.00', 'mrp' => '500.00', 'stock_qty' => 9, 'is_bestseller' => 1, 'is_new' => 1]);
}

/** What every mail must keep to, whatever it says. */
function soundMail(string $name, array $mail, bool $isMarketing): void
{
    ['subject' => $subject, 'html' => $html, 'text' => $text] = $mail;
    check($subject !== '' && !str_contains($subject . $html . $text, '{{'), "$name: a variable was not filled");
    check(strlen($html) < 100_000, "$name: too large");
    check(str_starts_with($html, '<!doctype html') || str_starts_with($html, '<!DOCTYPE html'), "$name: no document");
    check(!preg_match('/<script|<iframe|<form|\son\w+=|javascript:|<friends>/i', $html), "$name: something active in the mail");
    preg_match_all('/(?:href|src|background)="([^"]*)"/', $html, $urls);
    foreach ($urls[1] as $url) {
        check(preg_match('#^(https?://|mailto:|tel:)#', $url) === 1, "$name: \"$url\" does not work in a mail program");
    }
    preg_match_all('/<img\b[^>]*>/', $html, $images);
    foreach ($images[0] as $image) {
        check(str_contains($image, ' alt="') && str_contains($image, ' width="'), "$name: $image");
    }
    preg_match_all('/<table\b[^>]*>/', $html, $tables);
    check(!preg_grep('/role="presentation"/', $tables[0], PREG_GREP_INVERT), "$name: a table without role");
    check(mb_strlen($text) > 60 && !preg_match('/<\w+[ >]/', str_replace('<friends>', '', $text)), "$name: poor plain text\n$text");
    same($isMarketing, str_contains($html, '/unsubscribe?token='), "$name: unsubscribe link");
    same($isMarketing, str_contains($text, '/unsubscribe?token='), "$name: unsubscribe link in the text");
}

test('every mail of the shop, every ready-made flow and every campaign design renders', static function (): void {
    studio();
    foreach (array_keys(Schema::get('templates')) as $key) {
        soundMail($key, Preview::make(Design::clean(Templates::builtIn($key), Schema::templateGroups($key), true), ['type' => 'template', 'key' => $key, 'is_service' => true]), false);
    }
    check(count(Presets::flows()) >= 12 && count(Presets::campaigns()) >= 8, 'presets are missing');
    foreach (Presets::flows() as $key => [, , , $doc]) {
        $doc = FlowDoc::clean($doc, false)['doc'];
        foreach (FlowDoc::index($doc['steps']) as ['step' => $step]) {
            if ($step['type'] === 'email') {
                $isService = $step['settings']['purpose'] === 'service';
                soundMail("$key: {$step['settings']['design']['subject']}", Preview::make($step['settings']['design'], ['type' => 'flow', 'key' => $doc['trigger']['type'], 'is_service' => $isService]), !$isService);
            }
        }
    }
    foreach (Presets::campaigns() as $key => [, , , $design]) {
        soundMail($key, Preview::make(Design::clean($design, ['person'], isDraft: true), ['type' => 'campaign', 'key' => null, 'is_service' => false]), true);
    }
});

test('every block renders with its defaults, in a light and in a fixed look', static function (): void {
    $groups = array_keys(Schema::get('variables'));
    foreach (array_keys(Schema::get('blocks')) as $type) {
        $more = $type === 'columns' ? ['columns' => [[['text']], [['button', ['label' => 'Go', 'url' => '/shop']]]]] : [];
        $design = Design::clean(Design::compose('S', 'P', [[$type, [], $more]]), $groups, isDraft: true);
        foreach ([[], ['header_style' => 'plain', 'font' => 'georgia', 'web_font' => 'Poppins'], ['card' => '#101020']] as $look) {
            $mail = Renderer::render($design, Context::example($groups), Brand::check('brand', $look));
            check(str_contains($mail['html'], '</html>'), $type);
        }
    }
});

// ── Hostile content ─────────────────────────────────────────

test('nothing a design contains becomes code', static function (): void {
    $evil = '<p onclick="x()">Hi<script>alert(1)</script><img src=x onerror=alert(1)><a href="javascript:alert(1)">a</a><a href="https://ok.example" style="position:fixed" onmouseover="x()">b</a></p><style>*{}</style><iframe src="//evil"></iframe><svg onload=x()>';
    $design = Design::clean(Design::compose("Hello\r\nBcc: victim@mail.test", 'P', [
        ['text', ['html' => $evil]],
        ['heading', ['text' => '<b>x</b>"><script>1</script>']],
        ['notice', ['html' => $evil]],
    ]), ['person'], isDraft: true);
    $colour = Design::compose('S', 'P', [['text', ['color' => 'red;background:url(//evil)']]]);
    same(['design.blocks.0.settings.color'], array_keys(throws('validation_failed', static fn () => Design::clean($colour, ['person']))->fields));
    $mail = Renderer::render($design, new Context());
    check(!preg_match('/<script|onclick|onerror|onload|onmouseover|javascript:|position:fixed|<iframe|<svg|url\(\/\/evil/i', $mail['html']), $mail['html']);
    check(str_contains($mail['html'], '&lt;b&gt;x&lt;/b&gt;&quot;&gt;&lt;script&gt;'), 'text stays text');
    check(!preg_match('/[\r\n]/', $mail['subject']), 'one line');
});

test('values from customers are text, in the subject too', static function (): void {
    $context = (new Context())->person('<img src=x onerror=alert(1)> "Bob"');
    $mail = Renderer::render(letter('Hi {{customer_name}}', '<p>Dear {{customer_name}}</p>'), $context);
    check(!str_contains($mail['html'], '<img src=x') && str_contains($mail['html'], '&lt;img src=x'), 'escaped');
    // A value that looks like a variable is not filled a second time.
    $mail = Renderer::render(letter('{{customer_name}}'), (new Context())->person('Bob {{support_email}}'));
    check(!str_contains($mail['subject'], '@'), $mail['subject']);
});

test('links that would mislead are refused', static function (): void {
    foreach (['javascript:alert(1)', 'JaVaScRiPt:1', ' javascript:1', 'data:text/html,x', '//evil.example', '/\\evil.example', 'https://gimt.store@evil.example', 'http:evil', 'https:\\\\evil.example', 'ftp://x', 'mailto:a@b.c?bcc=d@e.f', '{{customer_name}}', 'https://evil.example/{{x', "https://a.example/\nb"] as $url) {
        check(!Links::isAllowed($url), "$url must be refused");
        $error = throws('validation_failed', static fn () => Design::clean(Design::compose('S', 'P', [['button', ['label' => 'Go', 'url' => $url]]]), ['person']));
        check(isset($error->fields['design.blocks.0.settings.url']), json_encode($error->fields));
    }
    foreach (['/offers', '/category/books?sort=new#top', 'https://www.youtube.com/watch?v=1', 'mailto:support@gimt.store', 'tel:+919625446477', '{{store_url}}'] as $url) {
        check(Links::isAllowed($url), "$url is fine");
    }
});

test('designs are bounded, and foreign variables and blocks are refused', static function (): void {
    $refused = static fn (array $design, array $groups = ['person'], bool $isService = false): ApiException => throws('validation_failed', static fn () => Design::clean($design, $groups, $isService));
    $refused(Design::compose('S', 'P', array_fill(0, 61, ['divider'])));
    $refused(letter('Order {{order_number}}'));
    $refused(letter('{{unknown}}'));
    $refused(Design::compose('S', 'P', [['order_summary']]));
    $refused(Design::compose('S', 'P', [['products']]), ['person'], true);
    $refused(Design::compose('S', 'P', [['coupon', ['source' => 'personal']]]));
    $refused(['subject' => 'S', 'blocks' => [['type' => 'php', 'settings' => ['x' => '1']]]]);
    $refused(Design::compose('S', 'P', [['columns', [], ['columns' => [[['hero']], []]]]]));
    $refused(['subject' => ['x'], 'blocks' => 'x']);
    // Whoever edits the "reset password" mail cannot lose its button.
    check(in_array('action', array_column(Design::clean(letter('Reset'), ['person', 'action'], true)['blocks'], 'type'), true), 'the button is back');
});

test('a coupon or product that is gone leaves the mail instead of breaking it', static function (): void {
    makeCoupon('SUMMER', ['type' => 'percent', 'value' => 15, 'ends_at' => date('Y-m-d H:i:s', time() + 86400 * 3)]);
    $design = Design::clean(Design::compose('S', 'P', [['text', ['html' => '<p>Text</p>']], ['coupon', ['code' => 'SUMMER']], ['products', ['source' => 'manual', 'ids' => Db::column('SELECT id FROM products LIMIT 2')]]]), ['person']);
    $html = static fn (): string => Renderer::render($design, new Context())['html'];
    check(str_contains($html(), 'SUMMER') && str_contains($html(), '15% off') && substr_count($html(), '₹450') === 2, 'live values');
    Db::exec("UPDATE products SET price = '399.00', status = 'draft' WHERE id = (SELECT MIN(id) FROM products)");
    Db::exec("UPDATE coupons SET ends_at = NOW() - INTERVAL 1 MINUTE WHERE code = 'SUMMER'");
    check(!str_contains($html(), 'SUMMER') && substr_count($html(), '₹450') === 1, 'gone');
    check(str_contains(json_encode(Design::warnings($design)), 'has ended'), 'the editor is told');
    Db::exec("UPDATE products SET price = '450.00', status = 'active'");
});

test('mails offer neither coupons nor pages that are switched off', static function (): void {
    makeCoupon('MONSOON', ['type' => 'percent', 'value' => 15]);
    $design = Design::clean(Design::compose('S', 'P', [
        ['text', ['html' => '<p>See <a href="/offers">our offers</a> or <a href="/shop">all books</a>.</p>']], ['coupon', ['code' => 'MONSOON']],
        ['button', ['label' => 'To the offers', 'url' => 'http://localhost:3100/offers?from=mail']], ['button', ['label' => 'To the shop', 'url' => '/shop']],
    ]), ['person']);
    $says = static function () use ($design): array {
        ['html' => $html, 'text' => $text] = Renderer::render($design, new Context());
        return array_map(static fn (string $word): bool => str_contains($html, $word) && str_contains($text, $word), ['MONSOON', 'To the offers', '/offers', 'our offers', 'To the shop']);
    };
    same([true, true, true, true, true], $says());
    same([], Design::warnings($design));
    features(['coupons' => false, 'offers' => false]);
    same([false, false, false, true, true], $says());
    $warnings = json_encode(Design::warnings($design), JSON_UNESCAPED_SLASHES);
    check(str_contains($warnings, 'Coupon codes are switched off') && str_contains($warnings, 'The page /offers is switched off'), $warnings);
    features(['coupons' => true, 'offers' => true]);
});

// ── Clicks, opens, unsubscribing ────────────────────────────

/** Sends one marketing mail and returns its row, its html and its addresses. */
function sentMail(array $user, string $html = '<p><a href="/offers?x=1#a">Offers</a> <a href="https://partner.example/p?a=1&amp;b=2">Partner</a> <a href="mailto:a@b.example">Mail</a></p>'): array
{
    $flow = flow('account_created', [step('email', ['purpose' => 'marketing', 'design' => letter('News', $html)])]);
    Hooks::fire('user.registered', $user, null);
    Engine::run();
    $mail = Db::one('SELECT * FROM email_outbox WHERE to_email = ? ORDER BY id DESC LIMIT 1', [$user['email']]);
    preg_match_all('#/api/v1(/email/[co]/[^"]+)#', $mail['html'], $m);
    preg_match('#/unsubscribe\?token=([\w-]+)#', $mail['html'], $token);
    return $mail + ['flow' => $flow, 'paths' => $m[1], 'token' => $token[1], 'send' => Db::one('SELECT * FROM email_sends WHERE outbox_id = ?', [$mail['id']])];
}

function location(array $reply): ?string
{
    return $reply['response']->getHeader('Location');
}

const READER = ['user-agent' => 'Mozilla/5.0 (Linux; Android 15) Chrome/140'];

test('clicks lead to the page and are counted for people, not for programs', static function (): void {
    studio();
    $mail = sentMail(customer());
    $browser = new Browser();
    [$logo, $offers, $partner] = $mail['paths'];
    $pixel = array_last($mail['paths']);
    check(str_contains($mail['html'], 'href="mailto:a@b.example"'), 'mail addresses stay as they are');
    $go = static fn (string $path, array $headers = READER): array => $browser->send('GET', $path, null, $headers);
    $reply = $go($offers);
    same([302, Config::url('/offers?x=1&utm_source=newsletter&utm_medium=email&utm_campaign=test-account-created#a')], [$reply['status'], location($reply)]);
    check(str_starts_with(location($go($logo)), Config::url('/?utm_source=')), 'the logo leads home');
    same('https://partner.example/p?a=1&b=2', location($go($partner)));
    $go($offers, ['user-agent' => 'GoogleImageProxy bot/1.0']);
    $go($offers, ['user-agent' => '']);
    $count = static fn (): array => array_values(Db::one('SELECT clicks, opens FROM email_sends WHERE id = ?', [$mail['send']['id']]));
    same([3, 0], $count());
    $reply = $go($pixel);
    same([200, 'image/gif'], [$reply['status'], $reply['response']->getHeader('Content-Type')]);
    same([3, 1], $count());
    same(3, Db::value('SELECT CAST(SUM(clicks) AS SIGNED) FROM email_link_clicks'));
});

test('a changed link never leads away from the shop', static function (): void {
    studio();
    $mail = sentMail(customer());
    $browser = new Browser();
    preg_match('#/email/c/(\d+)-(\d+)-(\w+)#', $mail['paths'][0], $m);
    [, $send, $link, $signature] = $m;
    $foreign = Db::insert('email_links', ['url_hash' => hash('sha256', 'https://evil.example/'), 'url' => 'https://evil.example/']);
    foreach (["$send-$foreign-$signature", "$send-" . ($link + 1) . "-$signature", "$send-$link-" . strrev($signature), "$send-$link", 'https:%2F%2Fevil.example', '0-0-' . str_repeat('0', 32), "$send-$link-$signature-x"] as $token) {
        $reply = $browser->send('GET', "/email/c/$token", null, READER);
        same([302, Config::url('/')], [$reply['status'], location($reply)], $token);
    }
    // The signature of one purpose is worth nothing for another.
    $open = basename(array_last($mail['paths']), '.gif');
    same(422, $browser->send('POST', '/email/unsubscribe', ['token' => $open])['status']);
    same(1, People::hasConsent($mail['to_email']) ? 1 : 0);
});

test('one-click unsubscribe works without cookie or header, and at once', static function (): void {
    studio();
    $user = customer();
    Db::insert('newsletter_subscribers', ['email' => $user['email'], 'status' => 'subscribed', 'source' => 'footer', 'unsubscribe_token' => $old = bin2hex(random_bytes(16))]);
    $mail = sentMail($user);
    $headers = json_decode($mail['headers'], true);
    same('List-Unsubscribe=One-Click', $headers['List-Unsubscribe-Post']);
    $path = substr(trim($headers['List-Unsubscribe'], '<>'), strlen(Config::url('/api/v1')));
    // Opening the address asks first, because virus scanners open every link.
    $reply = (new Browser())->send('GET', $path);
    same([302, Config::url("/unsubscribe?token={$mail['token']}")], [$reply['status'], location($reply)]);
    check(People::hasConsent($user['email']), 'still subscribed');
    $reply = (new Browser())->send('POST', $path, ['List-Unsubscribe' => 'One-Click'], ['x-gimt-client' => '']);
    same(200, $reply['status'], json_encode($reply['error']));
    same([false, 0, 'unsubscribed'], [People::hasConsent($user['email']), Db::value('SELECT marketing_opt_in FROM users WHERE id = ?', [$user['id']]), Db::value('SELECT status FROM newsletter_subscribers WHERE email = ?', [$user['email']])]);
    check(Db::value('SELECT unsubscribed_at FROM email_sends WHERE id = ?', [$mail['send']['id']]) !== null, 'counted for the mail');

    // The page: shows only a part of the address, can undo, takes the links of old newsletters too.
    $browser = new Browser();
    $state = $browser->send('GET', "/email/unsubscribe?token={$mail['token']}")['data'];
    same([false, false], [$state['is_subscribed'], $state['is_test']]);
    check(!str_contains($state['email'], strstr($user['email'], '@', true)) && str_ends_with($state['email'], '@mail.test'), $state['email']);
    same(true, $browser->send('POST', '/email/resubscribe', ['token' => $mail['token']])['data']['is_subscribed']);
    same(false, $browser->send('POST', '/email/unsubscribe', ['token' => $old])['data']['is_subscribed']);
    same([null, true], array_values(array_slice($browser->send('GET', '/email/unsubscribe?token=test')['data'], 0, 2)));
    same(422, $browser->send('POST', '/email/unsubscribe', ['token' => 'nonsense'])['status']);
});

test('service mails carry no tracking and no unsubscribe link', static function (): void {
    studio();
    $book = Db::value('SELECT MIN(id) FROM products');
    flow('order_placed', [mailStep('Thanks', 'service')]);
    bought(customer(['marketing_opt_in' => 0]), $book);
    Engine::run();
    $mail = Db::one('SELECT * FROM email_outbox');
    same([0, null], [$mail['is_marketing'], $mail['headers']]);
    check(!preg_match('#/email/[co]/|unsubscribe|utm_#', $mail['html']), 'untouched');
});

test('addresses the mail server keeps refusing get no more offers', static function (): void {
    studio();
    $user = customer();
    same(null, People::refusal($user['email']));
    Db::insert('email_people', ['email' => $user['email'], 'failures' => 3]);
    check(People::refusal($user['email']) !== null, 'three failures are enough');
    check(Tracking::subscriber('1-' . str_repeat('0', 32)) === null, 'no such link');
});
