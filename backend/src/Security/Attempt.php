<?php
declare(strict_types=1);

namespace Gimt\Security;

use Gimt\Core\ApiException;
use Gimt\Core\Config;
use Gimt\Core\RateLimiter;
use Gimt\Core\Request;
use Gimt\Support\Permissions;

/**
 * One try to sign in to the panel: counted before anything is looked at, written into the history, and with its
 * consequences when it was one too many. The same for addresses that have no account, so nobody can find out which have.
 *
 * A stranger must not be able to shut the owner out. So an account is closed only for the network the wrong passwords
 * came from; and when they come from many, only for a few minutes and never for a network or browser its owner uses.
 */
final class Attempt
{
    /** Wrong passwords for one account within an hour, from wherever, that are a case of guessing. */
    private const GUESSES = 50;
    private const PAUSE = 300;
    /** Wrong codes within an hour. Whoever gets that far has the password, so this may be strict. */
    private const CODES = 20;
    /** Wrong codes a day where the code stands in for the password: anybody can ask for one and try. */
    private const OTPS = 10;

    /** A new password (reset link, console) makes this another account, which lifts every limit but the one for codes. */
    private readonly string $account;
    private readonly string $here;
    private readonly string $ip;
    private readonly bool $isStaff;
    private int $count = 0;
    private ?bool $isKnown = null;
    /** The count of wrong codes this try belongs to, see startCode(). */
    private ?string $codes = null;

    /** @param array|null $user row with id, name, role and password_hash; null when the address has no account */
    public function __construct(private readonly Request $request, private readonly string $email, private readonly ?array $user)
    {
        $this->ip = $request->ip();
        $this->account = $email . '|' . ($user['password_hash'] ?? '');
        $this->here = $this->account . '|' . RateLimiter::network($this->ip);
        $this->isStaff = $user !== null && Permissions::isStaff($user['role']);
    }

    /** Counts first and asks afterwards: many requests at the same moment do not get more tries than one after the other. */
    public function start(): void
    {
        $lockSeconds = 60 * Policy::get('lock_minutes');
        $this->count = RateLimiter::add('sign-in', $this->here, max(900, $lockSeconds));
        try {
            RateLimiter::hit('login-ip-admin', $this->ip, Config::int('limits.login_per_ip'), 900);
        } catch (ApiException $e) {
            RateLimiter::release('sign-in', $this->here);
            $this->write('blocked', 'Too many tries from this address');
            throw $e;
        }
        $pause = Locks::secondsLeft($this->email, null);
        $wait = max(
            Locks::secondsLeft($this->email, $this->ip),
            $pause > 0 && !$this->isKnown() ? $pause : 0,
            $this->count > Policy::get('attempts') ? $lockSeconds : 0,
        );
        if ($wait > 0) {
            $this->refuse('Account locked', ApiException::rateLimited($wait));
        }
    }

    /** Nothing was wrong, or nothing was tried. Exactly once: a second time would give somebody else's guesses back. */
    public function takeBack(): void
    {
        RateLimiter::release('sign-in', $this->here);
        RateLimiter::release('login-ip-admin', $this->ip);
    }

    /** A wrong password or code. */
    public function failed(string $reason): void
    {
        $this->write('failed', $reason);
        ['attempts' => $attempts, 'lock_minutes' => $minutes, 'block_address' => $blocks] = Policy::all();
        $name = $this->user['name'] ?? $this->email;
        if ($this->count >= $attempts) {
            Locks::add($this->email, $this->ip, 60 * $minutes);
            RateLimiter::clear('sign-in', $this->here); // the lock counts now; after it there are new tries
            if ($this->isStaff) {
                Incidents::report('account_locked', $this->email, 'medium', "Sign-in locked: $name", "$attempts wrong passwords or codes from {$this->ip}. The account is closed for this network for $minutes minutes; everywhere else it works.");
            }
        }
        $this->guessed();
        if ($blocks) {
            AddressRules::failed($this->request);
        }
    }

    /** One more wrong password for this account, in the panel or in the shop. */
    public function guessed(): void
    {
        if (RateLimiter::add('sign-in-guesses', $this->account, 3600) < self::GUESSES) {
            return;
        }
        RateLimiter::clear('sign-in-guesses', $this->account);
        Locks::add($this->email, null, self::PAUSE);
        if ($this->isStaff) {
            Incidents::report('guessing', $this->email, 'high', "Somebody is trying to guess the password of {$this->user['name']}", 'There were ' . self::GUESSES . ' wrong passwords within an hour. Networks that this person has never used have to wait a few minutes. A second step for signing in protects the account even if the password is found.');
        }
    }

    /**
     * Call before a code is checked. Many wrong codes for one account mean that somebody knows its password. So this count
     * goes on after a change of the password: they could change it in the shop, again and again, and have new tries each time.
     * A network or browser that this person uses has a count of its own, or strangers could shut them out.
     */
    public function startCode(): void
    {
        $this->codes = $this->isKnown() ? $this->email . '|' . RateLimiter::network($this->ip) : $this->email;
        if (RateLimiter::allow('sign-in-codes', $this->codes, self::CODES, 3600)) {
            return;
        }
        Incidents::report('guessing', "code:{$this->email}", 'high', "Somebody knows the password of {$this->user['name']}", 'There were ' . self::CODES . ' wrong codes within an hour after the right password. Change this password now.');
        $this->refuse('Too many wrong codes', ApiException::rateLimited(3600));
    }

    /** The same for a code that stands in for the password. The password goes on working. */
    public function startOtp(): void
    {
        $this->codes = 'otp|' . $this->email . ($this->isKnown() ? '|' . RateLimiter::network($this->ip) : '');
        if (RateLimiter::allow('sign-in-codes', $this->codes, self::OTPS, 86400)) {
            return;
        }
        if ($this->isStaff) {
            Incidents::report('guessing', "otp:{$this->email}", 'medium', "Somebody is trying to guess the e-mail OTP of {$this->user['name']}", 'There were ' . self::OTPS . ' wrong codes within a day. Codes from networks that this person has never used are refused for the rest of it; the password goes on working. An authenticator app protects the account even if a code is guessed, and signing in with an e-mail OTP can be switched off in the sign-in policy.');
        }
        $this->refuse('Too many wrong codes', ApiException::rateLimited(86400, 'There were too many wrong codes today. Please sign in with your password.'));
    }

    /** Signed in. */
    public function done(?string $step): void
    {
        $this->codeWasRight();
        RateLimiter::clear('sign-in', $this->here);
        $this->write('ok', null, $step);
    }

    /** Nothing was wrong, but another step is still to come. */
    public function codeWasRight(): void
    {
        $this->takeBack();
        if ($this->codes !== null) {
            RateLimiter::release('sign-in-codes', $this->codes); // only the right one: those of a stranger stay counted
        }
    }

    /** Turned away although nothing was wrong with password or code. */
    public function refuse(string $reason, ApiException $answer): never
    {
        $this->takeBack();
        $this->write('blocked', $reason);
        throw $answer;
    }

    private function write(string $result, ?string $reason, ?string $step = null): void
    {
        SignIns::add($this->request, $this->email, $this->user['id'] ?? null, $result, $reason, $step);
    }

    private function isKnown(): bool
    {
        // Without an account the same is asked for nobody, or the cookie in the answer would tell that there is none.
        $id = $this->user['id'] ?? 0;
        return $this->isKnown ??= SignIns::knowsNetwork($this->ip, $id) || SignIns::knowsBrowser($this->request, $id);
    }
}
