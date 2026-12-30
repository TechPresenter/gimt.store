<?php
declare(strict_types=1);

namespace Gimt\Security;

use Closure;
use Gimt\Core\ApiException;
use Gimt\Core\App;
use Gimt\Core\Config;
use Gimt\Core\Csrf;
use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Core\RateLimiter;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Format;

/**
 * Internet addresses that are kept out, or let in. An allowed address is never blocked, also when a blocked range
 * contains it. Every change is refused that would shut out the person who makes it, now or when a rule ends.
 */
final class AddressRules
{
    /** Failed sign-ins within an hour before an address is blocked for an hour. */
    private const FAILURES = 20;
    private const HOUR = 3600;
    /** IPv4 addresses are compared as ::ffff:a.b.c.d. */
    private const V4 = "\0\0\0\0\0\0\0\0\0\0\xff\xff";
    /** Wider ranges are a mistake: a part of the internet with millions of customers. */
    private const WIDEST = ['v4' => 8, 'v6' => 16];
    private const LOOPBACK = ['127.0.0.0/8', '::1'];

    /**
     * Middleware of the whole API. A blocked address reaches no page of the panel and cannot send anything to the shop, but
     * may read it. Messages of payment services always get through: they are signed, and a lost one costs an order.
     * A rule that made itself is about the panel alone: thousands of customers can share one address of a mobile network.
     */
    public static function guard(Request $request, callable $next): Response
    {
        $isPanel = preg_match('#^' . App::API . '/admin(/|$)#D', $request->path) === 1;
        if (!$isPanel && (in_array($request->method, ['GET', 'HEAD', 'OPTIONS'], true) || str_starts_with($request->path, Csrf::WEBHOOKS))) {
            return $next($request);
        }
        ['rules' => $rules, 'allow_only' => $allowOnly] = self::cached();
        if (!$isPanel) {
            $rules = array_filter($rules, static fn (array $rule): bool => !$rule['is_automatic']);
        }
        $problem = self::judge($request->ip(), $rules, $isPanel && $allowOnly, time());
        if ($problem === null) {
            return $next($request);
        }
        if (!$isPanel) {
            throw ApiException::forbidden('This is not possible from your internet connection at the moment. Please try another connection or write to us.');
        }
        self::remember($request, $problem);
        throw ApiException::forbidden($problem === 'blocked' ? 'This address is blocked.' : 'The admin panel can be opened from certain addresses only, and yours is not one of them.');
    }

    /** @return array<string, mixed> AddressRules in security.ts */
    public static function describe(string $own): array
    {
        return [
            'own' => $own,
            'allow_only' => self::isAllowOnly(),
            'rules' => array_map(static fn (array $row): array => [
                'id' => $row['id'],
                'type' => $row['type'],
                'range' => $row['address'],
                'note' => $row['note'],
                'expires_at' => Format::iso($row['expires_at']),
                'is_automatic' => (bool) $row['is_automatic'],
                'added_by' => $row['name'],
                'created_at' => Format::iso($row['created_at']),
            ], Db::all('SELECT r.*, u.name FROM address_rules r LEFT JOIN users u ON u.id = r.created_by WHERE r.expires_at IS NULL OR r.expires_at > NOW() ORDER BY r.id DESC')),
        ];
    }

    /**
     * @param 'block'|'allow' $type
     * @param int|null $hours null = until somebody removes it
     * @return string the range as it is stored
     */
    public static function add(string $type, string $range, ?string $note, ?int $hours, string $own, int $userId, callable $log): string
    {
        $rule = self::parse($range) ?? throw self::invalid('Enter an address such as 203.0.113.7, or a range such as 203.0.113.0/24, not wider than /8.');
        if ($type === 'block' && self::isServer($rule)) {
            throw self::invalid('This is an address of the shop\'s own server. Blocking it would stop the whole shop.');
        }
        self::change($own, self::invalid("This would shut out your own address, $own."), static function () use ($type, $rule, $note, $hours, $userId, $log): void {
            // A rule that made itself, or has ended, makes room for one that a person wants.
            Db::exec('DELETE FROM address_rules WHERE type = ? AND address = ? AND (is_automatic = 1 OR expires_at <= NOW())', [$type, $rule['address']]);
            if (Db::value('SELECT 1 FROM address_rules WHERE type = ? AND address = ?', [$type, $rule['address']]) !== null) {
                throw self::invalid('There is a rule for this already. Remove it first.');
            }
            Db::insert('address_rules', [
                'type' => $type,
                'address' => $rule['address'],
                'first_ip' => $rule['first'],
                'last_ip' => $rule['last'],
                'note' => $note,
                'expires_at' => $hours === null ? null : date('Y-m-d H:i:s', time() + $hours * self::HOUR),
                'created_by' => $userId,
            ]);
            $log($rule['address']);
        });
        return $rule['address'];
    }

    public static function remove(int $id, string $own, callable $log): void
    {
        self::change($own, ApiException::conflict("Without this rule your own address, $own, would be shut out."), static function () use ($id, $log): void {
            $rule = Db::one('SELECT type, address FROM address_rules WHERE id = ? FOR UPDATE', [$id]) ?? throw ApiException::notFound('This rule no longer exists.');
            Db::delete('address_rules', ['id' => $id]);
            $log($rule);
        });
    }

    /** Opens the panel for allowed addresses only, or for everybody again. */
    public static function allowOnly(bool $on, string $own, callable $log): void
    {
        $problem = ApiException::conflict("First add your own address, $own, as an allowed address without an end. Otherwise you would shut yourself out.");
        self::change($own, $problem, static function () use ($on, $log): void {
            Security::saveOptions('addresses', ['allow_only' => $on]);
            $log();
        });
    }

    /** One more failed sign-in from this address. After too many it is blocked for an hour, unless staff work there. */
    public static function failed(Request $request): void
    {
        $ip = $request->ip();
        if (RateLimiter::add('sign-in-address', $ip, self::HOUR) < self::FAILURES) {
            return;
        }
        RateLimiter::clear('sign-in-address', $ip);
        $rule = self::parse($ip);
        if ($rule !== null && str_contains($rule['address'], ':')) {
            $rule = self::parse("{$rule['address']}/64"); // so much belongs to one customer
        }
        if ($rule === null) {
            return;
        }
        // Otherwise anybody in the same office or mobile network could shut out the owner, and behind a proxy that is not known as one, everybody.
        $isServer = self::isServer($rule) || $request->isFromServer();
        if ($isServer || self::isAllowed($ip) || SignIns::knowsNetwork($ip)) {
            Incidents::report('guessing', $rule['address'], 'medium', "Many failed sign-ins from {$rule['address']}", self::FAILURES . ' within an hour. The address was not blocked, because ' . ($isServer
                ? 'it belongs to the server of the shop. If visitors are behind it, the settings TRUSTED_PROXIES and PROXY_SECRET are not right.'
                : 'your staff use it.'));
            return;
        }
        // first_ip and last_ip follow from the address, so an existing rule only lasts longer.
        Db::exec(
            "INSERT INTO address_rules (type, address, first_ip, last_ip, note, is_automatic, expires_at) VALUES ('block', ?, ?, ?, ?, 1, NOW() + INTERVAL ? SECOND)
             ON DUPLICATE KEY UPDATE expires_at = IF(expires_at IS NULL, NULL, GREATEST(expires_at, VALUES(expires_at)))",
            [$rule['address'], $rule['first'], $rule['last'], self::FAILURES . ' failed sign-ins within an hour', self::HOUR],
        );
        self::flush();
        Incidents::report('address_blocked', $rule['address'], 'medium', "Address {$rule['address']} blocked for an hour", self::FAILURES . ' failed sign-ins within an hour.');
    }

    /** For the console: no rules, open for everybody. */
    public static function clear(): void
    {
        Db::exec('DELETE FROM address_rules');
        Security::saveOptions('addresses', ['allow_only' => false]);
        Db::afterCommit(self::flush(...));
    }

    /**
     * An address or a range in CIDR notation; bits behind the range are cut off.
     *
     * @return array{address: string, first: string, last: string}|null null when it cannot be read
     */
    public static function parse(string $text): ?array
    {
        [$ip, $bits] = explode('/', trim($text), 2) + [1 => null];
        $bytes = self::bytes($ip);
        if ($bytes === null || ($bits !== null && !preg_match('/^\d{1,3}$/D', $bits))) {
            return null;
        }
        $isV4 = str_starts_with($bytes, self::V4);
        $size = $isV4 ? 32 : 128;
        $bits = $bits === null ? $size : (int) $bits;
        if ($bits > $size || $bits < self::WIDEST[$isV4 ? 'v4' : 'v6']) {
            return null;
        }
        $fixed = $bits + 128 - $size;
        $mask = str_pad(str_repeat("\xff", intdiv($fixed, 8)) . ($fixed % 8 ? chr(0xff << (8 - $fixed % 8) & 0xff) : ''), 16, "\0");
        $first = $bytes & $mask;
        $last = $first | ~$mask;
        // "::/16" looks like IPv6 only, but would contain every IPv4 address.
        if (!$isV4 && strcmp($first, self::V4) < 0 && strcmp($last, self::V4) > 0) {
            return null;
        }
        return [
            'address' => inet_ntop($isV4 ? substr($first, 12) : $first) . ($bits === $size ? '' : "/$bits"),
            'first' => $first,
            'last' => $last,
        ];
    }

    // ── Internals ───────────────────────────────────────────

    /**
     * One change after the other, and none that shuts out $own. Two people at once could otherwise do so together: one
     * switches "allowed only" on while the other removes the rule it needs.
     */
    private static function change(string $own, ApiException $problem, Closure $change): void
    {
        if (!Security::lock('addresses', 10)) {
            throw ApiException::conflict('Somebody else is changing the rules at this moment. Please try again.');
        }
        try {
            Db::tx(static function () use ($own, $problem, $change): void {
                [$rulesBefore, $onlyBefore] = [self::load(), self::isAllowOnly(true)];
                $change();
                [$rules, $only] = [self::load(), self::isAllowOnly(true)];
                // Later moments count as well: the only rule that lets somebody in may end.
                foreach ([time(), ...array_filter(array_column($rules, 'until'))] as $time) {
                    if (self::judge($own, $rules, $only, $time) !== null && self::judge($own, $rulesBefore, $onlyBefore, $time) === null) {
                        throw $problem;
                    }
                }
                Db::afterCommit(self::flush(...));
            });
        } finally {
            Security::unlock('addresses');
        }
    }

    /** @return 'blocked'|'not_allowed'|null null = may enter */
    private static function judge(string $ip, array $rules, bool $allowOnly, int $time): ?string
    {
        $address = self::bytes($ip);
        $isBlocked = false;
        foreach ($rules as $rule) {
            if ($address === null || strcmp($address, $rule['first']) < 0 || strcmp($address, $rule['last']) > 0 || ($rule['until'] !== null && $rule['until'] <= $time)) {
                continue;
            }
            if ($rule['type'] === 'allow') {
                return null;
            }
            $isBlocked = true;
        }
        return $isBlocked ? 'blocked' : ($allowOnly ? 'not_allowed' : null);
    }

    /** Does the range contain this server or a proxy in front of it? */
    private static function isServer(array $rule): bool
    {
        foreach ([...self::LOOPBACK, ...Config::list('app.trusted_proxies')] as $server) {
            $server = self::parse($server);
            if ($server !== null && strcmp($server['first'], $rule['last']) <= 0 && strcmp($server['last'], $rule['first']) >= 0) {
                return true;
            }
        }
        return false;
    }

    private static function isAllowed(string $ip): bool
    {
        return self::judge($ip, array_filter(self::load(), static fn (array $rule): bool => $rule['type'] === 'allow'), true, time()) === null;
    }

    private static function isAllowOnly(bool $isFresh = false): bool
    {
        return Security::options('addresses', ['allow_only' => false], $isFresh)['allow_only'];
    }

    /** Every request that sends something needs them, so they come from a file. @return array{allow_only: bool, rules: list<array>} */
    private static function cached(): array
    {
        return FileCache::remember('security:addresses', 60, static fn (): array => Security::ready()
            ? ['allow_only' => self::isAllowOnly(), 'rules' => self::load()]
            : ['allow_only' => false, 'rules' => []]);
    }

    /** @return list<array{type: string, first: string, last: string, until: ?int, is_automatic: bool}> */
    private static function load(): array
    {
        return array_map(static fn (array $row): array => [
            'type' => $row['type'],
            'first' => $row['first_ip'],
            'last' => $row['last_ip'],
            'until' => $row['expires_at'] === null ? null : strtotime($row['expires_at']),
            'is_automatic' => (bool) $row['is_automatic'],
        ], Db::all('SELECT type, first_ip, last_ip, expires_at, is_automatic FROM address_rules WHERE expires_at IS NULL OR expires_at > NOW()'));
    }

    private static function flush(): void
    {
        FileCache::forget('security:addresses');
    }

    /** 16 bytes, so that addresses can be compared as text. */
    private static function bytes(string $ip): ?string
    {
        $bytes = @inet_pton($ip);
        return $bytes === false ? null : (strlen($bytes) === 4 ? self::V4 . $bytes : $bytes);
    }

    /** Whoever tries to sign in from there belongs into the history. */
    private static function remember(Request $request, string $problem): void
    {
        if ($request->method !== 'POST' || $request->path !== App::API . '/admin/login') {
            return;
        }
        try {
            $email = $request->validate(['email' => 'required|email'])['email'];
        } catch (ApiException) {
            return;
        }
        SignIns::add($request, $email, Db::value('SELECT id FROM users WHERE email = ?', [$email]), 'blocked', $problem === 'blocked' ? 'Address blocked' : 'Not on the allow list');
    }

    private static function invalid(string $message): ApiException
    {
        return ApiException::validation(['range' => $message]);
    }
}
