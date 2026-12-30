<?php
declare(strict_types=1);

/** Accounts, rate limits, outgoing mail and the image resizer: cases found in review. */

namespace Gimt\Support {
    /** Stands in for PHP's mail() while MAIL_DRIVER=mail, because Mailer calls it from this namespace. */
    function mail(string $to, string $subject, string $body, string $headers = '', string $parameters = ''): bool
    {
        \SentMail::$messages[] = ['to' => $to, 'headers' => $headers];
        return !\SentMail::$refuse;
    }
}

namespace {
    use Gimt\Console\Console;
    use Gimt\Core\App;
    use Gimt\Core\Config;
    use Gimt\Core\Db;
    use Gimt\Core\RateLimiter;
    use Gimt\Core\Request;
    use Gimt\Core\Validator;
    use Gimt\Support\Auth;
    use Gimt\Support\Image;
    use Gimt\Support\Mailer;

    require_once __DIR__ . '/admin_ops_fixtures.php';

    final class SentMail
    {
        /** @var list<array{to: string, headers: string}> */
        public static array $messages = [];
        public static bool $refuse = false;
    }

    $account = static fn (string $email, string $password = 'first pass 1', string $role = 'customer'): int
        => Db::insert('users', ['name' => 'Meena', 'email' => $email, 'phone' => '9876543210', 'password_hash' => Auth::hash($password), 'role' => $role]);
    $login = static fn (string $ip, string $email, string $password, string $path = '/auth/login'): int
        => (new Browser($ip))->send('POST', $path, ['email' => $email, 'password' => $password])['status'];
    $reset = static fn (string $token, string $password): int
        => (new Browser('198.51.100.200'))->send('POST', '/auth/reset-password', ['token' => $token, 'password' => $password])['status'];
    $queueOne = static function (string $email = 'asha@example.in', ?string $name = 'Asha'): int {
        Db::exec('DELETE FROM email_outbox');
        return Mailer::queue($email, $name, ['subject' => 'Order GIMT1001 received', 'html' => '<body><p>Hello</p></body>']);
    };
    $outbox = static fn (int $id): array => array_values(Db::one('SELECT status, attempts FROM email_outbox WHERE id = ?', [$id]));

    // ── One-time links ──────────────────────────────────────

    test('changing the password makes an open reset link useless', static function () use ($account, $login, $reset): void {
        $id = $account('meena@review.test');
        $browser = new Browser('198.51.100.1');
        $browser->send('POST', '/auth/login', ['email' => 'meena@review.test', 'password' => 'first pass 1']);
        $token = Auth::issueToken($id, 'password_reset', 3600);
        same(200, $browser->send('POST', '/account/password', ['current_password' => 'first pass 1', 'password' => 'second pass 2'])['status']);
        same(422, $reset($token, 'attacker pass'), 'customer');
        same(200, $login('198.51.100.1', 'meena@review.test', 'second pass 2'));

        $id = $account('manager@review.test', role: 'manager');
        $browser->send('POST', '/admin/login', ['email' => 'manager@review.test', 'password' => 'first pass 1']);
        $token = Auth::issueToken($id, 'password_reset', 3600);
        same(200, $browser->send('POST', '/admin/password', ['current_password' => 'first pass 1', 'password' => 'second pass 2'])['status']);
        same(422, $reset($token, 'attacker pass'), 'staff');
    });

    test('create-admin on an existing account revokes its open link', static function () use ($account, $reset): void {
        $token = Auth::issueToken($account('owner@review.test', role: 'super_admin'), 'password_reset', 3600);
        putenv('ADMIN_PASSWORD=console pass 3');
        same(0, Console::run(['create-admin', '--name=Owner', '--email=owner@review.test']));
        putenv('ADMIN_PASSWORD');
        same(422, $reset($token, 'attacker pass'));
    });

    test('the e-mail confirmation link survives a new password', static function () use ($account): void {
        $id = $account('verify@review.test');
        $token = Auth::issueToken($id, 'email_verify', 3600);
        Auth::setPassword($id, 'second pass 2');
        same($id, Auth::consumeToken($token, 'email_verify'));
    });

    // ── Mail headers ────────────────────────────────────────

    test('a name never adds recipients', static function () use ($queueOne): void {
        Config::override(['mail.driver' => 'mail']);
        foreach (['victim1@example.com, victim2@example.org, Asha', 'victim1@example.com, आशा', 'Sharma, Rahul', "Asha\r\nBcc: victim1@example.com"] as $name) {
            SentMail::$messages = [];
            $queueOne('attacker@example.net', $name);
            same(['sent' => 1, 'failed' => 0], Mailer::sendQueued());
            same('attacker@example.net', SentMail::$messages[0]['to'], $name);
        }
        Config::override(['mail.driver' => 'log']);
    });

    test('an address with separators inside quotes is refused', static function (): void {
        foreach (['"victim1@example.com,"@example.net', '"\\ ,victim1@example.com,\\ "@example.net'] as $email) {
            throws('validation_failed', static fn () => Validator::check(['email' => $email], ['email' => 'required|email']));
        }
        same(["o'neil+books@example.in"], array_values(Validator::check(['email' => "O'Neil+books@example.in"], ['email' => 'required|email'])));
    });

    test('display names are quoted or encoded', static function (): void {
        $address = (new ReflectionMethod(Mailer::class, 'address'))->invoke(...);
        same('"Sharma, Rahul" <x@example.in>', $address(null, 'x@example.in', 'Sharma, Rahul'));
        same('"A \"B\" \\\\ C" <x@example.in>', $address(null, 'x@example.in', 'A "B" \\ C'));
        same('"Asha Bcc: a@b.in" <x@example.in>', $address(null, 'x@example.in', "Asha\r\nBcc: a@b.in"));
        same('x@example.in', $address(null, 'x@example.in', ''));
        $long = 'victim@example.com, ' . str_repeat('आशा वर्मा ', 10) . 'end';
        $header = $address(null, 'x@example.in', $long);
        check(!str_contains(strstr($header, ' <x@', true), '@') && !str_contains($header, ','), $header);
        same($long, mb_decode_mimeheader(strstr($header, ' <x@', true)));
        check(max(array_map('strlen', explode("\r\n", $header))) <= 90, 'an encoded word is too long');
    });

    // ── Mail queue ──────────────────────────────────────────

    test('a mail server that is down costs no attempts and ends the run', static function () use ($queueOne, $outbox): void {
        Db::exec('DELETE FROM notifications');
        Config::override(['mail.driver' => 'smtp', 'smtp.host' => '127.0.0.1', 'smtp.port' => '1']);
        $first = $queueOne();
        $second = Mailer::queue('ravi@example.in', null, ['subject' => 'Two', 'html' => '<body>x</body>']);
        same(['sent' => 0, 'failed' => 1], Mailer::sendQueued());
        same(0, Db::value('SELECT COUNT(*) FROM notifications'), 'a short break is no news');
        Db::exec('UPDATE email_outbox SET created_at = NOW() - INTERVAL 1 HOUR');
        for ($run = 1; $run <= 7; $run++) {
            same(['sent' => 0, 'failed' => 1], Mailer::sendQueued(), "run $run");
        }
        same([['queued', 0], ['queued', 0]], [$outbox($first), $outbox($second)]);
        same(1, Db::value('SELECT COUNT(*) FROM notifications'), 'staff hear about it once, not every minute');
        Config::override(['mail.driver' => 'log']);
        same(['sent' => 2, 'failed' => 0], Mailer::sendQueued());
    });

    test('a refused mail is tried again later and later, then staff are told', static function () use ($queueOne, $outbox): void {
        Db::exec('DELETE FROM notifications');
        Config::override(['mail.driver' => 'mail']);
        SentMail::$refuse = true;
        $id = $queueOne();
        Mailer::sendQueued();
        Mailer::sendQueued();
        same(['queued', 1], $outbox($id), 'the second try waits');
        for ($attempt = 2; $attempt <= 6; $attempt++) {
            Db::exec('UPDATE email_outbox SET next_at = NOW() WHERE id = ?', [$id]);
            Mailer::sendQueued();
        }
        same(['failed', 6], $outbox($id));
        same(1, Db::value("SELECT COUNT(*) FROM notifications WHERE title LIKE '%asha@example.in%'"));

        SentMail::$refuse = false;
        same(['sent' => 0, 'failed' => 0], Mailer::sendQueued());
        same(0, Console::run(['mail:retry']));
        same(['queued', 0], $outbox($id));
        same(['sent' => 1, 'failed' => 0], Mailer::sendQueued());
        Config::override(['mail.driver' => 'log']);
    });

    // ── Login and registration limits ───────────────────────

    test('wrong logins from one address do not lock the owner out', static function () use ($account, $login): void {
        Db::exec('DELETE FROM rate_limits');
        $account('shop.owner@review.test', role: 'super_admin');
        for ($i = 1; $i <= 5; $i++) {
            same(401, $login('203.0.113.66', 'shop.owner@review.test', 'wrong wrong', '/admin/login'));
        }
        same(429, $login('203.0.113.66', 'shop.owner@review.test', 'first pass 1', '/admin/login'), 'the guessing address is stopped');
        same(200, $login('198.51.100.7', 'shop.owner@review.test', 'first pass 1', '/admin/login'), 'the owner');
    });

    test('guessing one account from many addresses still ends', static function () use ($account, $login): void {
        Db::exec('DELETE FROM rate_limits');
        Config::override(['limits.login_per_account' => '10']);
        $account('spread@review.test');
        for ($i = 1; $i <= 10; $i++) {
            same(401, $login("203.0.113.$i", 'spread@review.test', 'wrong wrong'));
        }
        same(429, $login('203.0.113.99', 'spread@review.test', 'first pass 1'));
        Config::override(['limits.login_per_account' => '100']);
    });

    test('a new password lifts the lock on every address', static function () use ($account, $login, $reset): void {
        Db::exec('DELETE FROM rate_limits');
        $id = $account('locked@review.test');
        for ($i = 1; $i <= 9; $i++) {
            $status = $login('203.0.113.70', 'locked@review.test', 'wrong wrong');
        }
        same(429, $status);
        same(200, $reset(Auth::issueToken($id, 'password_reset', 3600), 'second pass 2'));
        same(200, $login('203.0.113.70', 'locked@review.test', 'second pass 2'));
    });

    test('a class behind one address can register and log in', static function () use ($account, $login): void {
        Db::exec('DELETE FROM rate_limits');
        $register = static fn (int $i): int => (new Browser('203.0.113.80'))->send('POST', '/auth/register', ['name' => 'Student', 'email' => "student$i@review.test", 'phone' => '9876543210', 'password' => 'student pass'])['status'];
        for ($i = 1; $i <= 12; $i++) {
            same(201, $register($i), "registration $i");
        }
        Config::override(['limits.register_per_ip' => '13']);
        same([201, 429], [$register(13), $register(14)], 'the limit can be set');
        Config::override(['limits.register_per_ip' => '60']);

        for ($i = 1; $i <= 32; $i++) {
            same(200, $login('203.0.113.80', 'student1@review.test', 'student pass'), "login $i");
        }
        for ($i = 1; $i <= 30; $i++) {
            same(401, $login('203.0.113.80', "nobody$i@review.test", 'wrong wrong'));
        }
        same(429, $login('203.0.113.80', 'student1@review.test', 'student pass'), 'failures still count');
    });

    test('limits treat an IPv6 network as one address', static function () use ($login): void {
        Db::exec('DELETE FROM rate_limits');
        for ($i = 1; $i <= 30; $i++) {
            same(401, $login('2001:db8:1:2::' . dechex($i), "v6-$i@review.test", 'wrong wrong'));
        }
        same(429, $login('2001:db8:1:2:ffff::1', 'v6-31@review.test', 'wrong wrong'));
        same(401, $login('2001:db8:1:3::1', 'v6-32@review.test', 'wrong wrong'), 'the neighbour');

        same(['2001:db8:1:2::', '203.0.113.5', '203.0.113.5', 'someone@x.in', '12'], array_map(RateLimiter::network(...), ['2001:DB8:1:2:3:4:5:6', '::ffff:203.0.113.5', '203.0.113.5', 'someone@x.in', '12']));
        RateLimiter::hit('v6', '2001:db8::1', 1, 60);
        throws('rate_limited', static fn () => RateLimiter::hit('v6', '2001:db8::2', 1, 60));
    });

    // ── Image resizer ───────────────────────────────────────

    test('the resizer never copies its own copies', static function (): void {
        $fetch = static fn (string $path): int => App::handle(new Request('GET', "/media/$path"))->status;
        $image = imagecreatetruecolor(400, 400);
        Image::saveWebp($image, Config::media('products/review-a.webp'), 80);
        same(200, $fetch('w160/products/review-a.webp'));
        foreach (['cache', 'Cache', 'CACHE'] as $folder) {
            same(404, $fetch("w160/$folder/w160/products/review-a.webp.webp"), $folder);
        }
        same(404, $fetch('w160/private/review-a.webp'), 'a folder that is not in the media library');
    });
}
