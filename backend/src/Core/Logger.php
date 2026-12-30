<?php
declare(strict_types=1);

namespace Gimt\Core;

use Throwable;

/** JSON lines in storage/logs/app-YYYY-MM-DD.log, each tagged with the request id. */
final class Logger
{
    private const SECRET_KEYS = '/pass|token|secret|authori[sz]ation|cookie|signature|api_?key|session/i';

    private static ?string $requestId = null;

    public static function requestId(): string
    {
        return self::$requestId ??= bin2hex(random_bytes(6));
    }

    public static function info(string $message, array $context = []): void
    {
        self::write('info', $message, $context);
    }

    public static function warning(string $message, array $context = []): void
    {
        self::write('warning', $message, $context);
    }

    public static function error(string $message, array $context = []): void
    {
        self::write('error', $message, $context);
    }

    public static function exception(Throwable $e, array $context = []): void
    {
        self::error($e->getMessage(), $context + [
            'exception' => $e::class,
            'at' => $e->getFile() . ':' . $e->getLine(),
            'trace' => explode("\n", $e->getTraceAsString()),
        ]);
    }

    /** Replaces values under secret-looking keys, at any depth. */
    public static function redact(array $data): array
    {
        foreach ($data as $key => $value) {
            $data[$key] = match (true) {
                is_string($key) && self::isSecret($key) => '[removed]',
                is_array($value) => self::redact($value),
                default => $value,
            };
        }
        return $data;
    }

    /** Does a field with this name hold something that must not be written down? */
    public static function isSecret(string $field): bool
    {
        return preg_match(self::SECRET_KEYS, $field) === 1;
    }

    private static function write(string $level, string $message, array $context): void
    {
        $directory = Config::storage('logs');
        if (!is_dir($directory)) {
            @mkdir($directory, 0775, true);
        }
        $line = json_encode(
            ['time' => date(DATE_ATOM), 'level' => $level, 'request' => self::requestId(), 'message' => $message] + self::redact($context),
            JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE | JSON_PARTIAL_OUTPUT_ON_ERROR,
        );
        @file_put_contents("$directory/app-" . date('Y-m-d') . '.log', $line . "\n", FILE_APPEND | LOCK_EX);
    }
}
