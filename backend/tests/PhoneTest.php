<?php
declare(strict_types=1);

use Gimt\Core\Config;
use Gimt\Support\Phone;

test('Indian numbers are stored as 10 digits, others with their code', static function (): void {
    $stored = [
        '98765 43210' => '9876543210', '098765-43210' => '9876543210', '+91 98765 43210' => '9876543210', '0091 9876543210' => '9876543210', "\u{202A}+91 98765\u{00A0}43210\u{202C}" => '9876543210',
        '+1 (415) 555-0100' => '+14155550100', '+44 07911 123456' => '+447911123456', '0044 7911 123456' => '+447911123456', '+977 984-1234567' => '+9779841234567', '+971 50 123 4567' => '+971501234567',
        '+39 312 345 6789' => '+393123456789', '+225 01 23 45 67 89' => '+2250123456789', '+7 8 701 234 5678' => '+77012345678',
        '5876543210' => null, '98765' => null, '+44 7911 12345' => null, '+999 123456789' => null, '98765 43210 ext 5' => null, '' => null, '+' => null, "9876543210' OR 1=1" => null, '7845/2026' => null, '98765 43210 / 98111 22222' => null,
        'tel:+919876543210' => '9876543210', 'Mob: 98765 43210,' => '9876543210', '98765 43210 (Asha)' => '9876543210', 'Dubai +971 50 123 4567' => '+971501234567',
    ];
    foreach ($stored as $typed => $phone) {
        same($phone, Phone::parse((string) $typed), "read $typed");
    }
});

test('a number of every country is stored as written, in at most 20 characters', static function (): void {
    foreach (Phone::countries() as $country => $row) {
        [$code, , $lengths] = $row;
        // A country with a fourth value shares its code with a larger one, which is tested itself.
        foreach ($country === 'IN' || isset($row[3]) ? [] : $lengths as $length) {
            $phone = "+$code" . str_repeat('2', $length);
            same([$phone, $phone], [Phone::parse($phone), Phone::e164($phone)], $country);
            check(strlen($phone) <= 20, $country);
        }
    }
});

test('an order is found with every usual form of its number, and with no other', static function (): void {
    foreach (['+971501234567' => ['+971501234567', '971501234567', '050 123 4567', '501234567', '00971 50 123 4567'], '+2250123456789' => ['+225 01 23 45 67 89', '0123456789', '2250123456789'], '9876543210' => ['919876543210', '098765 43210', '+91-98765-43210']] as $stored => $forms) {
        foreach ($forms as $form) {
            check(Phone::isSame((string) $stored, $form), "$stored as $form");
        }
        foreach (['', '0', '+', '567', '71501234567', '876543210', '+44 501234567', '19876543210'] as $other) {
            check(!Phone::isSame((string) $stored, $other), "$stored is not $other");
        }
    }
});

test('the shop itself may have a landline for WhatsApp', static function (): void {
    $numbers = ['919876543210' => '+919876543210', '0120 456 7890' => '+911204567890', '+91 (0)11 2345 6789' => '+911123456789', '911123456789' => '+911123456789', '+44 7911 123456' => '+447911123456', '12345' => null, '+91 12345' => null, '+44 123' => null];
    foreach ($numbers as $typed => $stored) {
        same($stored, Phone::ownNumber((string) $typed), "read $typed");
    }
});

test('the shop has the same table of countries', static function (): void {
    $shop = Config::root('../frontend/src/lib/phone-countries.json');
    if (is_file($shop)) {
        same(sha1_file(Config::root('config/phone-countries.json')), sha1_file($shop), 'run tools/phone-data.mjs');
    }
});
