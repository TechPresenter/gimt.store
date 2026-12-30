<?php
declare(strict_types=1);

namespace Gimt\Security;

use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Later;
use Gimt\Core\Logger;
use Gimt\Core\RateLimiter;
use Gimt\Core\Request;
use Gimt\Support\Auth;
use Gimt\Support\Mailer;
use Gimt\Support\MailTemplates;
use Gimt\Support\Permissions;
use RuntimeException;
use SensitiveParameter;

/**
 * Signing in to the panel: password, or a code by e-mail in its place, then a second code when the account or the policy
 * asks for one. In between there is a ticket and no session, so somebody with the first alone has nothing.
 */
final class SignIn
{
    private const TICKET_MINUTES = 10;
    private const TRIES = 5;
    /** Seconds between two e-mails with a code, and e-mails per hour. */
    private const MAIL_PAUSE = 60;
    private const MAILS = 10;
    /** The same when the code stands in for the password: anybody can ask for one, so all networks together have a limit, too. */
    private const OTP_MAILS = 20;
    private const OTP_ASKED = 30;

    /**
     * The first step. Unknown address, wrong password and an account that is not staff get the same answer in the same time.
     *
     * @return array|null SignInStep; null = signed in, and $request->admin is set
     */
    public static function password(Request $request, string $email, #[SensitiveParameter] string $password): ?array
    {
        $user = Auth::withPassword('email', $email);
        $attempt = new Attempt($request, $email, $user);
        $attempt->start();
        $isRight = Auth::verify($password, $user);
        if (!$isRight || !Permissions::isStaff($user['role'])) {
            $attempt->failed(match (true) {
                $user === null => 'No account with this address',
                !$isRight => 'Wrong password',
                default => 'Not a staff account',
            });
            throw ApiException::unauthenticated('Incorrect e-mail or password.');
        }
        self::admit($attempt, $user);

        $methods = self::methods($user['id']);
        $isTrusted = $methods !== [] && TrustedDevices::knows($request, $user['id']);
        if ($methods === [] || $isTrusted) {
            self::finish($request, $attempt, $user, $isTrusted ? 'trusted' : null);
            return null;
        }
        $attempt->takeBack();
        $token = Auth::newToken();
        Db::insert('sign_in_tickets', ['stage' => 'password', 'user_id' => $user['id'], 'email' => $user['email']] + self::ticketValues($request, $token));
        return self::step($token, $methods);
    }

    /**
     * The first step without a password: a code to the address of the account. An address that is not staff gets the same
     * answer in the same time, and only no e-mail.
     *
     * @return array SignInStep
     */
    public static function otp(Request $request, string $email): array
    {
        self::needOtpLogin();
        RateLimiter::hit('sign-in-otp', RateLimiter::network($request->ip()), self::OTP_ASKED, 3600);
        $user = Auth::withPassword('email', $email);
        $attempt = new Attempt($request, $email, $user);
        $attempt->start();
        $attempt->takeBack();
        $isStaff = $user !== null && $user['status'] === 'active' && Permissions::isStaff($user['role']);
        $token = Auth::newToken();
        $id = Db::insert('sign_in_tickets', ['stage' => 'otp', 'user_id' => $isStaff ? $user['id'] : null, 'email' => $email] + self::ticketValues($request, $token));
        self::sendCode($request, $token, ['id' => $id, 'stage' => 'otp', 'email' => $email], $isStaff ? $user : null);
        return self::step($token, ['email'], isTrusting: false) + ['sent_to' => $email];
    }

    /**
     * The code. After one that stood in for the password the app may still be asked for.
     *
     * @return array|null SignInStep; null = signed in, and $request->admin is set
     */
    public static function code(Request $request, #[SensitiveParameter] string $token, #[SensitiveParameter] string $code, bool $trust): ?array
    {
        [$ticket, $user] = self::ticket($request, $token);
        $isOtp = $ticket['stage'] === 'otp';
        $attempt = new Attempt($request, $ticket['email'], $user);
        $attempt->start();
        $isOtp ? $attempt->startOtp() : $attempt->startCode();
        // The try is taken before the code is looked at, so that many requests at once do not get more of them.
        if (Db::exec('UPDATE sign_in_tickets SET wrong = wrong + 1 WHERE id = ? AND wrong < ?', [$ticket['id'], self::TRIES]) === 0) {
            $attempt->takeBack();
            throw self::expired();
        }
        // The app alone must not stand in for the password.
        $step = match (true) {
            $isOtp => $user !== null && Policy::otpLogin() === 'ready' && self::isMailed($ticket, $token, $code) ? 'otp' : null,
            default => TwoFactor::check($user['id'], $code) ?? ($ticket['stage'] === 'password' && self::isMailed($ticket, $token, $code) ? 'email' : null),
        };
        if ($step === null) {
            $attempt->failed('Wrong code');
            if ($ticket['wrong'] + 1 >= self::TRIES) {
                Db::delete('sign_in_tickets', ['id' => $ticket['id']]);
                throw self::expired('Too many wrong codes. Please start again.');
            }
            throw ApiException::validation(['code' => 'This code is not right, or it was used already.']);
        }
        self::admit($attempt, $user);
        $methods = $isOtp ? array_values(array_diff(self::methods($user['id']), ['email'])) : [];
        if ($methods !== [] && !TrustedDevices::knows($request, $user['id'])) {
            $next = Auth::newToken();
            $isMine = Db::exec(
                "UPDATE sign_in_tickets SET stage = 'otp_app', token_hash = ?, email_code_hash = NULL, wrong = 0 WHERE id = ? AND stage = 'otp'",
                [hash('sha256', $next), $ticket['id']],
            ) === 1;
            $attempt->codeWasRight();
            return $isMine ? self::step($next, $methods) : throw self::expired();
        }
        self::finish($request, $attempt, $user, $methods === [] ? $step : 'trusted', $ticket['id'], $trust && !$isOtp);
        return null;
    }

    /**
     * Sends a code to the address of the account; an earlier one stops working.
     *
     * @return string the address; after a password with most letters hidden
     */
    public static function mailCode(Request $request, #[SensitiveParameter] string $token): string
    {
        [$ticket, $user] = self::ticket($request, $token);
        if ($ticket['stage'] === 'otp') {
            self::needOtpLogin();
        } elseif ($ticket['stage'] !== 'password' || !Policy::usesEmailCodes()) {
            throw ApiException::conflict('Codes by e-mail are switched off. Please use another way.');
        }
        self::sendCode($request, $token, $ticket, $user);
        if ($ticket['stage'] === 'otp') {
            return $ticket['email'];
        }
        [$name, $domain] = explode('@', $user['email'], 2);
        return mb_substr($name, 0, 1) . '•••@' . $domain;
    }

    /** @param array|null $user null = everything as for an account, but no e-mail */
    private static function sendCode(Request $request, #[SensitiveParameter] string $token, array $ticket, ?array $user): void
    {
        $isOtp = $ticket['stage'] === 'otp';
        $limit = $ticket['email'] . '|' . RateLimiter::network($request->ip());
        RateLimiter::hit('sign-in-mail', $limit, self::MAILS, 3600);
        if ($isOtp) {
            RateLimiter::hit('sign-in-otp-mail', $ticket['email'], self::OTP_MAILS, 3600);
        }
        $code = str_pad((string) random_int(0, 999_999), 6, '0', STR_PAD_LEFT);
        $isMine = Db::exec(
            'UPDATE sign_in_tickets SET email_code_hash = ?, email_sent_at = NOW() WHERE id = ? AND (email_sent_at IS NULL OR email_sent_at <= NOW() - INTERVAL ? SECOND)',
            [self::mailHash($token, $code), $ticket['id'], self::MAIL_PAUSE],
        ) === 1;
        if (!$isMine) {
            RateLimiter::release('sign-in-mail', $limit);
            throw ApiException::rateLimited(self::MAIL_PAUSE);
        }
        $facts = ['Your code' => $code, 'Good for' => self::TICKET_MINUTES . ' minutes', 'Asked for from' => Browser::name($request->userAgent()) . ', ' . $request->ip(), 'Not you?' => $isOtp ? 'Nobody can sign in without this code. Do not give it to anybody.' : 'Then somebody knows your password. Change it now.'];
        $send = static function () use ($user, $code, $facts, $ticket): bool {
            try {
                // At once and past the queue: a code is of no use later, and must not be readable in the list of sent e-mails.
                Mailer::sendNow($user['email'], $user['name'], MailTemplates::staffAlert("$code is your code to sign in", $facts, '/admin/profile'));
                return true;
            } catch (RuntimeException $e) {
                Logger::error('The code to sign in could not be sent', ['user' => $user['id'], 'error' => $e->getMessage()]);
                Db::update('sign_in_tickets', ['email_code_hash' => null, 'email_sent_at' => null], ['id' => $ticket['id']]);
                return false;
            }
        };
        if ($isOtp) {
            // Sending takes a second or two, and a failure would show: both would tell that the address is an account.
            if ($user !== null) {
                Later::add($send);
            }
        } elseif (!$send()) {
            throw ApiException::conflict('The e-mail could not be sent. Please try again in a moment, or use another way.');
        }
    }

    private static function needOtpLogin(): void
    {
        match (Policy::otpLogin()) {
            'ready' => null,
            'no_mail' => throw ApiException::conflict('E-mail is not set up yet. Please sign in with your password.'),
            'off' => throw ApiException::conflict('Signing in with a code by e-mail is switched off. Please use your password.'),
        };
    }

    private static function ticketValues(Request $request, #[SensitiveParameter] string $token): array
    {
        return ['token_hash' => hash('sha256', $token), 'browser_hash' => Browser::hash($request), 'expires_at' => date('Y-m-d H:i:s', time() + 60 * self::TICKET_MINUTES)];
    }

    /** @return array SignInStep */
    private static function step(#[SensitiveParameter] string $token, array $methods, bool $isTrusting = true): array
    {
        return ['step' => 'code', 'ticket' => $token, 'methods' => $methods, 'trust_days' => $isTrusting ? Policy::get('trust_days') : 0];
    }

    /** @return list<'app'|'email'|'recovery'> the ways to do the second step; none = the password is enough */
    private static function methods(int $userId): array
    {
        $account = StaffAccount::row($userId);
        $isOn = TwoFactor::isOn($account);
        return [
            ...($isOn ? ['app'] : []),
            ...(Policy::usesEmailCodes() ? ['email'] : []),
            ...($isOn && json_decode($account['recovery_codes'] ?? '[]') !== [] ? ['recovery'] : []),
        ];
    }

    /** Password and code were right, but may this person come in? */
    private static function admit(Attempt $attempt, array $user): void
    {
        if ($user['status'] !== 'active') {
            $attempt->refuse('Account blocked', ApiException::forbidden('This account has been blocked. Please contact support.'));
        }
        if (!Lockdown::admits($user['role'], isFresh: true)) {
            $attempt->refuse('Lockdown', ApiException::forbidden('The admin panel is closed at the moment. Only Super Admins can sign in.'));
        }
    }

    private static function finish(Request $request, Attempt $attempt, array $user, ?string $step, ?int $ticketId = null, bool $trust = false): void
    {
        $isNew = !SignIns::knowsBrowser($request, $user['id']);
        Db::tx(static function () use ($request, $user, $ticketId, $trust): void {
            // A password that is changed at this moment ends every session: this one must not slip in behind it.
            $isSame = Db::value("SELECT 1 FROM users WHERE id = ? AND password_hash = ? AND status = 'active' FOR UPDATE", [$user['id'], $user['password_hash']]) !== null;
            if (!$isSame || ($ticketId !== null && Db::delete('sign_in_tickets', ['id' => $ticketId]) === 0)) {
                throw self::expired();
            }
            Db::exec('UPDATE users SET last_login_at = NOW(), updated_at = updated_at WHERE id = ?', [$user['id']]);
            Auth::startSession($request, $user, Auth::ADMIN);
            StaffSessions::limit($user['id']);
            if ($trust) {
                TrustedDevices::add($request, $user['id']);
            }
        });
        $request->admin['security'] = StaffSessions::state($request->admin, 0);
        $attempt->done($step);
        // Nobody needs to hear about their very first sign-in.
        if ($isNew && $user['last_login_at'] !== null && StaffAccount::row($user['id'])['notify_new_device'] === 1) {
            Mailer::queue($user['email'], $user['name'], MailTemplates::staffAlert('New sign-in to your account', [
                'Computer' => Browser::name($request->userAgent()),
                'Address' => $request->ip(),
                'Time' => date('j M Y, H:i'),
                'Not you?' => 'Change your password at once and sign out all other devices under “My profile”.',
            ], '/admin/profile'));
        }
    }

    /** @return array{array, array|null} the ticket and the row of its owner; null = a code was asked for an address that has no staff account */
    private static function ticket(Request $request, string $token): array
    {
        $ticket = Db::one('SELECT * FROM sign_in_tickets WHERE token_hash = ? AND browser_hash = ? AND expires_at > NOW()', [hash('sha256', $token), Browser::hash($request)]);
        if ($ticket === null) {
            throw self::expired();
        }
        $user = $ticket['user_id'] === null ? null : Auth::withPassword('id', $ticket['user_id']);
        $isStaff = $user !== null && Permissions::isStaff($user['role']);
        return $isStaff || $ticket['stage'] === 'otp' ? [$ticket, $isStaff ? $user : null] : throw self::expired();
    }

    private static function isMailed(array $ticket, string $token, string $code): bool
    {
        return $ticket['email_code_hash'] !== null && hash_equals($ticket['email_code_hash'], self::mailHash($token, TwoFactor::plain($code)));
    }

    /** The table holds only the hash of the ticket, so nobody can find the code by trying a million of them. */
    private static function mailHash(string $token, string $code): string
    {
        return hash('sha256', "$token|$code");
    }

    private static function expired(string $message = 'This sign-in has expired. Please start again.'): ApiException
    {
        return ApiException::validation(['ticket' => $message], $message);
    }
}
