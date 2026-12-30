<?php
declare(strict_types=1);

namespace Gimt\Support\Design;

use Gimt\Admin\Common\MediaPath;
use Gimt\Core\ApiException;
use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Support\HtmlSanitizer;

/**
 * Checks and cleans design documents field by field, as config/design.php describes them. The result holds every known
 * field in a fixed order and nothing else.
 *
 * Two kinds of findings: errors (wrong types, scripts in links, lists that are too long) are never stored, while problems
 * (an empty title, a button without a link) are normal in a draft and only have to be solved before publishing.
 */
final class Document
{
    public const MAX_BYTES = 2_000_000;
    private const MAX_SECTIONS = 60;
    private const MAX_PAGES = 40;
    private const MAX_POPUPS = 30;
    private const MAX_TRANSLATIONS = 3000;
    private const MAX_ERRORS = 100;
    private const MAX_STRING = 160;
    private const MAX_PICKED = 24;

    private const HEX = '/^#([0-9a-f]{6}|[0-9a-f]{8})$/i';
    private const NAME = '/^[a-z0-9]+(-[a-z0-9]+)*$/';
    private const IMAGE = '#^/(media|images)/[\w.-]+(/[\w.-]+)*\.(webp|png|jpe?g|svg)$#i';
    private const LINKS = [
        '#^/(?![/\\\\])[^\s<>"\\\\]*$#',
        '#^\#[a-z][\w-]*$#i',
        '#^https://(?![^/?\#]*@)[^\s<>"\\\\/?\#]+\.[^\s<>"\\\\]+$#iu',
        '#^mailto:(\{support_email\}|[^\s<>"\\\\@?]+@[^\s<>"\\\\@?]+)(\?[^\s<>"\\\\]*)?$#iu',
        '#^tel:(\{support_phone\}|\+?[\d() -]{3,20})$#',
        '#^\{(app_url|whatsapp_url)\}$#',
    ];
    /** Sources that need the slug of an entry. */
    private const NAMED_SOURCES = ['collection', 'category', 'exam', 'class', 'brand'];
    private const SOURCES = [...self::NAMED_SOURCES, 'bestsellers', 'new', 'trending', 'combos', 'discount', 'manual'];
    private const CSS_PARTS = ['all', 'desktop', 'tablet', 'phone'];
    private const SORTS = ['default', 'newest', 'price_asc', 'price_desc', 'rating', 'discount'];

    /** @var array<string, string> path => message */
    private array $errors = [];
    /** @var array<string, string> path => message */
    private array $problems = [];
    /** @var array<string, true> "scope:id" */
    private array $ids = [];

    private function __construct()
    {
    }

    /**
     * A document sent by the editor.
     *
     * @return array{doc: array, problems: array<string, string>}
     * @throws ApiException validation_failed with paths such as "home.sections.3.settings.slides.0.title"
     */
    public static function check(mixed $input): array
    {
        ['doc' => $doc, 'problems' => $problems] = self::strict(static fn (self $check): array => $check->document($input));
        if (array_all($doc['home']['sections'], static fn (array $section): bool => $section['hidden'])) {
            $problems['home.sections'] = 'Your homepage is empty. Add a section, or show one that is hidden.';
        }
        return ['doc' => $doc, 'problems' => $problems + self::missingCoupons(['popups' => $doc['popups'], 'floating.bars' => $doc['floating']['bars']])];
    }

    /** Sections on their own, as far as they are valid: the preview shows data while something is still being typed. @return list<array> */
    public static function readSections(mixed $input): array
    {
        return (new self())->sections($input, 'sections');
    }

    /**
     * A section or popup without id, saved for reuse.
     *
     * @param 'section'|'popup' $kind
     */
    public static function checkBlock(string $kind, mixed $input, string $path): array
    {
        $item = is_array($input) ? ['id' => 'new'] + $input : $input;
        return self::withoutId(self::strict(static fn (self $check): array => ($kind === 'popup' ? $check->popupAt($item, $path) : $check->sectionAt($item, $path)) ?? [])['doc']);
    }

    /** "theme" of a document on its own: a saved look. */
    public static function checkTheme(mixed $input): array
    {
        return self::checkFields(Schema::fields('theme'), $input, 'theme')['doc'];
    }

    /**
     * Fields that are described like those of a design, but stored elsewhere (the look of the admin panel).
     *
     * @param list<array> $fields
     * @return array{doc: array, problems: array<string, string>}
     */
    public static function checkFields(array $fields, mixed $input, string $path = ''): array
    {
        return self::strict(static fn (self $check): array => $check->object($fields, $input, $path));
    }

    /** The lenient counterpart of checkFields(). @param list<array> $fields */
    public static function completeFields(array $fields, array $stored): array
    {
        return (new self())->object($fields, $stored, '');
    }

    /** A stored document of any version: new fields get their defaults, whatever no longer fits is left out. */
    public static function complete(array $stored): array
    {
        return (new self())->document($stored);
    }

    /** A complete section without id, made from the few fields that matter. */
    public static function section(array $partial): array
    {
        return self::withoutId((new self())->sectionAt(['id' => 'new'] + $partial, ''));
    }

    public static function popup(array $partial): array
    {
        return self::withoutId((new self())->popupAt(['id' => 'new'] + $partial, ''));
    }

    public static function theme(array $partial): array
    {
        return self::completeFields(Schema::fields('theme'), $partial);
    }

    /** @param 'items'|'bars' $list */
    public static function floatingPart(string $list, array $partial): array
    {
        $fields = array_column(Schema::fields('floating'), 'fields', 'key')[$list];
        return self::completeFields($fields, $partial);
    }

    public static function column(array $partial): array
    {
        return self::withoutId((new self())->columnAt(['id' => 'new'] + $partial, ''));
    }

    public static function encode(array $doc): string
    {
        return json_encode(self::forJson($doc), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    }

    /** Lists stay lists; only "hi" is an object even when it is empty. */
    public static function forJson(array $doc): array
    {
        return ['hi' => (object) $doc['hi']] + $doc;
    }

    /**
     * A popup or bar must not promise a coupon that nobody can use.
     *
     * @param array<string, list<array>> $lists by path
     * @return array<string, string> path => message
     */
    private static function missingCoupons(array $lists): array
    {
        $codes = [];
        foreach ($lists as $path => $items) {
            foreach ($items as $i => $item) {
                $codes += $item['active'] && $item['coupon_code'] !== null ? ["$path.$i.coupon_code" => $item['coupon_code']] : [];
            }
        }
        $known = $codes === [] ? [] : Db::column('SELECT code FROM coupons WHERE code IN (' . Db::in($codes) . ')', array_values($codes));
        return array_map(static fn (string $code): string => "There is no coupon $code. Add it under Offers, Coupons, or choose another one.", array_diff($codes, $known));
    }

    private static function withoutId(array $item): array
    {
        return array_diff_key($item, ['id' => 1]);
    }

    /** @return array{doc: array, problems: array<string, string>} */
    private static function strict(callable $read): array
    {
        $check = new self();
        $doc = $read($check);
        if ($check->errors !== []) {
            throw ApiException::validation(array_slice($check->errors, 0, self::MAX_ERRORS, true), 'Some values cannot be saved. Please check the marked fields.');
        }
        return ['doc' => $doc, 'problems' => $check->problems];
    }

    // ── Structure ───────────────────────────────────────────

    private function document(mixed $input): array
    {
        $input = Upgrade::document($this->map($input, ''));
        if ($input['schema'] !== Upgrade::SCHEMA) {
            $this->errors['schema'] = 'This design comes from another version of the shop and cannot be read here.';
        }
        $doc = ['schema' => Upgrade::SCHEMA];
        $doc['theme'] = $this->object(Schema::fields('theme'), $input['theme'] ?? [], 'theme');
        $doc['header'] = $this->object(Schema::fields('header'), $input['header'] ?? [], 'header');
        $doc['footer'] = $this->object(array_filter(Schema::fields('footer'), static fn (array $field): bool => $field['key'] !== 'columns'), $input['footer'] ?? [], 'footer')
            + ['columns' => $this->each($input['footer']['columns'] ?? [], 'footer.columns', 6, $this->columnAt(...))];
        $doc['floating'] = $this->floating($input['floating'] ?? []);
        $doc['home'] = ['sections' => $this->sections($input['home']['sections'] ?? [], 'home.sections')];
        $doc['offers'] = $this->object(Schema::fields('offers'), $input['offers'] ?? [], 'offers');
        $doc['pages'] = $this->each($input['pages'] ?? [], 'pages', self::MAX_PAGES, $this->pageAt(...));
        $doc['popups'] = $this->each($input['popups'] ?? [], 'popups', self::MAX_POPUPS, $this->popupAt(...));
        $doc['css'] = $this->css($input['css'] ?? []);
        $doc['hi'] = $this->translations($input['hi'] ?? []);

        $slugs = [];
        foreach ($doc['pages'] as $i => $page) {
            if ($page['active'] && isset($slugs[$page['slug']])) {
                $this->problems["pages.$i.slug"] = 'Another page already has this address.';
            }
            $slugs += $page['active'] ? [$page['slug'] => true] : [];
        }
        return $doc;
    }

    /** @return list<array> */
    private function sections(mixed $input, string $path): array
    {
        $sections = $this->each($input, $path, self::MAX_SECTIONS, $this->sectionAt(...));
        $single = [];
        foreach ($sections as $i => ['type' => $type]) {
            if (!Schema::section($type)['repeatable'] && isset($single[$type])) {
                $this->errors["$path.$i"] = 'A page can have only one section of this type: ' . Schema::section($type)['label'] . '.';
            }
            $single[$type] = true;
        }
        return $sections;
    }

    private function sectionAt(mixed $input, string $path): ?array
    {
        $input = $this->map($input, $path);
        $schema = is_string($input['type'] ?? null) ? Schema::section($input['type']) : null;
        if ($schema === null) {
            $this->errors[self::join($path, 'type')] = 'This kind of section is not known.';
            return null;
        }
        $base = $this->object(Schema::fields('section_base'), $input, $path);
        $section = ['id' => $this->id($input['id'] ?? null, $path, 'section'), 'type' => $input['type']] + $base + [
            'style' => $this->object(Schema::fields('section_style'), $input['style'] ?? [], self::join($path, 'style')),
            'settings' => $this->object($schema['fields'], $input['settings'] ?? [], self::join($path, 'settings')),
        ];
        return $this->forgiveHidden($section, $path);
    }

    private function pageAt(mixed $input, string $path): array
    {
        $input = $this->map($input, $path);
        $page = ['id' => $this->id($input['id'] ?? null, $path, 'page')] + $this->object(Schema::fields('page'), $input, $path);
        $page['sections'] = $this->sections($input['sections'] ?? [], self::join($path, 'sections'));
        return $this->forgiveHidden($page, $path);
    }

    private function popupAt(mixed $input, string $path): array
    {
        $input = $this->map($input, $path);
        return ['id' => $this->id($input['id'] ?? null, $path, 'popup')] + $this->object(Schema::popup(), $input, $path);
    }

    private function columnAt(mixed $input, string $path): ?array
    {
        $input = $this->map($input, $path);
        $schema = is_string($input['type'] ?? null) ? Schema::column($input['type']) : null;
        if ($schema === null) {
            $this->errors[self::join($path, 'type')] = 'This kind of column is not known.';
            return null;
        }
        return ['id' => $this->id($input['id'] ?? null, $path, 'column'), 'type' => $input['type']] + $this->object($schema['fields'], $input, $path);
    }

    private function floating(mixed $input): array
    {
        $floating = $this->object(Schema::fields('floating'), $input, 'floating');
        foreach ($floating['items'] as $i => $item) {
            if ($item['active'] && $item['kind'] === 'link' && $item['url'] === null) {
                $this->problems["floating.items.$i.url"] = 'Choose where this button leads.';
            }
            if ($item['active'] && $item['kind'] === 'group' && $item['items'] === []) {
                $this->problems["floating.items.$i.items"] = 'Add at least one button.';
            }
        }
        return $floating;
    }

    /** @return array<string, string> */
    private function css(mixed $input): array
    {
        $input = $this->map($input, 'css');
        $clean = [];
        foreach (self::CSS_PARTS as $part) {
            $css = $input[$part] ?? '';
            $css = is_string($css) ? Css::tidy($css) : $this->refuse(['type' => 'text'], "css.$part", 'This has to be a text.');
            ['error' => $error, 'problem' => $problem] = Css::check($css);
            if ($error !== null) {
                $css = $this->refuse(['type' => 'text'], "css.$part", $error);
            } elseif ($problem !== null) {
                $this->problems["css.$part"] = $problem;
            }
            $clean[$part] = $css;
        }
        if (strlen(implode('', $clean)) > Css::MAX_BYTES) {
            $this->errors['css'] = 'Your CSS is larger than ' . Css::MAX_BYTES / 1000 . ' kB. Remove what you no longer need.';
        }
        return $clean;
    }

    /** @return array<string, string> */
    private function translations(mixed $input): array
    {
        $input = $this->map($input, 'hi');
        if (count($input) > self::MAX_TRANSLATIONS) {
            $this->errors['hi'] = 'No more than ' . self::MAX_TRANSLATIONS . ' translations are possible.';
            $input = array_slice($input, 0, self::MAX_TRANSLATIONS, true);
        }
        $clean = [];
        foreach ($input as $english => $hindi) {
            $english = (string) $english;
            [$english, $hindi] = [self::plain($english, true), is_string($hindi) ? self::plain($hindi, true) : null];
            if ($hindi === null || max(mb_strlen($english), mb_strlen($hindi)) > 2000) {
                $this->errors['hi.' . mb_substr($english, 0, 60)] = 'A translation is a text of at most 2000 characters.';
            }
            if ($english !== '' && (string) $hindi !== '') {
                $clean[$english] = $hindi;
            }
        }
        return $clean;
    }

    /** @param callable(mixed, string): ?array $read */
    private function each(mixed $input, string $path, int $max, callable $read): array
    {
        if (!is_array($input) || !array_is_list($input)) {
            $this->errors[$path] = 'This value is not valid.';
            return [];
        }
        if (count($input) > $max) {
            $this->errors[$path] = "No more than $max are possible here.";
            $input = array_slice($input, 0, $max);
        }
        $items = [];
        foreach ($input as $i => $item) {
            $items[] = $read($item, "$path.$i");
        }
        return array_values(array_filter($items, static fn (?array $item): bool => $item !== null));
    }

    // ── Fields ──────────────────────────────────────────────

    private function object(array $fields, mixed $input, string $path): array
    {
        $input = $this->map($input, $path);
        $clean = [];
        foreach ($fields as $field) {
            $key = $field['key'];
            $clean[$key] = array_key_exists($key, $input) ? $this->value($field, $input[$key], self::join($path, $key)) : Field::defaultOf($field);
        }
        foreach ($fields as $field) {
            $isShown = !isset($field['when']) || in_array($clean[$field['when']['key']], $field['when']['in'], true);
            if (isset($field['required']) && $isShown && in_array($clean[$field['key']], ['', null, []], true)) {
                $this->problems[self::join($path, $field['key'])] = 'Please fill this in.';
            } elseif (!$isShown) {
                $this->forgive(self::join($path, $field['key']));
            }
        }
        if (isset($clean['starts_at'], $clean['ends_at']) && $clean['ends_at'] <= $clean['starts_at']) {
            $this->problems[self::join($path, 'ends_at')] = 'The end must be later than the start.';
        }
        return $this->forgiveHidden($clean, $path);
    }

    private function value(array $field, mixed $value, string $path): mixed
    {
        if ($value === null) {
            return isset($field['nullable']) ? null : Field::defaultOf($field);
        }
        return match ($field['type']) {
            'group' => $this->group($field, $value, $path),
            'list' => $this->each($value, $path, $field['max'], fn (mixed $item, string $at): array => ['id' => $this->id($item['id'] ?? null, $at, $path)] + $this->object($field['fields'] ?? [], $item, $at)),
            'strings' => $this->strings($field, $value, $path),
            'background' => $this->background($value, $path),
            'link_button' => $this->object([Field::text('label', '', max: 40, required: true), Field::url('url', '', required: true)], $value, $path),
            'product_source' => $this->source($value, $path),
            'days' => $this->days($field, $value, $path),
            'toggle' => is_bool($value) ? $value : $this->refuse($field, $path, 'Choose yes or no.'),
            'number', 'range' => $this->number($field, $value, $path),
            'select' => in_array($value, array_column($field['options'], 'value'), true) ? $value : $this->refuse($field, $path, 'Choose one of the listed options.'),
            default => $this->text($field, $value, $path),
        };
    }

    private function text(array $field, mixed $value, string $path): ?string
    {
        if (!is_string($value)) {
            return $this->refuse($field, $path, 'This has to be a text.');
        }
        $text = match ($field['type']) {
            'html' => HtmlSanitizer::clean($value) ?? '',
            'textarea' => self::plain($value, true),
            'color' => strtolower(trim($value)),
            'coupon' => strtoupper(trim($value)),
            'html_id' => trim($value) === '' ? '' : '#' . ltrim(trim($value), '#'),
            'text' => self::plain($value, false),
            default => trim($value),
        };
        // Cleaning can make a text longer. A stored one is kept all the same: only a save is refused.
        $max = $field['max'] ?? 300;
        if (max(mb_strlen($value), mb_strlen($text)) > $max) {
            $this->errors[$path] = "Must be $max characters or fewer" . ($field['type'] === 'html' ? ', including the formatting.' : '.');
        }
        if ($text === '') {
            return isset($field['nullable']) ? null : '';
        }
        $problem = match ($field['type']) {
            'color' => preg_match(self::HEX, $text) ? null : 'Choose a colour.',
            'image' => self::isImage($text) ? null : 'Choose a picture from the media library.',
            'icon' => preg_match(self::NAME, $text) || self::isImage($text) ? null : 'Choose an icon or a picture.',
            'font' => preg_match(self::NAME, $text) ? null : 'Choose a font from the list.',
            'url' => self::isLink($text) ? null : 'Use a page of this shop such as /offers, or a full address that starts with https://',
            'coupon' => preg_match('/^[A-Z0-9][A-Z0-9_-]*$/', $text) ? null : 'Enter the code of a coupon, for example WELCOME10.',
            'html_id' => preg_match('/^#[a-z][\w-]*$/i', $text) ? null : 'Use letters, numbers and hyphens, for example #my-offer.',
            'time' => preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $text) ? null : 'Choose a time.',
            'datetime' => preg_match('/^(\d{4})-(\d\d)-(\d\d)T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/', $text, $m) && checkdate((int) $m[2], (int) $m[3], (int) $m[1]) ? null : 'Choose a date and a time.',
            default => null,
        };
        $problem ??= isset($field['pattern']) && !preg_match($field['pattern'][0], $text) ? $field['pattern'][1] : null;
        if ($problem !== null) {
            return $this->refuse($field, $path, $problem);
        }
        if (in_array($field['type'], ['image', 'icon'], true) && str_starts_with($text, '/media/') && !is_file(Config::media(substr($text, 7)))) {
            $this->problems[$path] = 'This picture was deleted. Choose another one.';
        }
        if ($field['type'] === 'html' && ($foreign = MediaPath::htmlProblem($text)) !== null) {
            $this->problems[$path] = $foreign;
        }
        return $field['type'] === 'datetime' ? substr($text, 0, 16) : $text;
    }

    private function number(array $field, mixed $value, string $path): int|float|null
    {
        ['min' => $min, 'max' => $max] = $field;
        $isWhole = !is_float($field['step'] ?? 1);
        if ((!is_int($value) && !is_float($value)) || ($isWhole && (float) $value !== floor((float) $value))) {
            return $this->refuse($field, $path, $isWhole ? 'Enter a whole number.' : 'Enter a number.');
        }
        if ($value < $min || $value > $max) {
            return $this->refuse($field, $path, "Choose a number from $min to $max.");
        }
        return $value == (int) $value ? (int) $value : round((float) $value, 2);
    }

    private function background(mixed $value, string $path): array
    {
        return $this->object([
            Field::select('type', '', ['none' => '', 'color' => '', 'gradient' => '', 'image' => '']),
            Field::color('color', '', nullable: true),
            Field::color('from', '', nullable: true),
            Field::color('to', '', nullable: true),
            Field::range('angle', '', 0, 360, default: 90),
            Field::image('image', '', nullable: true, required: true, when: ['key' => 'type', 'in' => ['image']]),
            Field::color('overlay', '', nullable: true),
            Field::range('overlay_opacity', '', 0, 100),
        ], $value, $path);
    }

    /** @return list<int> in the order of the week */
    private function days(array $field, mixed $value, string $path): array
    {
        if (!is_array($value) || array_any($value, static fn (mixed $day): bool => !is_int($day) || $day < 1 || $day > 7)) {
            return $this->refuse($field, $path, 'Choose the days from the list.');
        }
        return array_values(array_intersect(range(1, 7), $value));
    }

    private function group(array $field, mixed $value, string $path): array
    {
        $id = isset($field['id']) ? ['id' => $this->id(is_array($value) ? $value['id'] ?? null : null, $path, $path)] : [];
        return $id + $this->object($field['fields'], $value, $path);
    }

    /** @return list<string> without empty entries */
    private function strings(array $field, mixed $value, string $path): array
    {
        $entry = ['key' => '', 'type' => 'text', 'max' => self::MAX_STRING] + array_intersect_key($field, ['pattern' => 1]);
        $rows = $this->each($value, $path, $field['max'], fn (mixed $text, string $at): array => [$this->text($entry, $text, $at)]);
        return array_values(array_filter(array_column($rows, 0), static fn (string $text): bool => $text !== ''));
    }

    private function source(mixed $value, string $path): array
    {
        $options = static fn (array $values): array => array_combine($values, $values);
        $input = $this->map($value, $path);
        $source = $this->object([
            Field::select('type', '', $options(self::SOURCES), default: 'bestsellers'),
            Field::text('slug', '', max: 200, nullable: true, required: true, pattern: [self::NAME, 'Choose an entry from the list.'], when: ['key' => 'type', 'in' => self::NAMED_SOURCES]),
        ], $input, $path);
        $source['ids'] = array_column($this->each($input['ids'] ?? [], "$path.ids", self::MAX_PICKED, fn (mixed $id, string $at): array => [is_int($id) && $id > 0 ? $id : $this->refuse(['type' => 'number', 'min' => 0], $at, 'Choose a product.')]), 0);
        $source['ids'] = array_values(array_unique(array_filter($source['ids'])));
        if ($source['type'] === 'manual' && $source['ids'] === []) {
            $this->problems["$path.ids"] = 'Pick at least one product.';
        }
        return $source + $this->object([Field::select('sort', '', $options(self::SORTS)), Field::range('limit', '', 1, 24, default: 12)], $input, $path);
    }

    private function id(mixed $value, string $path, string $scope): string
    {
        $isValid = is_string($value) && strlen($value) <= 64 && preg_match(self::NAME, $value);
        if (!$isValid || isset($this->ids["$scope:$value"])) {
            $this->errors[self::join($path, 'id')] = $isValid ? 'This id is used twice.' : 'Every entry needs an id of small letters, numbers and hyphens.';
            for ($i = count($this->ids) + 1; isset($this->ids["$scope:item-$i"]); $i++);
            $value = "item-$i";
        }
        $this->ids["$scope:$value"] = true;
        return $value;
    }

    /** @return array<string|int, mixed> */
    private function map(mixed $value, string $path): array
    {
        if (is_array($value) && ($value === [] || !array_is_list($value))) {
            return $value;
        }
        $this->errors[$path] = 'This value is not valid.';
        return [];
    }

    // ── Helpers ─────────────────────────────────────────────

    /** Records the error and returns the default, so that checking goes on. */
    private function refuse(array $field, string $path, string $message): mixed
    {
        $this->errors[$path] = $message;
        return Field::defaultOf($field);
    }

    /** What visitors cannot see may be unfinished. */
    private function forgiveHidden(array $item, string $path): array
    {
        if (($item['hidden'] ?? false) === true || ($item['active'] ?? true) === false) {
            $this->forgive($path);
        }
        return $item;
    }

    private function forgive(string $path): void
    {
        $this->problems = array_filter($this->problems, static fn (string $at): bool => $at !== $path && !str_starts_with($at, "$path."), ARRAY_FILTER_USE_KEY);
    }

    private static function join(string $path, string $key): string
    {
        return $path === '' ? $key : "$path.$key";
    }

    /** Plain text: no control characters and nothing a browser would read as a tag ("5 < 10" and "I <3 books" are fine). */
    private static function plain(string $text, bool $keepLines): string
    {
        $text = $keepLines
            ? preg_replace(['/\r\n?/', '/[\x00-\x08\x0B-\x1F\x7F]/'], ["\n", ''], $text)
            : preg_replace('/[\x00-\x1F\x7F]+/', ' ', $text);
        do {
            $before = $text;
            $text = preg_replace('~</?[a-z!?][^>]*>~i', '', $text);
        } while ($text !== $before);
        return trim(preg_replace('~<(?=/?[a-z!?])~i', '< ', $text));
    }

    private static function isImage(string $path): bool
    {
        return !str_contains($path, '..') && preg_match(self::IMAGE, $path) === 1;
    }

    private static function isLink(string $url): bool
    {
        foreach (self::LINKS as $pattern) {
            if (preg_match($pattern, $url) === 1) {
                return true;
            }
        }
        return false;
    }
}
