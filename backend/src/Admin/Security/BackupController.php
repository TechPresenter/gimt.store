<?php
declare(strict_types=1);

namespace Gimt\Admin\Security;

use Gimt\Admin\Common\Write;
use Gimt\Admin\Integrations\SuperAdmin;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Security\Backups;
use Gimt\Security\Checks;
use Gimt\Security\Restore;
use Gimt\Security\Security;
use Gimt\Support\Audit;
use Gimt\Support\Format;

/** /admin/security/backups. Making, checking and putting back run within the request; they go on when the page is closed. */
final class BackupController
{
    private const LIMIT = 150;

    /** Backups */
    public function index(Request $request): Response
    {
        Backups::settle();
        $rows = Db::all('SELECT b.*, u.name FROM backups b LEFT JOIN users u ON u.id = b.user_id ORDER BY b.id DESC LIMIT ' . self::LIMIT);
        return Response::json([
            'items' => array_map(self::shape(...), $rows),
            'schedule' => Backups::schedule(),
            'cron_at' => Format::iso(Checks::cronAt()),
            'free' => Backups::freeSpace(),
            'database' => Backups::databaseSize(),
        ]);
    }

    public function store(Request $request): Response
    {
        $id = Backups::make('person', $request->admin['id']);
        Audit::log($request, 'backup.create', 'backup', $id, 'Made a backup');
        return $this->index($request);
    }

    public function check(Request $request, int $id): Response
    {
        $backup = self::ready($id);
        Backups::check($backup);
        Audit::log($request, 'backup.check', 'backup', $id, 'Read the backup of ' . Backups::name($backup) . ' again');
        return $this->index($request);
    }

    /** The file is encrypted: without APP_KEY it is of no use to anybody. */
    public function download(Request $request, int $id): Response
    {
        $backup = self::ready($id);
        $path = Backups::path($backup);
        if (!is_file($path)) {
            throw ApiException::notFound('The file of this backup is gone from the server.');
        }
        Audit::log($request, 'backup.download', 'backup', $id, 'Downloaded the backup of ' . Backups::name($backup));
        return Response::file($request, $path, $backup['file'], 'application/octet-stream');
    }

    /** PUT {every_days, keep, password?}: keeping fewer deletes some, which needs the password as in destroy() */
    public function schedule(Request $request): Response
    {
        $input = $request->validate(['every_days' => 'required|int|min:0|max:30', 'keep' => 'required|int|min:1|max:60']);
        if ($input['keep'] < Backups::schedule()['keep']) {
            Security::confirm($request);
        }
        Db::tx(static function () use ($request, $input): void {
            Audit::compare(Backups::schedule(), $input);
            Backups::saveSchedule($input['every_days'], $input['keep']);
            Audit::log($request, 'backup.schedule', 'backup', null, $input['every_days'] === 0 ? 'Switched regular backups off' : "Backups every {$input['every_days']} days, the newest {$input['keep']} are kept");
        });
        return $this->index($request);
    }

    /** {password} */
    public function destroy(Request $request, int $id): Response
    {
        $backup = Write::find('backups', $id, 'backup');
        Security::confirm($request);
        if ($backup['state'] === 'working') {
            throw ApiException::conflict('This backup is still being made.');
        }
        Backups::delete($backup);
        Audit::log($request, 'backup.delete', 'backup', $id, 'Deleted the backup of ' . Backups::name($backup));
        return $this->index($request);
    }

    /** {password, confirm: "RESTORE"} → {restored_at} */
    public function restore(Request $request, int $id): Response
    {
        SuperAdmin::required($request, 'Only a Super Admin can put a backup back.');
        $backup = self::ready($id);
        if (($request->body()['confirm'] ?? null) !== 'RESTORE') {
            throw ApiException::validation(['confirm' => 'Type RESTORE in capital letters.']);
        }
        Security::confirm($request);
        Restore::run(Backups::path($backup), 'the backup of ' . Backups::name($backup), $request, $backup);
        return Response::json(['restored_at' => date(DATE_ATOM)]);
    }

    private static function ready(int $id): array
    {
        $backup = Write::find('backups', $id, 'backup');
        if ($backup['sha256'] === null) {
            throw ApiException::conflict($backup['state'] === 'working' ? 'This backup is still being made.' : 'This backup did not work, so there is no file.');
        }
        return $backup;
    }

    /** Backup */
    private static function shape(array $row): array
    {
        return [
            'id' => $row['id'],
            'created_at' => Format::iso($row['created_at']),
            'size' => $row['size'],
            'tables' => $row['tables_count'],
            'rows' => $row['rows_count'],
            'by' => match ($row['reason']) {
                'schedule' => 'Schedule',
                'restore' => 'Before a restore',
                'person' => $row['name'] ?? 'On the server',
            },
            'checked_at' => Format::iso($row['checked_at']),
            'state' => $row['state'],
            'error' => $row['error'],
        ];
    }
}
