<?php
declare(strict_types=1);

namespace Gimt\Admin\Offers;

use Gimt\Admin\Common\ContentChange;
use Gimt\Admin\Common\ListQuery;
use Gimt\Admin\Common\Write;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Design\References;
use Gimt\Support\Format;
use Gimt\Support\Money;

/** /admin/coupons */
final class CouponController
{
    private const COLUMNS = 'co.*, c.name AS category_name, ec.coupon_id IS NOT NULL AS is_personal, (SELECT SUM(cr.amount) FROM coupon_redemptions cr WHERE cr.coupon_id = co.id) AS discount_given';
    private const FROM = 'coupons co LEFT JOIN categories c ON c.id = co.category_id LEFT JOIN email_coupons ec ON ec.coupon_id = co.id';
    private const KEYS = ['uq_coupons_code' => ['code', 'Another coupon already uses this code.']];

    /** E-mail flows make a coupon for one person at a time. They are listed only for ?kind=personal or a search. */
    public function index(Request $request): Response
    {
        $list = ListQuery::from($request);
        if ($request->enum('kind', ['personal']) !== null) {
            $list->where('ec.coupon_id IS NOT NULL');
        } elseif ($request->query('q') === null) {
            $list->where('ec.coupon_id IS NULL');
        }
        return $list
            ->search('co.code', 'co.title')
            ->sort(['newest' => 'co.id DESC', 'code' => 'co.code', 'most_used' => 'co.used_count DESC, co.id'], 'newest')
            ->respond(self::COLUMNS, self::FROM, self::shape(...));
    }

    public function store(Request $request): Response
    {
        $row = $this->input($request);
        $id = Write::unique(self::KEYS, static fn (): int => Write::run($request, 'coupon.create', null, "Created coupon {$row['code']}", static fn (): int => Db::insert('coupons', $row)));
        ContentChange::published('/offers');
        return Response::json($this->find($id), status: 201);
    }

    public function update(Request $request, int $id): Response
    {
        $row = $this->input($request->fill($this->find($id)));
        Write::unique(self::KEYS, static fn (): int => Write::run($request, 'coupon.update', $id, "Changed coupon {$row['code']}", static function () use ($id, $row): int {
            $code = Db::value('SELECT code FROM coupons WHERE id = ? FOR UPDATE', [$id]);
            if ($code !== $row['code'] && self::isHeld($code)) {
                throw ApiException::validation(['code' => "An order waiting for payment holds $code. Change the code when that order is paid or has expired."]);
            }
            if ($code !== $row['code']) {
                References::rename('coupon', $code, $row['code']);
            }
            return Db::update('coupons', $row, ['id' => $id]);
        }));
        ContentChange::published('/offers');
        return Response::json($this->find($id));
    }

    public function destroy(Request $request, int $id): Response
    {
        $code = $this->find($id)['code'];
        Write::run($request, 'coupon.delete', $id, "Deleted coupon $code", static function () use ($id, $code): void {
            $used = Db::value('SELECT used_count FROM coupons WHERE id = ? FOR UPDATE', [$id]);
            // Deleting would also remove the redemption history that per-customer limits rely on.
            if ($used > 0 || Db::value('SELECT 1 FROM coupon_redemptions WHERE coupon_id = ? LIMIT 1', [$id]) !== null) {
                throw ApiException::conflict("Customers have already used $code. Switch it off instead of deleting it.");
            }
            if (self::isHeld($code)) {
                throw ApiException::conflict("An order waiting for payment holds $code. Switch the coupon off, or delete it when that order is paid or has expired.");
            }
            if (References::isUsed('coupon', $code)) {
                throw ApiException::conflict("A popup of your shop offers $code. Take the code out of it in the visual editor first, or switch the coupon off: the popup then stays away.");
            }
            Db::delete('coupons', ['id' => $id]);
        });
        ContentChange::published('/offers');
        return Response::json(['ok' => true]);
    }

    /** An unpaid online order finds its coupon by the code when it is paid. Checkout locks the coupon row too, so lock it first. */
    private static function isHeld(string $code): bool
    {
        return Db::value("SELECT 1 FROM orders WHERE status = 'pending_payment' AND coupon_code = ? LIMIT 1", [$code]) !== null;
    }

    private function input(Request $request): array
    {
        $input = $request->validate([
            'code' => 'required|string|min:3|max:30',
            'title' => 'required|string|max:120',
            'description' => 'string|max:300',
            'type' => 'required|in:percent,fixed,free_shipping',
            'value' => 'numeric|min:0|default:0',
            'max_discount' => 'numeric|min:1',
            'min_subtotal' => 'numeric|min:0|default:0',
            'category_id' => 'int',
            'first_order_only' => 'bool',
            'usage_limit' => 'int|min:1',
            'per_user_limit' => 'int|min:1',
            'is_public' => 'bool',
            'is_active' => 'bool',
        ]) + Period::read($request);

        $input['code'] = strtoupper($input['code']);
        $errors = array_filter([
            'code' => preg_match('/^[A-Z0-9]+(?:[_-][A-Z0-9]+)*$/', $input['code']) ? null : 'Use letters, numbers and hyphens only.',
            'value' => match (true) {
                $input['type'] === 'percent' && ($input['value'] < 1 || $input['value'] > 90) => 'Enter a percentage from 1 to 90.',
                $input['type'] === 'fixed' && $input['value'] < 1 => 'Enter the amount to take off, ₹1 or more.',
                default => null,
            },
            'category_id' => $input['category_id'] === null || Db::value('SELECT 1 FROM categories WHERE id = ?', [$input['category_id']]) ? null : 'This category no longer exists.',
        ]);
        if ($errors !== []) {
            throw ApiException::validation($errors);
        }
        $input['value'] = $input['type'] === 'free_shipping' ? 0 : $input['value'];
        $input['max_discount'] = $input['type'] === 'percent' ? $input['max_discount'] : null;
        foreach (['value', 'max_discount', 'min_subtotal'] as $amount) {
            $input[$amount] = $input[$amount] === null ? null : Money::decimal(Money::paise($input[$amount]));
        }
        return $input;
    }

    private function find(int $id): array
    {
        $row = Db::one('SELECT ' . self::COLUMNS . ' FROM ' . self::FROM . ' WHERE co.id = ?', [$id]);
        return self::shape($row ?? throw ApiException::notFound('This coupon no longer exists.'));
    }

    /** AdminCoupon */
    private static function shape(array $row): array
    {
        return [
            'id' => $row['id'],
            'code' => $row['code'],
            'title' => $row['title'],
            'description' => $row['description'],
            'type' => $row['type'],
            'value' => Format::money($row['value']),
            'max_discount' => Format::money($row['max_discount']),
            'min_subtotal' => Format::money($row['min_subtotal']),
            'category_id' => $row['category_id'],
            'category_name' => $row['category_name'],
            'first_order_only' => (bool) $row['first_order_only'],
            'usage_limit' => $row['usage_limit'],
            'per_user_limit' => $row['per_user_limit'],
            'used_count' => $row['used_count'],
            'discount_given' => Format::money($row['discount_given'] ?? 0),
            'starts_at' => Format::iso($row['starts_at']),
            'ends_at' => Format::iso($row['ends_at']),
            'is_public' => (bool) $row['is_public'],
            'is_active' => (bool) $row['is_active'],
            'is_personal' => (bool) $row['is_personal'],
        ];
    }
}
