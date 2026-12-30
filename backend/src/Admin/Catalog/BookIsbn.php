<?php
declare(strict_types=1);

namespace Gimt\Admin\Catalog;

use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Support\Isbn;

/** Both ISBN forms of one book, checked and completed from each other. */
final class BookIsbn
{
    public const UNIQUE = ['uq_books_isbn13' => ['isbn13', 'Another product already has this ISBN.']];

    /**
     * @param string $prefix put before the field names in errors, e.g. "book."
     * @return array{isbn13: ?string, isbn10: ?string}
     */
    public static function check(?string $isbn13, ?string $isbn10, ?int $productId, string $prefix = ''): array
    {
        $errors = [];
        foreach (['isbn13' => $isbn13, 'isbn10' => $isbn10] as $field => $value) {
            if ($value !== null && !Isbn::isValid($value)) {
                $errors[$prefix . $field] = 'The check digit is wrong. Please compare it with the back cover.';
            }
        }
        $full = Isbn::to13($isbn13 ?? $isbn10 ?? '');
        if ($errors === [] && $isbn13 !== null && $isbn10 !== null && Isbn::to13($isbn10) !== $full) {
            $errors[$prefix . 'isbn10'] = 'This is not the 10-digit form of the ISBN-13.';
        }
        if ($errors === [] && $full !== null) {
            $owner = Db::value('SELECT p.name FROM product_books pb JOIN products p ON p.id = pb.product_id WHERE pb.isbn13 = ? AND pb.product_id <> ?', [$full, $productId ?? 0]);
            if ($owner !== null) {
                $errors[$prefix . ($isbn13 !== null ? 'isbn13' : 'isbn10')] = "\"$owner\" already has this ISBN.";
            }
        }
        if ($errors !== []) {
            throw ApiException::validation($errors);
        }
        return ['isbn13' => $full, 'isbn10' => $full === null ? null : Isbn::to10($full)];
    }
}
