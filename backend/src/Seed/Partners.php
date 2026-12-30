<?php
declare(strict_types=1);

namespace Gimt\Seed;

use Gimt\Core\Db;
use Gimt\Support\Counter;
use Gimt\Support\Money;

/** Vendors, what is bought from them, what they are paid, and other expenses. */
final class Partners
{
    public static function vendors(): string
    {
        $rows = [];
        foreach (Data::load('content/activity')['vendors'] as $index => [$company, $contact, $city, $state, $supplies, $status, $message, $note, $daysAgo]) {
            $created = date('Y-m-d H:i:s', strtotime("today -$daysAgo days 11:40"));
            $rows[] = [
                'company' => $company,
                'contact_name' => $contact,
                'email' => strtolower(str_replace(' ', '.', $contact)) . '@example.com',
                'phone' => sprintf('90000%05d', 201 + $index),
                'city' => $city,
                'state' => $state,
                'supplies' => $supplies,
                'status' => $status,
                'message' => $message,
                'admin_note' => $note,
                'created_at' => $created,
                'updated_at' => $created,
            ];
        }
        Db::insertMany('vendors', $rows);
        return count($rows) . ' vendors';
    }

    public static function trade(): string
    {
        $data = Data::load('content/activity');
        $accountant = Db::value("SELECT id FROM users WHERE role = 'accounts'");
        $purchases = self::purchases($data['purchases'], Db::column("SELECT id FROM vendors WHERE status = 'approved' ORDER BY id"));
        self::payouts($data['payouts'], $purchases, $accountant);
        $expenses = self::expenses($data['monthly_expenses'], $accountant);
        return count($purchases) . ' purchases, ' . count($data['payouts']) . " payouts, $expenses expenses";
    }

    /** @return list<array{id: int, vendor_id: int, total: int, date: string}> total in paise */
    private static function purchases(array $purchases, array $vendors): array
    {
        $staff = Db::value("SELECT id FROM users WHERE role = 'manager'");
        $products = array_column(Db::all('SELECT id, sku, cost_price FROM products'), null, 'sku');
        $written = [];
        foreach ($purchases as [$vendor, $daysAgo, $status, $bill, $note, $quantities]) {
            $items = [];
            $total = 0;
            foreach ($quantities as $sku => $qty) {
                $items[] = ['product_id' => $products[$sku]['id'], 'qty' => $qty, 'unit_cost' => $products[$sku]['cost_price']];
                $total += $qty * Money::paise($products[$sku]['cost_price']);
            }
            $date = date('Y-m-d', strtotime("today -$daysAgo days"));
            $purchaseId = Db::insert('purchases', [
                'purchase_number' => Counter::purchaseNumber(),
                'vendor_id' => $vendors[$vendor],
                'bill_number' => $bill,
                'purchase_date' => $date,
                'status' => $status,
                'total' => Money::decimal($total),
                'note' => $note,
                'user_id' => $staff,
                'received_at' => $status === 'received' ? "$date 12:15:00" : null,
                'created_at' => $daysAgo === 0 ? date('Y-m-d H:i:s') : "$date 11:30:00",
            ]);
            Db::insertMany('purchase_items', array_map(static fn (array $item): array => ['purchase_id' => $purchaseId] + $item, $items));
            $written[] = ['id' => $purchaseId, 'vendor_id' => $vendors[$vendor], 'total' => $total, 'date' => $date];
        }
        return $written;
    }

    private static function payouts(array $payouts, array $purchases, int $userId): void
    {
        $rows = [];
        foreach ($payouts as [$index, $daysLater, $percent, $method]) {
            $purchase = $purchases[$index];
            $paidOn = date('Y-m-d', min(strtotime("{$purchase['date']} +$daysLater days"), strtotime('today')));
            $rows[] = [
                'vendor_id' => $purchase['vendor_id'],
                'purchase_id' => $purchase['id'],
                'amount' => Money::decimal(Money::percent($purchase['total'], $percent)),
                'paid_on' => $paidOn,
                'method' => $method,
                'reference' => sprintf('DEMO-UTR-%04d', 4101 + $index),
                'note' => $percent < 100 ? 'Part payment' : null,
                'user_id' => $userId,
                'created_at' => "$paidOn 16:00:00",
            ];
        }
        Db::insertMany('vendor_payouts', $rows);
    }

    private static function expenses(array $monthly, int $userId): int
    {
        $rows = [];
        foreach ([2, 1, 0] as $monthsAgo) {
            $month = date('Y-m', strtotime("first day of -$monthsAgo months"));
            foreach ($monthly as [$category, $amount, $note, $day]) {
                $date = sprintf('%s-%02d', $month, $day);
                if ($date < date('Y-m-d')) {
                    $rows[] = ['expense_date' => $date, 'category' => $category, 'amount' => $amount, 'note' => $note, 'user_id' => $userId, 'created_at' => "$date 17:00:00"];
                }
            }
        }
        Db::insertMany('expenses', $rows);
        return count($rows);
    }
}
