<?php
declare(strict_types=1);

namespace Gimt\Admin\Shipping;

use Gimt\Admin\Common\ContentChange;
use Gimt\Admin\Common\ListQuery;
use Gimt\Admin\Common\Write;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Format;
use Gimt\Support\Money;

/** /admin/shipping/methods */
final class MethodController
{
    /** Free delivery and the cart estimate are tied to this code. */
    private const STANDARD = 'standard';
    private const KEYS = ['uq_shipping_code' => ['code', 'Another shipping method already uses this code.']];

    public function index(Request $request): Response
    {
        return ListQuery::from($request)->search('name', 'code')->sort(['order' => 'sort_order, id'], 'order')->respond('*', 'shipping_methods', self::shape(...));
    }

    public function store(Request $request): Response
    {
        $row = $this->input($request);
        $id = Write::unique(self::KEYS, static fn (): int => Write::run($request, 'shipping_method.create', null, "Added the shipping method {$row['name']}", static fn (): int => Db::insert('shipping_methods', $row)));
        ContentChange::published();
        return Response::json(self::shape(Write::find('shipping_methods', $id, 'shipping method')), status: 201);
    }

    public function update(Request $request, int $id): Response
    {
        $method = Write::find('shipping_methods', $id, 'shipping method');
        $row = $this->input($request->fill($method));
        if ($method['code'] === self::STANDARD && $row['code'] !== self::STANDARD) {
            throw ApiException::validation(['code' => 'The code of the standard method cannot change.']);
        }
        Write::unique(self::KEYS, fn () => Write::run($request, 'shipping_method.update', $id, "Changed the shipping method {$row['name']}", function () use ($row, $id): void {
            Db::update('shipping_methods', $row, ['id' => $id]);
            $this->keepOneActive();
        }));
        ContentChange::published();
        return Response::json(self::shape(Write::find('shipping_methods', $id, 'shipping method')));
    }

    public function destroy(Request $request, int $id): Response
    {
        $method = Write::find('shipping_methods', $id, 'shipping method');
        if ($method['code'] === self::STANDARD) {
            throw ApiException::conflict('The standard method cannot be deleted. You can switch it off.');
        }
        Write::run($request, 'shipping_method.delete', $id, "Deleted the shipping method {$method['name']}", function () use ($id): void {
            Db::delete('shipping_methods', ['id' => $id]);
            $this->keepOneActive();
        });
        ContentChange::published();
        return Response::json(['ok' => true]);
    }

    private function input(Request $request): array
    {
        $input = $request->validate([
            'code' => 'required|slug|max:30',
            'name' => 'required|string|max:80',
            'description' => 'string|max:200',
            'base_charge' => 'required|numeric|min:0|max:10000',
            'base_weight_grams' => 'required|int|min:1|max:100000',
            'per_500g_charge' => 'required|numeric|min:0|max:10000',
            'free_above' => 'numeric|min:0',
            'eta_min_days' => 'required|int|min:0|max:60',
            'eta_max_days' => 'required|int|min:0|max:60',
            'sort_order' => 'int|default:0',
            'is_active' => 'bool',
        ]);
        if ($input['eta_max_days'] < $input['eta_min_days']) {
            throw ApiException::validation(['eta_max_days' => 'This must not be less than the shortest delivery time.']);
        }
        foreach (['base_charge', 'per_500g_charge', 'free_above'] as $amount) {
            $input[$amount] = $input[$amount] === null ? null : Money::decimal(Money::paise($input[$amount]));
        }
        return $input;
    }

    private function keepOneActive(): void
    {
        if (Db::value('SELECT COUNT(*) FROM shipping_methods WHERE is_active = 1') === 0) {
            throw ApiException::conflict('At least one shipping method must stay active, or customers cannot order.');
        }
    }

    /** AdminShippingMethod */
    private static function shape(array $row): array
    {
        return [
            'base_charge' => Format::money($row['base_charge']),
            'per_500g_charge' => Format::money($row['per_500g_charge']),
            'free_above' => Format::money($row['free_above']),
            'is_active' => (bool) $row['is_active'],
        ] + $row;
    }
}
