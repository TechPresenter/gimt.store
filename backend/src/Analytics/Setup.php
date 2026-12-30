<?php
declare(strict_types=1);

namespace Gimt\Analytics;

use Closure;
use Gimt\Core\ApiException;
use Gimt\Core\Request;
use Gimt\Core\Response;
use PDOException;
use Throwable;

/** New files can be on a server before its database has the tables they need. */
final class Setup
{
    private const NO_SUCH_TABLE = 1146;

    public static function isMissing(Throwable $e): bool
    {
        return $e instanceof PDOException && ($e->errorInfo[1] ?? 0) === self::NO_SUCH_TABLE;
    }

    /** Middleware of the reports: says what to do instead of "something went wrong". */
    public static function check(): Closure
    {
        return static function (Request $request, callable $next): Response {
            try {
                return $next($request);
            } catch (PDOException $e) {
                throw self::isMissing($e) ? ApiException::conflict('The visitor statistics are not set up yet. The database of the shop has to be updated first (command "migrate").') : $e;
            }
        };
    }
}
