<?php
declare(strict_types=1);

namespace Gimt\Admin\Bulk;

use Gimt\Admin\Common\ListQuery;
use Gimt\Admin\Common\Write;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Format;
use Gimt\Support\Hooks;
use Gimt\Support\Mailer;
use Gimt\Support\MailTemplates;
use Gimt\Support\Money;

/** /admin/bulk-quotes: enquiries from schools, colleges and other institutions. */
final class QuoteController
{
    private const STATUSES = ['new', 'reviewing', 'quoted', 'accepted', 'fulfilled', 'rejected', 'closed'];
    private const KINDS = ['bulk_order', 'partnership', 'custom_book_sets', 'lab_stem_kits'];

    public function index(Request $request): Response
    {
        $list = ListQuery::from($request)
            ->search('quote_number', 'institution_name', 'contact_name', 'email', 'phone', 'city')
            ->filter('status', $request->enum('status', self::STATUSES))
            ->filter('kind', $request->enum('kind', self::KINDS))
            ->sort(['newest' => 'id DESC'], 'newest');
        $quotes = $list->rows('*', 'bulk_quotes');
        $items = self::items(array_column($quotes, 'id'));
        return $list->page(array_map(static fn (array $quote): array => self::shape($quote, $items[$quote['id']] ?? []), $quotes), $list->count('bulk_quotes'));
    }

    public function show(Request $request, int $id): Response
    {
        return Response::json(self::shape(Write::find('bulk_quotes', $id, 'enquiry'), self::items([$id])[$id] ?? []));
    }

    public function update(Request $request, int $id): Response
    {
        $quote = Write::find('bulk_quotes', $id, 'enquiry');
        $changes = $request->validate(['status' => 'required|in:' . implode(',', self::STATUSES), 'admin_note' => 'text|max:5000'], partial: true);
        $status = $changes['status'] ?? $quote['status'];
        if ($quote['quoted_amount'] === null && in_array($status, ['quoted', 'accepted'], true)) {
            throw ApiException::validation(['status' => 'Send a quotation first.']);
        }
        $summary = $status === $quote['status'] ? "Changed the note on {$quote['quote_number']}" : "Marked {$quote['quote_number']} as $status";
        Write::run($request, 'bulk_quote.update', $id, $summary, static fn (): int => Db::update('bulk_quotes', $changes, ['id' => $id]));
        return $this->show($request, $id);
    }

    /** POST /bulk-quotes/{id}/send stores the quotation and e-mails it. */
    public function send(Request $request, int $id): Response
    {
        $input = $request->validate([
            'quoted_amount' => 'required|numeric|min:1',
            'quote_message' => 'text|max:5000',
            'quote_valid_until' => 'required|date',
            'items' => 'array|max:200',
            'items.*.id' => 'int',
            'items.*.product_id' => 'int',
            'items.*.description' => 'required|string|max:255',
            'items.*.qty' => 'required|int|min:1|max:1000000',
            'items.*.quoted_price' => 'numeric|min:0',
        ]);
        if ($input['quote_valid_until'] < date('Y-m-d')) {
            throw ApiException::validation(['quote_valid_until' => 'Choose today or a later date.']);
        }
        $amount = Money::paise($input['quoted_amount']);
        $number = Write::find('bulk_quotes', $id, 'enquiry')['quote_number'];
        Write::run($request, 'bulk_quote.send', $id, "Sent quotation $number for " . Money::format($amount), function () use ($request, $id, $input, $amount): void {
            $quote = Db::one('SELECT * FROM bulk_quotes WHERE id = ? FOR UPDATE', [$id]);
            if (in_array($quote['status'], ['accepted', 'fulfilled', 'closed'], true)) {
                throw ApiException::conflict("This enquiry is already {$quote['status']}. Change its status first to send a new quotation.");
            }
            $changes = [
                'status' => 'quoted',
                'quoted_amount' => Money::decimal($amount),
                'quote_message' => $input['quote_message'],
                'quote_valid_until' => $input['quote_valid_until'],
            ];
            Db::update('bulk_quotes', $changes, ['id' => $id]);
            if (array_key_exists('items', $request->body())) {
                $this->replaceItems($id, $input['items']);
            }
            Mailer::queue($quote['email'], $quote['contact_name'], MailTemplates::quoteSent($changes + $quote, self::items([$id])[$id] ?? []));
            Hooks::fire('quote.sent', $changes + $quote);
        });
        return $this->show($request, $id);
    }

    private function replaceItems(int $quoteId, array $items): void
    {
        $products = array_values(array_unique(array_filter(array_column($items, 'product_id'))));
        $known = Db::column('SELECT id FROM products WHERE id IN (' . Db::in($products) . ')', $products);
        foreach ($items as $i => $item) {
            if ($item['product_id'] !== null && !in_array($item['product_id'], $known, true)) {
                throw ApiException::validation(["items.$i.product_id" => 'This product no longer exists.']);
            }
        }
        Db::delete('bulk_quote_items', ['quote_id' => $quoteId]);
        Db::insertMany('bulk_quote_items', array_map(static fn (array $item): array => [
            'quote_id' => $quoteId,
            'product_id' => $item['product_id'],
            'description' => $item['description'],
            'qty' => $item['qty'],
            'quoted_price' => $item['quoted_price'] === null ? null : Money::decimal(Money::paise($item['quoted_price'])),
        ], $items));
    }

    /**
     * @param list<int> $quoteIds
     * @return array<int, list<array>> rows by quote id
     */
    private static function items(array $quoteIds): array
    {
        $byQuote = [];
        foreach (Db::all('SELECT * FROM bulk_quote_items WHERE quote_id IN (' . Db::in($quoteIds) . ') ORDER BY id', $quoteIds) as $item) {
            $byQuote[$item['quote_id']][] = $item;
        }
        return $byQuote;
    }

    /** AdminQuote */
    private static function shape(array $quote, array $items): array
    {
        return [
            'id' => $quote['id'],
            'quote_number' => $quote['quote_number'],
            'kind' => $quote['kind'],
            'institution_name' => $quote['institution_name'],
            'institution_type' => $quote['institution_type'],
            'contact_name' => $quote['contact_name'],
            'designation' => $quote['designation'],
            'email' => $quote['email'],
            'phone' => $quote['phone'],
            'city' => $quote['city'],
            'state' => $quote['state'],
            'pincode' => $quote['pincode'],
            'gstin' => $quote['gstin'],
            'requirement' => $quote['requirement'],
            'estimated_qty' => $quote['estimated_qty'],
            'budget' => Format::money($quote['budget']),
            'needed_by' => $quote['needed_by'],
            'status' => $quote['status'],
            'quoted_amount' => Format::money($quote['quoted_amount']),
            'quote_message' => $quote['quote_message'],
            'quote_valid_until' => $quote['quote_valid_until'],
            'admin_note' => $quote['admin_note'],
            'created_at' => Format::iso($quote['created_at']),
            'items' => array_map(static fn (array $item): array => [
                'id' => $item['id'],
                'product_id' => $item['product_id'],
                'description' => $item['description'],
                'qty' => $item['qty'],
                'quoted_price' => Format::money($item['quoted_price']),
            ], $items),
        ];
    }
}
