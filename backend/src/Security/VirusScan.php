<?php
declare(strict_types=1);

namespace Gimt\Security;

use Gimt\Core\ApiException;
use Gimt\Core\Config;
use Gimt\Core\Logger;
use RuntimeException;

/** Lets ClamAV look into every uploaded file, when CLAMAV in backend/.env names its service (clamd). */
final class VirusScan
{
    private const CONNECT_SECONDS = 3;
    private const ANSWER_SECONDS = 90;
    private const PIECE = 65_536;
    private const TOO_LARGE = 'INSTREAM size limit exceeded. ERROR';

    public static function isOn(): bool
    {
        return Config::str('clamav.address') !== '';
    }

    /**
     * Refuses an infected file. Also refuses every file while the scanner does not answer: it was switched on because
     * nothing should come in without it.
     */
    public static function check(string $path): void
    {
        if (!self::isOn()) {
            return;
        }
        try {
            $answer = self::ask("zINSTREAM\0", $path);
        } catch (RuntimeException $e) {
            Logger::error('Virus scanner', ['error' => $e->getMessage()]);
            Incidents::report('scanner_failed', '', 'medium', 'The virus scanner does not answer', 'Until it does, no files can be uploaded. Look after ClamAV on the server, or take CLAMAV out of backend/.env.');
            throw ApiException::validation(['file' => 'The virus scanner does not answer at the moment, so no files can be taken. Please try again later.']);
        }
        if (str_ends_with($answer, ' FOUND')) {
            $name = preg_replace('/^stream: | FOUND$/', '', $answer);
            Incidents::report('virus', $name, 'high', 'A file with a virus was refused', "The scanner found \"$name\" in a file that was uploaded. The file was not kept.");
            throw ApiException::validation(['file' => 'This file contains a virus and was not kept.']);
        }
        if ($answer !== 'stream: OK') {
            Logger::error('Virus scanner', ['answer' => $answer]);
            throw ApiException::validation(['file' => $answer === self::TOO_LARGE
                ? 'This file is larger than the virus scanner allows (StreamMaxLength in clamd.conf).'
                : 'The virus scanner could not read this file, so it was not taken.']);
        }
    }

    /** Null when the scanner answers, else what is wrong. */
    public static function problem(): ?string
    {
        try {
            $answer = self::ask("zPING\0");
            return $answer === 'PONG' ? null : 'Something else than ClamAV answers at this address.';
        } catch (RuntimeException $e) {
            return $e->getMessage();
        }
    }

    /** One command of the clamd protocol; the file follows in pieces with their length in front, a piece of length 0 ends it. */
    private static function ask(string $command, ?string $path = null): string
    {
        $socket = @stream_socket_client(Config::str('clamav.address'), $code, $message, self::CONNECT_SECONDS);
        if ($socket === false) {
            throw new RuntimeException('No connection to the scanner: ' . ($message ?: 'the address in CLAMAV is not right') . '.');
        }
        try {
            stream_set_timeout($socket, self::ANSWER_SECONDS);
            $isSent = @fwrite($socket, $command) === strlen($command);
            if ($path !== null) {
                $file = fopen($path, 'rb');
                while ($isSent && ($piece = (string) fread($file, self::PIECE)) !== '') {
                    $piece = pack('N', strlen($piece)) . $piece;
                    // Over its size limit clamd hangs up; the reason can still be read.
                    $isSent = @fwrite($socket, $piece) === strlen($piece);
                }
                fclose($file);
                $isSent && @fwrite($socket, pack('N', 0));
            }
            $answer = trim((string) @stream_get_contents($socket, 4096), "\0\n ");
            if ($answer === '' && !$isSent) {
                return self::TOO_LARGE; // hanging up in the middle of a file often loses the answer
            }
            if ($answer === '') {
                throw new RuntimeException('The scanner did not answer.');
            }
            return $answer;
        } finally {
            fclose($socket);
        }
    }
}
