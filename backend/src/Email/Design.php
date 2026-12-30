<?php
declare(strict_types=1);

namespace Gimt\Email;

use Gimt\Core\Db;
use Gimt\Support\CategoryTree;
use Gimt\Support\Features;

/** The design of a mail: subject, preview text and blocks. See MailDesign in frontend/src/types/email.ts. */
final class Design
{
    private const MAX_BLOCKS = 60;
    private const MAX_IN_COLUMN = 10;
    /** Blocks that advertise something. The law keeps them out of mails people get without having agreed to offers. */
    private const ADVERTISING = ['products', 'coupon'];

    /**
     * Checks a design from the editor and returns it complete and clean, or throws with one message per field.
     *
     * @param list<string> $groups variables and data the mail has
     * @param bool $isService a mail people get without having agreed to offers
     * @param bool $isDraft required texts may still be empty
     */
    public static function clean(mixed $input, array $groups, bool $isService = false, bool $isDraft = false, string $path = 'design'): array
    {
        $fields = new Fields(Schema::variables($groups));
        $design = self::read($fields, $input, $groups, $isService, $path);
        $fields->assert($isDraft);
        return $design;
    }

    /** The same, adding its messages to $fields. */
    public static function read(Fields $fields, mixed $input, array $groups, bool $isService, string $path): array
    {
        $input = is_array($input) ? $input : [];
        $line = static fn (string $key, string $label, int $max, bool $required): string => (string) $fields->value(['type' => 'text', 'label' => $label, 'max' => $max, 'required' => $required, 'default' => ''], $input[$key] ?? '', "$path.$key");
        $design = ['subject' => $line('subject', 'Subject', 150, true), 'preheader' => $line('preheader', 'Preview text', 200, false), 'blocks' => []];

        $blocks = is_array($input['blocks'] ?? null) ? array_values($input['blocks']) : [];
        if (count($blocks) > self::MAX_BLOCKS) {
            $fields->fail("$path.blocks", 'This mail is too long. Use ' . self::MAX_BLOCKS . ' blocks at most.');
            return $design;
        }
        $allowed = Schema::blocks($groups);
        $ids = [];
        foreach ($blocks as $i => $block) {
            $clean = self::block($fields, $block, $allowed, $groups, $isService, "$path.blocks.$i", $ids);
            if ($clean !== null) {
                $design['blocks'][] = $clean;
            }
        }
        // The button of a security mail cannot be removed: without it the mail would be useless.
        if (in_array('action', $groups, true) && !in_array('action', array_column($design['blocks'], 'type'), true)) {
            $design['blocks'][] = self::make('action');
        }
        return $design;
    }

    /** @param array<string, true> $ids those already used in this mail */
    private static function block(Fields $fields, mixed $block, array $allowed, array $groups, bool $isService, string $path, array &$ids, bool $isNested = false): ?array
    {
        $type = is_array($block) && is_string($block['type'] ?? null) ? $block['type'] : '';
        $schema = $allowed[$type] ?? null;
        if ($schema === null || ($isNested && !($schema['nested'] ?? false))) {
            return $fields->fail($path, isset(Schema::get('blocks')[$type]) ? "The block \"" . Schema::get('blocks')[$type]['label'] . '" cannot be used here.' : 'This block is not known.');
        }
        if ($isService && in_array($type, self::ADVERTISING, true)) {
            return $fields->fail($path, 'Mails about an order or account must not advertise products or coupons. Remove this block, or change the kind of mail to marketing.');
        }
        $id = is_string($block['id'] ?? null) && preg_match('/^[\w-]{1,40}$/', $block['id']) && !isset($ids[$block['id']]) ? $block['id'] : self::id();
        $ids[$id] = true;
        $clean = [
            'id' => $id,
            'type' => $type,
            'settings' => $fields->object($schema['fields'], $block['settings'] ?? [], "$path.settings"),
            'style' => $fields->object(Schema::get('block_style'), $block['style'] ?? [], "$path.style"),
            'show_if' => $isNested || ($schema['locked'] ?? false) ? null : self::showIf($fields, $block['show_if'] ?? null, $groups, "$path.show_if"),
        ];
        if ($type === 'coupon' && $clean['settings']['source'] === 'personal' && !in_array('coupon', $groups, true)) {
            $fields->fail("$path.settings.source", 'Personal coupons are made by flows. Choose one of your coupons here.');
        }
        if ($type === Schema::NESTED_IN) {
            $clean['columns'] = [];
            foreach (range(0, substr_count((string) $clean['settings']['layout'], '-')) as $c) {
                $inner = is_array($block['columns'][$c] ?? null) ? array_values($block['columns'][$c]) : [];
                if (count($inner) > self::MAX_IN_COLUMN) {
                    $fields->fail("$path.columns.$c", 'Use ' . self::MAX_IN_COLUMN . ' blocks per column at most.');
                    $inner = [];
                }
                $clean['columns'][$c] = [];
                foreach ($inner as $i => $child) {
                    $child = self::block($fields, $child, $allowed, $groups, $isService, "$path.columns.$c.$i", $ids, true);
                    if ($child !== null) {
                        $clean['columns'][$c][] = $child;
                    }
                }
            }
        }
        return $clean;
    }

    private static function showIf(Fields $fields, mixed $showIf, array $groups, string $path): ?array
    {
        if (!is_array($showIf) || ($showIf['variable'] ?? '') === '') {
            return null;
        }
        return is_string($showIf['variable']) && isset(Schema::variables($groups)[$showIf['variable']])
            ? ['variable' => $showIf['variable'], 'is' => ($showIf['is'] ?? '') === 'empty' ? 'empty' : 'filled']
            : $fields->fail($path, 'This value is not available in this mail.');
    }

    // ── Designs written in code ─────────────────────────────

    /**
     * A block with the defaults of the schema.
     *
     * @param array $more style, show_if, columns
     */
    public static function make(string $type, array $settings = [], array $more = []): array
    {
        return ['id' => self::id(), 'type' => $type, 'settings' => $settings + array_column(Schema::get('blocks')[$type]['fields'], 'default', 'key'),
            'style' => ($more['style'] ?? []) + array_column(Schema::get('block_style'), 'default', 'key'), 'show_if' => $more['show_if'] ?? null]
            + (isset($more['columns']) ? ['columns' => array_map(self::blocks(...), $more['columns'])] : []);
    }

    /**
     * @param list<array{0: string, 1?: array, 2?: array}> $blocks arguments of make()
     * @return array{subject: string, preheader: string, blocks: list<array>}
     */
    public static function compose(string $subject, string $preheader, array $blocks): array
    {
        return ['subject' => $subject, 'preheader' => $preheader, 'blocks' => self::blocks($blocks)];
    }

    private static function blocks(array $blocks): array
    {
        return array_map(static fn (array $block): array => self::make(...$block), $blocks);
    }

    private static function id(): string
    {
        return bin2hex(random_bytes(4));
    }

    // ── What the owner should know before sending ───────────

    /**
     * Things that are allowed but look like mistakes: dead links, coupons that have ended, what is switched off in the shop, missing pictures.
     *
     * @return list<array{block: ?string, message: string}>
     */
    public static function warnings(array $design): array
    {
        $warnings = [];
        $warn = static function (?string $block, string $message) use (&$warnings): void {
            $warnings["$block|$message"] = ['block' => $block, 'message' => $message];
        };
        if ($design['preheader'] === '') {
            $warn(null, 'Without a preview text, the inbox shows the first words of the mail next to the subject.');
        }
        foreach (self::flat($design['blocks']) as $block) {
            $settings = $block['settings'];
            foreach (self::urls($settings) as $url) {
                $problem = self::linkProblem($url);
                if ($problem !== null) {
                    $warn($block['id'], $problem);
                }
            }
            if ($block['type'] === 'coupon' && !Features::on('coupons')) {
                $warn($block['id'], 'Coupon codes are switched off in the shop. This block stays out of the mail.');
            } elseif ($block['type'] === 'coupon' && $settings['source'] === 'fixed') {
                $coupon = Db::one('SELECT is_active, (ends_at IS NOT NULL AND ends_at <= NOW()) AS has_ended FROM coupons WHERE code = ?', [$settings['code']]);
                $problem = match (true) {
                    $settings['code'] === '' => 'Choose a coupon. Until then this block stays out of the mail.',
                    $coupon === null => "The coupon {$settings['code']} does not exist. This block stays out of the mail.",
                    !$coupon['is_active'], (bool) $coupon['has_ended'] => "The coupon {$settings['code']} is switched off or has ended. This block stays out of the mail.",
                    default => null,
                };
                if ($problem !== null) {
                    $warn($block['id'], $problem);
                }
            }
            if ($block['type'] === 'image' && $settings['image'] === null) {
                $warn($block['id'], 'Choose a picture.');
            }
            if (in_array($block['type'], ['image', 'hero'], true) && $settings['image'] !== null && ($settings['alt'] ?? $settings['image_alt']) === '') {
                $warn($block['id'], 'Describe the picture in a few words: many mail programs show pictures only after a tap.');
            }
        }
        return array_values($warnings);
    }

    /** All blocks including those inside columns. @return iterable<array> */
    public static function flat(array $blocks): iterable
    {
        foreach ($blocks as $block) {
            yield $block;
            foreach ($block['columns'] ?? [] as $column) {
                yield from self::flat($column);
            }
        }
    }

    /** @return list<string> */
    private static function urls(array $settings): array
    {
        $urls = array_filter([$settings['url'] ?? null, $settings['button_url'] ?? null], static fn (?string $url): bool => $url !== null && $url !== '');
        preg_match_all('/href="([^"]*)"/', $settings['html'] ?? '', $matches);
        return [...array_values($urls), ...array_map(html_entity_decode(...), $matches[1])];
    }

    /** Pages of the shop are looked up; other websites are not contacted. */
    private static function linkProblem(string $url): ?string
    {
        if (!Links::isAllowed($url)) {
            return "The link $url is not complete. Use https://… or a page of the shop such as /offers.";
        }
        $path = Links::shopPath($url);
        if ($path !== null && !Features::pathIsOn($path)) {
            return "The page $path is switched off in the shop. The mail leaves out this link.";
        }
        if ($path === null || !preg_match('#^/(product|collection|category)/(.+)$#', $path, $m)) {
            return null;
        }
        $slug = rawurldecode(basename($m[2]));
        $exists = match ($m[1]) {
            'product' => Db::value("SELECT 1 FROM products WHERE slug = ? AND status = 'active'", [$slug]) !== null,
            'collection' => Db::value('SELECT 1 FROM collections WHERE slug = ? AND is_active = 1', [$slug]) !== null,
            'category' => CategoryTree::find($slug) !== null,
        };
        return $exists ? null : "The page $path does not exist in the shop.";
    }
}
