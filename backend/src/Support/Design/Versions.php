<?php
declare(strict_types=1);

namespace Gimt\Support\Design;

use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Seed\Data;
use Gimt\Support\Format;

/** The draft, the published design and the earlier ones in design_versions. Writers call these inside a transaction. */
final class Versions
{
    private const KEPT = 50;
    private const PUBLISHED = "SELECT v.id, v.note, v.published_at, u.name AS published_by, v.status = 'published' AS is_live
        FROM design_versions v LEFT JOIN users u ON u.id = v.user_id WHERE v.status <> 'draft'";

    /** The shop as it was designed, before anybody changed it. */
    public static function standard(): array
    {
        return Document::complete(Data::load('content/design'));
    }

    public static function published(): array
    {
        $doc = Db::value("SELECT doc FROM design_versions WHERE status = 'published'");
        return $doc === null ? self::standard() : Document::complete(Format::json($doc));
    }

    /** Creates the first published version and its draft where they are missing. */
    public static function install(): void
    {
        if (Db::value('SELECT COUNT(*) FROM design_versions WHERE current_status IS NOT NULL') < 2) {
            $doc = Document::encode(self::published());
            Db::exec("INSERT IGNORE INTO design_versions (status, doc, published_at) VALUES ('published', ?, NOW())", [$doc]);
            Db::exec("INSERT IGNORE INTO design_versions (status, doc) VALUES ('draft', ?)", [$doc]);
        }
    }

    /** DesignDraft */
    public static function state(): array
    {
        self::install();
        $draft = Db::one("SELECT v.doc, v.revision, v.updated_at, u.name AS saved_by FROM design_versions v LEFT JOIN users u ON u.id = v.user_id WHERE v.status = 'draft'");
        $published = Db::one("SELECT doc, published_at FROM design_versions WHERE status = 'published'");
        $doc = Document::complete(Format::json($draft['doc']));
        return [
            'doc' => Document::forJson($doc),
            'revision' => $draft['revision'],
            'has_changes' => $draft['doc'] !== $published['doc'] && Document::encode($doc) !== Document::encode(Document::complete(Format::json($published['doc']))),
            'saved_at' => Format::iso($draft['updated_at']),
            'saved_by' => $draft['saved_by'],
            'published_at' => Format::iso($published['published_at']),
        ];
    }

    /** Locks the draft until the transaction ends. @throws ApiException conflict when somebody has saved since $revision */
    public static function lock(?int $revision = null): array
    {
        self::install();
        $draft = Db::one("SELECT id, doc, revision FROM design_versions WHERE status = 'draft' FOR UPDATE");
        if ($revision !== null && $draft['revision'] !== $revision) {
            throw ApiException::conflict('The design was changed in another window or by somebody else. Load the newest version before you go on.');
        }
        return $draft;
    }

    /** @param array $draft from lock() */
    public static function save(array $draft, array $doc, int $userId): void
    {
        $json = Document::encode($doc);
        if ($json !== $draft['doc']) {
            Db::update('design_versions', ['doc' => $json, 'revision' => $draft['revision'] + 1, 'user_id' => $userId], ['id' => $draft['id']]);
        }
    }

    /** Makes $doc the published design and archives the one before. Returns the id of the new version. */
    public static function publish(array $doc, ?string $note, int $userId): int
    {
        Db::update('design_versions', ['status' => 'archived'], ['status' => 'published']);
        $id = Db::insert('design_versions', ['status' => 'published', 'doc' => Document::encode($doc), 'note' => $note, 'user_id' => $userId, 'published_at' => date('Y-m-d H:i:s')]);
        $oldest = Db::value("SELECT id FROM design_versions WHERE status = 'archived' ORDER BY id DESC LIMIT 1 OFFSET ?", [self::KEPT - 1]);
        if ($oldest !== null) {
            Db::exec("DELETE FROM design_versions WHERE status = 'archived' AND id < ?", [$oldest]);
        }
        return $id;
    }

    /** @return list<array> DesignVersion[], newest first */
    public static function history(): array
    {
        return array_map(self::shape(...), Db::all(self::PUBLISHED . ' ORDER BY v.id DESC'));
    }

    /** DesignVersionDetail */
    public static function find(int $id): array
    {
        $version = Db::one(self::PUBLISHED . ' AND v.id = ?', [$id]) ?? throw ApiException::notFound('This version no longer exists.');
        return self::shape($version) + ['doc' => Document::complete(Format::json(Db::value('SELECT doc FROM design_versions WHERE id = ?', [$id])))];
    }

    private static function shape(array $row): array
    {
        return ['published_at' => Format::iso($row['published_at']), 'is_live' => $row['is_live'] === 1] + $row;
    }
}
