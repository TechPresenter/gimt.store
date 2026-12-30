<?php
declare(strict_types=1);

namespace Gimt\Seed;

use Gimt\Console\DemoCleaner;
use Gimt\Core\Db;
use Gimt\Core\FileCache;

/**
 * Fills an empty store with its catalogue, content and demo activity. Every step looks at the table it fills
 * and is skipped when that has rows, so running it again never duplicates or overwrites anything.
 */
final class Seeder
{
    /** step => [table that shows whether it has run, what fills it]; later steps build on earlier ones */
    private const STEPS = [
        'shipping' => ['shipping_methods', [Storefront::class, 'shipping']],
        'staff and customers' => ['users', [Accounts::class, 'run']],
        'categories, terms and collections' => ['categories', [Taxonomy::class, 'run']],
        'vendors' => ['vendors', [Partners::class, 'vendors']],
        'products' => ['products', [Catalog::class, 'run']],
        'e-book files' => ['digital_files', [Ebooks::class, 'run']],
        'coupons and deals' => ['coupons', [Storefront::class, 'promotions']],
        'design' => ['design_versions', [Storefront::class, 'design']],
        'pages' => ['pages', [Storefront::class, 'pages']],
        'FAQs' => ['faqs', [Storefront::class, 'faqs']],
        'blog' => ['blog_posts', [Storefront::class, 'blog']],
        'purchases, payouts and expenses' => ['purchases', [Partners::class, 'trade']],
        'orders' => ['orders', [Orders::class, 'run']],
        'stock movements' => ['stock_movements', [StockLedger::class, 'run']],
        'reviews' => ['reviews', [Reviews::class, 'run']],
        'enquiries and searches' => ['contact_messages', [Enquiries::class, 'run']],
    ];

    public static function run(Db $db): void
    {
        FileCache::flush();
        foreach (self::STEPS as $name => [$table, $fill]) {
            if ($db->value("SELECT 1 FROM $table LIMIT 1") !== null) {
                echo "  $name: already there\n";
                continue;
            }
            $start = microtime(true);
            $summary = $db->tx(static function () use ($fill): string {
                $last = DemoCleaner::lastIds();
                $summary = $fill();
                DemoCleaner::mark($last);
                return $summary;
            });
            FileCache::flush();
            printf("  %s: %s (%.1f s)\n", $name, $summary, microtime(true) - $start);
        }
        Catalog::attachImages();
    }
}
