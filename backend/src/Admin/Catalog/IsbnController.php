<?php
declare(strict_types=1);

namespace Gimt\Admin\Catalog;

use Gimt\Admin\Common\ContentChange;
use Gimt\Admin\Common\ListQuery;
use Gimt\Admin\Common\Write;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Isbn;

/** ISBN manager: books without an ISBN or with a wrong check digit. */
final class IsbnController
{
    private const FROM = 'products p LEFT JOIN product_books pb ON pb.product_id = p.id LEFT JOIN brands b ON b.id = p.brand_id';
    private const COLUMNS = 'p.id AS product_id, p.name, p.slug, pb.isbn13, pb.isbn10, b.name AS publisher, pb.edition, pb.publication_year';

    public function index(Request $request): Response
    {
        $isbn = Isbn::to13($request->query('q') ?? '');
        $list = ListQuery::from($request)->where("p.is_book = 1 AND p.status <> 'archived'")->sort(['name' => 'p.name, p.id', 'newest' => 'p.id DESC'], 'name');
        $isbn === null ? $list->search('p.name', 'pb.isbn13', 'pb.isbn10', 'b.name') : $list->where('pb.isbn13 = ? OR pb.isbn10 = ?', [$isbn, Isbn::to10($isbn)]);
        match ($request->enum('problem', ['missing', 'invalid'])) {
            'missing' => $list->where('pb.isbn13 IS NULL'),
            'invalid' => $list->where('p.id IN (' . (implode(',', self::invalidIds()) ?: '0') . ')'),
            default => null,
        };
        return $list->page(self::shape($list->rows(self::COLUMNS, self::FROM)), $list->count(self::FROM));
    }

    public function update(Request $request, int $id): Response
    {
        $product = Write::find('products', $id, 'product');
        if (!$product['is_book']) {
            throw ApiException::conflict('This product is not a book, so it cannot have an ISBN.');
        }
        $input = $request->validate(['isbn13' => 'string|max:25', 'isbn10' => 'string|max:25']);
        $isbn = BookIsbn::check($input['isbn13'], $input['isbn10'], $id);
        Write::unique(BookIsbn::UNIQUE, static fn (): mixed => Write::run(
            $request,
            'product.isbn',
            $id,
            "Set the ISBN of {$product['name']} to " . ($isbn['isbn13'] ?? 'none'),
            static fn (): int => Db::exec(
                'INSERT INTO product_books (product_id, isbn13, isbn10) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE isbn13 = ?, isbn10 = ?',
                [$id, $isbn['isbn13'], $isbn['isbn10'], $isbn['isbn13'], $isbn['isbn10']],
            ),
        ));
        ContentChange::products([$id]);
        return Response::json(self::shape(Db::all('SELECT ' . self::COLUMNS . ' FROM ' . self::FROM . ' WHERE p.id = ?', [$id]))[0]);
    }

    /** @return list<int> */
    private static function invalidIds(): array
    {
        $ids = [];
        foreach (Db::each('SELECT product_id, isbn13, isbn10 FROM product_books WHERE isbn13 IS NOT NULL OR isbn10 IS NOT NULL') as $row) {
            if (!self::isValid($row)) {
                $ids[] = $row['product_id'];
            }
        }
        return $ids;
    }

    private static function isValid(array $row): bool
    {
        return ($row['isbn13'] === null || Isbn::isValid($row['isbn13'])) && ($row['isbn10'] === null || Isbn::isValid($row['isbn10']));
    }

    /** @return list<array> IsbnRow[] */
    private static function shape(array $rows): array
    {
        $ids = array_column($rows, 'product_id');
        $authors = [];
        foreach (Db::all('SELECT pa.product_id, a.name FROM product_authors pa JOIN authors a ON a.id = pa.author_id WHERE pa.product_id IN (' . Db::in($ids) . ') ORDER BY pa.sort_order, a.name', $ids) as $author) {
            $authors[$author['product_id']][] = $author['name'];
        }
        return array_map(static fn (array $row): array => $row + ['is_valid' => self::isValid($row), 'authors' => $authors[$row['product_id']] ?? []], $rows);
    }
}
