<?php
declare(strict_types=1);

namespace Gimt\Support;

use Closure;
use Gimt\Core\ApiException;
use Gimt\Core\App;
use Gimt\Core\Config;
use Gimt\Core\Cookies;
use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Core\RateLimiter;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Security\Attempt;
use Gimt\Security\Security;
use Gimt\Security\StaffPasswords;
use Gimt\Security\StaffSessions;
use LogicException;
use SensitiveParameter;

/**
 * Store and admin sessions. The two scopes use separate cookies and never stand in for each other.
 * Cookies carry a random token; the database keeps only its SHA-256.
 */
final class Auth
{
    public const STORE = 'store';
    public const ADMIN = 'admin';
    public const PASSWORD_RULE = 'required|raw|min:8|max:128';

    private const COOKIES = [
        self::STORE => ['name' => 'gimt_session', 'path' => '/'],
        self::ADMIN => ['name' => 'gimt_admin', 'path' => App::API . '/admin'],
    ];
    private const REMEMBER_TTL = 30 * 86400;
    private const STORE_TTL = 86400;
    private const ADMIN_TTL = 12 * 3600;
    private const RENEW_AFTER = 600; // a session row is written at most every 10 minutes
    /** Panel pages refresh numbers by themselves with this header; that does not count as somebody working. */
    private const QUIET = 'x-gimt-quiet';
    /** What works while a password or a second step is still missing. */
    private const OPEN_DURING_SETUP = '#^' . App::API . '/admin/(me|logout|password|session/keep|profile(/.*)?)$#D';
    private const COLUMNS = 'u.id, u.name, u.email, u.phone, u.role, u.status, u.avatar, u.email_verified_at, u.marketing_opt_in, u.whatsapp_opt_in, u.whatsapp_marketing_opt_in, u.created_at';

    // ── Middleware ──────────────────────────────────────────

    /** Sets $request->user when logged in; never refuses. */
    public static function optionalUser(): Closure
    {
        return static function (Request $request, callable $next): Response {
            self::user($request);
            return $next($request);
        };
    }

    /** Refuses with 401 unless a customer is logged in; sets $request->user. */
    public static function requireUser(): Closure
    {
        return static function (Request $request, callable $next): Response {
            self::user($request) ?? throw ApiException::unauthenticated();
            return $next($request);
        };
    }

    /**
     * Refuses unless a staff member with access is logged in; sets $request->admin.
     * GET needs view, everything else needs edit, unless $level says otherwise.
     * Several resources mean any of them; no resource means any staff member.
     *
     * @param string|list<string> $resources
     */
    public static function requireAdmin(string|array $resources = [], ?string $level = null): Closure
    {
        return static function (Request $request, callable $next) use ($resources, $level): Response {
            $admin = self::admin($request) ?? throw ApiException::unauthenticated('Please log in to the admin panel.');
            $must = $admin['security']['must'] ?? null;
            if ($must !== null && !preg_match(self::OPEN_DURING_SETUP, $request->path)) {
                throw new ApiException('setup_required', $must === 'password' ? 'Please choose a new password first.' : 'Please set up the second step for signing in first.', 403);
            }
            $level ??= in_array($request->method, ['GET', 'HEAD'], true) ? 'view' : 'edit';
            $granted = array_filter((array) $resources, static fn (string $r): bool => Permissions::can($admin['role'], $r, $level));
            if ($resources !== [] && $granted === []) {
                throw ApiException::forbidden();
            }
            return $next($request);
        };
    }

    // ── Current user ────────────────────────────────────────

    /** The logged-in customer row (never includes the password hash), or null. */
    public static function user(Request $request): ?array
    {
        return $request->user ??= self::resolve($request, self::STORE);
    }

    /** The logged-in staff row, or null. With the security tables it has "security" => OwnSecurity in security.ts. */
    public static function admin(Request $request): ?array
    {
        return $request->admin ??= self::resolve($request, self::ADMIN);
    }

    // ── Login and logout ────────────────────────────────────

    /**
     * Checks the credentials and starts a session. Unknown address, wrong password and (for admin)
     * missing staff role all give the same answer in the same time. Only failures count towards the limits.
     * With the security tables, staff sign in to the panel through Security\SignIn.
     */
    public static function login(Request $request, string $scope, string $email, #[SensitiveParameter] string $password, bool $remember = false): array
    {
        if ($scope === self::ADMIN && Security::ready()) {
            throw new LogicException('This would skip the second step. Use Gimt\Security\SignIn.');
        }
        $user = self::withPassword('email', $email);
        // Guesses count against the current password, so a new one (reset link, create-admin) lifts every lock.
        $account = $email . '|' . ($user['password_hash'] ?? '');
        // The strict limit is per account and address: a stranger shuts out only himself, not the owner.
        $accountHere = $account . '|' . RateLimiter::network($request->ip());
        RateLimiter::hit("login-ip-$scope", $request->ip(), Config::int('limits.login_per_ip'), 900);
        RateLimiter::hit("login-account-ip-$scope", $accountHere, Config::int('limits.login_per_account_and_ip'), 900);
        RateLimiter::hit("login-account-$scope", $account, Config::int('limits.login_per_account'), 3600);

        if (!self::verify($password, $user) || ($scope === self::ADMIN && !Permissions::isStaff($user['role']))) {
            if (Security::ready()) {
                // The same password opens the panel. Counted for every address, or the panel would tell which ones are staff.
                (new Attempt($request, $email, $user))->guessed();
            }
            throw ApiException::unauthenticated('Incorrect e-mail or password.');
        }
        if ($user['status'] !== 'active') {
            throw ApiException::forbidden('This account has been blocked. Please contact support.');
        }
        RateLimiter::release("login-ip-$scope", $request->ip());
        RateLimiter::release("login-account-$scope", $account);
        RateLimiter::clear("login-account-ip-$scope", $accountHere);
        self::startSession($request, $user, $scope, $remember);
        return $scope === self::ADMIN ? $request->admin : $request->user;
    }

    /** A user with everything that is needed to sign in, or null. @param 'id'|'email' $column */
    public static function withPassword(string $column, int|string $value): ?array
    {
        return Db::one('SELECT ' . self::COLUMNS . ", u.password_hash, u.last_login_at FROM users u WHERE u.$column = ?", [$value]);
    }

    /** Takes the same time for an unknown user. A hash with outdated settings is renewed, also in $user. */
    public static function verify(#[SensitiveParameter] string $password, ?array &$user): bool
    {
        if (!password_verify($password, $user['password_hash'] ?? self::dummyHash()) || $user === null) {
            return false;
        }
        if (password_needs_rehash($user['password_hash'], self::algorithm(), self::hashOptions())) {
            $user['password_hash'] = self::hash($password);
            Db::update('users', ['password_hash' => $user['password_hash']], ['id' => $user['id']]);
        }
        return true;
    }

    /** Somebody has signed in: replaces any session the browser already has in this scope with a fresh one. */
    public static function startSession(Request $request, array $user, string $scope, bool $remember = false): void
    {
        unset($user['password_hash'], $user['last_login_at']);
        self::logout($request, $scope);
        $token = self::newToken();
        $ttl = match (true) {
            $scope === self::ADMIN => self::ADMIN_TTL,
            $remember => self::REMEMBER_TTL,
            default => self::STORE_TTL,
        };
        $now = time();
        $id = Db::insert('sessions', [
            'token_hash' => hash('sha256', $token),
            'scope' => $scope,
            'user_id' => $user['id'],
            'ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'last_seen_at' => date('Y-m-d H:i:s', $now),
            'expires_at' => date('Y-m-d H:i:s', $now + $ttl),
        ]);
        self::setCookie($scope, $token, $ttl);
        $user['session_id'] = $id;
        $scope === self::ADMIN ? $request->admin = $user : $request->user = $user;
    }

    public static function logout(Request $request, string $scope): void
    {
        $token = $request->cookie(self::COOKIES[$scope]['name']);
        if ($token !== null) {
            Db::delete('sessions', ['token_hash' => hash('sha256', $token), 'scope' => $scope]);
            Cookies::forget(self::COOKIES[$scope]['name'], self::COOKIES[$scope]['path']);
        }
        $scope === self::ADMIN ? $request->admin = null : $request->user = null;
    }

    /** Ends every session of a user in both scopes, optionally keeping one, and stops them between password and code. */
    public static function endSessions(int $userId, int $exceptSessionId = 0): void
    {
        Db::exec('DELETE FROM sessions WHERE user_id = ? AND id <> ?', [$userId, $exceptSessionId]);
        if (Security::ready()) {
            Db::delete('sign_in_tickets', ['user_id' => $userId]);
        }
    }

    // ── Passwords and one-time tokens ───────────────────────

    public static function hash(#[SensitiveParameter] string $password): string
    {
        return password_hash($password, self::algorithm(), self::hashOptions());
    }

    /** Checks the current password, stores the new one and ends the user's other sessions. */
    public static function changePassword(Request $request, string $scope, #[SensitiveParameter] string $current, #[SensitiveParameter] string $new): void
    {
        $user = $scope === self::ADMIN ? self::admin($request) : self::user($request);
        RateLimiter::hit('password-change', (string) $user['id'], 8, 900);
        if (!password_verify($current, (string) Db::value('SELECT password_hash FROM users WHERE id = ?', [$user['id']]))) {
            throw ApiException::validation(['current_password' => 'This is not your current password.']);
        }
        self::setPassword($user['id'], $new);
        self::endSessions($user['id'], $user['session_id']);
    }

    /**
     * Also makes an open reset or invite link useless; first, so a reset running at the same moment cannot win.
     * Passwords of staff have to follow the policy: validation_failed on "password".
     */
    public static function setPassword(int $userId, #[SensitiveParameter] string $password): void
    {
        $hash = self::hash($password);
        Db::tx(static function () use ($userId, $password, $hash): void {
            Db::delete('user_tokens', ['user_id' => $userId, 'type' => 'password_reset', 'used_at' => null]);
            if (Security::ready()) {
                StaffPasswords::change($userId, $password);
            }
            Db::update('users', ['password_hash' => $hash], ['id' => $userId]);
        });
    }

    /**
     * A single-use link token; an earlier unused one of the same type stops working.
     *
     * @param 'password_reset'|'email_verify' $type
     */
    public static function issueToken(int $userId, string $type, int $ttl): string
    {
        $token = self::newToken();
        Db::tx(static function () use ($userId, $type, $ttl, $token): void {
            Db::delete('user_tokens', ['user_id' => $userId, 'type' => $type, 'used_at' => null]);
            Db::insert('user_tokens', [
                'user_id' => $userId,
                'type' => $type,
                'token_hash' => hash('sha256', $token),
                'expires_at' => date('Y-m-d H:i:s', time() + $ttl),
            ]);
        });
        return $token;
    }

    /** Uses up a token and returns its user id, or null when unknown, expired or already used. */
    public static function consumeToken(#[SensitiveParameter] string $token, string $type): ?int
    {
        $hash = hash('sha256', $token);
        $used = Db::exec('UPDATE user_tokens SET used_at = NOW() WHERE token_hash = ? AND type = ? AND used_at IS NULL AND expires_at > NOW()', [$hash, $type]);
        return $used === 1 ? Db::value('SELECT user_id FROM user_tokens WHERE token_hash = ?', [$hash]) : null;
    }

    /** 256 random bits, URL-safe, 43 characters. */
    public static function newToken(): string
    {
        return rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
    }

    // ── API shapes ──────────────────────────────────────────

    /** User in api.ts */
    public static function publicUser(array $user): array
    {
        return [
            'id' => $user['id'],
            'name' => $user['name'],
            'email' => $user['email'],
            'phone' => $user['phone'],
            'avatar' => $user['avatar'],
            'email_verified' => $user['email_verified_at'] !== null,
            'marketing_opt_in' => (bool) $user['marketing_opt_in'],
            'whatsapp_opt_in' => (bool) $user['whatsapp_opt_in'],
            'whatsapp_marketing_opt_in' => (bool) $user['whatsapp_marketing_opt_in'],
            'created_at' => Format::iso($user['created_at']),
        ];
    }

    /** AdminUser in admin.ts */
    public static function adminUser(array $user): array
    {
        return [
            'id' => $user['id'],
            'name' => $user['name'],
            'email' => $user['email'],
            'role' => $user['role'],
            'role_label' => Permissions::label($user['role']),
            'avatar' => $user['avatar'],
            'permissions' => Permissions::for($user['role']),
        ];
    }

    public static function findUser(int $id): ?array
    {
        return Db::one('SELECT ' . self::COLUMNS . ' FROM users u WHERE u.id = ?', [$id]);
    }

    // ── Internals ───────────────────────────────────────────

    private static function resolve(Request $request, string $scope): ?array
    {
        ['name' => $name, 'path' => $path] = self::COOKIES[$scope];
        $token = $request->cookie($name);
        if ($token === null) {
            return null;
        }
        // expires_at - last_seen_at is always the full lifetime, so it also tells "remember me" sessions apart.
        $row = Db::one(
            'SELECT ' . self::COLUMNS . ', s.id AS session_id,
                    TIMESTAMPDIFF(SECOND, s.last_seen_at, s.expires_at) AS ttl, TIMESTAMPDIFF(SECOND, s.last_seen_at, NOW()) AS idle
             FROM sessions s JOIN users u ON u.id = s.user_id
             WHERE s.token_hash = ? AND s.scope = ? AND s.expires_at > NOW() AND u.status = ?',
            [hash('sha256', $token), $scope, 'active'],
        );
        if (!$row || ($scope === self::ADMIN && !Permissions::isStaff($row['role']))) {
            Cookies::forget($name, $path);
            return null;
        }
        ['ttl' => $ttl, 'idle' => $idle] = $row;
        $renewAfter = self::RENEW_AFTER;
        if ($scope === self::ADMIN && Security::ready()) {
            $isQuiet = $request->header(self::QUIET) !== null;
            $renewAfter = $isQuiet ? PHP_INT_MAX : StaffSessions::RENEW_AFTER;
            $row['security'] = StaffSessions::state($row, $idle, !$isQuiet);
            if ($row['security'] === null) {
                self::logout($request, $scope);
                return null;
            }
        }
        if ($idle > $renewAfter) {
            Db::exec('UPDATE sessions SET expires_at = NOW() + INTERVAL ? SECOND, last_seen_at = NOW() WHERE id = ?', [$ttl, $row['session_id']]);
            self::setCookie($scope, $token, $ttl);
        }
        unset($row['ttl'], $row['idle']);
        return $row;
    }

    /** Without "remember me" a store cookie ends with the browser. */
    private static function setCookie(string $scope, #[SensitiveParameter] string $token, int $ttl): void
    {
        $persistent = $scope === self::ADMIN || $ttl > self::STORE_TTL;
        Cookies::set(self::COOKIES[$scope]['name'], $token, $persistent ? $ttl : 0, self::COOKIES[$scope]['path']);
    }

    private static function algorithm(): string
    {
        return defined('PASSWORD_ARGON2ID') ? PASSWORD_ARGON2ID : PASSWORD_BCRYPT;
    }

    private static function hashOptions(): array
    {
        return defined('PASSWORD_ARGON2ID') ? ['memory_cost' => 19_456, 'time_cost' => 2, 'threads' => 1] : ['cost' => 12];
    }

    /** Verified against when the address is unknown, so both cases take the same time. */
    private static function dummyHash(): string
    {
        return FileCache::remember('auth:dummy-hash', 30 * 86400, static fn (): string => self::hash(self::newToken()));
    }
}
