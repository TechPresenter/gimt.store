<?php
declare(strict_types=1);

namespace Gimt\Admin\Security;

use Gimt\Admin\Common\ListQuery;
use Gimt\Admin\Staff\AuditController;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\RateLimiter;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Security\Avatar;
use Gimt\Security\Policy;
use Gimt\Security\Security;
use Gimt\Security\StaffAccount;
use Gimt\Security\StaffPasswords;
use Gimt\Security\StaffSessions;
use Gimt\Security\TrustedDevices;
use Gimt\Security\TwoFactor;
use Gimt\Support\Audit;
use Gimt\Support\Auth;
use Gimt\Support\Format;
use Gimt\Support\Permissions;

/** /admin/profile: everybody in the panel about themself, and only about themself. */
final class ProfileController
{
    /** OwnProfile */
    public function show(Request $request): Response
    {
        $id = $request->admin['id'];
        $user = Auth::findUser($id);
        $account = StaffAccount::row($id);
        return Response::json([
            'name' => $user['name'],
            'email' => $user['email'],
            'phone' => $user['phone'],
            'job_title' => $account['job_title'],
            'avatar' => $user['avatar'],
            'role' => $user['role'],
            'role_label' => Permissions::label($user['role']),
            'created_at' => Format::iso($user['created_at']),
            'password_changed_at' => Format::iso($account['password_changed_at']),
            'password_rule' => StaffPasswords::rule(),
            'password_min' => Policy::get('password_min'),
            'two_factor' => [
                'on' => TwoFactor::isOn($account),
                'since' => Format::iso($account['totp_since']),
                'recovery_codes_left' => count(json_decode($account['recovery_codes'] ?? '[]')),
                'required' => self::isRequired($user['role']),
            ],
            'sessions' => StaffSessions::devices($id, $request->admin['session_id']),
            'trusted_devices' => TrustedDevices::list($id),
            'notify' => ['new_device' => $account['notify_new_device'] === 1],
        ]);
    }

    public function update(Request $request): Response
    {
        $input = $request->validate([
            'name' => 'required|string|min:2|max:120',
            'phone' => 'phone',
            'job_title' => 'string|max:80',
            'notify' => 'array',
            'notify.new_device' => 'bool',
        ], partial: true);
        $id = $request->admin['id'];
        $account = array_intersect_key($input, ['job_title' => 1]) + (isset($input['notify']['new_device']) ? ['notify_new_device' => (int) $input['notify']['new_device']] : []);
        Db::tx(static function () use ($request, $id, $input, $account): void {
            Db::update('users', array_intersect_key($input, ['name' => 1, 'phone' => 1]), ['id' => $id]);
            if ($account !== []) {
                Audit::compare(StaffAccount::row($id), $account);
                StaffAccount::save($id, $account);
            }
            Audit::log($request, 'profile.update', 'user', $id, 'Changed their own profile');
        });
        return $this->show($request);
    }

    public function avatar(Request $request): Response
    {
        Avatar::set($request->admin['id'], $request->file('file') ?? throw ApiException::validation(['file' => 'Choose an image to upload.']));
        Audit::log($request, 'profile.avatar', 'user', $request->admin['id'], 'Changed their own picture');
        return $this->show($request);
    }

    public function removeAvatar(Request $request): Response
    {
        Avatar::remove($request->admin['id']);
        Audit::log($request, 'profile.avatar', 'user', $request->admin['id'], 'Removed their own picture');
        return $this->show($request);
    }

    /** TwoFactorSetup. Also for a new phone; the app used so far works until the new one is confirmed. */
    public function startTwoFactor(Request $request): Response
    {
        Security::confirm($request);
        return Response::json(TwoFactor::start($request->admin['id'], $request->admin['email']));
    }

    /** RecoveryCodes */
    public function confirmTwoFactor(Request $request): Response
    {
        $id = $request->admin['id'];
        ['code' => $code] = $this->code($request);
        $codes = Db::tx(static function () use ($request, $id, $code): array {
            $codes = TwoFactor::confirm($id, $code);
            StaffSessions::endAll($id, $request->admin['session_id']);
            Audit::log($request, 'profile.two_factor_on', 'user', $id, 'Set up an authenticator app for signing in');
            return $codes;
        });
        $this->codeWasRight($request);
        return Response::json(['codes' => $codes]);
    }

    /** RecoveryCodes */
    public function recoveryCodes(Request $request): Response
    {
        Security::confirm($request);
        $id = $request->admin['id'];
        if (!TwoFactor::isOn(StaffAccount::row($id))) {
            throw ApiException::conflict('Set up an authenticator app first.');
        }
        $codes = Db::tx(static function () use ($request, $id): array {
            $codes = TwoFactor::renewCodes($id);
            Audit::log($request, 'profile.recovery_codes', 'user', $id, 'Made new recovery codes');
            return $codes;
        });
        return Response::json(['codes' => $codes]);
    }

    public function twoFactorOff(Request $request): Response
    {
        $id = $request->admin['id'];
        if (self::isRequired($request->admin['role'])) {
            throw ApiException::conflict('Your role has to use a second step, so it cannot be turned off.');
        }
        Security::confirm($request);
        ['code' => $code] = $this->code($request);
        if (TwoFactor::check($id, $code) === null) {
            throw ApiException::validation(['code' => 'This code is not right, or it was used already.']);
        }
        $this->codeWasRight($request);
        Db::tx(static function () use ($request, $id): void {
            TwoFactor::off($id);
            Audit::log($request, 'profile.two_factor_off', 'user', $id, 'Turned off the second step for signing in');
        });
        return $this->show($request);
    }

    public function endSession(Request $request, int $id): Response
    {
        if ($id === $request->admin['session_id']) {
            throw ApiException::conflict('This is the device you are using. Log out instead.');
        }
        if (!StaffSessions::end($request->admin['id'], $id)) {
            throw ApiException::notFound('This device is signed out already.');
        }
        Audit::log($request, 'profile.sign_out', 'user', $request->admin['id'], 'Signed out one of their other devices');
        return $this->show($request);
    }

    public function endOtherSessions(Request $request): Response
    {
        StaffSessions::endAll($request->admin['id'], $request->admin['session_id']);
        Audit::log($request, 'profile.sign_out', 'user', $request->admin['id'], 'Signed out all their other devices');
        return $this->show($request);
    }

    public function forgetDevice(Request $request, int $id): Response
    {
        if (TrustedDevices::forget($request->admin['id'], $id) === 0) {
            throw ApiException::notFound('This computer is not trusted any more.');
        }
        Audit::log($request, 'profile.trusted_device', 'user', $request->admin['id'], 'Stopped trusting a computer');
        return $this->show($request);
    }

    /** AuditEntry[] */
    public function activity(Request $request): Response
    {
        return ListQuery::from($request)
            ->where('a.user_id = ?', [$request->admin['id']])
            ->sort(['newest' => 'a.id DESC'], 'newest')
            ->respond('a.*, u.name', 'audit_logs a JOIN users u ON u.id = a.user_id', static fn (array $row): array => array_diff_key(AuditController::shape($row), ['changes' => 1]));
    }

    /** Six digits are quickly guessed, so there are only a few tries. */
    private function code(Request $request): array
    {
        $input = $request->validate(['code' => 'required|string|max:40']);
        RateLimiter::hit('profile-code', (string) $request->admin['id'], 10, 900);
        return $input;
    }

    private function codeWasRight(Request $request): void
    {
        RateLimiter::clear('profile-code', (string) $request->admin['id']);
    }

    private static function isRequired(string $role): bool
    {
        return in_array($role, Policy::get('two_factor_roles'), true);
    }
}
