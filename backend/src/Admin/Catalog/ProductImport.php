<?php
declare(strict_types=1);

namespace Gimt\Admin\Catalog;

use Gimt\Admin\Common\ContentChange;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Support\Csv;
use Gimt\Support\Isbn;
use Gimt\Support\Slug;

/**
 * Adds and updates products from a CSV with the columns of ProductCsv, matched by SKU. A row is saved completely or not
 * at all. For a known SKU, missing columns and blank cells keep the current value, and stock_qty is ignored: an
 * old export must not undo sales made since. Unknown authors are added; categories, brands and terms must exist.
 */
final class ProductImport
{
    private const MAX_ROWS = 2000;
    private const BATCH = 50;
    private const TEXT_COLUMNS = [
        'sku', 'name', 'type', 'subtitle', 'short_description', 'description', 'mrp', 'price', 'cost_price', 'gst_rate', 'hsn_code', 'stock_qty', 'low_stock_threshold',
        'max_per_order', 'weight_grams', 'image', 'status', 'slug', 'seo_title', 'seo_description', ...ProductData::FLAGS,
    ];
    private const OPTIONS = ['type' => ['physical', 'digital'], 'status' => ['active', 'draft', 'archived']];
    private const NEW_PRODUCT = ['type' => 'physical', 'status' => 'draft', 'is_returnable' => true];

    /** @var array<string, int> */
    private array $categories;
    /** @var array<string, int> by slug and by lower-case name */
    private array $brands;
    /** @var array<string, int> by lower-case name */
    private array $authors;
    /** @var array<string, array<string, int>> type => slug or lower-case name => id */
    private array $terms = [];
    /** @var array<string, int> SKU, ISBN and address of accepted rows => line */
    private array $seen = [];

    public function __construct(private readonly int $adminId, private readonly bool $dryRun)
    {
    }

    /** @return array{created: int, updated: int, errors: list<array{row: int, message: string}>} */
    public function run(string $path): array
    {
        set_time_limit(600);
        ignore_user_abort(true);
        $rows = [];
        foreach (Csv::rows($path, ['sku']) as $line => $row) {
            if (count($rows) === self::MAX_ROWS) {
                throw ApiException::validation(['file' => 'The file has more than ' . self::MAX_ROWS . ' rows. Split it into smaller files.']);
            }
            // The export puts a quote before cells that a spreadsheet would take for a formula.
            $rows[$line] = preg_replace("/^'(?=[=+\\-@\t\r])/", '', $row);
        }
        if ($rows === []) {
            throw ApiException::validation(['file' => 'The file has no product rows.']);
        }
        $this->loadLookups();

        $result = ['created' => 0, 'updated' => 0, 'errors' => []];
        $saved = $moved = [];
        foreach (array_chunk($rows, self::BATCH, preserve_keys: true) as $batch) {
            foreach ($this->batch($batch) as $line => $outcome) {
                if (is_string($outcome)) {
                    $result['errors'][] = ['row' => $line, 'message' => $outcome];
                    continue;
                }
                [$id, $before] = $outcome;
                $result[$before === null ? 'created' : 'updated']++;
                $saved[] = $id;
                $moved[] = $before['url'] ?? null;
            }
        }
        if (!$this->dryRun && $saved !== []) {
            ContentChange::products($saved, ...array_filter($moved));
        }
        return $result;
    }

    /**
     * One commit per batch is several times faster than one per row. Each row still has its own savepoint.
     *
     * @return array<int, string|array{int, ?array}> line => error message, or product id and the product before the change
     */
    private function batch(array $rows): array
    {
        $state = [$this->seen, $this->authors];
        return Db::tx(function () use ($rows, $state): array {
            [$this->seen, $this->authors] = $state; // a deadlock runs this again
            $existing = $this->existing(array_column($rows, 'sku'));
            $outcomes = [];
            foreach ($rows as $line => $row) {
                try {
                    $before = $existing[mb_strtolower($row['sku'])] ?? null;
                    $outcomes[$line] = [$this->row($line, $row, $before), $before];
                } catch (ApiException $e) {
                    $outcomes[$line] = self::message($e);
                }
            }
            return $outcomes;
        });
    }

    /** Checks one row and, unless this is a dry run, saves it. Returns the product id (0 for a new one in a dry run). */
    private function row(int $line, array $row, ?array $before): int
    {
        $sku = mb_strtolower($row['sku']);
        if ($sku === '') {
            throw ApiException::validation(['sku' => 'This field is required.']);
        }
        $isbn = Isbn::to13(($row['isbn13'] ?? '') ?: ($row['isbn10'] ?? ''));
        $this->refuseRepeated($sku, "SKU {$row['sku']}");
        $this->refuseRepeated("isbn $isbn", "ISBN $isbn");
        $slug = $row['slug'] ?? '';
        $this->refuseRepeated("slug $slug", "The address $slug");

        $newAuthors = [];
        $body = $this->body($row, $before, $newAuthors);
        $input = ProductForm::check($body, $before);
        if (count($input['author_ids']) + count($newAuthors) > 20) {
            throw ApiException::validation(['authors' => 'No more than 20 are allowed.']);
        }
        $id = $this->dryRun ? $before['id'] ?? 0 : $this->save($before, $input, $newAuthors);
        $this->seen[$sku] = $line;
        if ($isbn !== null) {
            $this->seen["isbn $isbn"] = $line;
        }
        if ($slug !== '') {
            $this->seen["slug $slug"] = $line;
        }
        return $id;
    }

    /** @param array<string, string> $newAuthors lower-case name => name */
    private function save(?array $before, array $input, array $newAuthors): int
    {
        [$id, $added] = Db::tx(function () use ($before, $input, $newAuthors): array {
            $added = array_map(static fn (string $name): int => Db::insert('authors', ['name' => $name, 'slug' => Slug::unique('authors', $name)]), $newAuthors);
            $input['author_ids'] = [...$input['author_ids'], ...array_values($added)];
            if ($before === null) {
                return [ProductWriter::create($input, $this->adminId), $added];
            }
            ProductWriter::update($before, $input);
            return [$before['id'], $added];
        });
        $this->authors += $added;
        return $id;
    }

    /** AdminProductInput from the cells, on top of the current product. */
    private function body(array $row, ?array $before, array &$newAuthors): array
    {
        $filled = array_filter($row, static fn (string $cell): bool => $cell !== '');
        $errors = [];
        foreach (array_intersect_key(self::OPTIONS, $filled) as $column => $options) {
            $filled[$column] = strtolower($filled[$column]);
            if (!in_array($filled[$column], $options, true)) {
                $errors[$column] = 'Write ' . implode(' or ', $options) . '.';
            }
        }
        $body = array_intersect_key($filled, array_flip(self::TEXT_COLUMNS)) + ($before ?? self::NEW_PRODUCT);
        if ($body['type'] === 'physical' && (int) ($body['weight_grams'] ?? 0) === 0 && ($before['weight_grams'] ?? null) !== 0) {
            $errors['weight_grams'] = 'Enter the weight with packing in grams. Delivery charges depend on it.';
        }
        $list = static fn (string $cell): array => array_values(array_filter(array_map('trim', explode(ProductCsv::LIST_SEPARATOR, $cell)), 'strlen'));
        $lookup = static function (array $known, string $value, string $column) use (&$errors): ?int {
            $id = $known[mb_strtolower($value)] ?? null;
            if ($id === null) {
                $errors[$column] = "\"$value\" does not exist. Add it first or correct the spelling.";
            }
            return $id;
        };

        if (isset($filled['category'])) {
            $body['category_id'] = $lookup($this->categories, $filled['category'], 'category');
        } elseif ($before === null) {
            $errors['category'] = 'This field is required.';
        }
        if (isset($filled['brand'])) {
            $body['brand_id'] = $lookup($this->brands, $filled['brand'], 'brand');
        }
        if (isset($filled['highlights'])) {
            $body['highlights'] = $list($filled['highlights']);
        }
        $book = array_intersect_key($filled, array_flip(ProductData::BOOK_FIELDS));
        if (isset($filled['is_book'])) {
            if ($book !== [] && !filter_var($filled['is_book'], FILTER_VALIDATE_BOOL)) {
                $errors['is_book'] = 'This row has book details (' . implode(', ', array_keys($book)) . '). Write 1 here, or leave those cells empty.';
            }
        } elseif ($book !== [] || ($before === null && isset($filled['authors']))) {
            $body['is_book'] = true;
        }
        if (isset($book['isbn13']) !== isset($book['isbn10'])) {
            $book += ['isbn13' => null, 'isbn10' => null];
        }
        $body['book'] = $book + ($before['book'] ?? []);
        if (isset($filled['authors'])) {
            $body['author_ids'] = [];
            foreach ($list($filled['authors']) as $name) {
                $id = $this->authors[mb_strtolower($name)] ?? null;
                $id === null ? $newAuthors[mb_strtolower($name)] = mb_substr($name, 0, 120) : $body['author_ids'][] = $id;
            }
        }
        $termIds = [];
        foreach (ProductCsv::TERM_COLUMNS as $column => $type) {
            if (isset($filled[$column])) {
                foreach ($list($filled[$column]) as $value) {
                    $termIds[] = $lookup($this->terms[$type] ?? [], $value, $column);
                }
            } else {
                array_push($termIds, ...array_values(array_intersect($before['term_ids'] ?? [], $this->terms[$type] ?? [])));
            }
        }
        sort($termIds);
        $body['term_ids'] = $termIds;
        if ($errors !== []) {
            throw ApiException::validation($errors);
        }
        return $body;
    }

    /** Keeps a dry run honest: the database cannot know what earlier rows of the same file would have added. */
    private function refuseRepeated(string $key, string $label): void
    {
        if (isset($this->seen[$key])) {
            throw ApiException::validation(['file' => "$label is already used in row {$this->seen[$key]} of this file."]);
        }
    }

    /**
     * @param list<string> $skus
     * @return array<string, array> lower-case SKU => product
     */
    private function existing(array $skus): array
    {
        $ids = Db::column('SELECT id FROM products WHERE sku IN (' . Db::in($skus) . ')', $skus);
        $products = ProductData::many($ids);
        return array_combine(array_map(static fn (array $p): string => mb_strtolower($p['sku']), $products), $products);
    }

    private function loadLookups(): void
    {
        $this->categories = Db::pairs('SELECT slug, id FROM categories');
        $this->brands = Db::pairs('SELECT slug, id FROM brands') + self::names('SELECT id, name FROM brands');
        $this->authors = self::names('SELECT id, name FROM authors');
        foreach (Db::all('SELECT id, type, slug, name FROM terms') as $term) {
            $this->terms[$term['type']][$term['slug']] = $term['id'];
            $this->terms[$term['type']][mb_strtolower($term['name'])] ??= $term['id'];
        }
    }

    /** @return array<string, int> lower-case name => id */
    private static function names(string $sql): array
    {
        return array_change_key_case(array_flip(array_map(mb_strtolower(...), Db::pairs($sql))));
    }

    private static function message(ApiException $e): string
    {
        $parts = array_map(
            static fn (string $field, string $message): string => $field === 'file' ? $message : str_replace(['book.', '_id'], '', $field) . ": $message",
            array_keys($e->fields),
            $e->fields,
        );
        return $parts === [] ? $e->getMessage() : implode(' ', $parts);
    }
}
