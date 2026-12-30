<?php
declare(strict_types=1);

namespace Gimt\Support\Design;

/**
 * Turns documents of earlier versions into the present one without changing how the shop looks: stored drafts and versions
 * when they are read, imported files, and what an editor window sends that was opened before the change.
 */
final class Upgrade
{
    public const SCHEMA = 2;
    /** "Phones" ended at 768 px, tablets counted as computers. */
    private const DEVICES = ['mobile' => 'phone', 'desktop' => 'desktop_tablet'];
    /** A closed bar stayed away for good. */
    private const NEVER_AGAIN_DAYS = 365;

    /** A document that is up to date comes back as it is. */
    public static function document(array $doc): array
    {
        if (($doc['schema'] ?? 1) !== 1) {
            return $doc;
        }
        $doc['schema'] = self::SCHEMA;
        $doc['theme'] = self::theme($doc['theme'] ?? []);
        $doc['floating'] ??= self::floating(self::map($doc['widgets'] ?? null), self::map($doc['header'] ?? null)['sticky'] ?? true);
        if (isset($doc['home']['sections'])) {
            $doc['home']['sections'] = self::all($doc['home']['sections']);
        }
        $doc['pages'] = self::each($doc['pages'] ?? [], static fn (array $page): array => ['sections' => self::all($page['sections'] ?? [])] + $page);
        $doc['popups'] = self::all($doc['popups'] ?? []);
        return array_diff_key($doc, ['widgets' => 1]);
    }

    /** A section or popup on its own, as in a saved block. */
    public static function part(array $part): array
    {
        $devices = $part['devices'] ?? null;
        return is_string($devices) ? ['devices' => self::DEVICES[$devices] ?? $devices] + $part : $part;
    }

    private static function all(mixed $parts): mixed
    {
        return self::each($parts, self::part(...));
    }

    /** Fields and badges had no corners of their own: they grew with those of the product cards. */
    private static function theme(mixed $theme): mixed
    {
        $radius = is_array($theme) ? self::map($theme['card'] ?? null)['radius'] ?? null : null;
        if (!is_int($radius)) {
            return $theme;
        }
        return $theme + ['elements' => ['field' => ['radius' => (int) round(min(22, $radius * 10 / 12))], 'badge' => ['radius' => (int) round($radius / 2)]]];
    }

    private static function floating(array $widgets, mixed $isSticky): array
    {
        $chat = self::map($widgets['whatsapp'] ?? null);
        $notice = self::map($widgets['notice'] ?? null);
        $side = ($chat['position'] ?? 'right') === 'left' ? 'bottom-left' : 'bottom-right';
        $small = ['corner' => $side, 'x' => 12, 'y' => 16];
        $place = ['desktop' => ['corner' => $side, 'x' => 24, 'y' => 24], 'tablet' => $small, 'phone' => $small];
        $label = $chat['label'] ?? 'Chat with us';
        $end = $notice['ends_at'] ?? null;
        $header = $isSticky === false ? 'no' : 'always';
        return [
            'items' => [
                ['id' => 'back-to-top', 'name' => 'Back to top', 'active' => $widgets['back_to_top'] ?? false, 'kind' => 'back_to_top', 'label' => 'Back to top', 'show_label' => 'never', 'place' => $place, 'size' => 'small', 'shape' => 'round'],
                [
                    'id' => 'whatsapp', 'name' => 'WhatsApp chat', 'active' => $chat['show'] ?? false, 'kind' => 'whatsapp', 'label' => $label === '' ? 'WhatsApp' : $label,
                    'show_label' => $label === '' ? 'never' : 'always', 'message' => $chat['message'] ?? null, 'place' => $place, 'size' => 'medium', 'shape' => 'pill',
                ],
            ],
            'bars' => [[
                'id' => 'notice', 'name' => 'Sale bar', 'active' => $notice['show'] ?? false,
                'texts' => [['id' => 'notice-text', 'text' => $notice['text'] ?? '', 'url' => $notice['url'] ?? null]],
                'countdown_to' => ($notice['show_countdown'] ?? false) === true ? $end : null,
                'background' => $notice['background'] ?? null, 'text_color' => $notice['text_color'] ?? '#ffffff', 'closable' => $notice['closable'] ?? true, 'every_days' => self::NEVER_AGAIN_DAYS,
                'rules' => ['ends_at' => $end],
            ]],
            'sticky' => ['header' => ['desktop' => $header, 'tablet' => $header, 'phone' => $header]],
        ];
    }

    private static function map(mixed $value): array
    {
        return is_array($value) ? $value : [];
    }

    /** @param callable(array): array $change */
    private static function each(mixed $items, callable $change): mixed
    {
        return is_array($items) ? array_map(static fn (mixed $item): mixed => is_array($item) ? $change($item) : $item, $items) : $items;
    }
}
