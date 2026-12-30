<?php
declare(strict_types=1);

namespace Gimt\Admin\Vendors;

use Gimt\Admin\Common\ListQuery;
use Gimt\Admin\Common\Write;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Format;
use Gimt\Support\Money;

final class VendorController
{
    private const RULES = [
        'company' => 'required|string|max:160',
        'contact_name' => 'required|string|max:120',
        'email' => 'required|email',
        'phone' => 'required|phone',
        'gstin' => 'gstin',
        'address' => 'string|max:300',
        'city' => 'string|max:80',
        'state' => 'string|max:60',
        'supplies' => 'string|max:300',
        'message' => 'text|max:3000',
        'status' => 'in:applied,approved,rejected,inactive|default:approved',
        'admin_note' => 'text|max:3000',
    ];
    /** What was bought (received purchases) and what was paid. */
    private const COLUMNS = "v.*, (SELECT COUNT(*) FROM products p WHERE p.vendor_id = v.id AND p.status <> 'archived') AS product_count,
        (SELECT COALESCE(SUM(pu.total), 0) FROM purchases pu WHERE pu.vendor_id = v.id AND pu.status = 'received') AS purchased_total,
        (SELECT COALESCE(SUM(vp.amount), 0) FROM vendor_payouts vp WHERE vp.vendor_id = v.id) AS paid_total";

    public function index(Request $request): Response
    {
        return ListQuery::from($request)
            ->search('v.company', 'v.contact_name', 'v.email', 'v.phone', 'v.city', 'v.supplies')
            ->filter('v.status', $request->enum('status', ['applied', 'approved', 'rejected', 'inactive']))
            ->sort(['newest' => 'v.id DESC', 'company' => 'v.company, v.id'], 'newest')
            ->respond(self::COLUMNS, 'vendors v', self::shape(...));
    }

    public function show(Request $request, int $id): Response
    {
        return Response::json(self::one($id));
    }

    public function store(Request $request): Response
    {
        $input = $request->validate(self::RULES);
        $id = Write::run($request, 'vendor.create', null, "Added vendor {$input['company']}", static fn (): int => Db::insert('vendors', $input));
        return Response::json(self::one($id), status: 201);
    }

    public function update(Request $request, int $id): Response
    {
        $before = Write::find('vendors', $id, 'vendor');
        $input = $request->fill($before)->validate(array_diff_key(self::RULES, ['status' => 1]) + ['status' => 'required|in:applied,approved,rejected,inactive']);
        $note = $before['status'] === $input['status'] ? '' : " ({$before['status']} to {$input['status']})";
        Write::run($request, 'vendor.update', $id, "Updated vendor {$input['company']}$note", static fn (): int => Db::update('vendors', $input, ['id' => $id]));
        return Response::json(self::one($id));
    }

    private static function one(int $id): array
    {
        return self::shape(Db::one('SELECT ' . self::COLUMNS . ' FROM vendors v WHERE v.id = ?', [$id]) ?? throw ApiException::notFound('This vendor no longer exists.'));
    }

    private static function shape(array $row): array
    {
        [$purchased, $paid] = [Money::paise($row['purchased_total']), Money::paise($row['paid_total'])];
        return [
            'id' => $row['id'],
            'company' => $row['company'],
            'contact_name' => $row['contact_name'],
            'email' => $row['email'],
            'phone' => $row['phone'],
            'gstin' => $row['gstin'],
            'address' => $row['address'],
            'city' => $row['city'],
            'state' => $row['state'],
            'supplies' => $row['supplies'],
            'message' => $row['message'],
            'status' => $row['status'],
            'admin_note' => $row['admin_note'],
            'product_count' => $row['product_count'],
            'purchased_total' => Money::rupees($purchased),
            'paid_total' => Money::rupees($paid),
            'balance_due' => Money::rupees($purchased - $paid),
            'created_at' => Format::iso($row['created_at']),
        ];
    }
}
