<?php
declare(strict_types=1);

namespace Gimt\Seo;

use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;

/** After an update of the shop its database may lack new tables until "migrate" has run, by hand or by cron. Everything else goes on. */
final class Tables
{
    /** @var array<string, bool> */
    private static array $found = [];

    public static function has(string $table): bool
    {
        return self::$found[$table] ??= Db::value('SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?', [$table]) !== null;
    }

    /** Middleware of the routes that work with new tables. */
    public static function need(Request $request, callable $next, string $table = 'seo_jobs'): Response
    {
        return self::has($table) ? $next($request) : throw ApiException::conflict('The database is not up to date yet. Run "php bin/console.php migrate" on the server; nothing is lost.');
    }
}
