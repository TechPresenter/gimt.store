<?php
declare(strict_types=1);

namespace Gimt\Seo;

/** Width of a text in Arial, which Google uses for results on a computer. Search results are cut by width, not by letters. */
final class TextWidth
{
    /** Google cuts a title at about 580 px and a description at about 920 px (two lines). */
    public const TITLE_MAX = 580;
    public const DESCRIPTION_MAX = 920;

    private const TITLE_SIZE = 20;
    private const DESCRIPTION_SIZE = 14;

    /** Arial advance widths in 1/1000 em, characters 32 to 126. */
    private const WIDTHS = [
        278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
        1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
        333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
    ];
    private const OTHERS = ['–' => 556, '—' => 1000, '…' => 1000, '‘' => 222, '’' => 222, '“' => 333, '”' => 333, '•' => 350, '·' => 333, '₹' => 556, '×' => 584];

    public static function title(string $text): int
    {
        return self::measure($text, self::TITLE_SIZE);
    }

    public static function description(string $text): int
    {
        return self::measure($text, self::DESCRIPTION_SIZE);
    }

    private static function measure(string $text, int $size): int
    {
        $units = 0;
        foreach (mb_str_split($text) as $char) {
            $code = mb_ord($char);
            $units += match (true) {
                $code >= 32 && $code <= 126 => self::WIDTHS[$code - 32],
                isset(self::OTHERS[$char]) => self::OTHERS[$char],
                preg_match('/\p{Mn}/u', $char) === 1 => 0, // vowel signs above and below a letter
                $code >= 0x2E80 => 1000,
                default => 600,
            };
        }
        return (int) round($units * $size / 1000);
    }
}
