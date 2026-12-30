<?php
declare(strict_types=1);

namespace Gimt\Admin\Auth;

use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Security\Policy;
use Gimt\Security\Security;
use Gimt\Security\SignIn;
use Gimt\Support\Audit;
use Gimt\Support\Auth;
use Gimt\Support\Features;

final class SessionController
{
    /** AdminMe, or SignInStep when a code is needed. */
    public function login(Request $request): Response
    {
        $input = $request->validate(['email' => 'required|email', 'password' => 'required|raw']);
        if (Security::ready()) {
            $step = SignIn::password($request, $input['email'], $input['password']);
            if ($step !== null) {
                return Response::json($step);
            }
        } else {
            Auth::login($request, Auth::ADMIN, $input['email'], $input['password']);
        }
        return $this->welcome($request);
    }

    /** GET /admin/login/options: SignInOptions */
    public function options(Request $request): Response
    {
        return Response::json(['otp' => Policy::otpLogin()]);
    }

    /** POST /admin/login/otp: a code by e-mail in place of the password */
    public function otp(Request $request): Response
    {
        ['email' => $email] = $request->validate(['email' => 'required|email']);
        return Response::json(SignIn::otp($request, $email));
    }

    /** POST /admin/login/code: AdminMe, or SignInStep when the authenticator app is still to come */
    public function code(Request $request): Response
    {
        $input = $request->validate(['ticket' => 'required|string|max:100', 'code' => 'required|string|max:40', 'trust_device' => 'bool']);
        $step = SignIn::code($request, $input['ticket'], $input['code'], $input['trust_device']);
        return $step === null ? $this->welcome($request) : Response::json($step);
    }

    /** POST /admin/login/email-code */
    public function mailCode(Request $request): Response
    {
        ['ticket' => $ticket] = $request->validate(['ticket' => 'required|string|max:100']);
        return Response::json(['sent_to' => SignIn::mailCode($request, $ticket)]);
    }

    /** POST /admin/session/keep: the request itself has renewed the session. */
    public function keep(Request $request): Response
    {
        return Response::json(['seconds_left' => $request->admin['security']['seconds_left']]);
    }

    public function logout(Request $request): Response
    {
        Auth::logout($request, Auth::ADMIN);
        return Response::json(['ok' => true]);
    }

    public function me(Request $request): Response
    {
        $admin = $request->admin;
        return Response::json(['user' => Auth::adminUser($admin), 'counts' => SidebarCounts::for($admin['role']), 'shop_closed' => !Features::on('shop_open')]
            + (isset($admin['security']) ? ['security' => $admin['security']] : []));
    }

    public function password(Request $request): Response
    {
        $input = $request->validate(['current_password' => 'required|raw', 'password' => Auth::PASSWORD_RULE]);
        Auth::changePassword($request, Auth::ADMIN, $input['current_password'], $input['password']);
        Audit::log($request, 'admin.password', 'user', $request->admin['id'], 'Changed their own password');
        return Response::json(['message' => 'Your password has been changed.']);
    }

    private function welcome(Request $request): Response
    {
        Audit::log($request, 'admin.login', 'user', $request->admin['id'], "{$request->admin['name']} logged in");
        return $this->me($request);
    }
}
