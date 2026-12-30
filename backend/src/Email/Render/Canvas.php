<?php
declare(strict_types=1);

namespace Gimt\Email\Render;

use Gimt\Email\Context;
use Gimt\Email\Links;
use Gimt\Email\Variables;
use Gimt\Support\Features;

/** What all blocks draw with: the look, the data of this mail, and the pieces that need care in mail programs. */
final class Canvas
{
    public const FONTS = [
        'modern' => "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif",
        'arial' => 'Arial,Helvetica,sans-serif',
        'verdana' => 'Verdana,Geneva,sans-serif',
        'trebuchet' => "'Trebuchet MS',Helvetica,sans-serif",
        'georgia' => "Georgia,'Times New Roman',serif",
        'times' => "'Times New Roman',Times,serif",
    ];
    public const LINE = '#e6e3f1';
    public const MUTED = '#6b6c86';
    private const TEXT_SIZES = ['small' => 13, 'normal' => 15, 'large' => 18];

    /** The block has a background of its own, so dark mode must not recolour what stands on it. */
    public bool $isFixed = false;
    /** Width in pixels the block may use. */
    public int $width = 536;

    /** @param array<string, mixed> $look Brand::look() */
    public function __construct(public readonly array $look, public readonly Context $context)
    {
    }

    public static function e(string $text): string
    {
        return htmlspecialchars($text, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }

    public function font(): string
    {
        $font = self::FONTS[$this->look['font']];
        return $this->look['web_font'] === '' ? $font : "'{$this->look['web_font']}',$font";
    }

    /** Plain text with its variables filled in. */
    public function fill(?string $text): string
    {
        return $text === null ? '' : Variables::fill($text, $this->context->variables);
    }

    /** The same, escaped; line breaks are kept. */
    public function html(?string $text): string
    {
        return nl2br(self::e($this->fill($text)), false);
    }

    /** The finished address behind a link, null when there is none or its page is switched off. Not escaped. */
    public function link(?string $url): ?string
    {
        $url = Links::absolute($this->fill($url));
        // A variable may hold anything, so the scheme is checked again after filling.
        return $url === '' || !Links::isAllowed($url) || !Features::pathIsOn(Links::shopPath($url) ?? '') ? null : ($this->context->link)($url);
    }

    /** class="…"; classes starting with "d-" recolour for dark mode. */
    public function classes(string $classes): string
    {
        $kept = $this->isFixed ? preg_grep('/^d-/', explode(' ', $classes), PREG_GREP_INVERT) : explode(' ', $classes);
        return $kept === [] ? '' : ' class="' . implode(' ', $kept) . '"';
    }

    /** Colour and dark mode class for text: a dark colour chosen by hand would vanish on a dark background. */
    public function ink(?string $chosen, string $default, string $class): array
    {
        return [$chosen ?? $this->look[$default] ?? $default, $chosen === null || self::isDark($chosen) ? $this->classes($class) : ''];
    }

    public function paragraph(string $html, string $size = 'normal', ?string $color = null, string $margin = '0', string $align = 'left'): string
    {
        [$ink, $class] = $this->ink($color, 'text', 'd-text');
        $pixels = self::TEXT_SIZES[$size];
        return "<p$class style=\"margin:$margin;font-size:{$pixels}px;line-height:1.6;color:$ink;text-align:$align\">$html</p>";
    }

    public function muted(string $html, string $margin = '0', string $align = 'left'): string
    {
        return "<p{$this->classes('d-muted')} style=\"margin:$margin;font-size:13px;line-height:1.55;color:" . self::MUTED . ";text-align:$align\">$html</p>";
    }

    public function heading(string $html, int $size = 18, string $margin = '0 0 10px', ?string $color = null, string $align = 'left', string $tag = 'h2'): string
    {
        [$ink, $class] = $this->ink($color, 'heading', 'd-head' . ($size > 22 ? ' big' : ''));
        return "<$tag$class style=\"margin:$margin;font-size:{$size}px;line-height:1.28;font-weight:700;color:$ink;text-align:$align\">$html</$tag>";
    }

    /** Filled buttons are table cells, because Outlook ignores the padding of links. */
    public function button(string $label, ?string $url, string $style = 'primary', string $align = 'center', bool $isWide = false, ?string $background = null, ?string $color = null): string
    {
        if ($url === null || $label === '') {
            return '';
        }
        [$href, $label] = [self::e($url), self::e($label)];
        if ($style === 'link') {
            return "<p style=\"margin:0;text-align:$align\"><a href=\"$href\"{$this->classes('d-link')} style=\"font-size:15px;font-weight:700;color:{$this->look['link']};text-decoration:underline\">$label</a></p>";
        }
        $background ??= $this->look['accent'];
        $color ??= $this->look['accent_text'];
        $isOutline = $style === 'outline';
        $cell = $isOutline ? "border:2px solid $background" : "background-color:$background";
        $attribute = $isOutline ? '' : " bgcolor=\"$background\"";
        $ink = $isOutline ? $background : $color;
        $class = $isOutline ? $this->classes('d-outline') : '';
        $link = $isOutline ? $this->classes('d-link') : '';
        $width = $isWide ? ' width="100%"' : '';
        $radius = $this->look['button_radius'];
        return "<table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" align=\"$align\"$width style=\"margin:" . ($align === 'center' ? '0 auto' : '0') . "\"><tr>"
            . "<td$class$attribute align=\"center\" style=\"$cell;border-radius:{$radius}px;mso-padding-alt:13px 28px\">"
            . "<a href=\"$href\"$link target=\"_blank\" style=\"display:block;padding:13px 28px;font-size:15px;line-height:20px;font-weight:700;color:$ink;text-decoration:none;border-radius:{$radius}px\">$label</a></td></tr></table>";
    }

    /** @param array{url: string, width: int, height: int} $image */
    public function image(array $image, string $alt, string $style = '', string $class = ''): string
    {
        $height = $image['height'] > 0 ? " height=\"{$image['height']}\"" : '';
        $class = $class === '' ? '' : " class=\"$class\"";
        return "<img src=\"" . self::e($image['url']) . "\" width=\"{$image['width']}\"$height alt=\"" . self::e($alt) . "\"$class style=\"display:block;border:0;max-width:100%;height:auto;$style\">";
    }

    /** A white symbol on a coloured circle. */
    public function icon(string $name, int $size, ?string $color = null): string
    {
        $color ??= $this->look['accent'];
        $inner = (int) round($size / 2);
        $image = $this->image(['url' => Links::absolute("/images/email/icon-$name.png"), 'width' => $inner, 'height' => $inner], '', 'margin:0 auto');
        return "<table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\"><tr><td width=\"$size\" height=\"$size\" align=\"center\" valign=\"middle\" bgcolor=\"$color\" style=\"width:{$size}px;height:{$size}px;background-color:$color;border-radius:{$size}px\">$image</td></tr></table>";
    }

    /** Tinted box around other content. */
    public function box(string $html, string $background, string $padding = '18px 20px', string $class = 'd-soft'): string
    {
        return "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\"><tr><td{$this->classes($class)} bgcolor=\"$background\" style=\"background-color:$background;border-radius:12px;padding:$padding\">$html</td></tr></table>";
    }

    /**
     * Tinted boxes side by side, one below the other on phones. The boxes are the table cells themselves, so that all are as high as the highest.
     *
     * @param list<array{float, string}> $tiles width in percent and content
     */
    public function tiles(array $tiles, int $gap, string $padding, string $valign = 'top'): string
    {
        $soft = $this->look['soft'];
        $cells = array_map(fn (array $tile): string => "<td{$this->classes('tile d-soft')} width=\"$tile[0]%\" valign=\"$valign\" bgcolor=\"$soft\" style=\"width:$tile[0]%;background-color:$soft;border-radius:12px;padding:$padding\">$tile[1]</td>", $tiles);
        return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="table-layout:fixed"><tr>' . implode("<td class=\"gutter\" width=\"$gap\" style=\"width:{$gap}px;font-size:0;line-height:0\">&nbsp;</td>", $cells) . '</tr></table>';
    }

    /** @param array<string, string> $rows name => value, both plain text; empty values are left out */
    public function table(array $rows): string
    {
        $html = '';
        foreach (array_filter($rows, static fn (string $value): bool => trim($value) !== '') as $name => $value) {
            $html .= "<tr><td{$this->classes('d-muted d-line')} valign=\"top\" style=\"padding:8px 14px 8px 0;font-size:14px;line-height:1.45;color:" . self::MUTED . ';border-bottom:1px solid ' . self::LINE . '">' . self::e((string) $name) . '</td>'
                . "<td{$this->classes('d-head d-line')} valign=\"top\" align=\"right\" style=\"padding:8px 0;font-size:14px;line-height:1.45;font-weight:600;color:{$this->look['heading']};border-bottom:1px solid " . self::LINE . ';word-break:break-word">' . nl2br(self::e($value), false) . '</td></tr>';
        }
        return $html === '' ? '' : "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\">$html</table>";
    }

    public static function isDark(string $color): bool
    {
        [$red, $green, $blue] = sscanf($color, '#%02x%02x%02x');
        return 0.299 * $red + 0.587 * $green + 0.114 * $blue < 140;
    }
}
