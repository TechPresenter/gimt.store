<?php
declare(strict_types=1);

namespace Gimt\Analytics;

use RuntimeException;

/**
 * Reads files in the MaxMind DB format 2.0 (maxmind.github.io/MaxMind-DB): a binary tree over the bits of an address,
 * then the records it points to, then a description of the file. Only what is needed is read from the disk.
 */
final class Mmdb
{
    private const MARKER = "\xAB\xCD\xEFMaxMind.com";
    /** The marker stands in the last part of the file; no value in a record is longer than this either. */
    private const TAIL = 131_072;
    private const GAP = 16; // zeros between tree and records
    /** No honest record comes near these; a damaged file must not keep the server busy. */
    private const MAX_DEPTH = 12;
    private const MAX_VALUES = 5000;
    /** So many bytes of a text count as one more value: pointers can repeat a long one again and again. */
    private const BYTES = 100;

    /** database_type, build_epoch, node_count … as the specification names them */
    public readonly array $metadata;

    private readonly int $size;
    private readonly int $nodes;
    private readonly int $nodeBytes;
    private int $valuesLeft;

    /** @param resource $file */
    private function __construct(private readonly mixed $file)
    {
        $this->size = fstat($file)['size'];
        $start = max(0, $this->size - self::TAIL);
        $marker = strrpos($this->size === 0 ? '' : $this->bytes($start, $this->size - $start), self::MARKER);
        $metadata = $marker === false ? null : $this->record($start + $marker + strlen(self::MARKER));
        $isKnown = is_array($metadata)
            && ($metadata['binary_format_major_version'] ?? null) === 2
            && is_int($metadata['node_count'] ?? null) && $metadata['node_count'] > 0
            && in_array($metadata['record_size'] ?? null, [24, 28, 32], true)
            && in_array($metadata['ip_version'] ?? null, [4, 6], true)
            && is_string($metadata['database_type'] ?? null)
            && is_int($metadata['build_epoch'] ?? null);
        if (!$isKnown || $metadata['node_count'] * $metadata['record_size'] / 4 > $this->size) {
            throw new RuntimeException('This is not a complete MMDB file');
        }
        $this->metadata = $metadata;
        $this->nodes = $metadata['node_count'];
        $this->nodeBytes = intdiv($metadata['record_size'], 4);
    }

    /** @throws RuntimeException when the file is missing or damaged */
    public static function open(string $path): self
    {
        $file = @fopen($path, 'rb');
        return new self($file === false ? throw new RuntimeException('Cannot open the MMDB file') : $file);
    }

    /**
     * The record of the network this address is in; null when the file does not know it.
     *
     * @throws RuntimeException when the file is damaged
     */
    public function find(string $ip): ?array
    {
        $address = Network::bytes($ip);
        if ($address === null || (strlen($address) === 16 && $this->metadata['ip_version'] === 4)) {
            return null;
        }
        if (strlen($address) === 4 && $this->metadata['ip_version'] === 6) {
            $address = str_repeat("\0", 12) . $address;
        }
        $node = 0;
        for ($bit = 0, $bits = strlen($address) * 8; $bit < $bits && $node < $this->nodes; $bit++) {
            $node = $this->next($node, ord($address[$bit >> 3]) >> (7 - ($bit & 7)) & 1);
        }
        if ($node <= $this->nodes) {
            return null;
        }
        $record = $this->record($node - $this->nodes + $this->nodes * $this->nodeBytes, $this->nodes * $this->nodeBytes + self::GAP);
        return is_array($record) ? $record : null;
    }

    /** The left (0) or right (1) half of a node. */
    private function next(int $node, int $side): int
    {
        $at = $node * $this->nodeBytes;
        if ($this->nodeBytes === 7) { // 28 bits each: the byte in the middle holds the upper four bits of both
            $bytes = $this->bytes($at, 7);
            $middle = ord($bytes[3]);
            return ($side === 0 ? $middle >> 4 : $middle & 0x0F) << 24 | self::integer(substr($bytes, $side * 4, 3));
        }
        $half = intdiv($this->nodeBytes, 2);
        return self::integer($this->bytes($at + $side * $half, $half));
    }

    /** A value with everything in it; $base is what its pointers count from. */
    private function record(int $at, ?int $base = null): mixed
    {
        $this->valuesLeft = self::MAX_VALUES;
        return $this->value($at, $base ?? $at, 0)[0];
    }

    /** @return array{mixed, int} the value and where the next one begins */
    private function value(int $at, int $base, int $depth): array
    {
        if ($depth > self::MAX_DEPTH || --$this->valuesLeft < 0) {
            throw new RuntimeException('The MMDB file is damaged: a record without end');
        }
        $control = ord($this->bytes($at++, 1));
        $type = $control >> 5;
        if ($type === 1) {
            $length = ($control >> 3 & 3) + 1;
            $offset = self::integer($this->bytes($at, $length)) + match ($length) {
                1 => ($control & 7) << 8,
                2 => (($control & 7) << 16) + 2048,
                3 => (($control & 7) << 24) + 526_336,
                4 => 0,
            };
            return [$this->value($base + $offset, $base, $depth + 1)[0], $at + $length];
        }
        if ($type === 0) {
            $type = 7 + ord($this->bytes($at++, 1));
        }
        $size = $control & 31;
        if ($size > 28) {
            $length = $size - 28;
            $size = self::integer($this->bytes($at, $length)) + [29, 285, 65_821][$length - 1];
            $at += $length;
        }
        if (!in_array($type, [7, 11, 14], true)) {
            $this->valuesLeft -= intdiv($size, self::BYTES);
        }
        return match ($type) {
            7 => $this->map($at, $size, $base, $depth),
            11 => $this->list($at, $size, $base, $depth),
            14 => [$size === 1, $at], // the size is the value
            default => [self::scalar($type, $this->bytes($at, $size)), $at + $size],
        };
    }

    private function map(int $at, int $size, int $base, int $depth): array
    {
        $map = [];
        for ($i = 0; $i < $size; $i++) {
            [$key, $at] = $this->value($at, $base, $depth + 1);
            [$value, $at] = $this->value($at, $base, $depth + 1);
            if (!is_string($key)) {
                throw new RuntimeException('The MMDB file is damaged: a name is missing');
            }
            $map[$key] = $value;
        }
        return [$map, $at];
    }

    private function list(int $at, int $size, int $base, int $depth): array
    {
        $list = [];
        for ($i = 0; $i < $size; $i++) {
            [$list[], $at] = $this->value($at, $base, $depth + 1);
        }
        return [$list, $at];
    }

    /** Numbers too long for PHP come as "0x…". */
    private static function scalar(int $type, string $bytes): mixed
    {
        $size = strlen($bytes);
        $damaged = static fn (): never => throw new RuntimeException('The MMDB file is damaged: a value that cannot be');
        return match ($type) {
            2, 4 => $bytes,
            3 => $size === 8 ? unpack('E', $bytes)[1] : $damaged(),
            15 => $size === 4 ? unpack('G', $bytes)[1] : $damaged(),
            8 => $size > 4 ? $damaged() : ($size === 4 && ord($bytes[0]) > 127 ? self::integer($bytes) - (1 << 32) : self::integer($bytes)),
            5, 6, 9, 10 => $size > 16 ? $damaged() : ($size < 8 || ($size === 8 && ord($bytes[0]) < 128) ? self::integer($bytes) : '0x' . bin2hex($bytes)),
            default => $damaged(),
        };
    }

    private static function integer(string $bytes): int
    {
        $number = 0;
        for ($i = 0, $size = strlen($bytes); $i < $size; $i++) {
            $number = $number << 8 | ord($bytes[$i]);
        }
        return $number;
    }

    private function bytes(int $at, int $length): string
    {
        if ($length === 0) {
            return '';
        }
        $bytes = $at < 0 || $length > self::TAIL || $at + $length > $this->size || fseek($this->file, $at) !== 0 ? false : fread($this->file, $length);
        // fread() may stop at the end of its buffer.
        while ($bytes !== false && strlen($bytes) < $length && ($more = fread($this->file, $length - strlen($bytes))) !== false && $more !== '') {
            $bytes .= $more;
        }
        return $bytes !== false && strlen($bytes) === $length ? $bytes : throw new RuntimeException('The MMDB file is damaged: it ends too early');
    }
}
