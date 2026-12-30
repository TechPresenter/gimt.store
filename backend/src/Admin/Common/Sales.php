<?php
declare(strict_types=1);

namespace Gimt\Admin\Common;

/**
 * The one definition of a sale, so the dashboard and the reports agree.
 * Aliases are fixed: o = orders, oi = order_items. The date of a sale is o.placed_at.
 */
final class Sales
{
    /** Online orders that were paid (also when refunded later) and cash orders that were not cancelled. Test payments are no sale. */
    public const COUNTED = "(o.placed_at IS NOT NULL AND o.is_test = 0 AND IF(o.payment_method = 'cod', o.status <> 'cancelled', o.payment_status IN ('paid', 'partially_refunded', 'refunded')))";

    /** What the customer paid, less refunds; includes delivery and cash handling charges. */
    public const REVENUE = '(o.grand_total - o.refunded_total)';

    /** One line's value less its share of the order's refunds; excludes delivery. Round the sum to 2 decimals. */
    public const LINE_REVENUE = 'COALESCE(oi.line_total * (o.grand_total - o.refunded_total) / NULLIF(o.grand_total, 0), 0)';

    /** Units that stayed sold: goods from cancelled orders and returned pieces are back on the shelf. */
    public const LINE_UNITS = "IF(o.status IN ('cancelled', 'returned'), 0, oi.qty - oi.returned_qty)";
}
