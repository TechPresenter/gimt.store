<?php
declare(strict_types=1);

namespace Gimt\Admin\Catalog;

use Gimt\Admin\Common\MediaPath;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Validator;
use Gimt\Support\HtmlSanitizer;
use Gimt\Support\Money;

/** Checks AdminProductInput. Only reads the database, so a CSV dry run finds the same problems as a real import. */
final class ProductForm
{
    public const UNIQUE = [
        'uq_products_sku' => ['sku', 'Another product already uses this SKU.'],
        'uq_products_slug' => ['slug', 'Another product already uses this address.'],
        'uq_books_isbn13' => ['book.isbn13', 'Another product already has this ISBN.'],
    ];

    private const RULES = [
        'type' => 'required|in:physical,digital',
        'is_book' => 'bool',
        'is_combo' => 'bool',
        'sku' => 'required|string|max:60',
        'name' => 'required|string|min:2|max:200',
        'slug' => 'slug|max:200',
        'subtitle' => 'string|max:200',
        'short_description' => 'text|max:500',
        'description' => 'text|max:200000',
        'highlights' => 'array|max:20',
        'highlights.*' => 'string|max:200',
        'category_id' => 'required|int',
        'brand_id' => 'int',
        'vendor_id' => 'int',
        'mrp' => 'required|numeric|min:1',
        'price' => 'required|numeric|min:1',
        'cost_price' => 'numeric|min:0',
        'gst_rate' => 'numeric|min:0|max:40|default:0',
        'hsn_code' => 'string|max:10',
        'stock_qty' => 'int|min:0|max:1000000|default:0',
        'low_stock_threshold' => 'int|min:0|max:100000|default:10',
        'max_per_order' => 'int|min:1|max:1000|default:20',
        'weight_grams' => 'int|min:0|max:100000|default:0',
        'image' => 'string',
        'images' => 'array|max:12',
        'images.*.path' => 'required|string',
        'images.*.alt' => 'string|max:200',
        'specs' => 'array|max:40',
        'specs.*.label' => 'required|string|max:80',
        'specs.*.value' => 'required|string|max:300',
        'status' => 'in:draft,active,archived|default:draft',
        'is_featured' => 'bool',
        'is_bestseller' => 'bool',
        'is_trending' => 'bool',
        'is_new' => 'bool',
        'is_returnable' => 'bool',
        'book' => 'array',
        'book.isbn13' => 'string|max:25',
        'book.isbn10' => 'string|max:25',
        'book.edition' => 'string|max:60',
        'book.language' => 'string|max:40',
        'book.pages' => 'int|min:1|max:100000',
        'book.binding' => 'string|max:40',
        'book.publication_year' => 'int|min:1800|max:2100',
        'author_ids' => 'array|max:20',
        'author_ids.*' => 'required|int',
        'term_ids' => 'array|max:60',
        'term_ids.*' => 'required|int',
        'bundle_items' => 'array|max:30',
        'bundle_items.*.product_id' => 'required|int',
        'bundle_items.*.qty' => 'required|int|min:1|max:100',
        'seo_title' => 'string|max:190',
        'seo_description' => 'string|max:320',
    ];

    /**
     * @param array|null $before the product being edited, from ProductData
     * @return array the cleaned input, ready for ProductWriter
     * @throws ApiException validation_failed listing every problem at once
     */
    public static function check(array $body, ?array $before = null): array
    {
        $input = Validator::check($body, self::RULES);
        $id = $before['id'] ?? null;
        $input['highlights'] = array_values(array_filter($input['highlights'], static fn (?string $line): bool => $line !== null));
        $input['author_ids'] = array_values(array_unique($input['author_ids']));
        $input['term_ids'] = array_values(array_unique($input['term_ids']));
        $input['bundle_items'] = $input['is_combo'] ? $input['bundle_items'] : [];
        $input['description'] = HtmlSanitizer::clean($input['description']);
        $input['image'] ??= $input['images'][0]['path'] ?? null;

        $errors = self::prices($input, $id) + self::references($input) + self::bundle($input, $id) + self::unique($input, $id);
        if (!MediaPath::isValid($input['image'] ?? '/images/none.webp')) {
            $errors['image'] = 'Choose an image from the media library.';
        }
        if (($problem = MediaPath::htmlProblem($input['description'])) !== null) {
            $errors['description'] = $problem;
        }
        foreach ($input['images'] as $i => $image) {
            if (!MediaPath::isValid($image['path'])) {
                $errors["images.$i.path"] = 'Choose an image from the media library.';
            }
        }
        if ($input['hsn_code'] !== null && !preg_match('/^\d{4}(\d\d){0,2}$/', $input['hsn_code'])) {
            $errors['hsn_code'] = 'An HSN code has 4, 6 or 8 digits.';
        }
        if ($before !== null && $before['type'] !== $input['type'] && Db::value('SELECT 1 FROM order_items WHERE product_id = ? LIMIT 1', [$id]) !== null) {
            $errors['type'] = 'This product has orders, so its type cannot change. Duplicate it instead.';
        } else {
            $errors += self::downloads($input, $before);
        }

        $book = $input['is_book'] ? $input['book'] ?? [] : null;
        if ($book !== null) {
            $book += array_fill_keys(ProductData::BOOK_FIELDS, null);
            try {
                $book = BookIsbn::check($book['isbn13'], $book['isbn10'], $id, 'book.') + $book;
            } catch (ApiException $e) {
                $errors += $e->fields;
            }
        }
        if ($errors !== []) {
            throw ApiException::validation($errors);
        }
        return ['book' => $book] + $input;
    }

    private static function prices(array $input, ?int $id): array
    {
        $price = Money::paise($input['price']);
        if ($price > Money::paise($input['mrp'])) {
            return ['price' => 'The selling price cannot be higher than the MRP.'];
        }
        // An active deal replaces the price, so a lower regular price would silently not apply.
        $deal = $id === null ? null : Db::value('SELECT MIN(deal_price) FROM deals WHERE product_id = ? AND is_active = 1 AND ends_at > NOW()', [$id]);
        return $deal !== null && Money::paise($deal) >= $price
            ? ['price' => 'A deal sells this product for ' . Money::format(Money::paise($deal)) . '. Change or end the deal before setting a price this low.']
            : [];
    }

    private static function references(array $input): array
    {
        $errors = [];
        $category = Db::one('SELECT c.name, EXISTS (SELECT 1 FROM categories child WHERE child.parent_id = c.id) AS has_children FROM categories c WHERE c.id = ?', [$input['category_id']]);
        if ($category === null) {
            $errors['category_id'] = 'This category no longer exists.';
        } elseif ($category['has_children']) {
            $errors['category_id'] = "Choose one of the subcategories of {$category['name']}.";
        }
        foreach (['brand_id' => ['brands', 'brand'], 'vendor_id' => ['vendors', 'vendor']] as $field => [$table, $label]) {
            if ($input[$field] !== null && Db::value("SELECT 1 FROM $table WHERE id = ?", [$input[$field]]) === null) {
                $errors[$field] = "This $label no longer exists.";
            }
        }
        foreach (['author_ids' => 'authors', 'term_ids' => 'terms'] as $field => $table) {
            if ($input[$field] !== [] && Db::value("SELECT COUNT(*) FROM $table WHERE id IN (" . Db::in($input[$field]) . ')', $input[$field]) !== count($input[$field])) {
                $errors[$field] = 'One of the chosen entries no longer exists. Please refresh the page.';
            }
        }
        return $errors;
    }

    /** Combos hold single products only, so that a combo never contains itself, directly or through another combo. */
    private static function bundle(array $input, ?int $id): array
    {
        if (!$input['is_combo']) {
            return [];
        }
        $itemIds = array_column($input['bundle_items'], 'product_id');
        $parent = $id === null ? null : Db::value('SELECT p.name FROM product_bundle_items i JOIN products p ON p.id = i.bundle_id WHERE i.product_id = ? LIMIT 1', [$id]);
        $combo = Db::value('SELECT name FROM products WHERE is_combo = 1 AND id IN (' . Db::in($itemIds) . ') LIMIT 1', $itemIds);
        $other = Db::value('SELECT name FROM products WHERE type <> ? AND id IN (' . Db::in($itemIds) . ') LIMIT 1', [$input['type'], ...$itemIds]);
        $problem = match (true) {
            in_array($id, $itemIds, true) => 'A combo cannot contain itself.',
            count(array_unique($itemIds)) !== count($itemIds) => 'A product is listed twice. Change its quantity instead.',
            $combo !== null => "\"$combo\" is a combo itself. Add its products one by one.",
            $other !== null => $input['type'] === 'digital'
                ? "\"$other\" has to be shipped. A digital set can only hold e-books and other digital products."
                : "\"$other\" is a digital product. A pack that is shipped cannot deliver it: sell it on its own or in a digital set.",
            $itemIds !== [] && Db::value('SELECT COUNT(*) FROM products WHERE id IN (' . Db::in($itemIds) . ')', $itemIds) !== count($itemIds) => 'One of the products no longer exists.',
            default => null,
        };
        return ($problem === null ? [] : ['bundle_items' => $problem])
            + ($parent === null ? [] : ['is_combo' => "This product is part of the combo \"$parent\", so it cannot become a combo."]);
    }

    /** Customers keep every e-book they paid for, and an e-book is only on sale with a file to download. */
    private static function downloads(array $input, ?array $before): array
    {
        $errors = [];
        $itemIds = array_column($input['bundle_items'], 'product_id');
        $pack = $before === null || $before['type'] === $input['type'] ? null
            : Db::value('SELECT p.name FROM product_bundle_items i JOIN products p ON p.id = i.bundle_id WHERE i.product_id = ? LIMIT 1', [$before['id']]);
        if ($pack !== null) {
            $errors['type'] = "This product is part of the combo \"$pack\", so its type cannot change.";
        }
        if ($before !== null && $before['type'] === 'digital') {
            if ($input['type'] !== 'digital' && Downloads::areSold(Downloads::openedBy($before['id']))) {
                $errors['type'] = 'Customers download this e-book from a set they bought, so its type cannot change.';
            }
            $removed = array_values(array_diff(array_column($before['bundle_items'], 'product_id'), $itemIds));
            $lost = $removed === [] || !Downloads::areSold([$before['id']]) ? null
                : Db::value("SELECT name FROM products WHERE type = 'digital' AND id IN (" . Db::in($removed) . ') LIMIT 1', $removed);
            if ($lost !== null) {
                $errors[$input['is_combo'] ? 'bundle_items' : 'is_combo'] = "Customers who bought this set download \"$lost\" from it, so it has to stay in the set.";
            }
        }
        if ($input['type'] === 'digital' && $input['status'] === 'active') {
            // PaidFiles::READY for the set as it will be saved: a file of its own, or one for every e-book in it.
            $hasEbooks = Db::value("SELECT 1 FROM products WHERE type = 'digital' AND id IN (" . Db::in($itemIds) . ') LIMIT 1', $itemIds) !== null;
            if (!Downloads::hasFile($before['id'] ?? 0) && (!$hasEbooks || Downloads::withoutFile($itemIds) !== [])) {
                $errors['status'] = $hasEbooks
                    ? 'Not every e-book in this set has a file to download yet. Save the set as a draft until they do.'
                    : 'There is no file to download yet. Save this as a draft, upload the file, then put it on sale.';
            }
        }
        return $errors;
    }

    private static function unique(array $input, ?int $id): array
    {
        $errors = [];
        foreach (['sku', 'slug'] as $field) {
            if ($input[$field] !== null && Db::value("SELECT 1 FROM products WHERE $field = ? AND id <> ?", [$input[$field], $id ?? 0]) !== null) {
                $errors[$field] = self::UNIQUE["uq_products_$field"][1];
            }
        }
        return $errors;
    }
}
