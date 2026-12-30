<?php
declare(strict_types=1);

/**
 * A mail server for tests: php integrations_smtp_stub.php <port> <folder>
 * Reads its behaviour from <folder>/behaviour.json before every connection and writes what it hears to <folder>/heard.log.
 * behaviour: {starttls, auth: "PLAIN"|"LOGIN", password, refuse_sender, refuse_recipient: true or the answer, repeats_password, mails: most in one connection}
 */
[, $port, $folder] = $argv;
$server = stream_socket_server("tcp://127.0.0.1:$port", $code, $error, STREAM_SERVER_BIND | STREAM_SERVER_LISTEN, stream_context_create(['ssl' => ['local_cert' => "$folder/server.pem"]]));

while ($socket = @stream_socket_accept($server, -1)) {
    $b = json_decode((string) file_get_contents("$folder/behaviour.json"), true) + ['starttls' => false, 'auth' => 'PLAIN', 'password' => 'right', 'refuse_sender' => false, 'refuse_recipient' => false, 'repeats_password' => false, 'mails' => 1000];
    stream_set_timeout($socket, 5);
    $isSecure = false;
    $say = static fn (string $line): mixed => @fwrite($socket, "$line\r\n");
    $hear = static function () use ($socket, $folder, &$isSecure): ?string {
        $line = @fgets($socket);
        if ($line === false) {
            return null;
        }
        file_put_contents("$folder/heard.log", ($isSecure ? 'tls ' : 'plain ') . rtrim($line) . "\n", FILE_APPEND);
        return rtrim($line, "\r\n");
    };
    $judge = static fn (string $password): string => $password === $b['password'] ? '235 2.7.0 Accepted' : '535 5.7.8 Bad credentials' . ($b['repeats_password'] ? " ($password)" : '');
    $say('220 stub ready');
    while (($line = $hear()) !== null) {
        $command = strtoupper(strtok($line, ' ') ?: '');
        if ($command === 'EHLO') {
            $say('250-stub');
            if ($b['starttls'] && !$isSecure) {
                $say('250-STARTTLS');
            }
            $say("250 AUTH {$b['auth']}");
        } elseif ($command === 'STARTTLS') {
            $say('220 go');
            if (@stream_socket_enable_crypto($socket, true, STREAM_CRYPTO_METHOD_TLS_SERVER) !== true) {
                break;
            }
            $isSecure = true;
        } elseif (str_starts_with($line, 'AUTH PLAIN ')) {
            $say($judge(explode("\0", base64_decode(substr($line, 11)))[2] ?? ''));
        } elseif ($line === 'AUTH LOGIN') {
            $say('334 VXNlcm5hbWU6');
            $hear();
            $say('334 UGFzc3dvcmQ6');
            $say($judge(base64_decode((string) $hear())));
        } elseif ($command === 'MAIL' && $b['mails']-- <= 0) {
            $say('421 4.7.0 Too many messages in this connection');
            break;
        } elseif ($command === 'MAIL') {
            $say($b['refuse_sender'] ? '553 5.7.1 Sender address rejected' : '250 ok');
        } elseif ($command === 'RCPT') {
            $say(match ($b['refuse_recipient']) { false => '250 ok', true => '550 5.1.1 No such user', default => $b['refuse_recipient'] });
        } elseif ($command === 'DATA') {
            $say('354 go on');
            while (($text = $hear()) !== null && $text !== '.') {
            }
            $say('250 queued');
        } elseif ($command === 'QUIT') {
            $say('221 bye');
            break;
        }
    }
    @fclose($socket);
}
