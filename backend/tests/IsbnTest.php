<?php
declare(strict_types=1);

use Gimt\Support\Isbn;

test('normalises and validates', static function (): void {
    same('9780306406157', Isbn::normalise(' ISBN-13: 978-0-306-40615-7'));
    same(null, Isbn::normalise('0-306-40615-X'));
    same('0306406152', Isbn::normalise('0-306-40615-2'));
    same('080442957X', Isbn::normalise('0-8044-2957-x'));
    same(null, Isbn::normalise('9780306406158'));
    same(null, Isbn::normalise('1234567890123'));
    same(null, Isbn::normalise('hello'));
    same(null, Isbn::normalise(''));
});

test('converts both ways', static function (): void {
    same('9780306406157', Isbn::to13('0306406152'));
    same('0306406152', Isbn::to10('9780306406157'));
    same('080442957X', Isbn::to10(Isbn::to13('080442957X')));
    same(null, Isbn::to10('9791034300334'));
});

test('invented numbers of the sample books are not shown', static function (): void {
    same(null, Isbn::shown('9789399900375'));
    same(null, Isbn::shown(Isbn::to10('9789399910596')));
    same(null, Isbn::shown(null));
    same('9780306406157', Isbn::shown('9780306406157'));
    same('0306406152', Isbn::shown('0306406152'));
    same('9789399900382', Isbn::shown('9789399900382'));
});
