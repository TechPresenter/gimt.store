<?php
declare(strict_types=1);

namespace Gimt\Store\Enquiries;

use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Auth;
use Gimt\Support\Counter;
use Gimt\Support\Format;
use Gimt\Support\Hooks;
use Gimt\Support\MailTemplates;
use Gimt\Support\Money;
use Gimt\Support\Notifier;

/** Bulk and institutional quotes: the public request form and the customer's side of the answer. */
final class QuoteController
{
    private const SUMMARY = 'SELECT id, quote_number, kind, status, institution_name, requirement, quoted_amount, quote_message, quote_valid_until, created_at FROM bulk_quotes';

    public function store(Request $request): Response
    {
        $input = Enquiry::read($request, 'bulk-quote', [
            'kind' => 'required|in:bulk_order,partnership,custom_book_sets,lab_stem_kits',
            'institution_name' => 'required|string|min:2|max:190',
            'institution_type' => 'required|string|max:60',
            'contact_name' => 'required|string|min:2|max:120',
            'designation' => 'string|max:80',
            'email' => 'required|email',
            'phone' => 'required|phone',
            'city' => 'required|string|max:80',
            'state' => 'required|string|max:60',
            'pincode' => 'pincode',
            'gstin' => 'gstin',
            'requirement' => 'required|text|min:5|max:5000',
            'estimated_qty' => 'int|min:1|max:10000000',
            'budget' => 'numeric|min:0',
            'needed_by' => 'date',
            'whatsapp_opt_in' => 'bool',
            'items' => 'array|max:50',
            'items.*.product_id' => 'int|min:1',
            'items.*.description' => 'required|string|max:255',
            'items.*.qty' => 'required|int|min:1|max:1000000',
        ]);
        $message = 'Thank you. Our institutional team will review your request and send you a quotation.';
        if ($input === null) {
            return Response::json(['quote_number' => 'BQ' . random_int(1001, 9999), 'message' => $message], status: 201);
        }
        if ($input['needed_by'] !== null && $input['needed_by'] < date('Y-m-d')) {
            throw ApiException::validation(['needed_by' => 'Choose today or a later date.']);
        }
        $items = $input['items'];
        $known = Db::column('SELECT id FROM products WHERE id IN (' . Db::in(array_column($items, 'product_id')) . ')', array_column($items, 'product_id'));
        $quote = array_diff_key($input, ['items' => 1]) + ['user_id' => Auth::user($request)['id'] ?? null];

        $number = Db::tx(static function () use ($quote, $items, $known): string {
            $quote['quote_number'] = Counter::quoteNumber();
            $id = Db::insert('bulk_quotes', $quote);
            if ($items !== []) {
                Db::insertMany('bulk_quote_items', array_map(static fn (array $item): array => [
                    'quote_id' => $id,
                    'product_id' => in_array($item['product_id'], $known, true) ? $item['product_id'] : null,
                    'description' => $item['description'],
                    'qty' => $item['qty'],
                ], $items));
            }
            Enquiry::alertStaff('bulk_quote', "Quote request {$quote['quote_number']}", "{$quote['institution_name']} · {$quote['city']}", "/admin/bulk-orders/$id", [
                'Institution' => "{$quote['institution_name']} ({$quote['institution_type']})",
                'Contact' => "{$quote['contact_name']}, {$quote['phone']}, {$quote['email']}",
                'City' => "{$quote['city']}, {$quote['state']}",
                'Requirement' => mb_strimwidth($quote['requirement'], 0, 1000, '…'),
            ]);
            Enquiry::confirm($quote['email'], MailTemplates::quoteReceived($quote['quote_number']));
            Hooks::fire('quote.received', Db::one('SELECT * FROM bulk_quotes WHERE id = ?', [$id]));
            return $quote['quote_number'];
        });
        return Response::json(['quote_number' => $number, 'message' => $message], status: 201);
    }

    /** BulkQuoteSummary[] of the logged-in customer */
    public function mine(Request $request): Response
    {
        [$page, $perPage, $userId] = [$request->page(), $request->perPage(), $request->user['id']];
        $rows = Db::all(self::SUMMARY . ' WHERE user_id = ? ORDER BY id DESC LIMIT ? OFFSET ?', [$userId, $perPage, ($page - 1) * $perPage]);
        return Response::paginated(self::summaries($rows), Db::value('SELECT COUNT(*) FROM bulk_quotes WHERE user_id = ?', [$userId]), $page, $perPage);
    }

    /** "expected_amount" is the amount the customer saw; staff may have sent another one since the page was opened. */
    public function respond(Request $request, string $number): Response
    {
        ['accept' => $accept, 'expected_amount' => $expected] = $request->validate(['accept' => 'required|bool', 'expected_amount' => 'numeric|min:0']);
        $load = static fn (): array => Db::one(self::SUMMARY . ' WHERE quote_number = ? AND user_id = ?', [$number, $request->user['id']])
            ?? throw ApiException::notFound('This quote does not exist.');
        $quote = $load();
        if ($quote['status'] !== 'quoted') {
            throw ApiException::conflict('This quote is not waiting for your answer.');
        }
        if ($accept && $quote['quote_valid_until'] !== null && $quote['quote_valid_until'] < date('Y-m-d')) {
            throw ApiException::conflict('This quote has expired. Please ask us for a new one.');
        }
        if ($accept && $expected !== null && Money::paise($expected) !== Money::paise($quote['quoted_amount'])) {
            throw ApiException::conflict('We have sent you a new amount for this quote. Please refresh the page and check it before you accept.');
        }
        // Status and amount in the condition decide when two answers, or an answer and a staff change, arrive together.
        if (Db::exec("UPDATE bulk_quotes SET status = ? WHERE id = ? AND status = 'quoted' AND quoted_amount <=> ?", [$accept ? 'accepted' : 'rejected', $quote['id'], $quote['quoted_amount']]) === 0) {
            throw ApiException::conflict('This quote has just been changed. Please refresh the page.');
        }
        Notifier::add('bulk_quote', "Quote $number " . ($accept ? 'accepted' : 'declined'), $quote['institution_name'], "/admin/bulk-orders/{$quote['id']}");
        return Response::json(self::summaries([$load()])[0]);
    }

    /** @return list<array> BulkQuoteSummary[] */
    private static function summaries(array $rows): array
    {
        $ids = array_column($rows, 'id');
        $items = [];
        foreach (Db::all('SELECT quote_id, description, qty, quoted_price FROM bulk_quote_items WHERE quote_id IN (' . Db::in($ids) . ') ORDER BY id', $ids) as $item) {
            $items[$item['quote_id']][] = ['description' => $item['description'], 'qty' => $item['qty'], 'quoted_price' => Format::money($item['quoted_price'])];
        }
        return array_map(static fn (array $row): array => [
            'quote_number' => $row['quote_number'],
            'kind' => $row['kind'],
            'status' => $row['status'],
            'institution_name' => $row['institution_name'],
            'requirement' => $row['requirement'],
            'quoted_amount' => Format::money($row['quoted_amount']),
            'quote_message' => $row['quote_message'],
            'quote_valid_until' => $row['quote_valid_until'],
            'created_at' => Format::iso($row['created_at']),
            'items' => $items[$row['id']] ?? [],
        ], $rows);
    }
}
