<?php
declare(strict_types=1);

namespace Gimt\Admin\Staff;

use Gimt\Admin\Common\ListQuery;
use Gimt\Admin\Common\Write;
use Gimt\Core\ApiException;
use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Security\Security;
use Gimt\Security\StaffAccount;
use Gimt\Security\TrustedDevices;
use Gimt\Support\Auth;
use Gimt\Support\Format;
use Gimt\Support\Mailer;
use Gimt\Support\MailTemplates;
use Gimt\Support\Permissions;

/** /admin/staff. Nobody manages people with more rights than their own, and at least one active super admin always remains. */
final class StaffController
{
    private const INVITE_DAYS = 3;
    private const KEYS = ['uq_users_email' => ['email', 'This e-mail already has an account. Use another address for staff.']];

    public function index(Request $request): Response
    {
        return ListQuery::from($request)
            ->where("role <> 'customer'")
            ->search('name', 'email', 'phone')
            ->filter('role', $request->enum('role', array_keys(Permissions::roles())))
            ->filter('status', $request->enum('status', ['active', 'blocked']))
            ->sort(['name' => 'name, id', 'newest' => 'id DESC'], 'name')
            ->respond('*', 'users', self::shape(...));
    }

    /** The new member chooses a password through an e-mailed link; nobody else ever sees one. */
    public function store(Request $request): Response
    {
        $input = $request->validate($this->rules());
        self::checkRole($request, $input);
        $id = Write::unique(self::KEYS, fn (): int => Write::run($request, 'staff.create', null, "Added {$input['name']} as " . Permissions::label($input['role']), function () use ($input): int {
            $id = Db::insert('users', $input + ['password_hash' => Auth::hash(Auth::newToken())]);
            $this->invite($id, $input);
            return $id;
        }));
        return Response::json(self::shape($this->find($id)), status: 201);
    }

    public function update(Request $request, int $id): Response
    {
        $input = $request->validate($this->rules(), partial: true);
        $before = StaffAccount::manageable($request->admin['role'], $id);
        self::checkRole($request, $input);
        Write::unique(self::KEYS, fn (): null => Write::run($request, 'staff.update', $id, "Changed staff member {$before['name']}" . $this->summary($input, $before), function () use ($request, $id, $input): null {
            // Locking every super admin makes simultaneous demotions wait for each other. Then everything is read again.
            $superAdmins = Db::column("SELECT id FROM users WHERE role = 'super_admin' AND status = 'active' ORDER BY id FOR UPDATE");
            $ownRole = Db::value("SELECT role FROM users WHERE id = ? AND status = 'active' FOR UPDATE", [$request->admin['id']]);
            if ($ownRole !== $request->admin['role']) {
                throw ApiException::forbidden();
            }
            $member = StaffAccount::manageable($ownRole, $id);
            $losesAccess = ($input['role'] ?? $member['role']) !== $member['role'] || ($input['status'] ?? $member['status']) !== $member['status'];
            if ($losesAccess && $id === $request->admin['id']) {
                throw ApiException::conflict('You cannot change your own role or block yourself. Ask another super admin.');
            }
            if ($losesAccess && $superAdmins === [$id]) {
                throw ApiException::conflict('This is the last super admin. Make someone else a super admin first.');
            }
            Db::update('users', $input, ['id' => $id]);
            if (($input['status'] ?? null) === 'blocked') {
                Auth::endSessions($id);
                self::forgetDevices($id);
            }
            if (self::movesTo($input, $member) !== null) {
                $this->changeAddress($request, $member, $input + $member);
            }
            return null;
        }));
        return Response::json(self::shape($this->find($id)));
    }

    /** POST /staff/{id}/invite: a new link for somebody who has not logged in yet. Older links stop working. */
    public function reinvite(Request $request, int $id): Response
    {
        $member = StaffAccount::manageable($request->admin['role'], $id);
        if ($member['last_login_at'] !== null) {
            throw ApiException::conflict("{$member['name']} has logged in before and can use \"Forgot password\" on the login page.");
        }
        if ($member['status'] !== 'active') {
            throw ApiException::conflict("{$member['name']} is blocked. Allow the login first.");
        }
        Write::run($request, 'staff.invite', $id, "Invited {$member['name']} again", function () use ($id, $member): null {
            Db::delete('user_tokens', ['user_id' => $id, 'used_at' => null]);
            $this->invite($id, $member);
            return null;
        });
        return Response::json(['message' => "Invitation sent to {$member['email']}."]);
    }

    /** Only somebody who never logged in: the names in the history of everybody else must stay readable. */
    public function destroy(Request $request, int $id): Response
    {
        $member = StaffAccount::manageable($request->admin['role'], $id);
        if ($member['last_login_at'] !== null) {
            throw ApiException::conflict("{$member['name']} has worked here, so the history needs this name. Switch the login off instead.");
        }
        Write::run($request, 'staff.delete', $id, "Removed {$member['name']}, who never logged in", static fn (): int => Db::delete('users', ['id' => $id]));
        return Response::json(['ok' => true]);
    }

    private function rules(): array
    {
        return [
            'name' => 'required|string|min:2|max:120',
            'email' => 'required|email',
            'phone' => 'phone',
            'role' => 'required|in:' . implode(',', array_keys(Permissions::roles())),
            'status' => 'in:active,blocked|default:active',
        ];
    }

    /** Nobody makes somebody mightier than themself. */
    private static function checkRole(Request $request, array $input): void
    {
        if (isset($input['role']) && !Permissions::covers($request->admin['role'], $input['role'])) {
            throw ApiException::validation(['role' => 'This role has more rights than yours. Ask a Super Admin.']);
        }
    }

    /** The new address, or null when it stays the same. */
    private static function movesTo(array $input, array $member): ?string
    {
        return isset($input['email']) && $input['email'] !== mb_strtolower($member['email']) ? $input['email'] : null;
    }

    /**
     * Whoever reads the old inbox may be a stranger: links sent there stop working and sessions end. Somebody who has
     * never logged in is invited again, and a password chosen through the old link is worth nothing.
     */
    private function changeAddress(Request $request, array $before, array $member): void
    {
        $id = $before['id'];
        $isSelf = $id === $request->admin['id'];
        Db::delete('user_tokens', ['user_id' => $id, 'used_at' => null]);
        Auth::endSessions($id, $isSelf ? $request->admin['session_id'] : 0);
        self::forgetDevices($id);
        if ($isSelf || $before['last_login_at'] !== null) {
            return;
        }
        Db::update('users', ['password_hash' => Auth::hash(Auth::newToken())], ['id' => $id]);
        if ($member['status'] === 'active') {
            $this->invite($id, $member);
        }
    }

    /** Computers that skipped the code need it again. */
    private static function forgetDevices(int $id): void
    {
        if (Security::ready()) {
            TrustedDevices::forget($id);
        }
    }

    private function invite(int $id, array $member): void
    {
        $token = Auth::issueToken($id, 'password_reset', self::INVITE_DAYS * 86400);
        Mailer::queue($member['email'], $member['name'], MailTemplates::staffInvite(
            $member['name'],
            Permissions::label($member['role']),
            Config::url("/reset-password?token=$token"),
            self::INVITE_DAYS,
        ));
    }

    private function summary(array $input, array $before): string
    {
        $email = self::movesTo($input, $before);
        return implode('', [
            $email === null ? '' : ", e-mail {$before['email']} to $email",
            isset($input['role']) ? ', role ' . Permissions::label($input['role']) : '',
            isset($input['status']) ? ", {$input['status']}" : '',
        ]);
    }

    private function find(int $id): array
    {
        return Db::one("SELECT * FROM users WHERE id = ? AND role <> 'customer'", [$id]) ?? throw ApiException::notFound('This staff member no longer exists.');
    }

    /** StaffMember */
    private static function shape(array $row): array
    {
        return [
            'id' => $row['id'],
            'name' => $row['name'],
            'email' => $row['email'],
            'phone' => $row['phone'],
            'role' => $row['role'],
            'status' => $row['status'],
            'last_login_at' => Format::iso($row['last_login_at']),
            'created_at' => Format::iso($row['created_at']),
        ];
    }
}
