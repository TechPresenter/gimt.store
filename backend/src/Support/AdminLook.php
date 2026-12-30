<?php
declare(strict_types=1);

namespace Gimt\Support;

use Gimt\Core\ApiException;
use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Support\Design\Document;

/** The look of the admin panel: config/admin_look.php and what a Super Admin has made of it. */
final class AdminLook
{
    private const WIDTHS = ['third', 'half', 'two_thirds', 'full'];
    private const INKS = ['#ffffff', '#0b0b2b'];
    private const READABLE = 4.5;

    /** What everybody sees. */
    public static function saved(): array
    {
        return self::complete(Format::json(Db::value('SELECT look FROM admin_looks ORDER BY id DESC LIMIT 1') ?? '[]'));
    }

    public static function standard(): array
    {
        return self::complete([]);
    }

    /** @return list<array{key: string, label: string, look: array}> */
    public static function presets(): array
    {
        $presets = self::config()['presets'];
        return array_map(static fn (string $key, array $preset): array => ['key' => $key, 'label' => $preset[0], 'look' => array_replace_recursive(self::standard(), $preset[1])], array_keys($presets), array_values($presets));
    }

    /** A stored look of any version: new fields get their defaults, whatever no longer fits is left out. */
    public static function complete(array $stored): array
    {
        $look = Document::completeFields(self::config()['fields'], $stored);
        $charts = count($look['charts']) === 8 ? $look['charts'] : array_column(self::config()['fields'], 'default', 'key')['charts'];
        return array_replace($look, ['charts' => $charts]) + ['dashboard' => self::dashboard($stored['dashboard'] ?? [])];
    }

    /**
     * A look from the designer. Words on the menu that nobody could read become the clearer of white and dark, as the panel shows them.
     *
     * @throws ApiException validation_failed with paths such as "look.sidebar.from"
     */
    public static function check(mixed $input): array
    {
        ['doc' => $look, 'problems' => $errors] = Document::checkFields(self::config()['fields'], $input, 'look');
        if (count($look['charts']) !== 8) {
            $errors['look.charts'] = 'Charts need exactly eight colours.';
        }
        ['style' => $style, 'from' => $from, 'to' => $to, 'text' => $text] = $look['sidebar'];
        $grounds = $style === 'gradient' ? [$from, $to] : [$from];
        $isReadable = static fn (string $ink): bool => array_all($grounds, static fn (string $ground): bool => Color::contrast($ink, $ground) >= self::READABLE);
        $look['sidebar']['text'] = array_find([$text, ...self::INKS], $isReadable);
        if ($look['sidebar']['text'] === null) {
            $errors['look.sidebar.to'] = 'No words can be read on both colours of the menu. Choose two that are both dark or both light.';
        }
        if ($errors !== []) {
            throw ApiException::validation($errors, 'This look cannot be saved yet.');
        }
        return $look + ['dashboard' => self::dashboard($input['dashboard'] ?? [])];
    }

    /** Every card once, as arranged. One that is new since then stands behind its neighbour in the design. */
    private static function dashboard(mixed $input): array
    {
        $cards = [];
        $known = self::config()['dashboard'];
        foreach (is_array($input) ? $input : [] as $card) {
            $key = is_array($card) && is_string($card['key'] ?? null) ? $card['key'] : '';
            if (isset($known[$key])) {
                $cards[$key] ??= ['key' => $key, 'show' => ($card['show'] ?? true) !== false, 'width' => in_array($card['width'] ?? null, self::WIDTHS, true) ? $card['width'] : $known[$key]];
            }
        }
        $before = null;
        foreach ($known as $key => $width) {
            if (!isset($cards[$key])) {
                $at = $before === null ? 0 : array_search($before, array_keys($cards), true) + 1;
                $cards = array_slice($cards, 0, $at) + [$key => ['key' => $key, 'show' => !in_array($key, self::config()['dashboard_hidden'], true), 'width' => $width]] + array_slice($cards, $at);
            }
            $before = $key;
        }
        return array_values($cards);
    }

    private static function config(): array
    {
        static $config = null;
        return $config ??= require Config::root('config/admin_look.php');
    }
}
