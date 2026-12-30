<?php
declare(strict_types=1);

namespace Gimt\Security;

use Gimt\Core\Crypto;
use Generator;
use RuntimeException;

/**
 * The format of a backup file: JSON records, one per line, compressed and then encrypted in pieces, so that a database of
 * any size needs only a few MB of memory.
 *
 * "GIMTBAK1", 16 random bytes, then pieces of [length, 4 bytes][tag, 16 bytes][AES-256-GCM]. The key is made from APP_KEY
 * and the random bytes, so every file has its own and the counter of the pieces can be the nonce. The last piece is marked
 * in its nonce: a file that was changed, cut off, put together anew or made with another APP_KEY cannot be read.
 */
final class BackupFile
{
    private const MAGIC = 'GIMTBAK1';
    private const CIPHER = 'aes-256-gcm';
    private const PIECE = 1_048_576;
    private const UNREADABLE = 'This backup cannot be read. The file is damaged or was changed, or it was made with another APP_KEY.';

    /** @var resource */
    private $handle;
    private readonly string $head;
    private readonly string $key;
    private readonly \DeflateContext $deflate;
    private readonly \HashContext $hash;
    private string $lines = '';
    private string $waiting = '';
    private int $pieces = 0;
    private int $size = 0;

    private function __construct(string $path)
    {
        $this->handle = fopen($path, 'xb');
        chmod($path, 0600);
        $this->head = self::MAGIC . random_bytes(16);
        $this->key = Crypto::derive('backup', $this->head);
        $this->deflate = deflate_init(ZLIB_ENCODING_GZIP, ['level' => 6]);
        $this->hash = hash_init('sha256');
        $this->put($this->head);
    }

    // ── Writing ─────────────────────────────────────────────

    public static function create(string $path): self
    {
        return new self($path);
    }

    /** A record is a list (a row of a table) or an object (anything else). */
    public function write(array $record): void
    {
        $this->lines .= json_encode($record, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION | JSON_THROW_ON_ERROR) . "\n";
        if (strlen($this->lines) >= 65_536) {
            $this->waiting .= deflate_add($this->deflate, $this->lines, ZLIB_NO_FLUSH);
            $this->lines = '';
            // The very last piece is written by finish(), so one is always held back.
            while (strlen($this->waiting) > self::PIECE) {
                $this->seal(substr($this->waiting, 0, self::PIECE), false);
                $this->waiting = substr($this->waiting, self::PIECE);
            }
        }
    }

    /** @return array{size: int, sha256: string} */
    public function finish(): array
    {
        $this->waiting .= deflate_add($this->deflate, $this->lines, ZLIB_FINISH);
        foreach ($parts = str_split($this->waiting, self::PIECE) as $n => $part) {
            $this->seal($part, $n === array_key_last($parts));
        }
        if (!fflush($this->handle) || !fclose($this->handle)) {
            throw new RuntimeException('The backup could not be written completely.');
        }
        return ['size' => $this->size, 'sha256' => hash_final($this->hash)];
    }

    /** After a failure: closes the file, so that it can be deleted. */
    public function abandon(): void
    {
        if (is_resource($this->handle)) {
            fclose($this->handle);
        }
    }

    private function seal(string $plain, bool $isLast): void
    {
        $sealed = openssl_encrypt($plain, self::CIPHER, $this->key, OPENSSL_RAW_DATA, self::nonce($this->pieces++, $isLast), $tag, $this->head);
        $this->put(pack('N', strlen($sealed)) . $tag . $sealed);
    }

    private function put(string $bytes): void
    {
        if (fwrite($this->handle, $bytes) !== strlen($bytes)) {
            throw new RuntimeException('The backup could not be written. Is the disk full?');
        }
        hash_update($this->hash, $bytes);
        $this->size += strlen($bytes);
    }

    // ── Reading ─────────────────────────────────────────────

    /**
     * Every record of the file, checked piece by piece. Returns the SHA-256 of the file at the end.
     *
     * @return Generator<int, array, void, string>
     * @throws RuntimeException when anything is not as it was written
     */
    public static function read(string $path): Generator
    {
        $handle = is_file($path) ? fopen($path, 'rb') : throw new RuntimeException('The file of this backup is missing.');
        try {
            $hash = hash_init('sha256');
            $take = static function (int $length) use ($handle, $hash): string {
                $bytes = (string) stream_get_contents($handle, $length);
                if (strlen($bytes) !== $length) {
                    throw new RuntimeException(self::UNREADABLE);
                }
                hash_update($hash, $bytes);
                return $bytes;
            };
            if (filesize($path) < 44 || !str_starts_with($head = $take(24), self::MAGIC)) {
                throw new RuntimeException('This is not a backup of this shop.');
            }
            $key = Crypto::derive('backup', $head);
            $inflate = inflate_init(ZLIB_ENCODING_GZIP);
            $left = filesize($path) - 24;
            $text = '';
            for ($n = 0; $left > 0; $n++) {
                ['length' => $length] = unpack('Nlength', $take(4));
                $left -= 20 + $length;
                if ($length < 1 || $length > self::PIECE || $left < 0) {
                    throw new RuntimeException(self::UNREADABLE);
                }
                $tag = $take(16);
                $plain = openssl_decrypt($take($length), self::CIPHER, $key, OPENSSL_RAW_DATA, self::nonce($n, $left === 0), $tag, $head);
                if ($plain === false) {
                    throw new RuntimeException(self::UNREADABLE);
                }
                // In small portions: text that repeats can grow a thousandfold.
                foreach (str_split($plain, 8192) as $portion) {
                    $lines = explode("\n", $text . inflate_add($inflate, $portion));
                    $text = array_pop($lines);
                    foreach ($lines as $line) {
                        yield json_decode($line, true, 8, JSON_THROW_ON_ERROR);
                    }
                }
            }
            if ($text !== '' || inflate_get_status($inflate) !== ZLIB_STREAM_END) {
                throw new RuntimeException(self::UNREADABLE);
            }
            return hash_final($hash);
        } finally {
            fclose($handle);
        }
    }

    private static function nonce(int $number, bool $isLast): string
    {
        return pack('NJ', $isLast ? 1 : 0, $number);
    }
}
