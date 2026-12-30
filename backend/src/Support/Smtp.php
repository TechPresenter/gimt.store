<?php
declare(strict_types=1);

namespace Gimt\Support;

use Gimt\Core\Config;
use RuntimeException;

/** Talks to the mail server of Integrations::mailer(). Encryption: tls (STARTTLS), ssl (implicit TLS) or none. */
final class Smtp
{
    private const TIMEOUT = 15;

    /** Stays open after a delivery, so that a long queue does not log in for every message. */
    private static ?self $open = null;

    /** @var resource */
    private $socket;
    /** What the server can do: its answer to EHLO. */
    private string $features = '';

    /** Connects and logs in. The messages are read by the shop owner. */
    private function __construct(private readonly array $server)
    {
        ['host' => $host, 'port' => $port, 'encryption' => $encryption, 'user' => $user, 'pass' => $pass] = $server;
        $socket = @stream_socket_client(($encryption === 'ssl' ? 'ssl' : 'tcp') . "://$host:$port", $code, $error, self::TIMEOUT);
        if ($socket === false) {
            throw new RuntimeException("$host does not answer on port $port" . ($encryption === 'ssl' ? ' with SSL' : '') . '. Check the server name, the port and the encryption.');
        }
        $this->socket = $socket;
        stream_set_timeout($socket, self::TIMEOUT);
        $this->expect(220);
        $this->hello();
        if ($encryption === 'tls') {
            $this->startTls($host, $port);
        }
        if ($user !== '') {
            if ($pass === '') {
                throw new RuntimeException('The password of the mail server is missing. Please enter it again.');
            }
            $this->logIn($user, $pass);
        }
    }

    /**
     * Sends one message. Call disconnect() after the last one.
     *
     * @throws MailServerException when the server cannot be used at all or refuses the shop as the sender,
     *         MailRecipientException when the address does not exist, RuntimeException when it refuses this message
     */
    public static function send(string $recipient, string $message): void
    {
        $server = Integrations::mailer();
        [$connection, self::$open] = [self::$open, null];
        try {
            $connection?->nameSender();
        } catch (MailServerException) {
            $connection = null; // servers end a connection after some messages or minutes
        }
        if ($connection === null) {
            $connection = self::connect($server);
            $connection->nameSender();
        }
        try {
            $connection->command('RCPT TO:<' . preg_replace('/[\s<>]+/', '', $recipient) . '>', 250, 251);
        } catch (RuntimeException $e) {
            // 5.4 and 5.7 are about quotas and rights of the shop, not about the address.
            throw in_array($e->getCode(), [550, 551, 552, 553], true) && !preg_match('/answered: \d+[ -]5\.[^12]\./', $e->getMessage()) ? new MailRecipientException($e->getMessage(), previous: $e) : $e;
        }
        $connection->command('DATA', 354);
        $connection->command(preg_replace('/^\./m', '..', rtrim($message)) . "\r\n.", 250);
        self::$open = $connection;
    }

    public static function disconnect(): void
    {
        self::$open?->close();
        self::$open = null;
    }

    /**
     * Connects, logs in and names the sender, without sending anything.
     *
     * @param array $server like Integrations::mailer()
     * @throws MailServerException
     */
    public static function check(array $server): void
    {
        $connection = self::connect($server);
        $connection->nameSender();
        $connection->close();
    }

    private static function connect(array $server): self
    {
        try {
            return new self($server);
        } catch (RuntimeException $e) {
            throw new MailServerException($e->getMessage(), previous: $e);
        }
    }

    /** A refusal here would meet every message. @throws MailServerException */
    private function nameSender(): void
    {
        try {
            $this->command("MAIL FROM:<{$this->server['from']}>", 250);
        } catch (RuntimeException $e) {
            throw new MailServerException("The login works, but the server does not accept {$this->server['from']} as the sender. {$e->getMessage()}", previous: $e);
        }
    }

    private function close(): void
    {
        @fwrite($this->socket, "QUIT\r\n");
        fclose($this->socket);
    }

    private function hello(): void
    {
        $this->features = $this->command('EHLO ' . (parse_url(Config::str('app.url'), PHP_URL_HOST) ?: 'localhost'), 250);
    }

    private function startTls(string $host, int $port): void
    {
        if (!preg_match('/^250[ -]STARTTLS\b/mi', $this->features)) {
            throw new RuntimeException("$host offers no STARTTLS on port $port. Nothing was sent. Choose SSL with port 465, or ask your provider.");
        }
        $this->command('STARTTLS', 220);
        stream_context_set_option($this->socket, 'ssl', 'peer_name', $host);
        if (@stream_socket_enable_crypto($this->socket, true, STREAM_CRYPTO_METHOD_TLS_CLIENT) !== true) {
            throw new RuntimeException("The secure connection to $host failed. Check that the server name is exactly the one your provider names.");
        }
        $this->hello();
    }

    private function logIn(string $user, #[\SensitiveParameter] string $pass): void
    {
        $offered = preg_match('/^250[ -]AUTH[ =](.*)$/mi', $this->features, $m) ? strtoupper($m[1]) : '';
        try {
            if (str_contains($offered, 'PLAIN')) {
                $this->command('AUTH PLAIN ' . base64_encode("\0$user\0$pass"), 235);
                return;
            }
            $this->command('AUTH LOGIN', 334);
            $this->command(base64_encode($user), 334);
            $this->command(base64_encode($pass), 235);
        } catch (RuntimeException $e) {
            throw new RuntimeException("The user name or password was refused. {$e->getMessage()}");
        }
    }

    /** Sends a line and returns the reply. */
    private function command(string $line, int ...$expected): string
    {
        for ($data = "$line\r\n"; $data !== ''; $data = substr($data, $written)) {
            $written = @fwrite($this->socket, $data);
            if (!$written) {
                throw new RuntimeException('The connection to the mail server was lost.');
            }
        }
        return $this->expect(...$expected);
    }

    /** Reads a (multi-line) reply. The error shows the server's words, never what we sent. */
    private function expect(int ...$expected): string
    {
        $reply = '';
        do {
            $line = fgets($this->socket, 1024);
            if ($line === false) {
                throw new RuntimeException('The mail server did not reply.');
            }
            $reply .= $line;
        } while (($line[3] ?? ' ') === '-');
        if (!in_array((int) $line, $expected, true)) {
            throw new RuntimeException('The mail server answered: ' . $this->withoutSecrets(trim($line)), (int) $line);
        }
        return $reply;
    }

    /** Some servers repeat the command they did not like. */
    private function withoutSecrets(string $text): string
    {
        ['user' => $user, 'pass' => $pass] = $this->server;
        return $pass === '' ? $text : str_replace([$pass, base64_encode($pass), base64_encode("\0$user\0$pass")], '[removed]', $text);
    }
}
