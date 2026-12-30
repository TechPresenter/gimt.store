<?php
declare(strict_types=1);

use Gimt\Core\Crypto;

test('secrets come back only with the same context and an unchanged value', static function (): void {
    $sealed = Crypto::encrypt('गुप्त key', 'cashfree');
    same('गुप्त key', Crypto::decrypt($sealed, 'cashfree'));
    check($sealed !== Crypto::encrypt('गुप्त key', 'cashfree'), 'every encryption looks different');
    foreach ([[$sealed, 'smtp'], [substr_replace($sealed, $sealed[30] === 'A' ? 'B' : 'A', 30, 1), 'cashfree'], ['x', 'cashfree']] as [$value, $context]) {
        try {
            Crypto::decrypt($value, $context);
            check(false, 'a wrong context or changed value is refused');
        } catch (RuntimeException) {
            check(true, 'refused');
        }
    }
});

test('signatures are tied to their purpose', static function (): void {
    $signature = Crypto::sign('/shop', 'email-click');
    check(Crypto::isSigned('/shop', 'email-click', $signature), 'valid');
    check(!Crypto::isSigned('/shop', 'email-open', $signature), 'other purpose');
    check(!Crypto::isSigned('/cart', 'email-click', $signature), 'other text');
});
