<?php
declare(strict_types=1);

namespace Gimt\Email\Render;

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Email\Context;
use Gimt\Store\Catalog\ProductList;
use Gimt\Support\Features;
use Gimt\Support\Format;
use Gimt\Support\Money;
use Gimt\Support\ProductCards;

/** Blocks filled with live data of the shop. Each method returns [HTML, plain text]; empty HTML leaves the block out. */
final class ShopBlocks
{
    /** Longer orders end with "and 12 more", so that no mail program cuts the mail off. */
    private const MAX_LINES = 20;
    private const RULES = [
        'bestsellers' => ['sort' => 'popular'], 'new' => ['sort' => 'newest'], 'trending' => ['flag' => 'is_trending'], 'discount' => ['min_discount' => 5, 'sort' => 'discount'],
        'combos' => ['is_combo' => true], 'ebooks' => ['type' => 'digital'],
    ];
    private const PROGRESS = ['placed' => 'Placed', 'packed' => 'Packed', 'shipped' => 'Shipped', 'delivered' => 'Delivered'];
    private const REACHED = ['placed' => 0, 'processing' => 0, 'packed' => 1, 'shipped' => 2, 'out_for_delivery' => 2, 'delivered' => 3];

    /** @return array{string, string} */
    public static function products(Canvas $c, array $s): array
    {
        $cards = self::cards($c, $s);
        if ($cards === []) {
            return ['', ''];
        }
        $text = implode("\n", array_map(static fn (array $card): string => "- {$card['name']}: " . Context::money($card['price']) . "\n  " . $c->link("/product/{$card['slug']}"), $cards));
        if ($s['layout'] === 'list') {
            return [self::productList($c, $s, $cards), $text];
        }
        $columns = $s['layout'] === 'grid3' ? 3 : 2;
        $rows = '';
        foreach (array_chunk($cards, $columns) as $chunk) {
            $rows .= '<tr>';
            foreach (array_pad($chunk, $columns, null) as $card) {
                $width = $columns === 3 ? '33.33%' : '50%';
                $rows .= '<td class="p' . $columns . ($card === null ? ' none' : '') . "\" width=\"$width\" valign=\"top\" style=\"width:$width;padding:0 7px 20px\">" . ($card === null ? '&nbsp;' : self::productTile($c, $s, $card, $columns === 3 ? 160 : 250)) . '</td>';
            }
            $rows .= '</tr>';
        }
        // The outer gap of the cells is taken back, so that the grid lines up with the text above.
        return ["<div style=\"margin:0 -7px -12px\"><table role=\"presentation\" class=\"grid\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"table-layout:fixed\">$rows</table></div>", $text];
    }

    private static function cards(Canvas $c, array $s): array
    {
        $limit = $s['limit'];
        if ($s['source'] === 'context') {
            return array_slice(ProductCards::byIds($c->context->data['products'] ?? []), 0, $limit);
        }
        if ($s['source'] === 'manual') {
            return array_slice(ProductCards::byIds($s['ids'] ?? []), 0, $limit);
        }
        $rules = match ($s['source']) {
            'category' => ['category' => Db::value('SELECT slug FROM categories WHERE id = ?', [$s['category']])],
            'collection' => ['collection' => Db::value('SELECT slug FROM collections WHERE id = ?', [$s['collection']])],
            'term' => array_filter(Db::pairs('SELECT type, slug FROM terms WHERE id = ?', [$s['term']])),
            default => self::RULES[$s['source']],
        };
        // A category that was deleted must not turn into "all products".
        return $rules === [] || in_array(null, $rules, true) ? [] : ProductList::forRules($rules + ['in_stock' => true], $limit);
    }

    private static function productTile(Canvas $c, array $s, array $card, int $width): string
    {
        $url = Canvas::e($c->link("/product/{$card['slug']}") ?? '');
        $image = $c->image(Images::find($card['image'], $width, true), $card['name'], 'width:100%;margin:0 auto');
        $button = $s['button_label'] === null ? '' : "<p style=\"margin:8px 0 0\"><a href=\"$url\"{$c->classes('d-link')} target=\"_blank\" style=\"font-size:14px;font-weight:700;color:{$c->look['link']};text-decoration:underline\">" . $c->html($s['button_label']) . '</a></p>';
        return "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\"><tr><td{$c->classes('d-line')} bgcolor=\"#ffffff\" align=\"center\" style=\"background-color:#ffffff;border:1px solid " . Canvas::LINE . ";border-radius:12px;padding:10px;overflow:hidden\"><a href=\"$url\" target=\"_blank\">$image</a></td></tr>"
            . "<tr><td style=\"padding:10px 2px 0\"><a href=\"$url\"{$c->classes('d-head')} target=\"_blank\" style=\"font-size:14px;line-height:1.4;font-weight:600;color:{$c->look['heading']};text-decoration:none\">" . Canvas::e(mb_strimwidth($card['name'], 0, 70, '…')) . '</a>'
            . self::price($c, $card) . "$button</td></tr></table>";
    }

    private static function productList(Canvas $c, array $s, array $cards): string
    {
        $rows = '';
        foreach ($cards as $i => $card) {
            $url = Canvas::e($c->link("/product/{$card['slug']}") ?? '');
            $line = $i === count($cards) - 1 ? '' : 'border-bottom:1px solid ' . Canvas::LINE;
            $image = $c->image(Images::find($card['image'], 76, true), $card['name'], 'border-radius:8px');
            $link = $s['button_label'] === null ? '' : "<a href=\"$url\"{$c->classes('d-link')} target=\"_blank\" style=\"font-size:14px;font-weight:700;color:{$c->look['link']};text-decoration:underline\">" . $c->html($s['button_label']) . '</a>';
            $rows .= "<tr><td{$c->classes('d-line')} width=\"90\" valign=\"middle\" style=\"width:90px;padding:12px 0;$line\"><a href=\"$url\" target=\"_blank\">$image</a></td>"
                . "<td{$c->classes('d-line')} valign=\"middle\" style=\"padding:12px 0;$line\"><a href=\"$url\"{$c->classes('d-head')} target=\"_blank\" style=\"font-size:15px;line-height:1.4;font-weight:600;color:{$c->look['heading']};text-decoration:none\">" . Canvas::e($card['name']) . '</a>' . self::price($c, $card) . '</td>'
                . "<td{$c->classes('d-line')} width=\"90\" valign=\"middle\" align=\"right\" style=\"width:90px;padding:12px 0;$line\">$link</td></tr>";
        }
        return "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\">$rows</table>";
    }

    private static function price(Canvas $c, array $card): string
    {
        $old = $card['mrp'] > $card['price'] ? " <span{$c->classes('d-muted')} style=\"font-size:13px;font-weight:400;color:" . Canvas::MUTED . ';text-decoration:line-through">' . Context::money($card['mrp']) . '</span>' : '';
        $saving = $card['discount_percent'] >= 5 ? " <span{$c->classes('d-good')} style=\"font-size:13px;font-weight:700;color:#0b7a42\">{$card['discount_percent']}% off</span>" : '';
        return "<p{$c->classes('d-head')} style=\"margin:5px 0 0;font-size:16px;line-height:1.35;font-weight:700;color:{$c->look['heading']}\">" . Context::money($card['price']) . "$old$saving</p>";
    }

    /** @return array{string, string} */
    public static function coupon(Canvas $c, array $s): array
    {
        $coupon = match (true) {
            !Features::on('coupons') => null,
            $s['source'] === 'personal' => $c->context->data['coupon'] ?? null,
            default => Db::one('SELECT * FROM coupons WHERE code = ? AND is_active = 1 AND (ends_at IS NULL OR ends_at > NOW())', [$s['code']]),
        };
        if ($coupon === null) {
            return ['', ''];
        }
        $minimum = Money::paise($coupon['min_subtotal'] ?? 0);
        $most = Money::paise($coupon['max_discount'] ?? 0);
        $terms = implode(' · ', array_filter([
            $minimum > 0 ? 'On orders from ' . Money::format($minimum) : '',
            $coupon['type'] === 'percent' && $most > 0 ? 'up to ' . Money::format($most) . ' off' : '',
            $coupon['ends_at'] === null ? '' : 'valid until ' . Format::date($coupon['ends_at']),
            $s['source'] === 'personal' ? 'works once' : '',
        ]));
        $title = $s['title'] === null ? Context::couponValue($coupon) : $c->fill($s['title']);
        $note = $s['text'] === null ? ucfirst($terms) : $c->fill($s['text']) . ($terms === '' ? '' : "\n" . ucfirst($terms));
        $url = $c->link($s['button_url']);
        $code = "<table role=\"presentation\" align=\"center\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"margin:0 auto\"><tr><td{$c->classes('d-code')} align=\"center\" bgcolor=\"#ffffff\" style=\"background-color:#ffffff;border:2px dashed {$c->look['accent']};border-radius:10px;padding:12px 22px;font-family:Consolas,Menlo,'Courier New',monospace;font-size:21px;line-height:1.2;font-weight:700;letter-spacing:1.5px;color:{$c->look['accent']}\">" . Canvas::e($coupon['code']) . '</td></tr></table>';
        $button = $c->button($c->fill($s['button_label']), $url);
        $html = $c->box(
            $c->heading(Canvas::e($title), 26, '0 0 14px', align: 'center') . $code . ($note === '' ? '' : $c->muted(nl2br(Canvas::e($note), false), '12px 0 0', 'center')) . ($button === '' ? '' : "<div style=\"padding-top:16px\">$button</div>"),
            $c->look['soft'],
            '26px 20px',
        );
        return [$html, ContentBlocks::lines("$title\nCode: {$coupon['code']}" . ($note === '' ? '' : "\n$note"), ContentBlocks::target($c->fill($s['button_label']), $url))];
    }

    /** @return array{string, string} */
    public static function order_progress(Canvas $c, array $s): array
    {
        $order = $c->context->data['order'];
        $reached = self::REACHED[$order['status']] ?? null;
        if ($reached === null || !$order['has_physical']) {
            return ['', ''];
        }
        $marks = '';
        foreach (array_values(self::PROGRESS) as $i => $label) {
            $isDone = $i <= $reached;
            $bar = static fn (bool $done, bool $show): string => '<td width="50%" style="font-size:0;line-height:0"><div style="height:4px;' . ($show ? 'background-color:' . ($done ? $c->look['accent'] : '#d9d5e8') : '') . '">&nbsp;</div></td>';
            $dot = '<td width="22" align="center"><div style="width:22px;height:22px;border-radius:22px;background-color:' . ($isDone ? $c->look['accent'] : '#d9d5e8') . ';font-size:0;line-height:0">' . ($isDone ? $c->image(['url' => Config::url('/images/email/icon-check.png'), 'width' => 12, 'height' => 12], '', 'padding:5px 0 0;margin:0 auto') : '&nbsp;') . '</div></td>';
            $marks .= "<td width=\"25%\" align=\"center\" valign=\"top\"><table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\"><tr>{$bar($isDone, $i > 0)}$dot{$bar($i < $reached, $i < 3)}</tr></table>"
                . '<p' . $c->classes($isDone ? 'd-head' : 'd-muted') . ' style="margin:8px 0 0;font-size:13px;line-height:1.3;font-weight:' . ($i === $reached ? '700' : '500') . ';color:' . ($isDone ? $c->look['heading'] : Canvas::MUTED) . "\">$label</p></td>";
        }
        return ["<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"table-layout:fixed\"><tr>$marks</tr></table>", 'Status: ' . array_values(self::PROGRESS)[$reached]];
    }

    /** @return array{string, string} */
    public static function order_summary(Canvas $c, array $s): array
    {
        ['order' => $order, 'items' => $items] = $c->context->data;
        $rows = '';
        $text = [];
        foreach (array_slice($items, 0, self::MAX_LINES) as $item) {
            $amount = Money::format(Money::paise($item['price']) * $item['qty']);
            $image = $s['show_images'] ? "<td{$c->classes('d-line')} width=\"72\" valign=\"middle\" style=\"width:72px;padding:12px 0;border-bottom:1px solid " . Canvas::LINE . '">' . $c->image(Images::find($item['image'] ?? null, 58, true), $item['name'], 'border-radius:8px') . '</td>' : '';
            $rows .= "<tr>$image<td{$c->classes('d-line')} valign=\"middle\" style=\"padding:12px 10px 12px 0;border-bottom:1px solid " . Canvas::LINE . "\"><p{$c->classes('d-head')} style=\"margin:0;font-size:14px;line-height:1.4;font-weight:600;color:{$c->look['heading']}\">" . Canvas::e($item['name']) . '</p>'
                . $c->muted('Quantity: ' . (int) $item['qty']) . "</td><td{$c->classes('d-head d-line')} width=\"92\" valign=\"middle\" align=\"right\" style=\"width:92px;padding:12px 0;font-size:14px;font-weight:700;color:{$c->look['heading']};border-bottom:1px solid " . Canvas::LINE . "\">$amount</td></tr>";
            $text[] = "- {$item['name']} x {$item['qty']}: $amount";
        }
        $more = count($items) - self::MAX_LINES;
        $rest = $more > 0 ? "and $more more. See all of them in your order." : '';
        $title = $s['title'] === null ? '' : $c->fill($s['title']);
        $totals = $s['show_totals'] ? self::totals($order) : [];
        $html = ($title === '' ? '' : $c->heading(Canvas::e($title), 18, '0 0 4px'))
            . "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\">$rows</table>" . ($rest === '' ? '' : $c->muted(Canvas::e($rest), '10px 0 0'));
        foreach ($totals as $name => $value) {
            $isTotal = $name === 'Total';
            $style = $isTotal ? 'font-size:17px;font-weight:700' : 'font-size:14px';
            $color = $isTotal ? $c->look['heading'] : $c->look['text'];
            $class = $c->classes($isTotal ? 'd-head' : 'd-text');
            $cells = ($cells ?? '') . "<tr><td$class style=\"padding:4px 0;$style;color:$color\">$name</td><td$class align=\"right\" style=\"padding:4px 0;$style;color:$color\">$value</td></tr>";
        }
        $html .= isset($cells) ? "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"margin-top:10px\">$cells</table>" : '';
        return [$html, ContentBlocks::lines($title, implode("\n", $text) . ($rest === '' ? '' : "\n$rest"), ContentBlocks::facts($totals))];
    }

    /** @return array<string, string> */
    private static function totals(array $order): array
    {
        [$subtotal, $discount, $delivery, $codFee] = array_map(static fn (string $key): int => Money::paise($order[$key] ?? 0), ['subtotal', 'coupon_discount', 'shipping_total', 'cod_fee']);
        return array_filter([
            'Products' => $subtotal > 0 ? Money::format($subtotal) : '',
            'Discount' . (($order['coupon_code'] ?? null) === null ? '' : ' (' . Canvas::e($order['coupon_code']) . ')') => $discount > 0 ? '-' . Money::format($discount) : '',
            'Delivery' => $order['has_physical'] ? ($delivery > 0 ? Money::format($delivery) : 'Free') : '',
            'Cash on delivery fee' => $codFee > 0 ? Money::format($codFee) : '',
            'Total' => Context::money($order['grand_total']),
        ], 'strlen');
    }

    /** @return array{string, string} */
    public static function address(Canvas $c, array $s): array
    {
        $order = $c->context->data['order'];
        $lines = ($order['ship_line1'] ?? null) === null ? [] : array_values(array_filter([$order['contact_name'], $order['ship_line1'], $order['ship_line2'], $order['ship_landmark'], "{$order['ship_city']}, {$order['ship_state']} {$order['ship_pincode']}"]));
        $payment = $s['show_payment'] ? array_filter([$c->context->variables['payment_method'] ?? '', ($c->context->variables['cod_amount'] ?? '') === '' ? '' : "Please keep {$c->context->variables['cod_amount']} ready"]) : [];
        $boxes = [];
        foreach ([$c->fill($s['title']) => $lines, 'Payment' => $payment] as $title => $content) {
            if ($content !== []) {
                $boxes[] = $c->heading(Canvas::e($title), 14, '0 0 6px') . "<p{$c->classes('d-text')} style=\"margin:0;font-size:14px;line-height:1.55;color:{$c->look['text']}\">" . implode('<br>', array_map(Canvas::e(...), $content)) . '</p>';
                $text[] = "$title\n" . implode("\n", $content);
            }
        }
        $html = $boxes === [] ? '' : $c->tiles(array_map(static fn (string $box): array => [100 / count($boxes), $box], $boxes), 16, '16px 18px');
        return [$html, implode("\n\n", $text ?? [])];
    }

    /** @return array{string, string} */
    public static function tracking(Canvas $c, array $s): array
    {
        $values = $c->context->variables;
        $rows = ['Courier' => $values['courier'] ?? '', 'Tracking number' => $values['tracking_number'] ?? '', 'Expected by' => $values['expected_date'] ?? ''];
        $url = $c->link($values['tracking_url'] ?? '');
        $label = $c->fill($s['button_label']);
        $button = $c->button($label, $url);
        return [$c->table($rows) . ($button === '' ? '' : "<div style=\"padding-top:22px\">$button</div>"), ContentBlocks::lines(ContentBlocks::facts($rows), ContentBlocks::target($label, $url))];
    }

    /** @return array{string, string} */
    public static function ebooks(Canvas $c, array $s): array
    {
        $titles = $c->context->data['titles'] ?? array_column(array_filter($c->context->data['items'] ?? [], static fn (array $item): bool => $item['type'] === 'digital'), 'name');
        if ($titles === []) {
            return ['', ''];
        }
        $rows = implode('', array_map(static fn (string $title): string => "<tr><td width=\"52\" valign=\"middle\" style=\"width:52px;padding:8px 0\">{$c->icon('book-open', 38)}</td><td valign=\"middle\" style=\"padding:8px 0\"><p{$c->classes('d-head')} style=\"margin:0;font-size:15px;line-height:1.4;font-weight:600;color:{$c->look['heading']}\">" . Canvas::e($title) . '</p></td></tr>', $titles));
        $url = $c->link('/account/library');
        $label = $c->fill($s['button_label']);
        return [
            $c->box("<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\">$rows</table>", $c->look['soft'], '10px 18px') . "<div style=\"padding-top:22px\">{$c->button($label, $url)}</div>",
            ContentBlocks::lines(implode("\n", array_map(static fn (string $title): string => "- $title", $titles)), ContentBlocks::target($label, $url)),
        ];
    }

    /** @return array{string, string} */
    public static function review(Canvas $c, array $s): array
    {
        $rows = $text = '';
        $items = Features::on('review_writing') ? array_values(array_filter($c->context->data['items'] ?? [], static fn (array $item): bool => ($item['slug'] ?? null) !== null)) : [];
        $star = $c->image(['url' => Config::url('/images/email/star.png'), 'width' => 26, 'height' => 26], '★');
        $label = $c->fill($s['button_label']);
        foreach (array_slice($items, 0, $s['limit']) as $item) {
            $url = $c->link('/product/' . rawurlencode($item['slug']) . '#reviews') ?? '';
            $href = Canvas::e($url);
            $stars = str_repeat("<td style=\"padding-right:5px\"><a href=\"$href\" target=\"_blank\">$star</a></td>", 5);
            $rows .= "<tr><td width=\"84\" valign=\"middle\" style=\"width:84px;padding:10px 0\">" . $c->image(Images::find($item['image'] ?? null, 68, true), $item['name'], 'border-radius:8px') . '</td>'
                . "<td valign=\"middle\" style=\"padding:10px 0\"><p{$c->classes('d-head')} style=\"margin:0 0 7px;font-size:14px;line-height:1.4;font-weight:600;color:{$c->look['heading']}\">" . Canvas::e($item['name']) . "</p><table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\"><tr>$stars</tr></table>"
                . "<p style=\"margin:7px 0 0\"><a href=\"$href\"{$c->classes('d-link')} target=\"_blank\" style=\"font-size:14px;font-weight:700;color:{$c->look['link']};text-decoration:underline\">" . Canvas::e($label) . '</a></p></td></tr>';
            $text .= "- {$item['name']}\n  $label: $url\n";
        }
        return [$rows === '' ? '' : "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\">$rows</table>", trim($text)];
    }

    /** @return array{string, string} */
    public static function quote_items(Canvas $c, array $s): array
    {
        ['quote' => $quote, 'quote_items' => $items] = $c->context->data;
        $rows = '';
        $text = [];
        foreach (array_slice($items, 0, 2 * self::MAX_LINES) as $i => $item) {
            $price = $item['quoted_price'] === null ? '' : Context::money($item['quoted_price']);
            $cell = "style=\"padding:10px 0 10px 10px;font-size:14px;color:{$c->look['text']};border-bottom:1px solid " . Canvas::LINE . '"';
            $rows .= "<tr><td{$c->classes('d-head d-line')} valign=\"top\" style=\"padding:10px 0;font-size:14px;line-height:1.4;font-weight:600;color:{$c->look['heading']};border-bottom:1px solid " . Canvas::LINE . '">' . Canvas::e($item['description']) . "</td><td{$c->classes('d-text d-line')} width=\"60\" valign=\"top\" align=\"right\" $cell>" . (int) $item['qty'] . "</td><td{$c->classes('d-text d-line')} width=\"90\" valign=\"top\" align=\"right\" $cell>$price</td></tr>";
            $text[] = "- {$item['description']} x {$item['qty']}" . ($price === '' ? '' : " at $price each");
        }
        $more = count($items) - 2 * self::MAX_LINES;
        $head = static fn (string $label, string $align): string => "<td{$c->classes('d-muted d-line')} align=\"$align\" style=\"padding:0 0 8px;font-size:13px;color:" . Canvas::MUTED . ';border-bottom:1px solid ' . Canvas::LINE . "\">$label</td>";
        $table = $rows === '' ? '' : "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\"><tr>{$head('Item', 'left')}{$head('Qty', 'right')}{$head('Price each', 'right')}</tr>$rows</table>" . ($more > 0 ? $c->muted("and $more more items", '8px 0 0') : '');
        $totals = ['Quoted amount' => $quote['quoted_amount'] === null ? '' : Context::money($quote['quoted_amount']), 'Valid until' => Format::date($quote['quote_valid_until'] ?? null)];
        return [$table . ($table === '' ? '' : '<div style="height:12px;line-height:12px;font-size:0">&nbsp;</div>') . $c->table($totals), ContentBlocks::lines(implode("\n", $text), ContentBlocks::facts($totals))];
    }

    /** @return array{string, string} */
    public static function facts(Canvas $c, array $s): array
    {
        $facts = array_map(strval(...), $c->context->data['facts'] ?? []);
        return [$c->table($facts), ContentBlocks::facts($facts)];
    }
}
