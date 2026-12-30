<?php
declare(strict_types=1);

namespace Gimt\Admin\Seo;

use Gimt\Admin\Common\ContentChange;
use Gimt\Admin\Common\ListQuery;
use Gimt\Admin\Common\MediaPath;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Core\Validator;
use Gimt\Seo\Meta;
use Gimt\Seo\Patterns;
use Gimt\Seo\Records;
use Gimt\Seo\SeoSettings;
use Gimt\Seo\TextWidth;
use Gimt\Support\Audit;
use Gimt\Support\Settings;

/** The meta editor: titles, descriptions and patterns of every page. /admin/seo/records, /record and /patterns */
final class RecordController
{
    private const FIELDS = ['seo_title' => 'string|max:190', 'seo_description' => 'string|max:320', 'focus_keyword' => 'string|max:100', 'og_image' => 'string', 'noindex' => 'bool'];
    private const MAX_BULK = 200;
    private const SAMPLES = 3;
    private const TEXT_LENGTH = 20_000;

    /** @var array<string, string> admin page of a record; {id} is replaced */
    private const EDIT = [
        'product' => '/admin/products/{id}', 'category' => '/admin/categories', 'collection' => '/admin/collections', 'exam' => '/admin/terms?type=exam', 'class' => '/admin/terms?type=class', 'course' => '/admin/terms?type=course',
        'brand' => '/admin/brands', 'publisher' => '/admin/brands', 'author' => '/admin/authors', 'page' => '/admin/cms/pages/{id}', 'post' => '/admin/cms/blog/{id}',
    ];

    /** SeoRecord[] with the number of pages per type; ?type= &state=own|pattern|no_keyword|hidden|override */
    public function index(Request $request): Response
    {
        $all = array_keys(Records::TYPES);
        [$everything, $params] = Records::from($all);
        $counts = Db::pairs("SELECT r.type, COUNT(*) FROM $everything GROUP BY r.type", $params);
        $type = $request->enum('type', $all);
        [$from, $params] = Records::from($type === null ? $all : [$type]);
        $own = "IF(r.type = 'route', o.title, r.seo_title)";
        $list = ListQuery::from($request)
            ->where('1', $params) // the placeholders of $from come before all others
            ->where(match ($request->query('state')) {
                'own' => "$own IS NOT NULL",
                'pattern' => "$own IS NULL",
                'no_keyword' => 'm.focus_keyword IS NULL',
                'hidden' => 'COALESCE(m.noindex, 0) = 1 OR COALESCE(o.noindex, 0) = 1',
                'override' => "r.type <> 'route' AND o.id IS NOT NULL",
                default => '1',
            })
            ->search('r.name', 'r.path', 'r.seo_title', 'o.title', 'm.focus_keyword')
            ->sort(['page' => "FIELD(r.type, 'route', 'category', 'collection', 'product', 'exam', 'class', 'course', 'brand', 'publisher', 'author', 'post', 'page'), r.name, r.path", 'name' => 'r.name, r.path', 'path' => 'r.path'], 'page');
        return $list->page(self::shape($list->rows(Records::columns(), $from)), $list->count($from), ['store' => Settings::get('store_name'), 'counts' => $counts]);
    }

    /** SeoRecordDetail: ?type= &key= */
    public function show(Request $request): Response
    {
        return Response::json(self::detail($request->query('type') ?? '', $request->query('key') ?? ''));
    }

    /** PUT /record {type, key, …FIELDS} */
    public function update(Request $request): Response
    {
        $input = $request->validate(['type' => 'required|string', 'key' => 'required|string'] + self::FIELDS);
        $row = self::find($input['type'], $input['key']);
        $this->save($request, [$row], [$input]);
        return Response::json(self::detail($row['type'], $row['record_key']));
    }

    /** PUT /records {rows: [{type, key, …only what changes}]} */
    public function bulk(Request $request): Response
    {
        $rows = $request->body()['rows'] ?? null;
        if (!is_array($rows) || !array_is_list($rows) || $rows === [] || count($rows) > self::MAX_BULK) {
            throw ApiException::validation(message: 'Choose between 1 and ' . self::MAX_BULK . ' pages.');
        }
        $changes = $errors = [];
        foreach ($rows as $i => $row) {
            try {
                $changes[] = Validator::check((array) $row, self::FIELDS, partial: true);
            } catch (ApiException $e) {
                foreach ($e->fields as $field => $message) {
                    $errors["rows.$i.$field"] = $message;
                }
            }
        }
        if ($errors !== []) {
            throw ApiException::validation($errors);
        }
        $records = array_map(static fn (mixed $row): array => self::find((string) ($row['type'] ?? ''), (string) ($row['key'] ?? '')), $rows);
        $this->save($request, $records, $changes);
        return Response::json(self::shape(array_map(static fn (array $row): array => self::find($row['type'], $row['record_key']), $records)));
    }

    /** SeoPattern[] */
    public function patterns(Request $request): Response
    {
        $patterns = SeoSettings::get('patterns');
        [$from, $params] = Records::from(array_keys(Patterns::DEFAULTS));
        $counts = array_column(Db::all("SELECT r.type, COUNT(*) AS pages, SUM(r.seo_title IS NULL) AS used FROM $from GROUP BY r.type", $params), null, 'type');
        return Response::json(array_map(static fn (string $type): array => $patterns[$type] + [
            'type' => $type,
            'label' => Records::TYPES[$type][0],
            'variables' => Patterns::variables($type),
            'defaults' => Patterns::DEFAULTS[$type],
            'pages' => $counts[$type]['pages'] ?? 0,
            'used' => (int) ($counts[$type]['used'] ?? 0),
        ], array_keys(Patterns::DEFAULTS)));
    }

    /** PUT /patterns {product: {title, description}, …} */
    public function savePatterns(Request $request): Response
    {
        $rules = [];
        foreach (array_keys(Patterns::DEFAULTS) as $type) {
            $rules += ["$type.title" => 'required|string|max:190', "$type.description" => 'required|string|max:320'];
        }
        $input = array_filter($request->validate($rules, partial: true));
        foreach ($input as $type => $pattern) {
            Patterns::check($type, $pattern['title'] ?? '', "$type.title");
            Patterns::check($type, $pattern['description'] ?? '', "$type.description");
        }
        $changed = array_keys(array_filter($input, static fn (array $pattern, string $type): bool => $pattern !== SeoSettings::get('patterns')[$type], ARRAY_FILTER_USE_BOTH));
        SeoSettings::save('patterns', $input + SeoSettings::get('patterns'));
        if ($changed !== []) {
            Audit::log($request, 'seo_settings.update', 'seo_settings', 'patterns', 'Changed the title patterns: ' . implode(', ', array_map(static fn (string $type): string => strtolower(Records::TYPES[$type][0]), $changed)), $input);
        }
        ContentChange::published();
        return $this->patterns($request);
    }

    /** POST /patterns/preview {type, title, description}: what real pages would show */
    public function preview(Request $request): Response
    {
        $input = $request->validate(['type' => 'required|in:' . implode(',', array_keys(Patterns::DEFAULTS)), 'title' => 'required|string|max:190', 'description' => 'required|string|max:320']);
        Patterns::check($input['type'], $input['title'], 'title');
        Patterns::check($input['type'], $input['description'], 'description');
        [$from, $params] = Records::from([$input['type']]);
        // The longest name shows what is left out, the others what is usual.
        $rows = Db::all('(SELECT ' . Records::columns() . " FROM $from ORDER BY CHAR_LENGTH(r.name) DESC LIMIT 1)", $params);
        $rows = [...Db::all('SELECT ' . Records::columns() . " FROM $from WHERE r.record_key <> ? ORDER BY r.seo_title IS NOT NULL, r.record_key LIMIT " . (self::SAMPLES - 1), [...$params, $rows[0]['record_key'] ?? '']), ...$rows];
        $values = Records::values($rows, Patterns::used($input['title'] . $input['description'] . Patterns::FALLBACK[$input['type']]), Settings::get('store_name'));
        return Response::json(array_map(static function (array $row, array $values) use ($input): array {
            $title = Patterns::title($input['title'], $values);
            $description = Patterns::description($input['description'], $values) ?: Patterns::description(Patterns::FALLBACK[$input['type']], $values);
            return ['name' => $row['name'], 'path' => $row['path'], 'title' => $title, 'title_px' => TextWidth::title($title), 'description' => $description, 'description_px' => TextWidth::description($description)];
        }, $rows, $values));
    }

    /**
     * @param list<array> $records
     * @param list<array> $changes only the fields to change
     */
    private function save(Request $request, array $records, array $changes): void
    {
        foreach ($changes as $i => $change) {
            MediaPath::check([count($changes) === 1 ? 'og_image' : "rows.$i.og_image" => $change['og_image'] ?? null]);
        }
        Db::tx(static function () use ($request, $records, $changes): void {
            foreach ($records as $i => $record) {
                self::write($record, array_intersect_key($changes[$i], self::FIELDS));
            }
            $summary = count($records) === 1 ? "Changed the search texts of {$records[0]['path']}" : 'Changed the search texts of ' . count($records) . ' pages';
            Audit::log($request, 'seo_meta.update', 'seo_meta', count($records) === 1 ? "{$records[0]['type']}:{$records[0]['record_key']}" : null, $summary, ['pages' => array_slice(array_column($records, 'path'), 0, 50)]);
        });
        ContentChange::published(...array_column($records, 'path'));
    }

    private static function write(array $record, array $change): void
    {
        $key = ['type' => $record['type'], 'record_key' => $record['record_key']];
        $texts = array_intersect_key($change, ['seo_title' => 1, 'seo_description' => 1]);
        $extra = array_intersect_key($change, ['focus_keyword' => 1, 'og_image' => 1, 'noindex' => 1]);
        if ($record['type'] === 'route') { // pages without a record keep everything but the keyword in seo_overrides
            $row = Db::one('SELECT title, description, og_image, noindex FROM seo_overrides WHERE path = ?', [$record['path']]) ?? ['title' => null, 'description' => null, 'og_image' => null, 'noindex' => 0];
            $row = array_combine(['title', 'description'], [array_key_exists('seo_title', $texts) ? $texts['seo_title'] : $row['title'], array_key_exists('seo_description', $texts) ? $texts['seo_description'] : $row['description']])
                + array_diff_key($extra, ['focus_keyword' => 1]) + $row;
            $row['noindex'] = (int) $row['noindex'];
            Db::delete('seo_overrides', ['path' => $record['path']]);
            if (array_filter($row) !== []) {
                Db::insert('seo_overrides', ['path' => $record['path']] + $row);
            }
            $extra = array_intersect_key($extra, ['focus_keyword' => 1]);
        } elseif ($texts !== []) {
            Db::update(Records::TYPES[$record['type']][1], $texts, ['id' => (int) $record['record_key']]);
        }
        if ($extra !== []) {
            $row = $extra + (Db::one('SELECT focus_keyword, og_image, noindex FROM seo_meta WHERE type = ? AND record_key = ?', array_values($key)) ?? []);
            Db::delete('seo_meta', $key);
            if (array_filter($row) !== []) {
                Db::insert('seo_meta', $key + $row);
            }
        }
    }

    private static function find(string $type, string $key): array
    {
        if (!isset(Records::TYPES[$type])) {
            throw ApiException::notFound('This page no longer exists.');
        }
        [$from, $params] = Records::from([$type]);
        return Db::one('SELECT ' . Records::columns() . " FROM $from WHERE r.record_key = ?", [...$params, $key]) ?? throw ApiException::notFound('This page no longer exists, or it is not visible in the shop.');
    }

    private static function detail(string $type, string $key): array
    {
        $row = self::find($type, $key);
        $pattern = SeoSettings::get('patterns')[$type] ?? null;
        $inherited = $pattern === null ? null : Meta::effective([['seo_title' => null, 'seo_description' => null, 'override_title' => null, 'override_description' => null] + $row])[0];
        $record = self::shape([$row])[0];
        $ofPage = static fn (string $text): ?string => $record["{$text}_from"] === 'page' ? $record[$text] : $row["page_$text"];
        return $record + [
            'inherited' => ['title' => $inherited['title'] ?? $ofPage('title'), 'description' => $inherited['description'] ?? $ofPage('description'), 'image' => $row['image']],
            'override_id' => $row['override_id'],
            'text' => Patterns::excerpt(Records::text($type, $key), self::TEXT_LENGTH),
        ];
    }

    /** @param list<array> $rows from Records @return list<array> SeoRecord[] */
    private static function shape(array $rows): array
    {
        $shown = Meta::effective($rows);
        // The texts of pages without a record are written in the storefront; the last site check has read them.
        $unknown = array_column(array_filter($rows, static fn (array $row, int $i): bool => $shown[$i]['title'] === null, ARRAY_FILTER_USE_BOTH), 'path');
        $read = array_column($unknown === [] ? [] : Db::all(
            "SELECT path, title, JSON_VALUE(facts, '$.description') AS description FROM seo_audit_pages WHERE audit_id = (SELECT MAX(id) FROM seo_audits WHERE status IN ('finished', 'stopped')) AND path IN (" . Db::in($unknown) . ')',
            $unknown,
        ), null, 'path');
        return array_map(static function (array $row, array $shown) use ($read): array {
            $title = $shown['title'] ?? $read[$row['path']]['title'] ?? null;
            $description = $shown['description'] ?? $read[$row['path']]['description'] ?? null;
            return [
                'type' => $row['type'],
                'key' => $row['record_key'],
                'name' => $row['name'],
                'path' => $row['path'],
                'edit_url' => str_replace('{id}', $row['record_key'], self::EDIT[$row['type']] ?? (str_starts_with($row['path'], '/p/') ? '/admin/design' : '')) ?: null,
                'title' => $title,
                'title_px' => TextWidth::title($title ?? ''),
                'title_from' => $shown['title_from'],
                'description' => $description,
                'description_px' => TextWidth::description($description ?? ''),
                'description_from' => $shown['description_from'],
                'seo_title' => $row['seo_title'],
                'seo_description' => $row['seo_description'],
                'focus_keyword' => $row['focus_keyword'],
                'og_image' => $row['share_image'],
                'image' => $shown['image'] ?? $row['image'],
                'noindex' => (bool) $row['noindex'],
                'is_hidden' => $shown['noindex'],
            ];
        }, $rows, $shown);
    }
}
