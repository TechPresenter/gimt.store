<?php
declare(strict_types=1);

namespace Gimt\Api;

use Gimt\Core\ApiException;
use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\RateLimiter;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Email\People;
use Gimt\Messaging\WhatsAppConsent;
use Gimt\Support\Auth;
use Gimt\Support\Hooks;
use Gimt\Support\Mailer;
use Gimt\Support\MailTemplates;
use PDOException;

/** /auth/* and the signed-in customer's own profile. */
final class AuthController
{
    private const RESET_TTL = 3600;
    private const VERIFY_TTL = 3 * 86400;

    public function me(Request $request): Response
    {
        return $this->state($request);
    }

    public function register(Request $request): Response
    {
        $input = $request->validate([
            'name' => 'required|string|min:2|max:120',
            'email' => 'required|email',
            'phone' => 'required|phone',
            'password' => Auth::PASSWORD_RULE,
            'marketing_opt_in' => 'bool',
        ]);
        RateLimiter::hit('register', $request->ip(), Config::int('limits.register_per_ip'), 3600);
        try {
            $id = Db::insert('users', [
                'name' => $input['name'],
                'email' => $input['email'],
                'phone' => $input['phone'],
                'password_hash' => Auth::hash($input['password']),
                'marketing_opt_in' => $input['marketing_opt_in'],
                'last_login_at' => date('Y-m-d H:i:s'),
            ]);
        } catch (PDOException $e) {
            throw Db::isDuplicate($e) ? ApiException::validation(['email' => 'An account with this e-mail already exists. Please log in.']) : $e;
        }
        $user = Auth::findUser($id);
        Mailer::queue($user['email'], null, MailTemplates::welcome($this->verifyUrl($id)));
        Auth::startSession($request, $user, Auth::STORE, remember: true);
        Hooks::fire('user.registered', $user, $request);
        Hooks::fire('user.login', $user, $request);
        return $this->state($request, 201);
    }

    public function login(Request $request): Response
    {
        $input = $request->validate(['email' => 'required|email', 'password' => 'required|raw', 'remember' => 'bool']);
        $user = Auth::login($request, Auth::STORE, $input['email'], $input['password'], $input['remember']);
        Hooks::fire('user.login', $user, $request);
        return $this->state($request);
    }

    public function logout(Request $request): Response
    {
        Auth::logout($request, Auth::STORE);
        return Response::json(['ok' => true]);
    }

    public function forgotPassword(Request $request): Response
    {
        ['email' => $email] = $request->validate(['email' => 'required|email']);
        RateLimiter::hit('forgot-ip', $request->ip(), 10, 3600);
        $user = Db::one("SELECT id, IF(email_verified_at IS NULL, NULL, name) AS name, email FROM users WHERE email = ? AND status = 'active'", [$email]);
        if (RateLimiter::allow('forgot-account', $email, 3, 3600) && $user !== null) {
            $url = Config::url('/reset-password?token=' . Auth::issueToken($user['id'], 'password_reset', self::RESET_TTL));
            Mailer::queue($user['email'], $user['name'], MailTemplates::resetPassword((string) $user['name'], $url));
        }
        return $this->message('If this e-mail address has an account, a link to reset the password is on its way.');
    }

    public function resetPassword(Request $request): Response
    {
        $input = $request->validate(['token' => 'required|string|max:100', 'password' => Auth::PASSWORD_RULE]);
        RateLimiter::hit('reset', $request->ip(), 20, 3600);
        Db::tx(static function () use ($input): void {
            $userId = Auth::consumeToken($input['token'], 'password_reset')
                ?? throw ApiException::validation(['token' => 'This link has expired or was already used.'], 'This link has expired or was already used. Please request a new one.');
            Auth::setPassword($userId, $input['password']);
            Auth::endSessions($userId);
            // The link arrived in the inbox, which proves the address.
            Db::exec('UPDATE users SET email_verified_at = COALESCE(email_verified_at, NOW()) WHERE id = ?', [$userId]);
        });
        return $this->message('Your password has been changed. Please log in with the new one.');
    }

    public function verifyEmail(Request $request): Response
    {
        ['token' => $token] = $request->validate(['token' => 'required|string|max:100']);
        RateLimiter::hit('verify', $request->ip(), 30, 3600);
        $userId = Auth::consumeToken($token, 'email_verify');
        if ($userId === null) {
            // A double tap, a second device or a mail scanner may have used the link before.
            if (Db::value("SELECT 1 FROM user_tokens t JOIN users u ON u.id = t.user_id WHERE t.token_hash = ? AND t.type = 'email_verify' AND u.email_verified_at IS NOT NULL", [hash('sha256', $token)]) !== null) {
                return $this->message('Your e-mail address is already confirmed.');
            }
            throw ApiException::validation(['token' => 'This link has expired or was already used.'], 'This link has expired or was already used. You can request a new one from your account.');
        }
        Db::exec('UPDATE users SET email_verified_at = COALESCE(email_verified_at, NOW()) WHERE id = ?', [$userId]);
        return $this->message('Thank you. Your e-mail address is confirmed.');
    }

    public function resendVerification(Request $request): Response
    {
        $user = $request->user;
        if ($user['email_verified_at'] !== null) {
            return $this->message('Your e-mail address is already confirmed.');
        }
        RateLimiter::hit('resend-verification', (string) $user['id'], 3, 3600);
        Mailer::queue($user['email'], null, MailTemplates::verifyEmail($this->verifyUrl($user['id'])));
        return $this->message('We have sent you a new confirmation link.');
    }

    /** PATCH /account */
    public function updateProfile(Request $request): Response
    {
        $input = $request->validate([
            'name' => 'required|string|min:2|max:120',
            'phone' => 'required|phone',
            'marketing_opt_in' => 'bool',
            'whatsapp_opt_in' => 'bool',
            'whatsapp_marketing_opt_in' => 'bool',
        ], partial: true);
        Db::tx(static function () use ($request, $input): void {
            WhatsAppConsent::inProfile($request->user, $input);
            if ($request->user['marketing_opt_in'] && ($input['marketing_opt_in'] ?? null) === false) {
                People::unsubscribe($request->user['email']);
            }
            Db::update('users', $input, ['id' => $request->user['id']]);
        });
        return Response::json(Auth::publicUser(Auth::findUser($request->user['id'])));
    }

    public function changePassword(Request $request): Response
    {
        $input = $request->validate(['current_password' => 'required|raw', 'password' => Auth::PASSWORD_RULE]);
        Auth::changePassword($request, Auth::STORE, $input['current_password'], $input['password']);
        return $this->message('Your password has been changed.');
    }

    /** AuthState */
    private function state(Request $request, int $status = 200): Response
    {
        $user = Auth::user($request);
        $guestCart = $request->cookie('gimt_cart');
        [$owner, $value] = $user !== null ? ['c.user_id', $user['id']] : ['c.token_hash', $guestCart === null ? null : hash('sha256', $guestCart)];
        return Response::json([
            'user' => $user === null ? null : Auth::publicUser($user),
            'cart_count' => $value === null ? 0 : (int) Db::value("SELECT COALESCE(SUM(ci.qty), 0) FROM carts c JOIN cart_items ci ON ci.cart_id = c.id WHERE $owner = ?", [$value]),
            'wishlist_ids' => $user === null ? [] : Db::column('SELECT product_id FROM wishlists WHERE user_id = ? ORDER BY created_at DESC', [$user['id']]),
        ], status: $status);
    }

    private function verifyUrl(int $userId): string
    {
        return Config::url('/verify-email?token=' . Auth::issueToken($userId, 'email_verify', self::VERIFY_TTL));
    }

    private function message(string $message): Response
    {
        return Response::json(['message' => $message]);
    }
}
