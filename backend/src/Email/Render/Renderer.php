<?php
declare(strict_types=1);

namespace Gimt\Email\Render;

use Gimt\Core\Config;
use Gimt\Core\Logger;
use Gimt\Email\Brand;
use Gimt\Email\Context;
use Gimt\Email\Schema;
use Gimt\Support\Settings;
use Throwable;

/**
 * Design (types/email.ts, MailDesign) => subject, HTML and plain text. Tables and inline styles, because that is what
 * Outlook, Gmail and Apple Mail agree on; the few rules in <style> only improve phones and dark mode.
 */
final class Renderer
{
    /** Gmail cuts longer mails off. */
    public const MAX_BYTES = 100_000;
    private const SIDE = 32;
    /** Columns of each layout, in twelfths. */
    private const LAYOUTS = ['1-1' => [6, 6], '1-2' => [4, 8], '2-1' => [8, 4], '1-1-1' => [4, 4, 4]];
    private const SHOP_BLOCKS = ['products', 'coupon', 'order_progress', 'order_summary', 'address', 'tracking', 'ebooks', 'review', 'quote_items', 'facts'];
    private const STYLES = <<<'CSS'
        body{margin:0;padding:0;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}table{border-collapse:separate;mso-table-lspace:0;mso-table-rspace:0}img{-ms-interpolation-mode:bicubic}a{text-underline-offset:2px}
        @media (max-width:620px){.outer{padding:0!important}.card{border-radius:0!important}.side{padding-left:20px!important;padding-right:20px!important}.col{display:block!important;width:100%!important;box-sizing:border-box!important;padding-left:0!important;padding-right:0!important}.col+.col{padding-top:16px!important}.tile{display:block!important;width:auto!important}.gutter{display:block!important;width:100%!important;height:12px!important}.big{font-size:25px!important}.hero-text{padding:28px 20px 24px!important;text-align:left}.hero-text.col{padding:28px 20px 8px!important}.hero-pic{padding:0 20px!important}.hero-img{width:210px!important}.wide{width:100%!important}.grid,.grid tbody{display:block!important;font-size:0}.grid tr{display:inline!important}.p2,.p3{display:inline-block!important;width:50%!important;box-sizing:border-box!important;vertical-align:top!important}.none{display:none!important}}
        CSS;
    /** Class => declarations, used for the media query and for Outlook's app, which marks changed elements itself. */
    private const DARK = [
        'd-page' => 'background-color:#101018!important', 'd-card' => 'background-color:#1b1b27!important', 'd-soft' => 'background-color:#272738!important', 'd-code' => 'background-color:#1b1b27!important;border-color:#b79dff!important;color:#cdbcff!important',
        'd-head' => 'color:#ffffff!important', 'd-text' => 'color:#d3d3e0!important', 'd-muted' => 'color:#a6a6bc!important', 'd-link' => 'color:#c0aaff!important', 'd-good' => 'color:#5fd39a!important', 'd-line' => 'border-color:#38384c!important', 'd-outline' => 'border-color:#c0aaff!important',
    ];

    /**
     * @param array{subject: string, preheader: string, blocks: list<array>} $design as Design::clean() leaves it
     * @param ?array $look a look to try out instead of the saved one
     * @param bool $isMarked for the editor: every block and column carries its id, and blocks that show nothing leave a note
     * @return array{subject: string, html: string, text: string}
     */
    public static function render(array $design, Context $context, ?array $look = null, bool $isMarked = false): array
    {
        $canvas = new Canvas($look ?? Brand::look(), $context);
        $rows = $text = [];
        $hasFooter = false;
        foreach ($design['blocks'] as $block) {
            if ($block['type'] === 'footer') {
                $hasFooter = true;
            }
            [$html, $plain] = self::block($canvas, $block, $isMarked);
            $rows[] = $isMarked ? self::marked($block, $html) : $html;
            $text[] = $plain;
        }
        if (!$hasFooter) {
            [$rows[], $text[]] = self::footer($canvas, null);
        }
        $subject = trim(preg_replace('/\s+/u', ' ', $canvas->fill($design['subject'])));
        return [
            'subject' => mb_substr($subject === '' ? Settings::get('store_name') : $subject, 0, 200),
            'html' => self::page($canvas, $subject, $canvas->fill($design['preheader']), implode("\n", array_filter($rows, 'strlen'))),
            'text' => implode("\n\n", array_filter($text, 'strlen')) . "\n",
        ];
    }

    private static function marked(array $block, string $row): string
    {
        $label = Canvas::e(Schema::get('blocks')[$block['type']]['label']);
        return $row === ''
            ? "<tr data-block=\"{$block['id']}\" data-empty><td style=\"padding:10px " . self::SIDE . 'px;font-size:13px;line-height:1.5;color:' . Canvas::MUTED . "\">$label: nothing to show with this data, so the mail leaves it out.</td></tr>"
            : preg_replace('/^<tr/', "<tr data-block=\"{$block['id']}\"", $row, 1);
    }

    /** @return array{string, string} */
    private static function block(Canvas $canvas, array $block, bool $isMarked): array
    {
        $showIf = $block['show_if'] ?? null;
        if ($showIf !== null && (($canvas->context->variables[$showIf['variable']] ?? '') !== '') !== ($showIf['is'] === 'filled')) {
            return ['', ''];
        }
        $type = $block['type'];
        $style = $block['style'] ?? [];
        $background = $style['background'] ?? null;
        $canvas->isFixed = $background !== null;
        $canvas->width = 600 - 2 * self::SIDE;
        try {
            [$html, $text] = match (true) {
                $type === 'footer' => self::footer($canvas, $block['settings']['text']),
                $type === Schema::NESTED_IN => self::columns($canvas, $block, $isMarked),
                default => self::content($canvas, $type, $block['settings']),
            };
        } catch (Throwable $e) {
            // One broken block must not stop an order confirmation. The secure button is the mail itself, so it must not fail quietly.
            if ($type === 'action') {
                throw $e;
            }
            Logger::exception($e, ['mail_block' => $type]);
            return ['', ''];
        }
        if ($html === '' || $type === 'footer') {
            return [$html, $text];
        }
        [$top, $bottom] = Schema::get('blocks')[$type]['padding'];
        [$top, $bottom] = [$style['padding_top'] ?? $top, $style['padding_bottom'] ?? $bottom];
        $side = $type === 'hero' ? 0 : self::SIDE;
        $fill = $background === null ? '' : ";background-color:$background";
        return ['<tr><td' . ($side > 0 ? ' class="side"' : '') . ($background === null ? '' : " bgcolor=\"$background\"") . " style=\"padding:{$top}px {$side}px {$bottom}px$fill\">$html</td></tr>", $text];
    }

    /** @return array{string, string} */
    private static function content(Canvas $canvas, string $type, array $settings): array
    {
        return in_array($type, self::SHOP_BLOCKS, true) ? ShopBlocks::$type($canvas, $settings) : ContentBlocks::$type($canvas, $settings);
    }

    /** @return array{string, string} */
    private static function columns(Canvas $canvas, array $block, bool $isMarked): array
    {
        $parts = self::LAYOUTS[$block['settings']['layout']];
        $full = $canvas->width;
        $isBoxed = $block['settings']['boxed'];
        $gap = count($parts) === 3 ? 7 : 10;
        $cells = '';
        $tiles = $text = [];
        foreach ($parts as $i => $part) {
            $canvas->width = (int) floor($full * $part / 12) - 2 * $gap - ($isBoxed ? 32 : 0);
            $html = '';
            foreach ($block['columns'][$i] ?? [] as $inner) {
                [$content, $plain] = self::content($canvas, $inner['type'], $inner['settings']);
                [$top, $bottom] = Schema::get('blocks')[$inner['type']]['padding'];
                [$top, $bottom] = [$inner['style']['padding_top'] ?? min($top, 6), $inner['style']['padding_bottom'] ?? min($bottom, 6)];
                $mark = $isMarked ? " data-block=\"{$inner['id']}\"" : '';
                $html .= $content === '' && !$isMarked ? '' : "<div$mark style=\"padding:{$top}px 0 {$bottom}px\">$content</div>";
                $text[] = $plain;
            }
            $html = $isMarked ? "<div data-column=\"{$block['id']}.$i\" style=\"min-height:56px\">$html</div>" : $html;
            $percent = round($part / 12 * 100, 2);
            [$left, $right] = [$i === 0 ? '0' : "{$gap}px", $i === count($parts) - 1 ? '0' : "{$gap}px"];
            $tiles[] = [$percent, $html];
            $cells .= "<td class=\"col\" width=\"$percent%\" valign=\"{$block['settings']['valign']}\" style=\"width:$percent%;padding:0 $right 0 $left\">$html</td>";
        }
        $text = implode("\n\n", array_filter($text, 'strlen'));
        return [$isBoxed ? $canvas->tiles($tiles, 2 * $gap, '14px 16px', $block['settings']['valign']) : "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"table-layout:fixed\"><tr>$cells</tr></table>", $text];
    }

    /** @return array{string, string} */
    private static function footer(Canvas $canvas, ?string $line): array
    {
        $look = $canvas->look;
        $canvas->isFixed = false;
        $settings = Settings::all();
        $address = $settings['address'];
        $contact = array_filter([$settings['support_phone'], $settings['support_email']]);
        $lines = array_filter([
            $canvas->fill($line ?? $look['footer_text']),
            $look['footer_contact'] ? 'Need help? ' . implode(' · ', $contact) . ($settings['support_hours'] === '' ? '' : "\n{$settings['support_hours']}") : '',
            $look['footer_legal'] ? trim("{$settings['store_name']} · {$settings['legal_line']}", ' ·') : '',
            $look['footer_address'] ? implode(', ', array_filter([$address['line1'], $address['city'], trim("{$address['state']} {$address['pincode']}"), $address['line1'] === '' ? '' : $address['country']])) : '',
        ], 'strlen');
        $html = implode('', array_map(static fn (string $text): string => $canvas->muted(nl2br(Canvas::e($text), false), '0 0 8px', 'center'), $lines));
        $text = implode("\n", $lines);
        if ($look['footer_social']) {
            [$icons] = ContentBlocks::social($canvas, ['align' => 'center']);
            $html = ($icons === '' ? '' : "<div style=\"padding:0 0 16px\">$icons</div>") . $html;
        }
        $unsubscribe = $canvas->context->unsubscribeUrl;
        if ($unsubscribe !== null) {
            $html .= $canvas->muted('You get this mail because you agreed to news and offers from ' . Canvas::e($settings['store_name']) . '.<br><a href="' . Canvas::e($unsubscribe) . "\"{$canvas->classes('d-link')} style=\"color:{$look['link']};text-decoration:underline\">Unsubscribe</a>", '0', 'center');
            $text .= "\n\nYou get this mail because you agreed to news and offers from {$settings['store_name']}.\nUnsubscribe: $unsubscribe";
        }
        $line = $canvas->classes('side d-line');
        return ["<tr><td$line style=\"padding:24px " . self::SIDE . 'px 26px;border-top:1px solid ' . Canvas::LINE . "\">$html</td></tr>", "--\n$text"];
    }

    private static function page(Canvas $canvas, string $title, string $preheader, string $rows): string
    {
        $look = $canvas->look;
        [$title, $preheader, $font] = [Canvas::e($title), Canvas::e($preheader), Canvas::e($canvas->font())];
        $dark = $outlook = '';
        foreach (self::DARK as $class => $rule) {
            $dark .= ".$class{" . $rule . '}';
            // [data-ogsc] marks changed text colours, [data-ogsb] changed backgrounds.
            $outlook .= "[data-ogsc] .$class,[data-ogsb] .$class{" . $rule . '}';
        }
        $webFont = $look['web_font'] === '' ? '' : '<!--[if !mso]><!--><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=' . str_replace(' ', '+', $look['web_font']) . ':wght@400;600;700;800&amp;display=swap"><!--<![endif]-->';
        $styles = self::STYLES;
        // Invisible characters after the preview text keep the mail program from adding the first lines of the mail to it.
        $preview = $preheader === '' ? '' : "<div style=\"display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:{$look['page']}\">$preheader" . str_repeat('&#8199;&#65279;&#847; ', 40) . '</div>';
        $pixel = $canvas->context->pixelUrl === null ? '' : '<img src="' . Canvas::e($canvas->context->pixelUrl) . '" width="1" height="1" alt="" style="display:block;border:0;width:1px;height:1px">';
        $header = self::header($canvas);
        return <<<HTML
            <!DOCTYPE html>
            <html lang="en" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="format-detection" content="telephone=no,date=no,address=no,email=no"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>$title</title>$webFont
            <!--[if mso]><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><style>table,td,p,h1,h2,a,li{font-family:Arial,sans-serif!important}</style><![endif]-->
            <style>:root{color-scheme:light dark;supported-color-schemes:light dark}
            $styles
            @media (prefers-color-scheme:dark){{$dark}.only-light{display:none!important}.only-dark{display:block!important}}$outlook</style></head>
            <body class="d-page" style="margin:0;padding:0;background-color:{$look['page']};font-family:$font">$preview
            <table role="presentation" class="d-page" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="{$look['page']}" style="background-color:{$look['page']};font-family:$font"><tr><td class="outer" align="center" style="padding:28px 12px">
            <!--[if mso]><table role="presentation" width="600" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
            <table role="presentation" class="card d-card" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="{$look['card']}" style="max-width:600px;background-color:{$look['card']};border-radius:{$look['card_radius']}px;overflow:hidden">
            $header
            $rows
            </table>
            <!--[if mso]></td></tr></table><![endif]-->$pixel
            </td></tr></table></body></html>
            HTML;
    }

    private static function header(Canvas $canvas): string
    {
        $look = $canvas->look;
        if ($look['header_style'] === 'none') {
            return '';
        }
        $isBand = $look['header_style'] === 'band';
        $store = Settings::get('store_name');
        $canvas->isFixed = false;
        $margin = $look['logo_align'] === 'center' ? 'margin:0 auto' : '';
        $color = $isBand ? '#ffffff' : $look['heading'];
        $type = "$margin;font-size:22px;line-height:1.3;font-weight:800;color:$color";
        $logo = $look['logo'] === null
            ? "<span{$canvas->classes($isBand ? 'logo' : 'd-head')} style=\"$type\">" . Canvas::e($store) . '</span>'
            : $canvas->image(Images::find($look['logo'], $look['logo_width']), $store, $type, !$isBand && $look['logo_dark'] !== null ? 'only-light' : '');
        if (!$isBand && $look['logo'] !== null && $look['logo_dark'] !== null) {
            $logo .= '<!--[if !mso]><!-->' . str_replace('style="display:block;', 'style="display:none;mso-hide:all;', $canvas->image(Images::find($look['logo_dark'], $look['logo_width']), $store, $type, 'only-dark')) . '<!--<![endif]-->';
        }
        $url = Canvas::e($canvas->link('/') ?? Config::url('/'));
        $background = $isBand ? " bgcolor=\"{$look['band_from']}\" style=\"background-color:{$look['band_from']};background-image:linear-gradient(90deg,{$look['band_from']},{$look['band_to']});padding:18px 32px\"" : ' style="padding:24px 32px 8px"';
        return "<tr><td class=\"side\" align=\"{$look['logo_align']}\"$background><a href=\"$url\" target=\"_blank\" style=\"text-decoration:none;color:$color\">$logo</a></td></tr>";
    }
}
