<?php
declare(strict_types=1);

namespace Gimt\Email\Render;

use Gimt\Core\Config;
use Gimt\Support\Settings;

/** Blocks with content typed by the owner. Each method returns [HTML, plain text]; empty HTML leaves the block out. */
final class ContentBlocks
{
    private const TONES = ['success' => ['#e7f6ee', '#0b6b3a'], 'warning' => ['#fff6d6', '#6b4a00'], 'info' => ['#e8f1ff', '#1b4d9b']];
    private const SOCIAL = ['youtube' => 'YouTube', 'linkedin' => 'LinkedIn', 'instagram' => 'Instagram', 'facebook' => 'Facebook', 'x' => 'X'];

    /** @return array{string, string} */
    public static function hero(Canvas $c, array $s): array
    {
        $c->isFixed = true;
        $ink = $s['text_color'];
        $url = $c->link($s['button_url']);
        $image = $s['image'] === null ? '' : self::heroImage($c, $s, $url);
        $isCentered = $s['image_position'] === 'bottom' && $image !== '';
        $align = $isCentered ? 'center' : 'left';
        $copy = ($s['eyebrow'] === null ? '' : "<p style=\"margin:0 0 10px;font-size:13px;line-height:1.4;font-weight:700;letter-spacing:.4px;color:$ink;text-align:$align\">{$c->html($s['eyebrow'])}</p>")
            . "<h1 class=\"big\" style=\"margin:0;font-size:30px;line-height:1.2;font-weight:800;color:$ink;text-align:$align\">{$c->html($s['title'])}</h1>"
            . ($s['text'] === null ? '' : "<p style=\"margin:12px 0 0;font-size:16px;line-height:1.55;color:$ink;text-align:$align\">{$c->html($s['text'])}</p>");
        $button = $c->button($c->fill($s['button_label']), $url, align: $align, background: $s['button_color'], color: $s['button_text']);
        $copy .= $button === '' ? '' : "<div style=\"padding-top:22px\">$button</div>";

        $row = match (true) {
            $image === '' => "<td class=\"hero-text\" style=\"padding:36px 32px\">$copy</td>",
            $s['image_position'] === 'right' => "<td class=\"col hero-text\" width=\"58%\" valign=\"middle\" style=\"width:58%;padding:36px 12px 36px 32px\">$copy</td><td class=\"col hero-pic\" width=\"42%\" valign=\"bottom\" align=\"center\" style=\"width:42%;padding:20px 24px 0 0;vertical-align:bottom\">$image</td>",
            $s['image_position'] === 'top' => "<td align=\"center\">$image</td></tr><tr><td class=\"hero-text\" style=\"padding:28px 32px 36px\">$copy</td>",
            default => "<td class=\"hero-text\" style=\"padding:36px 32px 20px\">$copy</td></tr><tr><td align=\"center\" style=\"padding:0 24px\">$image</td>",
        };
        [$from, $to] = [$s['background_from'], $s['background_to']];
        $html = "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" bgcolor=\"$from\" style=\"background-color:$from;background-image:linear-gradient(120deg,$from,$to)\"><tr>$row</tr></table>";
        return [$html, self::lines($c->fill($s['eyebrow']), mb_strtoupper($c->fill($s['title'])), $c->fill($s['text']), self::target($c->fill($s['button_label']), $url))];
    }

    private static function heroImage(Canvas $c, array $s, ?string $url): string
    {
        $width = ['right' => 220, 'bottom' => 340, 'top' => 600][$s['image_position']];
        $image = $c->image(Images::find($s['image'], $width), $s['image_alt'], 'margin:0 auto;color:' . $s['text_color'], $s['image_position'] === 'top' ? 'wide' : 'hero-img');
        return $url === null ? $image : '<a href="' . Canvas::e($url) . "\" target=\"_blank\">$image</a>";
    }

    /** @return array{string, string} */
    public static function icon(Canvas $c, array $s): array
    {
        return ["<table role=\"presentation\" align=\"{$s['align']}\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\"><tr><td>{$c->icon($s['icon'], (int) $s['size'], $s['color'])}</td></tr></table>", ''];
    }

    /** @return array{string, string} */
    public static function heading(Canvas $c, array $s): array
    {
        $size = ['large' => 26, 'medium' => 20, 'small' => 16][$s['size']];
        return [$c->heading($c->html($s['text']), $size, '0', $s['color'], $s['align'], $s['size'] === 'large' ? 'h1' : 'h2'), mb_strtoupper($c->fill($s['text']))];
    }

    /** @return array{string, string} */
    public static function text(Canvas $c, array $s): array
    {
        $text = new RichText($c, $s['size'], $s['color'], $s['align']);
        return [$text->html($s['html']), $text->text($s['html'])];
    }

    /** @return array{string, string} */
    public static function list(Canvas $c, array $s): array
    {
        $rows = $text = '';
        foreach ($s['items'] as $i => $item) {
            $number = $i + 1;
            $mark = match ($s['marker']) {
                'check' => $c->image(['url' => Config::url('/images/email/check.png'), 'width' => 20, 'height' => 20], ''),
                'number' => "<table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\"><tr><td width=\"24\" height=\"24\" align=\"center\" bgcolor=\"{$c->look['accent']}\" style=\"width:24px;height:24px;border-radius:24px;background-color:{$c->look['accent']};font-size:13px;line-height:24px;font-weight:700;color:{$c->look['accent_text']}\">$number</td></tr></table>",
                'dot' => "<p{$c->classes('d-link')} style=\"margin:0;font-size:18px;line-height:22px;color:{$c->look['accent']}\">&bull;</p>",
            };
            $rows .= "<tr><td width=\"34\" valign=\"top\" style=\"padding:5px 0;width:34px\">$mark</td><td valign=\"top\" style=\"padding:4px 0\">{$c->paragraph($c->html($item))}</td></tr>";
            $text .= ($s['marker'] === 'number' ? "$number. " : '- ') . $c->fill($item) . "\n";
        }
        return [$rows === '' ? '' : "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\">$rows</table>", trim($text)];
    }

    /** @return array{string, string} */
    public static function notice(Canvas $c, array $s): array
    {
        [$background, $ink] = self::TONES[$s['tone']] ?? [$c->look['soft'], null];
        $wasFixed = $c->isFixed;
        $c->isFixed = $wasFixed || $ink !== null;
        $text = new RichText($c, color: $ink);
        $html = $text->html($s['html']);
        $html = $html === '' ? '' : $c->box($html, $background);
        $c->isFixed = $wasFixed;
        return [$html, $text->text($s['html'])];
    }

    /** @return array{string, string} */
    public static function button(Canvas $c, array $s): array
    {
        $url = $c->link($s['url']);
        $label = $c->fill($s['label']);
        return [$c->button($label, $url, $s['style'], $s['align'], $s['full_width']), self::target($label, $url)];
    }

    /** The button of a security mail with the sentences that belong to it. Both are always there. @return array{string, string} */
    public static function action(Canvas $c, array $s): array
    {
        $url = $c->context->variables['action_url'] ?? '';
        $safety = $c->context->data['safety'] ?? 'Nobody from our team will ever ask you for this link or your password.';
        return [
            $c->button($s['label'], $url, align: $s['align']) . $c->muted(Canvas::e($safety), '18px 0 0', $s['align'])
                . $c->muted('Button not working? Copy this address into your browser:<br><span style="word-break:break-all">' . Canvas::e($url) . '</span>', '10px 0 0', $s['align']),
            self::lines("{$s['label']}: $url", $safety),
        ];
    }

    /** @return array{string, string} */
    public static function image(Canvas $c, array $s): array
    {
        $image = $c->image(Images::find($s['image'], (int) round($c->width * $s['width'] / 100)), $c->fill($s['alt']), "border-radius:{$s['radius']}px;margin:" . ['left' => '0', 'center' => '0 auto', 'right' => '0 0 0 auto'][$s['align']]);
        $url = $c->link($s['url']);
        return [$url === null ? $image : '<a href="' . Canvas::e($url) . "\" target=\"_blank\">$image</a>", $url === null ? '' : self::target($c->fill($s['alt']) ?: 'Picture', $url)];
    }

    /** @return array{string, string} */
    public static function details(Canvas $c, array $s): array
    {
        $rows = array_map($c->fill(...), array_column($s['rows'], 'value', 'label'));
        return [$c->table($rows), self::facts($rows)];
    }

    /** @return array{string, string} */
    public static function divider(Canvas $c, array $s): array
    {
        $color = $s['color'] ?? Canvas::LINE;
        return ["<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\"><tr><td" . ($s['color'] === null ? $c->classes('d-line') : '') . " style=\"border-top:{$s['thickness']}px solid $color;font-size:0;line-height:0\">&nbsp;</td></tr></table>", '---'];
    }

    /** @return array{string, string} */
    public static function spacer(Canvas $c, array $s): array
    {
        return ["<div style=\"height:{$s['height']}px;line-height:{$s['height']}px;font-size:0\">&nbsp;</div>", ''];
    }

    /** @return array{string, string} */
    public static function social(Canvas $c, array $s): array
    {
        $cells = $text = '';
        foreach (array_intersect_key(array_filter(Settings::get('social')), self::SOCIAL) as $network => $url) {
            $image = $c->image(['url' => Config::url("/images/email/social-$network.png"), 'width' => 32, 'height' => 32], self::SOCIAL[$network]);
            $cells .= '<td style="padding:0 5px"><a href="' . Canvas::e($c->link($url) ?? '') . "\" target=\"_blank\">$image</a></td>";
            $text .= self::SOCIAL[$network] . ": $url\n";
        }
        return [$cells === '' ? '' : "<table role=\"presentation\" align=\"{$s['align']}\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\"><tr>$cells</tr></table>", trim($text)];
    }

    public static function target(string $label, ?string $url): string
    {
        return $url === null || $label === '' ? '' : "$label: $url";
    }

    public static function lines(string ...$parts): string
    {
        return implode("\n\n", array_filter($parts, 'strlen'));
    }

    /** @param array<string, string> $rows */
    public static function facts(array $rows): string
    {
        $rows = array_filter($rows, 'strlen');
        return implode("\n", array_map(static fn (string $name, string $value): string => "$name: $value", array_map('strval', array_keys($rows)), $rows));
    }
}
