<?php
declare(strict_types=1);

namespace Gimt\Admin\Reports;

use Gimt\Admin\Common\ListQuery;
use Gimt\Admin\Common\Write;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Format;
use Gimt\Support\Money;

/** /admin/expenses: running costs for the accounting report. */
final class ExpenseController
{
    public function index(Request $request): Response
    {
        return ListQuery::from($request)
            ->search('category', 'note')
            ->filter('category', $request->query('category'))
            ->dates('expense_date')
            ->sort(['newest' => 'expense_date DESC, id DESC'], 'newest')
            ->respond('*', 'expenses', self::shape(...));
    }

    public function store(Request $request): Response
    {
        $input = $request->validate(['expense_date' => 'required|date', 'category' => 'required|string|max:60', 'amount' => 'required|numeric|min:0.01', 'note' => 'string|max:300']);
        if ($input['expense_date'] > date('Y-m-d')) {
            throw ApiException::validation(['expense_date' => 'The date cannot be in the future.']);
        }
        $amount = Money::paise($input['amount']);
        $row = ['amount' => Money::decimal($amount), 'user_id' => $request->admin['id']] + $input;
        $id = Write::run($request, 'expense.create', null, 'Added an expense of ' . Money::format($amount) . " for {$input['category']}", static fn (): int => Db::insert('expenses', $row));
        return Response::json(self::shape(Write::find('expenses', $id, 'expense')), status: 201);
    }

    public function destroy(Request $request, int $id): Response
    {
        $expense = Write::find('expenses', $id, 'expense');
        $summary = 'Deleted the expense of ' . Money::format(Money::paise($expense['amount'])) . " for {$expense['category']} on {$expense['expense_date']}";
        Write::run($request, 'expense.delete', $id, $summary, static fn (): int => Db::delete('expenses', ['id' => $id]));
        return Response::json(['ok' => true]);
    }

    /** Expense */
    private static function shape(array $row): array
    {
        return [
            'id' => $row['id'],
            'expense_date' => $row['expense_date'],
            'category' => $row['category'],
            'amount' => Format::money($row['amount']),
            'note' => $row['note'],
            'created_at' => Format::iso($row['created_at']),
        ];
    }
}
