<?php
declare(strict_types=1);

namespace Gimt\Admin\Design;

use Gimt\Admin\Common\ContentChange;
use Gimt\Admin\Common\Write;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Store\Content\SectionData;
use Gimt\Support\Design\Document;
use Gimt\Support\Design\References;
use Gimt\Support\Design\Schema;
use Gimt\Support\Design\Versions;
use Gimt\Support\Format;

/** /admin/design: the draft of the visual editor and its way to the shop. */
final class DesignController
{
    /** Marks an exported file. */
    private const FORMAT = 'gimt-design';
    /** What "Back to the original design" can bring back. Own pages, popups and translations are never touched. */
    private const PARTS = [
        'theme' => ['theme'],
        'header' => ['header'],
        'footer' => ['footer'],
        'floating' => ['floating'],
        'home' => ['home'],
        'offers' => ['offers'],
        'css' => ['css'],
        'all' => ['theme', 'header', 'footer', 'floating', 'home', 'offers', 'css'],
    ];

    /** DesignState */
    public function show(): Response
    {
        return Response::json(Versions::state() + ['schema' => Schema::forEditor()]);
    }

    /** Autosave, so without an audit row: publishing writes one. */
    public function save(Request $request): Response
    {
        self::checkSize($request);
        ['revision' => $revision] = $request->validate(['revision' => 'required|int']);
        ['doc' => $doc, 'problems' => $problems] = Document::check($request->body()['doc'] ?? null);
        Db::tx(static fn () => Versions::save(Versions::lock($revision), $doc, $request->admin['id']));
        return self::saved($problems);
    }

    public function publish(Request $request): Response
    {
        ['revision' => $revision, 'note' => $note] = $request->validate(['revision' => 'required|int', 'note' => 'string|max:200']);
        $summary = 'Published the design' . ($note === null ? '' : ": $note");
        $paths = Db::tx(static function () use ($request, $revision, $note, $summary): array {
            $stored = Document::complete(Format::json(Versions::lock($revision)['doc']));
            ['doc' => $after, 'problems' => $problems] = Document::check($stored);
            if ($problems !== []) {
                throw ApiException::validation($problems, 'Some visible parts are not finished yet. Fill in the marked fields, or hide those parts.');
            }
            $before = Versions::published();
            if ($after === $before) {
                return [];
            }
            foreach (self::movedPages($before, $after) as [$from, $to]) {
                ContentChange::moved($from, $to);
            }
            Write::run($request, 'design.publish', null, $summary, static fn (): int => Versions::publish($after, $note, $request->admin['id']));
            return self::changedPaths($before, $after);
        });
        if ($paths !== []) {
            ContentChange::published(...$paths);
        }
        return self::saved([]);
    }

    /** Throws the draft away and starts again from the published design. */
    public function discard(Request $request): Response
    {
        return self::replaceDraft($request, 'design.discard', 'Discarded the changes to the design', static fn (): array => Versions::published());
    }

    /** {part: a key of PARTS, or "theme." and a group such as "theme.colors"} */
    public function reset(Request $request): Response
    {
        $groups = array_column(Schema::fields('theme'), 'label', 'key');
        $parts = [...array_keys(self::PARTS), ...array_map(static fn (string $group): string => "theme.$group", array_keys($groups))];
        ['part' => $part] = $request->validate(['part' => 'required|in:' . implode(',', $parts)]);
        [$part, $group] = explode('.', $part) + [1 => null];
        if ($group !== null) {
            return self::replaceDraft($request, 'design.reset', "Put “{$groups[$group]}” of the theme back to the original", static fn (array $doc): array => ['theme' => [$group => Versions::standard()['theme'][$group]] + $doc['theme']] + $doc);
        }
        return self::replaceDraft(
            $request,
            'design.reset',
            match ($part) {
                'all' => 'Put the whole design back to the original',
                'floating' => 'Put the floating elements back to the original',
                'css' => 'Removed the custom CSS',
                default => "Put the design of the $part back to the original",
            },
            static fn (array $doc): array => array_intersect_key(Versions::standard(), array_flip(self::PARTS[$part])) + $doc,
        );
    }

    /** The draft as a file, for a backup or another shop. */
    public function export(): Response
    {
        return Response::json(['format' => self::FORMAT, 'exported_at' => date(DATE_ATOM), 'design' => Versions::state()['doc']]);
    }

    /** {design: a file of export(), or a bare document, of any version} → the draft. It is checked like everything the editor sends. */
    public function import(Request $request): Response
    {
        self::checkSize($request);
        $file = $request->body()['design'] ?? null;
        $design = is_array($file) && ($file['format'] ?? null) === self::FORMAT ? $file['design'] ?? null : $file;
        if (!is_array($design) || !is_array($design['theme'] ?? null) || !is_array($design['home'] ?? null)) {
            throw ApiException::validation(['design' => 'This file is not a design that was exported here.'], 'This file is not a design that was exported here.');
        }
        ['doc' => $doc] = Document::check($design);
        return self::replaceDraft($request, 'design.import', 'Took a design from a file into the draft', static fn (): array => $doc);
    }

    /** @return Response DesignVersion[] */
    public function versions(): Response
    {
        return Response::json(Versions::history());
    }

    /** DesignVersionDetail: to compare it with the draft, or to look at it before taking it back. */
    public function version(Request $request, int $id): Response
    {
        $version = Versions::find($id);
        return Response::json(['doc' => Document::forJson($version['doc'])] + $version);
    }

    /** The version becomes the draft; the shop changes when it is published. */
    public function restore(Request $request, int $id): Response
    {
        ['doc' => $doc, 'published_at' => $publishedAt] = Versions::find($id);
        return self::replaceDraft($request, 'design.restore', 'Took the design of ' . date('j M Y, H:i', strtotime($publishedAt)) . ' back into the draft', static fn (): array => $doc);
    }

    /** {sections} → what they show, also for hidden and scheduled ones. Reading only, so "view" is enough. */
    public function resolve(Request $request): Response
    {
        $sections = Document::readSections($request->body()['sections'] ?? null);
        return Response::json((object) array_map(SectionData::forJson(...), SectionData::load($sections)));
    }

    /** PopupStats of the last 30 days */
    public function popupStats(): Response
    {
        $rows = Db::all('SELECT popup_id, SUM(views) AS views, SUM(clicks) AS clicks, SUM(submits) AS submits, SUM(closes) AS closes FROM popup_stats WHERE day > CURDATE() - INTERVAL 30 DAY GROUP BY popup_id');
        return Response::json((object) array_map(
            static fn (array $row): array => array_map('intval', array_diff_key($row, ['popup_id' => 1])),
            array_column($rows, null, 'popup_id'),
        ));
    }

    private static function checkSize(Request $request): void
    {
        if (strlen($request->rawBody()) > Document::MAX_BYTES) {
            throw ApiException::validation(['doc' => 'The design is larger than 2 MB. Remove pages or sections you no longer need.'], 'The design is too large to be saved.');
        }
    }

    /**
     * With {revision} the draft of somebody who has saved in the meantime is refused with 409 instead of being thrown away.
     *
     * @param callable(array): array $change gets the present draft
     * @return Response DesignReplaced
     */
    private static function replaceDraft(Request $request, string $action, string $summary, callable $change): Response
    {
        ['revision' => $revision] = $request->validate(['revision' => 'int']);
        $doc = Db::tx(static function () use ($request, $revision, $action, $summary, $change): array {
            $draft = Versions::lock($revision);
            // complete() also gives new ids to sections that a landing page already uses.
            $doc = Document::complete($change(Document::complete(Format::json($draft['doc']))));
            Write::run($request, $action, $draft['id'], $summary, static fn () => Versions::save($draft, $doc, $request->admin['id']));
            return $doc;
        });
        return Response::json(Versions::state() + ['gone' => (object) References::gone($doc)]);
    }

    /** DesignSaved */
    private static function saved(array $problems): Response
    {
        return Response::json(array_diff_key(Versions::state(), ['doc' => 1]) + ['problems' => (object) $problems]);
    }

    /** @return list<array{string, string}> landing pages with a new address */
    private static function movedPages(array $before, array $after): array
    {
        $old = array_column(array_filter($before['pages'], static fn (array $page): bool => $page['active']), 'slug', 'id');
        $moved = array_filter($after['pages'], static fn (array $page): bool => $page['active'] && isset($old[$page['id']]) && $old[$page['id']] !== $page['slug']);
        return array_map(static fn (array $page): array => ["/p/{$old[$page['id']]}", "/p/{$page['slug']}"], array_values($moved));
    }

    /** @return list<string> pages search engines should read again */
    private static function changedPaths(array $before, array $after): array
    {
        $old = array_column($before['pages'], null, 'id');
        $pages = array_filter($after['pages'], static fn (array $page): bool => $page['active'] && !$page['noindex'] && $page !== ($old[$page['id']] ?? null));
        return ['/', ...($before['offers'] === $after['offers'] ? [] : ['/offers']), ...array_map(static fn (array $page): string => "/p/{$page['slug']}", array_values($pages))];
    }
}
