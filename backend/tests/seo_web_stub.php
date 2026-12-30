<?php
declare(strict_types=1);

/**
 * Other websites, on one port of this computer: php seo_web_stub.php <port> <file with pages> [certificate]
 * The file holds {"host/path": {status, headers, body, how}}; requests are written next to it. "how" plays servers that
 * behave badly.
 */
[, $port, $file] = $argv;
$context = stream_context_create(isset($argv[3]) ? ['ssl' => ['local_cert' => $argv[3], 'allow_self_signed' => true, 'verify_peer' => false]] : []);
$server = stream_socket_server((isset($argv[3]) ? 'tls' : 'tcp') . "://127.0.0.1:$port", $code, $error, STREAM_SERVER_BIND | STREAM_SERVER_LISTEN, $context);
while (true) {
    $client = @stream_socket_accept($server, 3600);
    if ($client === false) {
        continue;
    }
    stream_set_timeout($client, 2);
    $head = '';
    while (!str_contains($head, "\r\n\r\n") && ($piece = @fread($client, 8192)) !== false && $piece !== '') {
        $head .= $piece;
    }
    if (preg_match('/^(\w+) (\S+) HTTP\/1\.[01]\r\n(?:.*\r\n)*?Host: ([^\r\n]+)/i', $head, $m) !== 1) {
        fclose($client);
        continue;
    }
    file_put_contents("$file.log", json_encode(['method' => $m[1], 'host' => $m[3], 'path' => $m[2], 'head' => $head]) . "\n", FILE_APPEND);
    $page = (json_decode((string) file_get_contents($file), true)[$m[3] . $m[2]] ?? []) + ['status' => 404, 'headers' => [], 'body' => '', 'how' => ''];
    $body = $page['body'];
    $headers = $page['headers'] + ['Content-Type' => 'text/html; charset=utf-8', 'Set-Cookie' => 'visitor=1'];
    $write = static function (string $text) use ($client): bool {
        for ($sent = 0; $sent < strlen($text); $sent += $bytes) {
            $bytes = @fwrite($client, substr($text, $sent, 65_536));
            if ($bytes === false || $bytes === 0) {
                return false;
            }
        }
        return true;
    };
    if ($page['how'] === 'chunked') {
        $headers['Transfer-Encoding'] = 'chunked';
        $body = implode('', array_map(static fn (string $part): string => dechex(strlen($part)) . ";x=1\r\n$part\r\n", str_split($body, 7))) . "0\r\n\r\n";
    } elseif ($page['how'] === 'gzip' || $page['how'] === 'bomb') {
        $headers['Content-Encoding'] = 'gzip';
        $body = gzencode($page['how'] === 'bomb' ? str_repeat("\0", 60_000_000) : $body);
    } elseif ($page['how'] === 'big') {
        $body = str_repeat('<p>text</p>', 300_000) . $body;
    }
    $lines = implode('', array_map(static fn (string $name, string $value): string => "$name: $value\r\n", array_keys($headers), $headers));
    if ($page['how'] === 'endless') {
        while ($write('X-Header: ' . str_repeat('a', 1000) . "\r\n")) {
        }
    } elseif ($page['how'] === 'slow') {
        $write("HTTP/1.1 200 OK\r\n$lines\r\n");
        for ($i = 0; $i < 40 && $write('<p>'); $i++) {
            usleep(100_000);
        }
    } elseif ($page['how'] === 'noise') {
        $write("SSH-2.0-OpenSSH_9.0\r\n\r\n");
    } else {
        $write("HTTP/1.1 {$page['status']} Status\r\n$lines" . ($page['how'] === 'open' ? 'Content-Length: ' . strlen($body) . "\r\n" : '') . "\r\n" . ($m[1] === 'HEAD' ? '' : $body));
        if ($page['how'] === 'open') { // keeps the connection although it was asked to close it
            sleep(3);
        }
    }
    fclose($client);
}
