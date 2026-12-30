<?php
declare(strict_types=1);

/**
 * A ClamAV service for tests: php security_scanner_stub.php <port> <file>
 * Finds the word EICAR, writes the size of every file it gets to <file>, and hangs up over 200000 bytes like clamd over its limit.
 */
[, $port, $log] = $argv;
$server = stream_socket_server("tcp://127.0.0.1:$port");
while ($socket = @stream_socket_accept($server, -1)) {
    stream_set_timeout($socket, 5);
    $command = (string) stream_get_line($socket, 100, "\0");
    if ($command === 'zPING') {
        fwrite($socket, "PONG\0");
    } elseif ($command === 'zINSTREAM') {
        $file = '';
        $answer = 'stream: OK';
        while (strlen($head = (string) stream_get_contents($socket, 4)) === 4 && ($length = unpack('N', $head)[1]) > 0) {
            $file .= stream_get_contents($socket, $length);
            if (strlen($file) > 200_000) {
                $answer = 'INSTREAM size limit exceeded. ERROR';
                break;
            }
        }
        file_put_contents($log, strlen($file) . "\n", FILE_APPEND);
        fwrite($socket, (str_contains($file, 'EICAR') ? 'stream: Win.Test.EICAR_HDB-1 FOUND' : $answer) . "\0");
    }
    fclose($socket);
}
