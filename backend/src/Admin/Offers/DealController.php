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
use Gimt\Support\Counter;
use Gimt\Support\Format;
use Gimt\Support\Money;
use Gimt\Support\Pricing;

/** /admin/deals */
final class DealController
{
    private const COLUMNS = 'd.*, p.name, p.slug, p.image, p.mrp, p.price';
    private const FROM = 'deals d JOIN products p ON p.id = d.product_id';

    public function index(Request $request): Response
    {
        return ListQuery::from($request)
            ->search('p.name', 'p.sku', 'd.title')
            ->sort(['current' => 'd.is_active = 1 AND d.ends_at > NOW() DESC, d.starts_at DESC, d.id DESC'], 'current')
            ->respond(self::COLUMNS, self::FROM, self::shape(...));
    }

    public function store(Request $request): Response
    {
        $row = $this->input($request);
        $id = Write::run($request, 'deal.create', null, $this->summary($row), function () use ($row): int {
            $this->checkRules($row, 0);
            return Pricing::watch([$row['product_id']], static fn (): int => Db::insert('deals', $row));
        });
        $deal = $this->find($id);
        ContentChange::published('/offers', "/product/{$deal['slug']}");
        return Response::json(self::shape($deal), status: 201);
    }

    public function update(Request $request, int $id): Response
    {
        $old = $this->find($id);
        $row = $this->input($request->fill($old));
        Write::run($request, 'deal.update', $id, $this->summary($row), function () use ($row, $id, $old): void {
            $this->checkRules($row, $id);
            Pricing::watch(array_unique([$old['product_id'], $row['product_id']]), static fn (): int => Db::update('deals', $row, ['id' => $id]));
        });
        $deal = $this->find($id);
        ContentChange::published('/offers', "/product/{$old['slug']}", "/product/{$deal['slug']}");
        return Response::json(self::shape($deal));
    }

    public function destroy(Request $request, int $id): Response
    {
        $deal = $this->find($id);
        Write::run($request, 'deal.delete', $id, "Deleted the deal on {$deal['name']}", static fn (): int => Pricing::watch([$deal['product_id']], static fn (): int => Db::delete('deals', ['id' => $id])));
        ContentChange::published('/offers', "/product/{$deal['slug']}");
        return Response::json(['ok' => true]);
    }

    private function input(Request $request): array
    {
        $input = $request->validate([
            'product_id' => 'required|int',
            'title' => 'string|max:120',
            'deal_price' => 'required|numeric|min:1',
            'is_deal_of_day' => 'bool',
            'renews_daily' => 'bool',
            'is_active' => 'bool',
        ]) + Period::read($request, required: true);
        $input['deal_price'] = Money::decimal(Money::paise($input['deal_price']));
        return $input;
    }

    private function checkRules(array $deal, int $id): void
    {
        Counter::next('deal_changes'); // holds a row lock until commit, so two people cannot save clashing deals at once
        $product = Db::one("SELECT price FROM products WHERE id = ? AND status <> 'archived'", [$deal['product_id']])
            ?? throw ApiException::validation(['product_id' => 'This product is no longer available.']);
        $price = Money::paise($product['price']);
        if (Money::paise($deal['deal_price']) >= $price) {
            throw ApiException::validation(['deal_price' => 'The deal price must be lower than the selling price of ' . Money::format($price) . '.']);
        }
        if (!$deal['is_active']) {
            return;
        }
        $clash = fn (string $condition, array $params): ?array => Db::one(
            'SELECT ' . self::COLUMNS . ' FROM ' . self::FROM . " WHERE $condition AND d.is_active = 1 AND d.id <> ? AND d.starts_at < ? AND d.ends_at > ? LIMIT 1",
            [...$params, $id, $deal['ends_at'], $deal['starts_at']],
        );
        $other = $clash('d.product_id = ?', [$deal['product_id']]);
        if ($other !== null) {
            throw ApiException::validation(['starts_at' => "This product already has a deal from {$this->dates($other)}. Choose other dates or switch that deal off."]);
        }
        $other = $deal['is_deal_of_day'] ? $clash('d.is_deal_of_day = 1', []) : null;
        if ($other !== null) {
            throw ApiException::validation(['is_deal_of_day' => "{$other['name']} is the deal of the day from {$this->dates($other)}. Only one can run at a time."]);
        }
    }

    private function dates(array $deal): string
    {
        return Format::date($deal['starts_at']) . ' to ' . Format::date($deal['ends_at']);
    }

    private function summary(array $deal): string
    {
        return "Deal on product {$deal['product_id']} at " . Money::format(Money::paise($deal['deal_price'])) . ", {$this->dates($deal)}";
    }

    private function find(int $id): array
    {
        return Db::one('SELECT ' . self::COLUMNS . ' FROM ' . self::FROM . ' WHERE d.id = ?', [$id]) ?? throw ApiException::notFound('This deal no longer exists.');
    }

    /** AdminDeal */
    private static function shape(array $row): array
    {
        return [
            'id' => $row['id'],
            'product' => [
                'id' => $row['product_id'],
                'name' => $row['name'],
                'image' => $row['image'],
                'mrp' => Format::money($row['mrp']),
                'price' => Format::money($row['price']),
            ],
            'title' => $row['title'],
            'deal_price' => Format::money($row['deal_price']),
            'starts_at' => Format::iso($row['starts_at']),
            'ends_at' => Format::iso($row['ends_at']),
            'is_deal_of_day' => (bool) $row['is_deal_of_day'],
            'renews_daily' => (bool) $row['renews_daily'],
            'is_active' => (bool) $row['is_active'],
        ];
    }
}
