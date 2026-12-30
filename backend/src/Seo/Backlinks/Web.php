<?php
declare(strict_types=1);

namespace Gimt\Seo\Backlinks;

use Closure;
use Gimt\Core\Config;
use Gimt\Core\Request;

/**
 * Reads pages of other websites, whose addresses come from files, visitors and strangers. So that nobody can reach the
 * network of the server through it: only http and https on their usual ports, and only names whose addresses are all
 * public. The connection goes to the very address that was checked, without asking for the name again, and every redirect
 * is checked the same way. Cookies and sign-ins are never sent.
 */
final class Web
{
    public const ROBOT = 'GimtLinkCheck';
    public const MAX_BYTES = 2_000_000;
    private const MAX_HEAD = 65_536;
    private const MAX_REDIRECTS = 3;
    private const HTML = ['text/html', 'application/xhtml+xml', 'text/plain'];

    /** Networks that are not the internet: private, local, shared, reserved, for examples, multicast. */
    private const CLOSED_IPV4 = [
        '0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '169.254.0.0/16', '172.16.0.0/12', '192.0.0.0/24', '192.0.2.0/24',
        '192.88.99.0/24', '192.168.0.0/16', '198.18.0.0/15', '198.51.100.0/24', '203.0.113.0/24', '224.0.0.0/4', '240.0.0.0/4',
    ];
    /** The public part of IPv6, and what is closed inside it: Teredo and other special uses, examples, 6to4. IPv4 addresses written as IPv6 lie outside. */
    private const OPEN_IPV6 = ['2000::/3'];
    private const CLOSED_IPV6 = ['2001::/23', '2001:db8::/32', '2002::/16', '3fff::/20'];

    /** @var Closure(string): list<string> addresses of a name */
    private readonly Closure $resolve;
    /** @var Closure(string, int, string, bool, float): (resource|false) opens a connection to an address */
    private readonly Closure $dial;

    /** The two parts that touch the network can be replaced in tests; nothing outside the code can do that. @param float $seconds for a page with all its redirects */
    public function __construct(?Closure $resolve = null, ?Closure $dial = null, private readonly float $seconds = 10.0)
    {
        $this->resolve = $resolve ?? self::resolve(...);
        $this->dial = $dial ?? self::dial(...);
    }

    public static function userAgent(): string
    {
        return self::ROBOT . '/1.0 (+' . Config::url('/') . '; looks whether a link to this shop still exists)';
    }

    public static function isPublic(string $ip): bool
    {
        return filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4) !== false
            ? !Request::inRanges($ip, self::CLOSED_IPV4)
            : filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6) !== false && Request::inRanges($ip, self::OPEN_IPV6) && !Request::inRanges($ip, self::CLOSED_IPV6);
    }

    /**
     * An address in one way of writing, taken apart.
     *
     * @return array{url: string, origin: string, scheme: string, host: string, port: int, path: string}
     * @throws WebException when it is no ordinary web address
     */
    public static function parse(string $url): array
    {
        // Browsers read a backslash as a slash and leave out line breaks; whoever writes such an address means harm.
        $parts = preg_match('/[\x00-\x20\x7F\\\\]/', $url) === 1 ? false : parse_url($url);
        $scheme = strtolower($parts['scheme'] ?? '');
        if ($parts === false || !in_array($scheme, ['http', 'https'], true) || isset($parts['user']) || isset($parts['pass'])) {
            throw new WebException('This is not the address of a web page. It has to start with https:// or http://.');
        }
        $host = rtrim(strtolower($parts['host'] ?? ''), '.');
        if (preg_match('/[^\x21-\x7E]/', $host) === 1 && function_exists('idn_to_ascii')) {
            $host = (string) idn_to_ascii($host);
        }
        // A name with a dot whose last part has letters: no "localhost", and no number in any way of writing.
        if (strlen($host) > 190 || preg_match('/^(?:[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])$/', $host) !== 1) {
            throw new WebException('This is not the name of a website.');
        }
        $port = $parts['port'] ?? ($scheme === 'https' ? 443 : 80);
        if (!in_array($port, [80, 443], true)) {
            throw new WebException('Only the usual ports of websites are opened.');
        }
        $origin = "$scheme://$host" . ($port === ($scheme === 'https' ? 443 : 80) ? '' : ":$port");
        $path = ($parts['path'] ?? '') === '' ? '/' : $parts['path'];
        $path = preg_replace_callback('/[^\x21-\x7E]|["<>^`{|}]/', static fn (array $m): string => rawurlencode($m[0]), $path . (isset($parts['query']) ? "?{$parts['query']}" : ''));
        return ['url' => $origin . $path, 'origin' => $origin, 'scheme' => $scheme, 'host' => $host, 'port' => $port, 'path' => $path];
    }

    /**
     * @return array{status: int, url: string, headers: array<string, string>, body: string, is_cut: bool} the last answer
     *         after redirects; body = '' for anything that is no text; is_cut = the page is longer than was read
     * @throws WebException
     */
    public function get(string $url, int $maxBytes = self::MAX_BYTES): array
    {
        $deadline = microtime(true) + $this->seconds;
        for ($redirects = 0; ; $redirects++) {
            $target = self::parse($url);
            $answer = $this->request($target, $deadline, $maxBytes);
            $location = $answer['headers']['location'] ?? '';
            if (!in_array($answer['status'], [301, 302, 303, 307, 308], true) || $location === '') {
                return ['url' => $target['url']] + $answer;
            }
            if ($redirects === self::MAX_REDIRECTS) {
                throw new WebException('The page leads from one address to the next and does not arrive.');
            }
            $url = self::follow($location, $target);
        }
    }

    /** @return array{status: int, headers: array<string, string>, body: string, is_cut: bool} */
    private function request(array $target, float $deadline, int $maxBytes): array
    {
        $stream = $this->connect($target, $deadline);
        try {
            $host = substr($target['origin'], strlen($target['scheme']) + 3);
            @fwrite($stream, "GET {$target['path']} HTTP/1.1\r\nHost: $host\r\nUser-Agent: " . self::userAgent() . "\r\nAccept: text/html,application/xhtml+xml\r\nAccept-Encoding: identity\r\nConnection: close\r\n\r\n");
            $data = '';
            while (($end = strpos($data, "\r\n\r\n")) === false && strlen($data) < self::MAX_HEAD && ($more = self::read($stream, $deadline)) !== null) {
                $data .= $more;
            }
            if ($end === false || preg_match('/^HTTP\/1\.\d (\d{3})/', $data, $m) !== 1) {
                throw new WebException('The website gave no proper answer.');
            }
            $headers = self::headers(substr($data, 0, $end));
            $answer = ['status' => (int) $m[1], 'headers' => $headers, 'body' => '', 'is_cut' => false];
            $type = strtolower(trim(explode(';', $headers['content-type'] ?? '')[0])) ?: 'text/html';
            if ($answer['status'] !== 200 || !in_array($type, self::HTML, true)) {
                return $answer;
            }
            $body = substr($data, $end + 4);
            // The length is trusted only to stop earlier: some servers keep the connection open.
            $length = isset($headers['transfer-encoding']) || !ctype_digit($headers['content-length'] ?? '') ? PHP_INT_MAX : (int) $headers['content-length'];
            while (strlen($body) < min($length, $maxBytes + 1) && ($more = self::read($stream, $deadline)) !== null) {
                $body .= $more;
            }
        } finally {
            fclose($stream);
        }
        [$text, $isWhole] = self::decode(substr($body, 0, $maxBytes), $headers, $maxBytes);
        return ['body' => $text, 'is_cut' => strlen($body) > $maxBytes || !$isWhole] + $answer;
    }

    /** @return resource */
    private function connect(array $target, float $deadline)
    {
        $addresses = array_values(array_unique(($this->resolve)($target['host'])));
        if ($addresses === []) {
            throw new WebException('No website was found under this name.');
        }
        foreach ($addresses as $address) {
            if (!self::isPublic($address)) {
                throw new WebException('This name does not lead to a public website, so it is not opened.');
            }
        }
        foreach (array_slice($addresses, 0, 3) as $address) {
            $left = $deadline - microtime(true);
            $stream = $left <= 0 ? false : ($this->dial)($address, $target['port'], $target['host'], $target['scheme'] === 'https', $left);
            if ($stream !== false) {
                return $stream;
            }
        }
        throw new WebException($target['scheme'] === 'https' ? 'The website does not answer, or its certificate is not valid.' : 'The website does not answer.');
    }

    /** The next piece; null at the end. @param resource $stream */
    private static function read($stream, float $deadline): ?string
    {
        while (($left = $deadline - microtime(true)) > 0) {
            stream_set_timeout($stream, (int) $left, (int) (fmod($left, 1) * 1_000_000));
            $piece = @fread($stream, 16_384);
            if ($piece !== false && $piece !== '') {
                return $piece;
            }
            if (stream_get_meta_data($stream)['timed_out']) {
                break;
            }
            if ($piece === false || feof($stream)) {
                return null;
            }
            usleep(10_000); // an encrypted connection also exchanges messages without content
        }
        throw new WebException('The website took too long to answer.');
    }

    /** @return array<string, string> names in lower case */
    private static function headers(string $head): array
    {
        $headers = [];
        foreach (array_slice(explode("\r\n", $head), 1) as $line) {
            [$name, $value] = explode(':', $line, 2) + [1 => ''];
            $name = strtolower(trim($name));
            $headers[$name] = isset($headers[$name]) && $name !== 'location' ? "$headers[$name], " . trim($value) : trim($value);
        }
        return $headers;
    }

    /** Joins chunks and unpacks what was sent compressed although nobody asked for it. @return array{string, bool} text, is it whole? */
    private static function decode(string $body, array $headers, int $maxBytes): array
    {
        $isWhole = true;
        if (str_contains(strtolower($headers['transfer-encoding'] ?? ''), 'chunked')) {
            [$packed, $body, $isWhole] = [$body, '', false];
            for ($at = 0; preg_match('/\G([0-9a-f]{1,8})[^\r\n]*\r\n/i', $packed, $m, 0, $at) === 1; $at += strlen($m[0]) + $size + 2) {
                $size = (int) hexdec($m[1]);
                if ($size === 0) {
                    $isWhole = true;
                    break;
                }
                $body .= substr($packed, $at + strlen($m[0]), $size);
            }
        }
        $encoding = strtolower($headers['content-encoding'] ?? 'identity');
        if (in_array($encoding, ['', 'identity'], true)) {
            return [$body, $isWhole];
        }
        $unpacker = in_array($encoding, ['gzip', 'x-gzip'], true) ? inflate_init(ZLIB_ENCODING_GZIP) : throw new WebException('The page is packed in a way that cannot be read.');
        $text = '';
        foreach (str_split($body, 4096) as $piece) { // small pieces, because a few bytes may unpack to gigabytes
            $more = @inflate_add($unpacker, $piece);
            if ($more === false || strlen($text) > $maxBytes) {
                return [substr($text, 0, $maxBytes), false];
            }
            $text .= $more;
        }
        return [substr($text, 0, $maxBytes), $isWhole && strlen($text) <= $maxBytes];
    }

    /** Where a redirect leads, seen from the page that gave it. */
    private static function follow(string $location, array $from): string
    {
        return match (true) {
            preg_match('#^[a-z][a-z0-9+.-]*:#i', $location) === 1 => $location,
            str_starts_with($location, '//') => "{$from['scheme']}:$location",
            str_starts_with($location, '/') => $from['origin'] . $location,
            str_starts_with($location, '?') => $from['origin'] . strtok($from['path'], '?') . $location,
            default => $from['origin'] . substr($page = strtok($from['path'], '?'), 0, strrpos($page, '/') + 1) . $location,
        };
    }

    /** @return list<string> */
    private static function resolve(string $host): array
    {
        $records = @dns_get_record("$host.", DNS_A | DNS_AAAA) ?: [];
        usort($records, static fn (array $a, array $b): int => $a['type'] <=> $b['type']); // IPv4 first: not every server has IPv6
        return array_values(array_filter(array_map(static fn (array $record): string => $record['ip'] ?? $record['ipv6'] ?? '', $records), 'strlen'));
    }

    /** @return resource|false */
    private static function dial(string $ip, int $port, string $host, bool $isSecure, float $seconds)
    {
        $address = str_contains($ip, ':') ? "[$ip]" : $ip;
        $context = stream_context_create(['ssl' => ['peer_name' => $host, 'verify_peer' => true, 'verify_peer_name' => true, 'allow_self_signed' => false]]);
        return @stream_socket_client(($isSecure ? 'tls' : 'tcp') . "://$address:$port", $code, $message, $seconds, STREAM_CLIENT_CONNECT, $context);
    }
}
