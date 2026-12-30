<?php
declare(strict_types=1);

namespace Gimt\Core;

use Closure;

/** Immutable-by-convention response. Everything is no-store unless cachePublic() is called. */
final class Response
{
    private const JSON = JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE | JSON_THROW_ON_ERROR;
    private const CHUNK = 262_144;

    /** @param array<string, string> $headers */
    private function __construct(
        public readonly int $status,
        private readonly string|Closure $body,
        private array $headers,
    ) {
        $this->headers += ['Cache-Control' => 'no-store'];
    }

    /** {"data": ..., "meta": {...}} */
    public static function json(mixed $data, array $meta = [], int $status = 200): self
    {
        return self::rawJson(['data' => $data, 'meta' => (object) $meta], $status);
    }

    /** A list with PageMeta; $meta adds more keys. */
    public static function paginated(array $items, int $total, int $page, int $perPage, array $meta = []): self
    {
        return self::json($items, [
            'page' => $page,
            'per_page' => $perPage,
            'total' => $total,
            'total_pages' => (int) ceil($total / $perPage),
        ] + $meta);
    }

    public static function error(string $code, string $message, int $status, array $fields = [], array $extra = []): self
    {
        return self::rawJson(['error' => ['code' => $code, 'message' => $message] + ($fields === [] ? [] : ['fields' => $fields]) + $extra], $status);
    }

    /** 204, for messages that expect no answer. */
    public static function empty(): self
    {
        return new self(204, '', []);
    }

    public static function redirect(string $url): self
    {
        return self::json(null, status: 302)->header('Location', $url);
    }

    public static function xml(string $xml): self
    {
        return new self(200, $xml, ['Content-Type' => 'application/xml; charset=utf-8']);
    }

    /**
     * Streams a file with byte-range support. The caller checks access and existence.
     * $inline = show in the browser instead of saving.
     */
    public static function file(Request $request, string $path, string $name, string $mime, bool $inline = false): self
    {
        $size = (int) filesize($path);
        $headers = [
            'Content-Type' => $mime,
            'Content-Disposition' => self::disposition($name, $inline),
            'Accept-Ranges' => 'bytes',
        ];
        [$start, $end] = [0, $size - 1];
        $status = 200;
        if (preg_match('/^bytes=(\d*)-(\d*)$/', $request->header('range') ?? '', $m) && $m[1] . $m[2] !== '') {
            [$start, $end] = $m[1] === '' ? [max(0, $size - (int) $m[2]), $size - 1] : [(int) $m[1], $m[2] === '' ? $size - 1 : min((int) $m[2], $size - 1)];
            if ($start > $end) {
                return new self(416, '', ['Content-Range' => "bytes */$size"]);
            }
            $status = 206;
            $headers['Content-Range'] = "bytes $start-$end/$size";
        }
        $length = $end - $start + 1;
        $headers['Content-Length'] = (string) $length;

        return new self($status, static function () use ($path, $start, $length): void {
            set_time_limit(0);
            $handle = fopen($path, 'rb');
            fseek($handle, $start);
            for ($left = $length; $left > 0 && !connection_aborted(); $left -= strlen($chunk)) {
                $chunk = (string) fread($handle, min(self::CHUNK, $left));
                if ($chunk === '') {
                    break;
                }
                echo $chunk;
                flush();
            }
            fclose($handle);
        }, $headers);
    }

    /**
     * Downloads rows as a UTF-8 CSV that Excel opens correctly.
     *
     * @param list<string> $header
     * @param iterable<array<mixed>> $rows
     */
    public static function csv(string $filename, array $header, iterable $rows): self
    {
        return new self(200, static function () use ($header, $rows): void {
            set_time_limit(0);
            $out = fopen('php://output', 'wb');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, $header, escape: '', eol: "\r\n");
            foreach ($rows as $row) {
                fputcsv($out, array_map(self::csvCell(...), array_values($row)), escape: '', eol: "\r\n");
            }
            fclose($out);
        }, ['Content-Type' => 'text/csv; charset=utf-8', 'Content-Disposition' => self::disposition($filename, false)]);
    }

    /** For catalogue and content GETs that look the same for everyone. */
    public function cachePublic(int $maxAge = 60, int $stale = 300): self
    {
        return $this->header('Cache-Control', "public, max-age=$maxAge, stale-while-revalidate=$stale");
    }

    public function header(string $name, string $value): self
    {
        return $this->headers([$name => $value]);
    }

    /** @param array<string, string> $headers */
    public function headers(array $headers): self
    {
        $copy = clone $this;
        $copy->headers = $headers + $this->headers;
        return $copy;
    }

    public function getHeader(string $name): ?string
    {
        return $this->headers[$name] ?? null;
    }

    /** The full body as a string (tests). */
    public function content(): string
    {
        if (is_string($this->body)) {
            return $this->body;
        }
        ob_start();
        ($this->body)();
        return (string) ob_get_clean();
    }

    public function send(bool $withBody = true): void
    {
        while (ob_get_level() > 0) {
            ob_end_clean();
        }
        http_response_code($this->status);
        header_remove('X-Powered-By');
        foreach ($this->securityHeaders() + $this->headers as $name => $value) {
            header("$name: $value");
        }
        Cookies::send();
        $isLater = Later::isWaiting() && is_string($this->body);
        if ($isLater) {
            // The browser has everything after this many bytes and does not wait for the rest of the work.
            header('Content-Length: ' . strlen($this->body));
            ignore_user_abort(true);
        }
        if (!$withBody) {
            return;
        }
        is_string($this->body) ? print $this->body : ($this->body)();
        if ($isLater) {
            match (true) {
                function_exists('fastcgi_finish_request') => fastcgi_finish_request(),
                function_exists('litespeed_finish_request') => litespeed_finish_request(),
                default => flush(),
            };
        }
    }

    private function securityHeaders(): array
    {
        $isDocument = !str_starts_with($this->headers['Content-Type'] ?? '', 'application/pdf');
        return [
            'X-Content-Type-Options' => 'nosniff',
            'X-Frame-Options' => $isDocument ? 'DENY' : 'SAMEORIGIN',
            // Browsers' built-in PDF viewers break under default-src 'none'.
            'Content-Security-Policy' => $isDocument ? "default-src 'none'; frame-ancestors 'none'" : "frame-ancestors 'self'",
            'Referrer-Policy' => 'strict-origin-when-cross-origin',
            'Permissions-Policy' => 'camera=(), geolocation=(), microphone=()',
            'X-Request-Id' => Logger::requestId(),
        ] + (Config::isHttps() ? ['Strict-Transport-Security' => 'max-age=31536000'] : []);
    }

    private static function rawJson(array $payload, int $status): self
    {
        return new self($status, json_encode($payload, self::JSON), ['Content-Type' => 'application/json; charset=utf-8']);
    }

    private static function disposition(string $name, bool $inline): string
    {
        $name = trim(preg_replace('/[\x00-\x1F\x7F"\\\\\/:*?<>|;%]+/', '-', mb_scrub($name)), ' .-') ?: 'download';
        $ascii = preg_replace('/[^\x20-\x7E]+/', '_', $name);
        return ($inline ? 'inline' : 'attachment') . "; filename=\"$ascii\"; filename*=UTF-8''" . rawurlencode($name);
    }

    /** Spreadsheets run cells that start with = + - @ as formulas. */
    private static function csvCell(mixed $value): string
    {
        $text = match (true) {
            is_bool($value) => $value ? 'yes' : 'no',
            is_array($value) => implode(', ', $value),
            default => (string) $value,
        };
        return preg_match('/^[=+\-@\t\r]/', $text) && !is_numeric($text) ? "'$text" : $text;
    }
}
