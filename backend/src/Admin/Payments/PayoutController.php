<?php
declare(strict_types=1);

namespace Gimt\Admin\Payments;

use Gimt\Admin\Common\ListQuery;
use Gimt\Admin\Common\Write;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Format;
use Gimt\Support\Money;

/** /admin/payouts: payments made to vendors outside the system, recorded for the accounts. */
final class PayoutController
{
    private const COLUMNS = 'vp.*, v.company, pu.purchase_number';
    private const FROM = 'vendor_payouts vp JOIN vendors v ON v.id = vp.vendor_id LEFT JOIN purchases pu ON pu.id = vp.purchase_id';

    public function index(Request $request): Response
    {
        return ListQuery::from($request)
            ->search('v.company', 'pu.purchase_number', 'vp.reference', 'vp.note')
            ->filter('vp.vendor_id', $request->int('vendor_id'))
            ->dates('vp.paid_on')
            ->sort(['newest' => 'vp.paid_on DESC, vp.id DESC'], 'newest')
            ->respond(self::COLUMNS, self::FROM, self::shape(...));
    }

    public function store(Request $request): Response
    {
        $input = $request->validate([
            'vendor_id' => 'required|int',
            'purchase_id' => 'int',
            'amount' => 'required|numeric|min:1',
            'paid_on' => 'required|date',
            'method' => 'string|max:40|default:Bank transfer',
            'reference' => 'string|max:100',
            'note' => 'string|max:300',
        ]);
        if ($input['paid_on'] > date('Y-m-d')) {
            throw ApiException::validation(['paid_on' => 'The payment date cannot be in the future.']);
        }
        $amount = Money::paise($input['amount']);
        $row = ['amount' => Money::decimal($amount), 'user_id' => $request->admin['id']] + $input;
        $id = Write::run($request, 'payout.create', null, 'Recorded a payout of ' . Money::format($amount) . " to vendor {$input['vendor_id']}", function () use ($row, $amount): int {
            Db::one('SELECT id FROM vendors WHERE id = ? FOR UPDATE', [$row['vendor_id']]) ?? throw ApiException::validation(['vendor_id' => 'This vendor no longer exists.']);
            if ($row['purchase_id'] !== null) {
                $this->checkPurchase($row['purchase_id'], $row['vendor_id'], $amount);
            }
            return Db::insert('vendor_payouts', $row);
        });
        return Response::json(self::shape(Db::one('SELECT ' . self::COLUMNS . ' FROM ' . self::FROM . ' WHERE vp.id = ?', [$id])), status: 201);
    }

    /** For a mistake while recording. No money moves; the balance of the vendor is open again. */
    public function destroy(Request $request, int $id): Response
    {
        $payout = Db::one('SELECT ' . self::COLUMNS . ' FROM ' . self::FROM . ' WHERE vp.id = ?', [$id]) ?? throw ApiException::notFound('This payout no longer exists.');
        $summary = 'Deleted the payout of ' . Money::format(Money::paise($payout['amount'])) . " to {$payout['company']} on {$payout['paid_on']}";
        Write::run($request, 'payout.delete', $id, $summary, static fn (): int => Db::delete('vendor_payouts', ['id' => $id]));
        return Response::json(['ok' => true]);
    }

    /** A payout against a purchase never exceeds what is still open on it. Without a purchase it may be an advance. */
    private function checkPurchase(int $purchaseId, int $vendorId, int $amount): void
    {
        $purchase = Db::one("SELECT total FROM purchases WHERE id = ? AND vendor_id = ? AND status <> 'cancelled'", [$purchaseId, $vendorId])
            ?? throw ApiException::validation(['purchase_id' => 'Choose a purchase of this vendor.']);
        $open = Money::paise($purchase['total']) - Money::paise(Db::value('SELECT SUM(amount) FROM vendor_payouts WHERE purchase_id = ?', [$purchaseId]));
        if ($amount > $open) {
            throw ApiException::validation(['amount' => $open > 0 ? 'Only ' . Money::format($open) . ' is still due on this purchase.' : 'This purchase is already paid in full.']);
        }
    }

    /** VendorPayout */
    private static function shape(array $row): array
    {
        return [
            'id' => $row['id'],
            'vendor' => ['id' => $row['vendor_id'], 'company' => $row['company']],
            'purchase_number' => $row['purchase_number'],
            'amount' => Format::money($row['amount']),
            'paid_on' => $row['paid_on'],
            'method' => $row['method'],
            'reference' => $row['reference'],
            'note' => $row['note'],
            'created_at' => Format::iso($row['created_at']),
        ];
    }
}
