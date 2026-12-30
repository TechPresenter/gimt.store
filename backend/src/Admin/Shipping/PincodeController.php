<?php
declare(strict_types=1);

namespace Gimt\Admin\Shipping;

use Gimt\Admin\Common\ListQuery;
use Gimt\Admin\Common\Write;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Format;
use Gimt\Support\Money;

/** /admin/shipping/pincodes: exceptions per PIN code or its first digits; the longest match wins. */
final class PincodeController
{
    private const KEYS = ['uq_pincode_prefix' => ['prefix', 'There is already a rule for this PIN code.']];

    public function index(Request $request): Response
    {
        return ListQuery::from($request)->search('prefix', 'label')->sort(['prefix' => 'prefix'], 'prefix')->respond('*', 'pincode_rules', self::shape(...));
    }

    public function store(Request $request): Response
    {
        $row = $this->input($request);
        $id = Write::unique(self::KEYS, static fn (): int => Write::run($request, 'pincode.create', null, "Added the PIN code rule {$row['prefix']}", static fn (): int => Db::insert('pincode_rules', $row)));
        return Response::json(self::shape(Write::find('pincode_rules', $id, 'rule')), status: 201);
    }

    public function update(Request $request, int $id): Response
    {
        $row = $this->input($request->fill(Write::find('pincode_rules', $id, 'rule')));
        Write::unique(self::KEYS, static fn (): int => Write::run($request, 'pincode.update', $id, "Changed the PIN code rule {$row['prefix']}", static fn (): int => Db::update('pincode_rules', $row, ['id' => $id])));
        return Response::json(self::shape(Write::find('pincode_rules', $id, 'rule')));
    }

    public function destroy(Request $request, int $id): Response
    {
        $prefix = Write::find('pincode_rules', $id, 'rule')['prefix'];
        Write::run($request, 'pincode.delete', $id, "Deleted the PIN code rule $prefix", static fn (): int => Db::delete('pincode_rules', ['id' => $id]));
        return Response::json(['ok' => true]);
    }

    private function input(Request $request): array
    {
        $input = $request->validate([
            'prefix' => 'required|string',
            'label' => 'string|max:100',
            'is_serviceable' => 'bool',
            'cod_available' => 'bool',
            'extra_charge' => 'numeric|min:0|max:10000|default:0',
            'extra_days' => 'int|min:0|max:60|default:0',
        ]);
        if (!preg_match('/^[1-9]\d{0,5}$/', $input['prefix'])) {
            throw ApiException::validation(['prefix' => 'Enter a PIN code or its first digits, for example 110 or 110001.']);
        }
        $input['extra_charge'] = Money::decimal(Money::paise($input['extra_charge']));
        return $input;
    }

    /** PincodeRule */
    private static function shape(array $row): array
    {
        return [
            'is_serviceable' => (bool) $row['is_serviceable'],
            'cod_available' => (bool) $row['cod_available'],
            'extra_charge' => Format::money($row['extra_charge']),
        ] + $row;
    }
}
