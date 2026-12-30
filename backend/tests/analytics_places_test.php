<?php
declare(strict_types=1);

require_once __DIR__ . '/analytics_fixtures.php';

use Gimt\Admin\Analytics\CountingController;
use Gimt\Analytics\LocationFile;
use Gimt\Analytics\Mmdb;
use Gimt\Analytics\Places;
use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\Request;

/** Writes a file and returns its path. */
function written(string $content, string $name = 'test.mmdb'): string
{
    file_put_contents($path = Config::storage($name), $content);
    return $path;
}

test('files of every record size are read, for IPv4 and IPv6', static function (): void {
    $places = ['203.0.113.0/24' => place('IN', 'Bihar', 'Patna'), '203.0.113.128/25' => place('IN', 'Bihar', 'Gaya'), '198.51.0.0/16' => place('NP'), '2001:db8::/32' => place('DE', 'Berlin', 'Berlin')];
    foreach ([[24, 0], [28, 0], [32, 0], [24, 3000], [28, 530_000], [32, 530_000]] as [$size, $padding]) {
        $file = Mmdb::open(written(mmdb($places, ['record_size' => $size, 'padding' => $padding])));
        $city = static fn (string $ip): ?string => $file->find($ip)['city']['names']['en'] ?? null;
        same(['Patna', 'Gaya', '', 'Berlin', 'Patna', null, null, null], array_map($city, ['203.0.113.7', '203.0.113.200', '198.51.100.1', '2001:db8:1::1', '::ffff:203.0.113.7', '8.8.8.8', '2001:db9::1', 'nonsense']), "size $size, padding $padding");
        same(25.6, $file->find('203.0.113.7')['location']['latitude']);
        same('DBIP-City-Lite', $file->metadata['database_type']);
    }
    $old = Mmdb::open(written(mmdb(['203.0.113.0/24' => place('IN')], ['ip_version' => 4, 'record_size' => 24])));
    same(['IN', null], [$old->find('203.0.113.7')['country']['iso_code'], $old->find('2001:db8::1')]);
});

test('every type of the format is understood', static function (): void {
    $raw = static fn (int $type, string $bytes): RawValue => new RawValue(mmdbControl($type, strlen($bytes)) . $bytes);
    $long = str_repeat('x', 300);
    $all = [
        'double' => -1.5, 'bytes' => $raw(4, "\0\xFF"), 'uint16' => $raw(5, "\x01\x02"), 'uint32' => 4_294_967_295, 'zero' => 0, 'int32' => $raw(8, "\xFF\xFF\xFF\xFE"), 'small int32' => $raw(8, "\x05"),
        'uint64' => $raw(9, "\x01\0\0\0\0"), 'big uint64' => $raw(9, str_repeat("\xFF", 8)), 'uint128' => $raw(10, "\x01" . str_repeat("\0", 15)), 'list' => [1, 'two', true, false], 'float' => $raw(15, pack('G', 0.5)), 'long' => $long, 'very long' => str_repeat('y', 66_000), 'empty' => '',
    ];
    $read = Mmdb::open(written(mmdb(['1.0.0.0/8' => $all])))->find('1.2.3.4');
    same(['double' => -1.5, 'bytes' => "\0\xFF", 'uint16' => 258, 'uint32' => 4_294_967_295, 'zero' => 0, 'int32' => -2, 'small int32' => 5, 'uint64' => 4_294_967_296, 'big uint64' => '0xffffffffffffffff', 'uint128' => '0x01' . str_repeat('00', 15), 'list' => [1, 'two', true, false], 'float' => 0.5, 'long' => $long, 'empty' => ''], array_diff_key($read, ['very long' => 1]));
    same(66_000, strlen($read['very long']));
});

test('a damaged file never brings the server down', static function (): void {
    $good = mmdb(['203.0.113.0/24' => place('IN', 'Bihar', 'Patna'), '1.0.0.0/8' => place('US')]);
    $longest = 0;
    mt_srand(7);
    // Time of the processor: the clock would also count how busy the computer is.
    $worked = static function (): float {
        $used = getrusage();
        return $used['ru_utime.tv_sec'] + $used['ru_utime.tv_usec'] / 1e6;
    };
    for ($i = 0; $i < 400; $i++) {
        $bad = $i % 2 === 0 ? substr($good, 0, mt_rand(0, strlen($good) - 1)) : $good;
        for ($n = 0; $i % 2 === 1 && $n < 4; $n++) {
            $bad[mt_rand(0, strlen($bad) - 1)] = chr(mt_rand(0, 255));
        }
        $path = written($bad, 'damaged.mmdb');
        $start = $worked();
        try {
            $file = Mmdb::open($path);
            $file->find('203.0.113.7');
            $file->find('2001:db8::1');
        } catch (RuntimeException) {
            // said clearly; anything else, also a warning, fails the test
        }
        $longest = max($longest, $worked() - $start);
    }
    $loop = new RawValue("\x20\x00"); // points at itself
    foreach ([$loop, new RawValue(mmdbControl(7, 65_000)), new RawValue(chr(0) . chr(5)), new RawValue(mmdbControl(3, 2) . 'ab')] as $record) {
        try {
            Mmdb::open(written(mmdb(['1.0.0.0/8' => $record]), 'damaged.mmdb'))->find('1.2.3.4');
            check(false, 'a damaged record was read');
        } catch (RuntimeException $e) {
            check(str_contains($e->getMessage(), 'damaged'), $e->getMessage());
        }
    }
    check($longest < 0.2, "it takes no time either: $longest s");
});

test('without a file the time zone tells the country', static function (): void {
    same(null, LocationFile::describe());
    foreach (['Asia/Kolkata' => 'IN', 'Asia/Calcutta' => 'IN', 'Asia/Kathmandu' => 'NP', 'Asia/Katmandu' => 'NP', 'Europe/Berlin' => 'DE', 'America/New_York' => 'US', 'UTC' => '', 'GMT' => '', 'Mars/Base' => '', '' => '', '../../etc' => ''] as $zone => $country) {
        same(['country' => $country, 'region' => '', 'city' => ''], Places::of('203.0.113.7', $zone), $zone);
    }
    same(['Patna, Bihar', 'Bihar', 'India', 'Unknown place', 'Delhi'], [Places::label('IN', 'Bihar', 'Patna'), Places::label('IN', 'Bihar', ''), Places::label('IN', '', ''), Places::label('', '', ''), Places::label('IN', 'Delhi', 'Delhi')]);
});

test('an uploaded file is used at once, packed or not, and replaces the old one only when it can be read', static function (): void {
    $chief = signIn('super_admin');
    $upload = static function (string $content) use ($chief): array {
        $file = ['name' => 'x.mmdb', 'type' => '', 'tmp_name' => written($content, 'upload.tmp'), 'error' => UPLOAD_ERR_OK, 'size' => strlen($content)];
        $request = new Request('POST', '/api/v1/admin/analytics/location', [], [], [], [], ['file' => $file], '', '203.0.113.5');
        $request->admin = Db::one('SELECT * FROM users WHERE id = ?', [userOf($chief)]);
        return json_decode((new CountingController())->upload($request)->content(), true)['data']['location'];
    };
    $first = $upload(mmdb(['203.0.113.0/24' => place('IN', 'Bihar', 'Patna'), '5.0.0.0/8' => place('IN')]));
    same(['DB-IP City Lite', date(DATE_ATOM, 1_764_547_200), true, ['text' => 'IP Geolocation by DB-IP', 'url' => 'https://db-ip.com']], [$first['name'], $first['built_at'], $first['has_cities'], $first['credit']]);
    same(['country' => 'IN', 'region' => 'Bihar', 'city' => 'Patna'], Places::of('203.0.113.7', 'Europe/Berlin'));
    same('DE', Places::of('8.8.8.8', 'Europe/Berlin')['country'], 'an address the file does not know');

    $packed = gzencode(mmdb(['203.0.113.0/24' => place('IN', 'Bihar', 'Gaya'), '5.0.0.0/8' => place('IN')], ['database_type' => 'GeoLite2-City']));
    $second = $upload($packed);
    same('GeoLite2 City', $second['name']);
    check(str_contains($second['credit']['text'], 'MaxMind'), 'the licence of the other file');
    same('Gaya', Places::of('203.0.113.7', '')['city']);
    same(1, count(glob(Config::storage('location/*'))), 'the old file and the parts are gone');

    foreach (['a picture' => "\x89PNG" . str_repeat('x', 5000), 'half a file' => substr($packed, 0, intdiv(strlen($packed), 2)), 'no countries' => mmdb(['5.0.0.0/8' => ['autonomous_system_number' => 1]]), 'a table' => "country,city\nIN,Patna\n"] as $what => $content) {
        $error = throws('validation_failed', static fn (): array => $upload($content));
        check(str_contains($error->fields['file'], 'could not be read'), $what);
        same('Gaya', Places::of('203.0.113.7', '')['city'], "$what does not replace the file");
    }
    same(1, count(glob(Config::storage('location/*'))));

    $answer = $chief->send('DELETE', '/admin/analytics/location');
    same([200, null], [$answer['status'], $answer['data']['location']]);
    same('', Places::of('203.0.113.7', '')['city']);
    same(403, signIn('manager')->send('DELETE', '/admin/analytics/location')['status']);
});

test('the server fetches the file of this month, or of the month before', static function (): void {
    $files = Config::storage('stub');
    mkdir($files);
    $port = startStub(static fn (int $port): array => ['-S', "127.0.0.1:$port", __DIR__ . '/analytics_places_stub.php'], ['STUB_FILES' => $files]);
    Config::override(['location.url' => "http://127.0.0.1:$port/dbip-city-lite-%s.mmdb.gz"]);
    [$now, $before] = array_map(static fn (string $month): string => 'dbip-city-lite-' . date('Y-m', strtotime($month)) . '.mmdb.gz', ['first day of this month', 'first day of last month']);
    $chief = signIn('super_admin');
    $fetch = static fn (): array => $chief->send('POST', '/admin/analytics/location/fetch');

    $answer = $fetch();
    same(409, $answer['status'], 'neither month');
    check(str_contains($answer['error']['message'], 'db-ip.com did not send'), $answer['error']['message']);
    file_put_contents("$files/$before", gzencode(mmdb(['203.0.113.0/24' => place('IN', 'Bihar', 'Patna'), '5.0.0.0/8' => place('IN')])));
    same('DB-IP City Lite', $fetch()['data']['location']['name'] ?? null, 'the month before');
    same("$now\n$before\n$now\n$before\n", file_get_contents("$files/asked.txt"));

    file_put_contents("$files/$now.short", substr(file_get_contents("$files/$before"), 0, 90));
    same(200, $fetch()['status'], 'a file that breaks off is not used, the one before is');
    same('Patna', Places::of('203.0.113.7', '')['city']);
    unlink("$files/$now.short");
    file_put_contents("$files/$now", gzencode(mmdb(['203.0.113.0/24' => place('IN', 'Bihar', 'Gaya'), '5.0.0.0/8' => place('IN')])));
    $fetch();
    same('Gaya', Places::of('203.0.113.7', '')['city']);

    $lock = fopen(Config::storage('location/fetch.lock'), 'c');
    flock($lock, LOCK_EX);
    check(str_contains($fetch()['error']['message'], 'already'), 'pressed twice');
    fclose($lock);
    same(403, signIn('manager')->send('POST', '/admin/analytics/location/fetch')['status']);
    same(['location/' . basename(glob(Config::storage('location/*.mmdb'))[0]), 'location/fetch.lock'], array_map(static fn (string $file): string => 'location/' . basename($file), glob(Config::storage('location/*'))));
    LocationFile::delete();
});
