<?php
declare(strict_types=1);

namespace Gimt\Admin\Email;

use Gimt\Admin\Common\Write;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Email\Design;
use Gimt\Email\Preview;
use Gimt\Email\Schema;
use Gimt\Email\Templates;
use Gimt\Support\Format;

/** /admin/email/templates: designs of the mails the shop sends by itself */
final class TemplateController
{
    private const KEEP_VERSIONS = 30;

    public function index(): Response
    {
        $stored = array_column(Db::all('SELECT t.*, u.name AS editor FROM email_templates t LEFT JOIN users u ON u.id = t.updated_by'), null, 'template_key');
        return Response::json(array_map(static fn (string $key): array => self::shape($key, $stored[$key] ?? null), array_keys(Schema::get('templates'))));
    }

    public function show(Request $request, string $key): Response
    {
        return Response::json(self::find($key));
    }

    /** PUT /{key} {design, revision}: revision 0 = the built-in design was changed */
    public function update(Request $request, string $key): Response
    {
        self::known($key);
        $revision = $request->validate(['revision' => 'required|int|min:0'])['revision'];
        $design = Design::clean(Input::json($request, 'design'), Schema::templateGroups($key), isService: true);
        self::save($request, $key, $design, $revision, 'Changed');
        return Response::json(self::find($key));
    }

    /** DELETE /{key}: back to the built-in design. The versions stay, so that this can be undone. */
    public function destroy(Request $request, string $key): Response
    {
        $label = self::known($key);
        Write::run($request, 'email_template.reset', 0, "Reset the mail \"$label\" to the original design", static fn (): int => Db::delete('email_templates', ['template_key' => $key]));
        return Response::json(self::find($key));
    }

    public function versions(Request $request, string $key): Response
    {
        self::known($key);
        $rows = Db::all('SELECT v.id, v.created_at, u.name AS editor, v.design FROM email_template_versions v LEFT JOIN users u ON u.id = v.user_id WHERE v.template_key = ? ORDER BY v.id DESC', [$key]);
        return Response::json(array_map(static fn (array $row): array => ['created_at' => Format::iso($row['created_at']), 'design' => Output::doc(Format::json($row['design']))] + $row, $rows));
    }

    /** POST /{key}/versions/{id}/restore */
    public function restore(Request $request, string $key, int $id): Response
    {
        self::known($key);
        $design = Db::value('SELECT design FROM email_template_versions WHERE id = ? AND template_key = ?', [$id, $key]) ?? throw ApiException::notFound('This version no longer exists.');
        // Products or categories in an old design may be gone by now.
        self::save($request, $key, Design::clean(Format::json($design), Schema::templateGroups($key), isService: true), null, 'Restored an earlier version of');
        return Response::json(self::find($key));
    }

    /** @param ?int $revision the one the editor started from; null = whatever is there */
    private static function save(Request $request, string $key, array $design, ?int $revision, string $verb): void
    {
        Preview::assertSize($design, ['type' => 'template', 'key' => $key, 'is_service' => true]);
        $label = Schema::get('templates')[$key][0];
        Write::run($request, 'email_template.update', 0, "$verb the mail \"$label\"", static function () use ($request, $key, $design, $revision): void {
            // The insert takes the lock on a row that may not exist yet.
            $isNew = Db::exec('INSERT IGNORE INTO email_templates (template_key, design, revision) VALUES (?, ?, 0)', [$key, $design]) > 0;
            $current = Db::value('SELECT revision FROM email_templates WHERE template_key = ? FOR UPDATE', [$key]);
            if ($revision !== null && $revision !== ($isNew ? 0 : $current)) {
                throw ApiException::conflict('Somebody else has changed this mail in the meantime. Load it again to see the changes.');
            }
            Db::update('email_templates', ['design' => $design, 'revision' => $current + 1, 'updated_by' => $request->admin['id'], 'updated_at' => date('Y-m-d H:i:s')], ['template_key' => $key]);
            Db::insert('email_template_versions', ['template_key' => $key, 'design' => $design, 'user_id' => $request->admin['id']]);
            $oldest = Db::value('SELECT id FROM email_template_versions WHERE template_key = ? ORDER BY id DESC LIMIT 1 OFFSET ' . self::KEEP_VERSIONS, [$key]);
            if ($oldest !== null) {
                Db::exec('DELETE FROM email_template_versions WHERE template_key = ? AND id <= ?', [$key, $oldest]);
            }
        });
    }

    /** @return string its label */
    private static function known(string $key): string
    {
        return Schema::get('templates')[$key][0] ?? throw ApiException::notFound('This mail does not exist.');
    }

    /** MailTemplate */
    private static function find(string $key): array
    {
        self::known($key);
        $row = Db::one('SELECT t.*, u.name AS editor FROM email_templates t LEFT JOIN users u ON u.id = t.updated_by WHERE t.template_key = ?', [$key]);
        $design = $row === null ? Templates::builtIn($key) : Format::json($row['design']);
        return self::shape($key, $row) + ['design' => Output::doc($design), 'warnings' => Design::warnings($design)];
    }

    /** MailTemplateSummary */
    private static function shape(string $key, ?array $row): array
    {
        [$label, $description, $group, $groups] = Schema::get('templates')[$key];
        return [
            'key' => $key,
            'label' => $label,
            'description' => $description,
            'group' => $group,
            'groups' => $groups,
            'subject' => ($row === null ? Templates::builtIn($key) : Format::json($row['design']))['subject'],
            'is_changed' => $row !== null,
            'revision' => $row['revision'] ?? 0,
            'updated_at' => Format::iso($row['updated_at'] ?? null),
            'updated_by' => $row['editor'] ?? null,
        ];
    }
}
