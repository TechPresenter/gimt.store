<?php
declare(strict_types=1);

namespace Gimt\Admin\Catalog;

use Gimt\Support\Format;

/** DigitalFile in admin.ts. */
final class DigitalFiles
{
    public const FROM = 'digital_files f JOIN products p ON p.id = f.product_id';

    /** Downloads are recorded per purchase, so every full file of a product reports the product's downloads. */
    public const COLUMNS = 'f.id, f.product_id, p.name AS product_name, f.title, f.original_name, f.mime, f.size_bytes, f.is_sample, f.is_active, f.created_at,
        IF(f.is_sample = 1, 0, (SELECT COALESCE(SUM(e.download_count), 0) FROM digital_entitlements e WHERE e.product_id = f.product_id)) AS download_count';

    public static function shape(array $row): array
    {
        return [
            'is_sample' => (bool) $row['is_sample'],
            'is_active' => (bool) $row['is_active'],
            'download_count' => (int) $row['download_count'],
            'created_at' => Format::iso($row['created_at']),
        ] + $row;
    }
}
