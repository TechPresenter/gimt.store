<?php
declare(strict_types=1);

use Gimt\Core\Validator;

test('returns only declared fields, cleaned', static function (): void {
    $out = Validator::check(
        ['name' => "  Asha\r\nBcc: x@y.z ", 'email' => ' Asha@Example.COM ', 'phone' => '+91 98765-43210', 'role' => 'super_admin'],
        ['name' => 'required|string|max:120', 'email' => 'required|email', 'phone' => 'required|phone', 'note' => 'text', 'agree' => 'bool', 'qty' => 'int|default:1', 'tags' => 'array'],
    );
    same(['name' => 'Asha Bcc: x@y.z', 'email' => 'asha@example.com', 'phone' => '9876543210', 'note' => null, 'agree' => false, 'qty' => 1, 'tags' => []], $out);
});

test('reports every bad field', static function (): void {
    $e = throws('validation_failed', static fn () => Validator::check(
        ['email' => 'nope', 'phone' => '12345', 'pin' => '012345', 'gstin' => '27AAPFU0939F1ZX', 'n' => '2.5', 'kind' => 'other', 'date' => '2026-02-30', 'isbn' => '123', 'agree' => 'maybe', 'long' => str_repeat('x', 6), 'arr' => 'x', 'obj' => ['a']],
        ['name' => 'required|string', 'email' => 'email', 'phone' => 'phone', 'pin' => 'pincode', 'gstin' => 'gstin', 'n' => 'int', 'kind' => 'in:school,college', 'date' => 'date', 'isbn' => 'isbn', 'agree' => 'bool', 'long' => 'string|max:5', 'arr' => 'array', 'obj' => 'string'],
    ));
    same(['name', 'email', 'phone', 'pin', 'gstin', 'n', 'kind', 'date', 'isbn', 'agree', 'long', 'arr', 'obj'], array_keys($e->fields));
});

test('accepts good Indian identifiers, numbers and dates', static function (): void {
    same(
        ['gstin' => '27AAPFU0939F1ZV', 'pin' => '110001', 'price' => 1299.5, 'qty' => 3, 'on' => '2026-12-31', 'at' => '2026-12-31 05:30:00', 'url' => '/offers', 'site' => 'https://ncert.nic.in/'],
        Validator::check(
            ['gstin' => '27aapfu0939f1zv', 'pin' => '110 001', 'price' => '1,299.50', 'qty' => 3.0, 'on' => '2026-12-31', 'at' => '2026-12-31T00:00:00Z', 'url' => '/offers', 'site' => 'https://ncert.nic.in/'],
            ['gstin' => 'gstin', 'pin' => 'pincode', 'price' => 'numeric|min:0', 'qty' => 'int', 'on' => 'date', 'at' => 'datetime', 'url' => 'url', 'site' => 'url'],
        ),
    );
    foreach (['javascript:alert(1)', '//evil.example', '/\\evil.example', 'ftp://x.example'] as $bad) {
        throws('validation_failed', static fn () => Validator::check(['u' => $bad], ['u' => 'url']));
    }
});

test('limits numbers by value and lists by count', static function (): void {
    same(['qty' => 'Must be 1 or more.'], throws('validation_failed', static fn () => Validator::check(['qty' => 0], ['qty' => 'int|min:1']))->fields);
    same(['ids' => 'No more than 2 are allowed.'], throws('validation_failed', static fn () => Validator::check(['ids' => [1, 2, 3]], ['ids' => 'array|max:2', 'ids.*' => 'int']))->fields);
    throws('validation_failed', static fn () => Validator::check(['qty' => 99999999999], ['qty' => 'int']));
});

test('checks nested lists and objects', static function (): void {
    $rules = ['items' => 'required|array|min:1|max:50', 'items.*.product_id' => 'required|int|min:1', 'items.*.qty' => 'required|int|min:1', 'address' => 'array', 'address.city' => 'required|string', 'tags.*' => 'string|max:5'];
    same(
        ['items' => [['product_id' => 4, 'qty' => 2]], 'address' => ['city' => 'Delhi'], 'tags' => ['a', 'b']],
        Validator::check(['items' => [['product_id' => '4', 'qty' => 2, 'price' => 1]], 'address' => ['city' => 'Delhi', 'x' => 1], 'tags' => ['a', 'b']], $rules),
    );
    same(null, Validator::check(['items' => [['product_id' => 1, 'qty' => 1]]], $rules)['address']);
    $e = throws('validation_failed', static fn () => Validator::check(['items' => [['product_id' => 1, 'qty' => 0], 'x', []], 'address' => ['city' => ''], 'tags' => ['abcdef']], $rules));
    same(['items.0.qty', 'items.1', 'items.2', 'address.city', 'tags.0'], array_keys($e->fields));
});

test('partial mode only looks at what was sent', static function (): void {
    same(['phone' => '9876543210'], Validator::check(['phone' => '9876543210', 'other' => 1], ['name' => 'required|string', 'phone' => 'phone', 'agree' => 'bool'], partial: true));
    throws('validation_failed', static fn () => Validator::check(['name' => ''], ['name' => 'required|string'], partial: true));
});
