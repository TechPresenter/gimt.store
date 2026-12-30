<?php
declare(strict_types=1);

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Core\RateLimiter;
use Gimt\Support\Counter;
use Gimt\Support\Settings;
use Gimt\Support\Slug;

test('session settings', static function (): void {
    same('+05:30', Db::value('SELECT @@session.time_zone'));
    check(str_contains(Db::value('SELECT @@session.sql_mode'), 'STRICT_ALL_TABLES'), 'strict mode is off');
    same(date('Y-m-d H:i'), substr(Db::value('SELECT NOW()'), 0, 16));
    check(Db::value('SELECT @@session.wait_timeout') >= 1800, 'the server hangs up while a job waits for another website');
});

test('a kept connection is used again and carries nothing over', static function (): void {
    $name = Config::str('db.name');
    $id = static fn (PDO $pdo): int => (int) $pdo->query('SELECT CONNECTION_ID()')->fetchColumn();
    $kept = Db::connect($name, true);
    $first = $id($kept);
    $kept->exec("SET time_zone = '+00:00'");
    $kept->beginTransaction();
    $kept->exec("INSERT INTO counters (name, value) VALUES ('left-open', 1)");
    $kept = null;
    $again = Db::connect($name, true);
    same($first, $id($again), 'another connection was opened');
    check($id(Db::connect($name)) !== $first, 'a separate connection was asked for');
    same('+05:30', $again->query('SELECT @@session.time_zone')->fetchColumn());
    same(null, Db::value("SELECT value FROM counters WHERE name = 'left-open'"));
});

test('a lock shows the row as it is now, also when it changed since the transaction began', static function (): void {
    Counter::next('changed');
    $other = Db::connect(Config::str('db.name'));
    Db::tx(static function () use ($other): void {
        same(1, Db::value("SELECT value FROM counters WHERE name = 'changed'"));
        $other->exec("UPDATE counters SET value = 5 WHERE name = 'changed'");
        same(5, Db::value("SELECT value FROM counters WHERE name = 'changed' FOR UPDATE"));
        Db::exec("UPDATE counters SET value = value + 1 WHERE name = 'changed'");
    });
    same(6, Db::value("SELECT value FROM counters WHERE name = 'changed'"));
});

test('nested transactions roll back on their own', static function (): void {
    $ran = 0;
    Db::tx(static function () use (&$ran): void {
        Counter::next('outer');
        Db::afterCommit(static function () use (&$ran): void {
            $ran++;
        });
        try {
            Db::tx(static function (): void {
                Counter::next('inner');
                throw new RuntimeException('stop');
            });
        } catch (RuntimeException) {
        }
        same(0, $ran, 'afterCommit ran early');
    });
    same([1, null, 1], [Db::value("SELECT value FROM counters WHERE name = 'outer'"), Db::value("SELECT value FROM counters WHERE name = 'inner'"), $ran]);
});

test('a deadlock is retried once', static function (): void {
    $attempts = 0;
    Db::tx(static function () use (&$attempts): void {
        if (++$attempts === 1) {
            $e = new PDOException('deadlock');
            $e->errorInfo = ['40001', 1213, 'deadlock'];
            throw $e;
        }
    });
    same(2, $attempts);
});

test('writes need a condition and clean identifiers', static function (): void {
    foreach ([static fn () => Db::delete('users', []), static fn () => Db::update('users', ['name` = 1 --' => 'x'], ['id' => 1])] as $bad) {
        try {
            $bad();
            check(false, 'an unsafe write was accepted');
        } catch (InvalidArgumentException) {
        }
    }
    same([], Db::all('SELECT id FROM users WHERE id IN (' . Db::in([]) . ')'));
});

test('document numbers', static function (): void {
    same(['GIMT1001', 'GIMT1002', 'BQ1001', 'PO1001'], [Counter::orderNumber(), Counter::orderNumber(), Counter::quoteNumber(), Counter::purchaseNumber()]);
    same('GS/2026-27/000001', Counter::invoiceNumber(new DateTimeImmutable('2026-04-01')));
    same('GS/2026-27/000002', Counter::invoiceNumber(new DateTimeImmutable('2027-03-31')));
    same('GS/2027-28/000001', Counter::invoiceNumber(new DateTimeImmutable('2027-04-01')));
    same('2099-00', Counter::financialYear(new DateTimeImmutable('2099-12-01')));
});

test('a rolled-back number is used again', static function (): void {
    try {
        Db::tx(static function (): void {
            same('GIMT1003', Counter::orderNumber());
            throw new RuntimeException('stop');
        });
    } catch (RuntimeException) {
    }
    same('GIMT1003', Counter::orderNumber());
});

test('rate limits count, block, expire and clear', static function (): void {
    Db::exec('DELETE FROM rate_limits');
    for ($i = 0; $i < 3; $i++) {
        RateLimiter::hit('t', 'Someone@x.in', 3, 60);
    }
    $e = throws('rate_limited', static fn () => RateLimiter::hit('t', 'someone@x.in', 3, 60));
    check((int) $e->headers['Retry-After'] >= 58 && (int) $e->headers['Retry-After'] <= 60, 'Retry-After is off');
    check(RateLimiter::allow('t', 'other', 3, 60), 'another identity was blocked');
    Db::exec('UPDATE rate_limits SET reset_at = NOW() - INTERVAL 1 SECOND');
    RateLimiter::hit('t', 'someone@x.in', 3, 60);
    same(1, Db::value('SELECT MAX(hits) FROM rate_limits'));
    RateLimiter::clear('t', 'someone@x.in');
    same(1, Db::value('SELECT COUNT(*) FROM rate_limits'));
});

test('file cache keeps, expires and flushes groups', static function (): void {
    FileCache::set('a:1', ['x' => 1], 60);
    FileCache::set('a:2', 'old', -1);
    FileCache::set('b:1', 'b', 60);
    same([['x' => 1], null, 'b'], [FileCache::get('a:1'), FileCache::get('a:2'), FileCache::get('b:1')]);
    same('new', FileCache::remember('a:2', 60, static fn (): string => 'new'));
    FileCache::flush('a');
    same([null, null, 'b'], [FileCache::get('a:1'), FileCache::get('a:2'), FileCache::get('b:1')]);
});

test('file cache: a change while something is worked out does not leave the old value behind', static function (): void {
    foreach ([static fn () => FileCache::flush('a'), static fn () => FileCache::forget('a:3'), static fn () => FileCache::flush()] as $drop) {
        FileCache::remember('a:3', 60, static function () use ($drop): string {
            $drop(); // Somebody saves at this moment.
            return 'read before';
        });
        same('read after', FileCache::remember('a:3', 60, static fn (): string => 'read after'));
        same('read after', FileCache::remember('a:3', 60, static fn (): string => 'worked out twice'));
        FileCache::forget('a:3');
    }
});

test('settings merge, validate and flush', static function (): void {
    same(['cod_fee', 'seller'], Settings::update(['seller' => ['state' => 'Haryana'], 'cod_fee' => 40, 'free_shipping_above' => 499, 'made_up' => 1]));
    same(['Haryana', 'GIMT.Store', 40], [Settings::get('seller.state'), Settings::get('seller.name'), Settings::get('cod_fee')]);
    check(!array_key_exists('seller', Settings::site()) && !array_key_exists('cod_fee', Settings::site()), 'private settings leaked');
    same('', Settings::get('social.x'));
    Settings::update(['whatsapp' => '919625446477', 'social' => ['x' => 'https://x.com/gimt']]);
    same('+919625446477', Settings::get('whatsapp'));
    Settings::update(['whatsapp' => '+44 7911 123456']);
    same('+447911123456', Settings::get('whatsapp'));
    same(['whatsapp'], array_keys(throws('validation_failed', static fn () => Settings::update(['whatsapp' => '12345']))->fields));
    Settings::update(['whatsapp' => '', 'social' => ['x' => '']]);
    same([null, ''], [Settings::get('whatsapp'), Settings::get('social.x')]);
    same(['return_window_days'], array_keys(throws('validation_failed', static fn () => Settings::update(['return_window_days' => 500]))->fields));
    same(0, Db::value("SELECT is_public FROM settings WHERE setting_key = 'cod_fee'"));
});

test('slugs are readable and unique', static function (): void {
    same('lucents-general-knowledge-2026', Slug::make("Lucent's General Knowledge 2026"));
    same('samanya-gyan', Slug::make('सामान्य ज्ञान'));
    same('hindi-kitab', Slug::make('हिंदी किताब'));
    same('cafe-and-resume', Slug::make('Café & Résumé'));
    same('item', Slug::make('!!!'));
    makeProduct(['slug' => 'indian-polity']);
    $second = makeProduct(['slug' => 'indian-polity-2']);
    same('indian-polity-3', Slug::unique('products', 'Indian Polity'));
    same('indian-polity-2', Slug::unique('products', 'Indian Polity', $second));
});
