<?php
declare(strict_types=1);

namespace Gimt\Seed;

/**
 * A small PDF 1.7 writer: A4 pages, Helvetica in two weights, filled boxes, bookmarks and document details.
 * Coordinates are points from the top left corner.
 */
final class Pdf
{
    public const WIDTH = 595;
    public const HEIGHT = 842;

    /** Glyph widths of the characters 32 to 126 in 1/1000 of the font size (Adobe font metrics). */
    private const REGULAR = [
        278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
        1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
        333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
    ];
    private const BOLD = [
        278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
        975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
        333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
    ];
    /** The other Windows-1252 characters in use: … ‘ ’ “ ” • – — · ° × */
    private const SPECIAL = [0x85 => 1000, 0x91 => 250, 0x92 => 250, 0x93 => 420, 0x94 => 420, 0x95 => 350, 0x96 => 556, 0x97 => 1000, 0xB7 => 278, 0xB0 => 400, 0xD7 => 584];

    /** @var list<string> drawing commands of each page */
    private array $pages = [];
    /** @var list<array{string, int}> bookmark title and page index */
    private array $bookmarks = [];

    public function __construct(private readonly string $title, private readonly string $author, private readonly string $subject)
    {
    }

    public function addPage(?string $bookmark = null): void
    {
        $this->pages[] = '';
        if ($bookmark !== null) {
            $this->bookmarks[] = [$bookmark, count($this->pages) - 1];
        }
    }

    public function pageCount(): int
    {
        return count($this->pages);
    }

    /** @param string $color "#5B14D6" */
    public function box(float $x, float $y, float $width, float $height, string $color): void
    {
        $this->draw(sprintf("%s rg %.2F %.2F %.2F %.2F re f\n", self::rgb($color), $x, self::HEIGHT - $y - $height, $width, $height));
    }

    /** One line; $y is the baseline. */
    public function text(float $x, float $y, string $text, float $size, string $color = '#1F2937', bool $bold = false, ?int $page = null): void
    {
        $this->draw(sprintf("BT /F%d %.2F Tf %s rg %.2F %.2F Td (%s) Tj ET\n", $bold ? 2 : 1, $size, self::rgb($color), $x, self::HEIGHT - $y, self::escape(self::encode($text))), $page);
    }

    /** @return list<string> $text broken into lines that fit $width */
    public static function wrap(string $text, float $width, float $size, bool $bold = false): array
    {
        $lines = [];
        $line = '';
        foreach (preg_split('/\s+/u', trim($text)) as $word) {
            $longer = $line === '' ? $word : "$line $word";
            if ($line !== '' && self::width($longer, $size, $bold) > $width) {
                $lines[] = $line;
                $longer = $word;
            }
            $line = $longer;
        }
        return [...$lines, $line];
    }

    public static function width(string $text, float $size, bool $bold = false): float
    {
        $units = 0;
        foreach (unpack('C*', self::encode($text)) as $code) {
            $units += ($bold ? self::BOLD : self::REGULAR)[$code - 32] ?? self::SPECIAL[$code] ?? 556;
        }
        return $units * $size / 1000;
    }

    /** The finished file. */
    public function output(): string
    {
        $count = count($this->pages);
        $kids = $objects = [];
        $outline = 6 + 2 * $count;
        foreach ($this->pages as $index => $commands) {
            $id = 6 + 2 * $index;
            $kids[] = "$id 0 R";
            $objects[$id] = sprintf('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %d %d] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents %d 0 R >>', self::WIDTH, self::HEIGHT, $id + 1);
            $stream = gzcompress($commands, 9);
            $objects[$id + 1] = '<< /Filter /FlateDecode /Length ' . strlen($stream) . " >>\nstream\n$stream\nendstream";
        }
        $font = static fn (string $name): string => "<< /Type /Font /Subtype /Type1 /BaseFont /$name /Encoding /WinAnsiEncoding >>";
        $objects += [
            1 => "<< /Type /Catalog /Pages 2 0 R /Outlines $outline 0 R /PageMode /UseOutlines /Lang (en-IN) /ViewerPreferences << /DisplayDocTitle true >> >>",
            2 => '<< /Type /Pages /Kids [' . implode(' ', $kids) . "] /Count $count >>",
            3 => '<< /Title ' . self::unicode($this->title) . ' /Author ' . self::unicode($this->author) . ' /Subject ' . self::unicode($this->subject)
                . ' /Creator (GIMT.Store) /CreationDate (D:' . date('YmdHis') . "+05'30') >>",
            4 => $font('Helvetica'),
            5 => $font('Helvetica-Bold'),
        ] + $this->outline($outline);
        ksort($objects);

        $file = "%PDF-1.7\n%\xE2\xE3\xCF\xD3\n";
        $offsets = '';
        foreach ($objects as $id => $body) {
            $offsets .= sprintf("%010d 00000 n \n", strlen($file));
            $file .= "$id 0 obj\n$body\nendobj\n";
        }
        $size = count($objects) + 1;
        return $file . "xref\n0 $size\n0000000000 65535 f \n$offsets" . "trailer\n<< /Size $size /Root 1 0 R /Info 3 0 R >>\nstartxref\n" . strlen($file) . "\n%%EOF\n";
    }

    /** @return array<int, string> the bookmark tree, beginning with object $root */
    private function outline(int $root): array
    {
        $last = $root + count($this->bookmarks);
        $objects = [$root => $this->bookmarks === [] ? '<< /Type /Outlines /Count 0 >>' : sprintf('<< /Type /Outlines /First %d 0 R /Last %d 0 R /Count %d >>', $root + 1, $last, count($this->bookmarks))];
        foreach ($this->bookmarks as $index => [$title, $page]) {
            $id = $root + 1 + $index;
            $objects[$id] = '<< /Title ' . self::unicode($title) . " /Parent $root 0 R" . ($id > $root + 1 ? ' /Prev ' . ($id - 1) . ' 0 R' : '')
                . ($id < $last ? ' /Next ' . ($id + 1) . ' 0 R' : '') . ' /Dest [' . (6 + 2 * $page) . ' 0 R /Fit] >>';
        }
        return $objects;
    }

    private function draw(string $commands, ?int $page = null): void
    {
        $this->pages[$page ?? count($this->pages) - 1] .= $commands;
    }

    /** Windows-1252, which the built-in fonts understand; the rupee sign is written as Rs. */
    private static function encode(string $text): string
    {
        return (string) iconv('UTF-8', 'WINDOWS-1252//TRANSLIT//IGNORE', str_replace('₹', 'Rs ', $text));
    }

    private static function escape(string $text): string
    {
        return addcslashes($text, '\\()');
    }

    /** A UTF-16 text string for document details and bookmarks. */
    private static function unicode(string $text): string
    {
        return '<FEFF' . strtoupper(bin2hex(mb_convert_encoding($text, 'UTF-16BE', 'UTF-8'))) . '>';
    }

    private static function rgb(string $hex): string
    {
        return implode(' ', array_map(static fn (string $part): string => sprintf('%.3F', hexdec($part) / 255), str_split(ltrim($hex, '#'), 2)));
    }
}
