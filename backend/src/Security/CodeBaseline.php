<?php
declare(strict_types=1);

namespace Gimt\Security;

use FilesystemIterator;
use Gimt\Core\Config;
use Gimt\Core\Crypto;
use Gimt\Core\Db;
use Gimt\Support\Format;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;

/**
 * Has the server code changed since somebody accepted it? After an update the new code is accepted again; at any other
 * time a change means that somebody was on the server. The accepted fingerprint lies in the database, signed with APP_KEY,
 * so it cannot be exchanged together with the files by somebody who has not read backend/.env.
 */
final class CodeBaseline
{
    /** backend/.env, the pages of the shop (Next.js) and uploaded files are not part of it. */
    private const FOLDERS = ['bin', 'config', 'routes', 'src'];
    private const CHECK = 'code';

    /** The present code is the right one from now on. @return int files */
    public static function accept(): int
    {
        $files = self::files();
        $list = json_encode($files, JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        $at = date(DATE_ATOM);
        $accepted = json_encode(['at' => $at, 'files' => $list, 'seal' => self::seal($at . $list)], JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        Db::exec(
            "INSERT INTO security_checks (name, state, title, text, accepted) VALUES (?, 'look', '', '', ?) ON DUPLICATE KEY UPDATE accepted = VALUES(accepted)",
            [self::CHECK, $accepted],
        );
        return count($files);
    }

    /** @return array{at: ?string, changed: list<string>, is_forged: bool} at: null = nobody has accepted the code yet */
    public static function compare(): array
    {
        $accepted = Format::json(Db::value('SELECT accepted FROM security_checks WHERE name = ?', [self::CHECK]));
        if ($accepted === []) {
            return ['at' => null, 'changed' => [], 'is_forged' => false];
        }
        $accepted += ['at' => '', 'files' => '', 'seal' => ''];
        if (!hash_equals(self::seal($accepted['at'] . $accepted['files']), $accepted['seal'])) {
            return ['at' => $accepted['at'], 'changed' => [], 'is_forged' => true];
        }
        [$before, $now] = [Format::json($accepted['files']), self::files()];
        // Other content, new files, and files that are gone.
        $changed = [...array_keys(array_diff_assoc($now, $before)), ...array_keys(array_diff_key($before, $now))];
        sort($changed);
        return ['at' => $accepted['at'], 'changed' => $changed, 'is_forged' => false];
    }

    /** @return array<string, string> path from backend/ => SHA-256; the web root is "public" here, wherever it lies */
    private static function files(): array
    {
        [$root, $public] = [Config::root(), Config::str('paths.public')];
        $paths = ['.htaccess' => "$root/.htaccess", 'public/.htaccess' => "$public/.htaccess", 'public/media/.htaccess' => "$public/media/.htaccess"];
        foreach (glob("$public/*.php") as $path) {
            $paths['public/' . basename($path)] = $path;
        }
        foreach (self::FOLDERS as $folder) {
            foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator("$root/$folder", FilesystemIterator::SKIP_DOTS)) as $file) {
                $paths[strtr(substr($file->getPathname(), strlen($root) + 1), '\\', '/')] = $file->getPathname();
            }
        }
        $files = array_map(static fn (string $path): string => hash_file('sha256', $path), array_filter($paths, is_file(...)));
        ksort($files);
        return $files;
    }

    private static function seal(string $list): string
    {
        return hash_hmac('sha256', $list, Crypto::derive('code-baseline'));
    }
}
