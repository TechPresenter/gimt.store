<?php
declare(strict_types=1);

namespace Gimt\Support;

use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\FileCache;

/** Code from outside that Super Admins add to the shop (Admin\Appearance\ScriptController). */
final class CustomScripts
{
    /** Pages where people type passwords, addresses or payment details, or whose address holds a secret: no script ever runs there. */
    public const NEVER_ON = ['/checkout', '/account', '/login', '/register', '/forgot-password', '/reset-password', '/verify-email', '/unsubscribe', '/admin'];
    public const MAX = 20;
    private const MAX_BYTES = 50_000;
    private const MAX_LINES = 20;
    /** A host as the content security policy takes it; nothing that could end the directive or allow every address. */
    private const HOST = '/^(https:\/\/|wss:\/\/)?(\*\.)?([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/D';
    private const LIST_COLUMNS = ['show_on', 'hide_on', 'hosts'];

    /** What the storefront runs. "hide_on" already holds the pages of NEVER_ON, "hosts" the host of the file. @return list<array> */
    public static function active(): array
    {
        return FileCache::remember('content:scripts', 600, static fn (): array => array_map(static function (array $row): array {
            $script = self::read($row);
            $host = $script['kind'] === 'file' ? ['https://' . parse_url($script['code'], PHP_URL_HOST)] : [];
            return array_merge($script, ['hide_on' => [...self::NEVER_ON, ...$script['hide_on']], 'hosts' => array_values(array_unique([...$host, ...$script['hosts']]))]);
        }, Db::all('SELECT id, kind, code, place, consent, show_on, hide_on, hosts FROM custom_scripts WHERE is_active = 1 ORDER BY id')));
    }

    /**
     * Checks and tidies the fields of a script.
     *
     * @throws ApiException validation_failed with the names of the fields
     */
    public static function check(array $input): array
    {
        $errors = [];
        $script = [
            'kind' => $input['kind'],
            'code' => trim(str_replace("\r\n", "\n", (string) $input['code'])),
            ...array_map(static fn (string $key): array => array_values(array_unique(array_filter(array_map(trim(...), array_filter($input[$key], is_string(...))), static fn (string $line): bool => $line !== ''))), array_combine(self::LIST_COLUMNS, self::LIST_COLUMNS)),
        ] + $input;
        $script['hosts'] = array_map(self::host(...), $script['hosts']);

        $errors['code'] = $script['kind'] === 'file' ? self::addressProblem($script['code']) : self::codeProblem($script['code']);
        foreach (['show_on', 'hide_on'] as $key) {
            $wrong = array_values(array_filter($script[$key], static fn (string $path): bool => preg_match('#^/[\w./-]*$#D', $path) !== 1));
            $errors[$key] = $wrong === [] ? null : "“{$wrong[0]}” is not a beginning of an address. Start with a slash, for example /category/.";
        }
        $closed = array_values(array_filter($script['show_on'], static fn (string $path): bool => array_any(self::NEVER_ON, static fn (string $never): bool => $path === $never || str_starts_with($path, "$never/"))));
        $errors['show_on'] ??= $closed === [] ? null : "Scripts never run on {$closed[0]}, because people type private details there.";
        $wrong = array_values(array_filter($script['hosts'], static fn (string $host): bool => preg_match(self::HOST, $host) !== 1));
        $errors['hosts'] = $wrong === [] ? null : "“{$wrong[0]}” is not an address of a service. Write it like https://embed.example.com, or https://*.example.com for all its parts.";
        foreach (self::LIST_COLUMNS as $key) {
            $errors[$key] ??= count($script[$key]) > self::MAX_LINES ? 'At most ' . self::MAX_LINES . ' lines are possible.' : null;
        }
        $errors = array_filter($errors);
        return $errors === [] ? $script : throw ApiException::validation($errors);
    }

    /** A row of the table with real lists. */
    public static function read(array $row): array
    {
        return array_merge($row, array_map(static fn (string $key): array => Format::json($row[$key]), array_combine(self::LIST_COLUMNS, self::LIST_COLUMNS)));
    }

    /** People paste whole addresses; the policy wants the host alone. */
    private static function host(string $line): string
    {
        return strtolower(preg_replace('#^((?:https|wss)://[^/?\#]+)[/?\#].*$#i', '$1', $line));
    }

    private static function codeProblem(string $code): ?string
    {
        return match (true) {
            $code === '' => 'Paste the code of the service here.',
            strlen($code) > self::MAX_BYTES => 'This code is longer than 50 KB. Ask the service for the address of its script instead.',
            preg_match('/<\/?script|<!--/i', $code) === 1 => 'Paste only the code itself, without <script> and </script>. For a tag with src="…" choose “The address of a script”.',
            preg_match('/[\x00-\x08\x0E-\x1F]/', $code) === 1 || !mb_check_encoding($code, 'UTF-8') => 'The code contains characters that cannot be read. Copy it again.',
            default => null,
        };
    }

    private static function addressProblem(string $address): ?string
    {
        $parts = parse_url($address);
        $isSafe = strlen($address) <= 500 && preg_match('/^https:\/\/[^\s"\'<>\\\\]+$/D', $address) === 1 && is_array($parts)
            && !isset($parts['user']) && !isset($parts['port']) && !isset($parts['fragment']) && preg_match(self::HOST, strtolower($parts['host'] ?? '')) === 1;
        return $isSafe ? null : 'Enter the full address of the script. It begins with https://';
    }
}
