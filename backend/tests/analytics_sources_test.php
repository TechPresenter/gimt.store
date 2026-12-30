<?php
declare(strict_types=1);

require_once __DIR__ . '/analytics_fixtures.php';

use Gimt\Analytics\Agent;
use Gimt\Analytics\Arrival;
use Gimt\Analytics\Lists;
use Gimt\Analytics\Network;

test('the page before says where a visit comes from', static function (): void {
    foreach ([
        ['', '', 'direct', ''],
        ['https://www.google.com/', '', 'search', 'Google'], ['https://google.co.in/search', '', 'search', 'Google'], ['https://www.bing.com/', '', 'search', 'Bing'],
        ['android-app://com.google.android.googlequicksearchbox/', '', 'search', 'Google'],
        ['https://duckduckgo.com/', '', 'search', 'DuckDuckGo'], ['https://in.search.yahoo.com/', '', 'search', 'Yahoo'],
        ['https://chatgpt.com/', '', 'ai', 'ChatGPT'], ['https://www.perplexity.ai/search/x', '', 'ai', 'Perplexity'], ['https://gemini.google.com/', '', 'ai', 'Gemini'],
        ['https://copilot.microsoft.com/', '', 'ai', 'Copilot'], ['https://claude.ai/', '', 'ai', 'Claude'],
        ['https://l.facebook.com/l.php', '', 'social', 'Facebook'], ['https://www.instagram.com/', '', 'social', 'Instagram'], ['https://m.youtube.com/', '', 'social', 'YouTube'], ['https://t.co/x', '', 'social', 'X'],
        ['https://wa.me/', '', 'messaging', 'WhatsApp'], ['https://web.whatsapp.com/', '', 'messaging', 'WhatsApp'], ['https://t.me/', '', 'messaging', 'Telegram'],
        ['https://mail.google.com/', '', 'email', 'Gmail'],
        ['https://www.my-school.in/links', '', 'referral', 'my-school.in'],
        // Whoever comes back from paying or from logging in did not come from there. The shop itself is no source either.
        ['https://payments.cashfree.com/x', '', 'direct', ''], ['https://accounts.google.com/', '', 'direct', ''], ['http://localhost:3100/product/x', '', 'direct', ''],
        // Names that only look like a known website.
        ['https://google.com.evil.example/', '', 'referral', 'google.com.evil.example'], ['https://notfacebook.com/', '', 'referral', 'notfacebook.com'],
        ['not an address', '', 'direct', ''], ['javascript:alert(1)', '', 'direct', ''],
        // Apps that do not name a page tell their name in the browser.
        ['', 'Instagram', 'social', 'Instagram'], ['', 'Facebook', 'social', 'Facebook'], ['', 'WhatsApp', 'messaging', 'WhatsApp'],
    ] as [$referrer, $browser, $channel, $source]) {
        $read = Arrival::read([], $referrer, $browser);
        same([$channel, $source], [$read['channel'], $read['source']], "$referrer $browser");
    }
});

test('marked links win over the page before, and a paid click over everything', static function (): void {
    foreach ([
        [['utm_source' => 'newsletter', 'utm_medium' => 'email'], 'https://mail.google.com/', 'email', null],
        [['utm_source' => 'google', 'utm_medium' => 'cpc'], '', 'ads', 'Google'], [['utm_source' => 'google'], '', 'search', 'Google'],
        [['utm_source' => 'ig', 'utm_medium' => 'story'], '', 'social', 'Instagram'], [['utm_source' => 'fb', 'utm_medium' => 'paid_social'], '', 'ads', 'Facebook'],
        [['utm_source' => 'WhatsApp'], '', 'messaging', 'WhatsApp'], [['utm_source' => 'chatgpt.com'], '', 'ai', 'ChatGPT'],
        [['utm_source' => 'Pamphlet Patna'], '', 'campaign', 'pamphlet patna'],
        [['gclid' => '1'], 'https://www.google.com/', 'ads', 'Google'], [['gbraid' => '1'], '', 'ads', 'Google'], [['wbraid' => '1'], '', 'ads', 'Google'], [['msclkid' => '1'], '', 'ads', 'Bing'],
        [['fbclid' => '1'], '', 'social', 'Facebook'], [['fbclid' => '1'], 'https://www.instagram.com/', 'social', 'Instagram'],
        [['fbclid' => '1', 'utm_source' => 'facebook', 'utm_medium' => 'cpc'], '', 'ads', 'Facebook'],
    ] as [$tags, $referrer, $channel, $source]) {
        $read = Arrival::read($tags, $referrer, 'Chrome');
        same($channel, $read['channel'], json_encode($tags));
        check($source === null || $source === $read['source'], json_encode($tags) . " source {$read['source']}");
    }
    $read = Arrival::read(['utm_source' => 'FB', 'utm_medium' => 'Social', 'utm_campaign' => 'Board Exams 2027', 'utm_term' => 'Books', 'utm_content' => 'Reel'], '', 'Chrome');
    same(['social', 'board exams 2027', 'books', 'reel'], [$read['medium'], $read['campaign'], $read['term'], $read['content']]);
});

test('nothing about a person is taken over from the link or the page before', static function (): void {
    $read = Arrival::read(['utm_source' => 'mail', 'utm_medium' => 'email', 'utm_campaign' => 'for asha@example.org', 'utm_term' => 'call 9876543210', 'utm_content' => '9123456780123'], 'https://example.org/u/asha@example.org/9876543210', 'Chrome');
    same(['for ', 'call ', '9123456780123', 'https://example.org/'], [$read['campaign'], $read['term'], $read['content'], $read['referrer']]);
    same('https://example.org/2026/12/article-1234567', Arrival::read([], 'https://example.org/2026/12/article-1234567', 'Chrome')['referrer']);
});

test('device, browser and system come from the user agent', static function (): void {
    $kit = 'AppleWebKit/537.36 (KHTML, like Gecko)';
    foreach ([
        [PHONE, 412, 'phone', 'Chrome', 'Android'], [COMPUTER, 1536, 'computer', 'Chrome', 'Windows'],
        ["Mozilla/5.0 (Linux; Android 13; SM-A135F) $kit SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36", 412, 'phone', 'Samsung Internet', 'Android'],
        ["Mozilla/5.0 (Linux; Android 13; SM-X200) $kit Chrome/143.0.0.0 Safari/537.36", 800, 'tablet', 'Chrome', 'Android'],
        ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) $kit Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0", 1920, 'computer', 'Edge', 'Windows'],
        ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) $kit Chrome/143.0.0.0 Safari/537.36 OPR/120.0.0.0", 1920, 'computer', 'Opera', 'Windows'],
        ['Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:145.0) Gecko/20100101 Firefox/145.0', 1366, 'computer', 'Firefox', 'Windows'],
        ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1', 393, 'phone', 'Safari', 'iOS'],
        ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0.0.0 Mobile/15E148 Safari/604.1', 393, 'phone', 'Chrome', 'iOS'],
        ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15', 1470, 'computer', 'Safari', 'macOS'],
        // iPads say that they are a Mac; only the screen gives them away.
        ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15', 820, 'tablet', 'Safari', 'iOS'],
        ["Mozilla/5.0 (X11; Linux x86_64) $kit Chrome/143.0.0.0 Safari/537.36", 1920, 'computer', 'Chrome', 'Linux'],
        ["Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) $kit Chrome/143.0.0.0 Safari/537.36", 1366, 'computer', 'Chrome', 'ChromeOS'],
        ['Mozilla/5.0 (Mobile; Nokia_8110_4G; rv:48.0) Gecko/48.0 Firefox/48.0 KAIOS/2.5', 240, 'phone', 'Firefox', 'KaiOS'],
        ["Mozilla/5.0 (Linux; U; Android 12; en-US; RMX3231) $kit Version/4.0 Chrome/100.0.4896.58 UCBrowser/15.5.8 Mobile Safari/537.36", 360, 'phone', 'UC Browser', 'Android'],
        ["Mozilla/5.0 (Linux; Android 14; SM-A145F; wv) $kit Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36 Instagram 360.0.0.0 Android", 384, 'phone', 'Instagram', 'Android'],
        ["Mozilla/5.0 (Linux; Android 14; SM-A145F; wv) $kit Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/490.0.0.0;]", 384, 'phone', 'Facebook', 'Android'],
    ] as [$agent, $screen, $device, $browser, $os]) {
        same(['device' => $device, 'browser' => $browser, 'os' => $os], Agent::read($agent, $screen), $agent);
        check(!Agent::isRobot($agent), "a person: $agent");
    }
});

test('programs are not visitors', static function (): void {
    foreach ([
        '', 'tests', 'curl/8.9', 'python-requests/2.32', 'WhatsApp/2.23.20.0', 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)', 'Googlebot/2.1',
        'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', 'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)',
        'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)', 'Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)',
        'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/143.0.0.0 Safari/537.36',
        'Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36 Chrome-Lighthouse',
        'Mozilla/5.0+(compatible; UptimeRobot/2.0; http://www.uptimerobot.com/)', 'Mozilla/5.0 (Windows NT 10.0) AppleWebKit/538.1 (KHTML, like Gecko) PhantomJS/2.1.1 Safari/538.1',
        'TelegramBot (like TwitterBot)', 'Mozilla/5.0 (compatible; SkypeUriPreview Preview/0.5)',
    ] as $agent) {
        check(Agent::isRobot($agent), "a program: $agent");
    }
});

test('addresses and networks that are not counted', static function (): void {
    foreach ([['203.0.113.7', '203.0.113.7', true], ['203.0.113.7', '203.0.113.8', false], ['203.0.113.0/24', '203.0.113.200', true], ['203.0.113.0/25', '203.0.113.200', false], ['10.0.0.0/8', '10.255.1.1', true],
        ['2001:db8::/33', '2001:db8:7fff::1', true], ['2001:db8::/33', '2001:db8:8000::1', false], ['203.0.113.0/24', '::ffff:203.0.113.9', true], ['0.0.0.0/0', '8.8.8.8', true], ['0.0.0.0/0', '2001:db8::1', false], ['nonsense', '8.8.8.8', false], ['203.0.113.7', 'nonsense', false]] as [$network, $ip, $isIn]) {
        same($isIn, Network::contains([$network], $ip), "$ip in $network");
    }
    foreach (['203.0.113.7' => true, '203.0.113.0/24' => true, '2001:db8::/32' => true, '203.0.113.0/33' => false, '203.0.113' => false, 'office' => false, '1.2.3.4/' => false, '::1/129' => false] as $network => $isValid) {
        same($isValid, Network::isValid($network), $network);
    }
});

test('countries and languages have English names', static function (): void {
    same(['India', 'Nepal', 'United States'], array_map(Lists::country(...), ['IN', 'NP', 'US']));
    same(['Hindi (India)', 'English (India)', 'Tamil'], array_map(Lists::language(...), ['hi-IN', 'en-IN', 'ta']));
});
