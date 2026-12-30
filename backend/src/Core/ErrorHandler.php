<?php
declare(strict_types=1);

namespace Gimt\Core;

use ErrorException;
use Throwable;

final class ErrorHandler
{
    private const FATAL = E_ERROR | E_PARSE | E_CORE_ERROR | E_COMPILE_ERROR | E_USER_ERROR;

    public static function register(): void
    {
        error_reporting(E_ALL);
        ini_set('display_errors', PHP_SAPI === 'cli' ? 'stderr' : '0');
        ini_set('log_errors', '0');

        set_error_handler(static function (int $level, string $message, string $file, int $line): bool {
            if (!(error_reporting() & $level)) {
                return true;
            }
            if ($level & (E_DEPRECATED | E_USER_DEPRECATED)) {
                Logger::warning($message, ['at' => "$file:$line"]);
                return true;
            }
            throw new ErrorException($message, 0, $level, $file, $line);
        });

        // Out-of-memory, time limits and parse errors never reach a catch block.
        register_shutdown_function(static function (): void {
            $error = error_get_last();
            if (!$error || !($error['type'] & self::FATAL)) {
                return;
            }
            Logger::error($error['message'], ['at' => "{$error['file']}:{$error['line']}"]);
            if (PHP_SAPI !== 'cli' && !headers_sent()) {
                self::serverError()->send(false);
            }
        });
    }

    public static function toResponse(Throwable $e): Response
    {
        if ($e instanceof ApiException) {
            // A closed shop is no fault: every click of a visitor would be one.
            if ($e->status >= 500 && $e->errorCode !== 'maintenance') {
                Logger::exception($e->getPrevious() ?? $e);
            }
            return Response::error($e->errorCode, $e->getMessage(), $e->status, $e->fields, $e->extra)->headers($e->headers);
        }
        Logger::exception($e);
        return self::serverError(Config::isLocal() ? [
            'debug' => ['exception' => $e::class, 'message' => $e->getMessage(), 'at' => $e->getFile() . ':' . $e->getLine()],
        ] : []);
    }

    private static function serverError(array $extra = []): Response
    {
        return Response::error('server_error', 'Something went wrong on our side. Please try again in a moment.', 500, extra: $extra);
    }
}
