<?php
declare(strict_types=1);

namespace Gimt\Admin\Security;

use Gimt\Admin\Common\ListQuery;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Security\Browser;
use Gimt\Security\Incidents;
use Gimt\Security\Policy;
use Gimt\Security\Security;
use Gimt\Security\StaffAccount;
use Gimt\Security\StaffSessions;
use Gimt\Security\TrustedDevices;
use Gimt\Security\TwoFactor;
use Gimt\Support\Audit;
use Gimt\Support\Format;
use Gimt\Support\Permissions;

/** /admin/security: staff accounts, who is signed in, locked accounts and the history of sign-ins. */
final class PeopleController
{
    /** An attack can lock thousands of addresses that do not even exist. Those of staff come first. */
    private const LOCKS = 200;

    /** SecurityUsers */
    public function index(Request $request): Response
    {
        $sessions = StaffSessions::counts();
        $required = Policy::get('two_factor_roles');
        return Response::json([
            'locked' => array_map(static fn (array $row): array => ['until' => Format::iso($row['until'])] + $row, Db::all(
                'SELECT l.id, u.id AS user_id, l.email, l.ip, l.until FROM sign_in_locks l LEFT JOIN users u ON u.email = l.email WHERE l.until > NOW() ORDER BY u.role <> \'customer\' DESC, l.until DESC, l.id DESC LIMIT ' . self::LOCKS,
            )),
            'people' => array_map(static fn (array $row): array => [
                'id' => $row['id'],
                'name' => $row['name'],
                'email' => $row['email'],
                'role_label' => Permissions::label($row['role']),
                'status' => $row['status'],
                'two_factor' => $row['totp_since'] !== null,
                'two_factor_missing' => $row['totp_since'] === null && in_array($row['role'], $required, true),
                'password_changed_at' => Format::iso($row['password_changed_at']),
                'must_change_password' => (bool) $row['must_change_password'],
                'last_login_at' => Format::iso($row['last_login_at']),
                'sessions' => $sessions[$row['id']] ?? 0,
                'is_self' => $row['id'] === $request->admin['id'],
            ], Db::all(
                "SELECT u.id, u.name, u.email, u.role, u.status, u.last_login_at, s.totp_since, s.password_changed_at, s.must_change_password
                 FROM users u LEFT JOIN staff_security s ON s.user_id = u.id WHERE u.role <> 'customer' ORDER BY u.name, u.id",
            )),
        ]);
    }

    public function unlock(Request $request, int $id): Response
    {
        Db::tx(static function () use ($request, $id): void {
            $email = Db::value('SELECT email FROM sign_in_locks WHERE id = ? FOR UPDATE', [$id]) ?? throw ApiException::notFound('This lock has ended already.');
            Db::delete('sign_in_locks', ['id' => $id]);
            Audit::log($request, 'security.unlock', summary: "Let $email try to sign in again");
        });
        return $this->index($request);
    }

    /** For a lost phone. Whoever does it proves who they are, and Super Admins hear of it: it is what a thief would ask for. */
    public function resetTwoFactor(Request $request, int $id): Response
    {
        $member = StaffAccount::manageable($request->admin['role'], $id);
        if ($id === $request->admin['id']) {
            throw ApiException::conflict('You can change your own second step under “My profile”.');
        }
        Security::confirm($request);
        if (!TwoFactor::isOn(StaffAccount::row($id))) {
            throw ApiException::conflict("{$member['name']} does not use a second step.");
        }
        Db::tx(static function () use ($request, $id, $member): void {
            TwoFactor::off($id);
            StaffSessions::endAll($id);
            Audit::log($request, 'staff.two_factor_reset', 'staff', $id, "Removed the second step of {$member['name']}");
        });
        Incidents::report('two_factor_reset', $member['email'], 'medium', "Second step removed: {$member['name']}", "{$request->admin['name']} removed it. {$member['name']} can sign in with the password alone until a new app is set up.", $request->admin['id']);
        return $this->index($request);
    }

    public function requirePassword(Request $request, int $id): Response
    {
        $member = StaffAccount::manageable($request->admin['role'], $id);
        if ($id === $request->admin['id']) {
            throw ApiException::conflict('You can change your own password under “My profile”.');
        }
        Db::tx(static function () use ($request, $id, $member): void {
            StaffAccount::save($id, ['must_change_password' => 1]);
            StaffSessions::endAll($id);
            TrustedDevices::forget($id);
            Audit::log($request, 'staff.require_password', 'staff', $id, "{$member['name']} has to choose a new password");
        });
        return $this->index($request);
    }

    /** Everywhere; of one's own devices the present one stays. */
    public function signOut(Request $request, int $id): Response
    {
        $member = StaffAccount::manageable($request->admin['role'], $id);
        Db::tx(static function () use ($request, $id, $member): void {
            StaffSessions::endAll($id, $id === $request->admin['id'] ? $request->admin['session_id'] : 0);
            Audit::log($request, 'staff.sign_out', 'staff', $id, "Signed {$member['name']} out everywhere");
        });
        return $this->index($request);
    }

    /** StaffSession[] */
    public function sessions(Request $request): Response
    {
        return Response::json(StaffSessions::all($request->admin['session_id']));
    }

    public function endSession(Request $request, int $id): Response
    {
        if ($id === $request->admin['session_id']) {
            throw ApiException::conflict('This is the device you are using. Log out instead.');
        }
        $userId = Db::value("SELECT user_id FROM sessions WHERE id = ? AND scope = 'admin'", [$id]) ?? throw ApiException::notFound('This device is signed out already.');
        $member = StaffAccount::manageable($request->admin['role'], $userId);
        Db::tx(static function () use ($request, $id, $member): void {
            StaffSessions::end($member['id'], $id);
            Audit::log($request, 'staff.sign_out', 'staff', $member['id'], "Signed one device of {$member['name']} out");
        });
        return $this->sessions($request);
    }

    /** SignInEntry[] */
    public function history(Request $request): Response
    {
        $list = ListQuery::from($request)
            ->search('s.email', 'u.name', 's.ip', 's.reason')
            ->filter('s.result', $request->enum('result', ['ok', 'failed', 'blocked']))
            ->filter('s.user_id', $request->int('user'))
            ->dates('s.created_at')
            ->sort(['newest' => 's.id DESC'], 'newest');
        [$columns, $from] = ['s.*, u.name', 'sign_ins s LEFT JOIN users u ON u.id = s.user_id'];
        if ($request->query('format') === 'csv') {
            return $list->csv('sign-ins.csv', ['Time', 'Person', 'E-mail', 'Result', 'Reason', 'Second step', 'Device', 'Address'], $columns, $from, static fn (array $row): array => [
                $row['created_at'], $row['name'], $row['email'], $row['result'], $row['reason'], $row['second_step'], Browser::name($row['user_agent']), $row['ip'],
            ]);
        }
        return $list->respond($columns, $from, static fn (array $row): array => [
            'id' => $row['id'],
            'user' => $row['name'],
            'email' => $row['email'],
            'result' => $row['result'],
            'reason' => $row['reason'],
            'second_step' => $row['second_step'],
            'device' => Browser::name($row['user_agent']),
            'ip' => $row['ip'],
            'created_at' => Format::iso($row['created_at']),
        ]);
    }
}
