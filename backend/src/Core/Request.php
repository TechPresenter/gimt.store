<?php
declare(strict_types=1);

namespace Gimt\Core;

final class Request
{
    /** A longer JSON body is cut and therefore refused as unreadable. */
    private const MAX_BODY = 5_000_000;

    /** Signed-in customer / staff row, filled by the Auth middleware. */
    public ?array $user = null;
    public ?array $admin = null;

    private ?array $parsedBody;

    /**
     * @param array<string, mixed> $query
     * @param array<string, mixed>|null $form   parsed form fields, null = read the raw body as JSON
     * @param array<string, string> $headers    lower-case names
     * @param array<string, string> $cookies
     * @param array<string, array> $files       $_FILES
     */
    public function __construct(
        public readonly string $method,
        public readonly string $path,
        private readonly array $query = [],
        ?array $form = null,
        private readonly array $headers = [],
        private readonly array $cookies = [],
        private readonly array $files = [],
        private readonly string $raw = '',
        private readonly string $remoteAddress = '127.0.0.1',
    ) {
        $this->parsedBody = $form;
    }

    public static function fromGlobals(): self
    {
        $headers = [];
        foreach ($_SERVER as $key => $value) {
            if (str_starts_with($key, 'HTTP_')) {
                $headers[strtolower(strtr(substr($key, 5), '_', '-'))] = (string) $value;
            }
        }
        $type = strtolower($_SERVER['CONTENT_TYPE'] ?? '');
        $isForm = str_starts_with($type, 'multipart/form-data') || str_starts_with($type, 'application/x-www-form-urlencoded');

        return new self(
            strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET'),
            parse_url('http://host' . ($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH) ?: '/',
            $_GET,
            $isForm ? $_POST : null,
            $headers + ['content-type' => $type, 'content-length' => $_SERVER['CONTENT_LENGTH'] ?? ''],
            $_COOKIE,
            $_FILES,
            $isForm ? '' : (string) file_get_contents('php://input', length: self::MAX_BODY),
            $_SERVER['REMOTE_ADDR'] ?? '',
        );
    }

    // ── Query string ────────────────────────────────────────

    /** Trimmed, valid UTF-8, at most 200 characters; $default when missing or blank. */
    public function query(string $name, ?string $default = null): ?string
    {
        $value = $this->query[$name] ?? null;
        if (!is_scalar($value) || !mb_check_encoding((string) $value, 'UTF-8')) {
            return $default;
        }
        $value = mb_substr(trim(preg_replace('/[\x00-\x1F\x7F]+/', ' ', (string) $value)), 0, 200);
        return $value === '' ? $default : $value;
    }

    /** Whole number clamped to min..max; $default when missing or not a number. */
    public function int(string $name, ?int $default = null, int $min = 0, int $max = PHP_INT_MAX): ?int
    {
        $value = $this->query($name);
        return $value !== null && preg_match('/^-?\d{1,15}$/', $value) ? max($min, min($max, (int) $value)) : $default;
    }

    public function float(string $name, ?float $default = null, float $min = 0, float $max = 1e9): ?float
    {
        $value = $this->query($name);
        return $value !== null && is_numeric($value) ? max($min, min($max, (float) $value)) : $default;
    }

    /** True for 1, true, yes, on. */
    public function bool(string $name): bool
    {
        return filter_var($this->query($name), FILTER_VALIDATE_BOOL);
    }

    /** @param list<string> $allowed */
    public function enum(string $name, array $allowed, ?string $default = null): ?string
    {
        $value = $this->query($name);
        return in_array($value, $allowed, true) ? $value : $default;
    }

    /** Comma-separated values, unique, at most 50. @return list<string> */
    public function csv(string $name): array
    {
        $value = $this->query[$name] ?? null;
        $parts = is_string($value) && mb_check_encoding($value, 'UTF-8') ? array_map('trim', explode(',', $value)) : [];
        return array_slice(array_values(array_unique(array_filter($parts, 'strlen'))), 0, 50);
    }

    /** Valid YYYY-MM-DD or $default. */
    public function date(string $name, ?string $default = null): ?string
    {
        $value = $this->query($name) ?? '';
        return preg_match('/^(\d{4})-(\d\d)-(\d\d)$/', $value, $m) && checkdate((int) $m[2], (int) $m[3], (int) $m[1]) ? $value : $default;
    }

    public function page(): int
    {
        return $this->int('page', 1, 1, 100_000);
    }

    public function perPage(int $default = 24, int $max = 60): int
    {
        return $this->int('per_page', $default, 1, $max);
    }

    // ── Body ────────────────────────────────────────────────

    /** Decoded JSON object or form fields. @return array<string, mixed> */
    public function body(): array
    {
        if ($this->parsedBody === null) {
            $decoded = trim($this->raw) === '' ? [] : json_decode($this->raw, true, 32);
            if (!is_array($decoded)) {
                throw ApiException::validation(message: 'The request could not be read. Please refresh the page and try again.');
            }
            $this->parsedBody = $decoded;
        }
        return $this->parsedBody;
    }

    /** Validated body, see Validator for the rule syntax. $partial = only fields that were sent (PATCH). */
    public function validate(array $rules, bool $partial = false): array
    {
        return Validator::check($this->body(), $rules, $partial);
    }

    /** Adds the fields that were not sent from the stored $record: a PUT names only what it changes and leaves the work of colleagues alone. */
    public function fill(array $record): self
    {
        $this->parsedBody = $this->body() + $record;
        return $this;
    }

    /** The exact bytes received, for signature checks. */
    public function rawBody(): string
    {
        return $this->raw;
    }

    /** One uploaded file in $_FILES format, or null when nothing was sent. Check it with Uploads. */
    public function file(string $name): ?array
    {
        $file = $this->files[$name] ?? null;
        if ($file === null && $this->bodyWasDropped()) {
            throw ApiException::validation([$name => 'The file is too large.']);
        }
        return $file !== null && !is_array($file['error']) && $file['error'] !== UPLOAD_ERR_NO_FILE ? $file : null;
    }

    // ── Client ──────────────────────────────────────────────

    public function header(string $name): ?string
    {
        $value = $this->headers[strtolower($name)] ?? '';
        return $value === '' ? null : $value;
    }

    public function cookie(string $name): ?string
    {
        $value = $this->cookies[$name] ?? null;
        return is_string($value) && $value !== '' ? $value : null;
    }

    public function userAgent(): string
    {
        return mb_strcut(mb_scrub($this->header('user-agent') ?? ''), 0, 255);
    }

    /** Client address. X-Forwarded-For counts only when the connection comes from TRUSTED_PROXIES or from our frontend. */
    public function ip(): string
    {
        $trusted = Config::list('app.trusted_proxies');
        $ip = $this->remoteAddress;
        $isTrusted = $this->isFromFrontend() || self::inRanges($ip, $trusted);
        $chain = array_reverse(array_map('trim', explode(',', $this->header('x-forwarded-for') ?? '')));
        foreach ($chain as $hop) {
            if (!$isTrusted || !filter_var($hop, FILTER_VALIDATE_IP)) {
                break;
            }
            $ip = $hop;
            $isTrusted = self::inRanges($ip, $trusted);
        }
        return $ip;
    }

    /** Did our own frontend send this, or pass it on? Only it knows PROXY_SECRET. Without that setting: false. */
    public function isFromFrontend(): bool
    {
        $secret = Config::str('app.proxy_secret');
        return $secret !== '' && hash_equals($secret, $this->header('x-gimt-proxy') ?? '');
    }

    /** Is ip() a server of ours, because the request does not say for which visitor it is? */
    public function isFromServer(): bool
    {
        $ip = $this->ip();
        return self::inRanges($ip, Config::list('app.trusted_proxies')) || ($ip === $this->remoteAddress && $this->isFromFrontend());
    }

    /** PHP silently empties $_POST and $_FILES when a body exceeds post_max_size. */
    private function bodyWasDropped(): bool
    {
        return $this->files === [] && $this->parsedBody === [] && (int) $this->header('content-length') > 0
            && str_starts_with($this->header('content-type') ?? '', 'multipart/');
    }

    /** Is the address in one of these addresses or CIDR blocks? @param list<string> $ranges */
    public static function inRanges(string $ip, array $ranges): bool
    {
        $address = @inet_pton($ip);
        foreach ($address === false ? [] : $ranges as $range) {
            [$network, $bits] = explode('/', $range) + [1 => null];
            $network = @inet_pton($network);
            if ($network === false || strlen($network) !== strlen($address)) {
                continue;
            }
            $bits = $bits === null ? strlen($address) * 8 : (int) $bits;
            $mask = str_pad(str_repeat("\xff", intdiv($bits, 8)) . ($bits % 8 ? chr(0xff << (8 - $bits % 8) & 0xff) : ''), strlen($address), "\0");
            if (($address & $mask) === ($network & $mask)) {
                return true;
            }
        }
        return false;
    }
}
