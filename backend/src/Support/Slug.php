<?php
declare(strict_types=1);

namespace Gimt\Support;

use Gimt\Core\Db;

final class Slug
{
    private const VOWELS = [
        'अ' => 'a', 'आ' => 'aa', 'इ' => 'i', 'ई' => 'ee', 'उ' => 'u', 'ऊ' => 'oo', 'ऋ' => 'ri', 'ए' => 'e', 'ऐ' => 'ai', 'ओ' => 'o', 'औ' => 'au', 'ऑ' => 'o', 'ऍ' => 'e',
    ];
    private const SIGNS = [
        'ा' => 'a', 'ि' => 'i', 'ी' => 'i', 'ु' => 'u', 'ू' => 'u', 'ृ' => 'ri', 'े' => 'e', 'ै' => 'ai', 'ो' => 'o', 'ौ' => 'au', 'ॉ' => 'o', 'ॅ' => 'e', '्' => '',
    ];
    private const CONSONANTS = [
        'क' => 'k', 'ख' => 'kh', 'ग' => 'g', 'घ' => 'gh', 'ङ' => 'n', 'च' => 'ch', 'छ' => 'chh', 'ज' => 'j', 'झ' => 'jh', 'ञ' => 'n',
        'ट' => 't', 'ठ' => 'th', 'ड' => 'd', 'ढ' => 'dh', 'ण' => 'n', 'त' => 't', 'थ' => 'th', 'द' => 'd', 'ध' => 'dh', 'न' => 'n',
        'प' => 'p', 'फ' => 'ph', 'ब' => 'b', 'भ' => 'bh', 'म' => 'm', 'य' => 'y', 'र' => 'r', 'ल' => 'l', 'ळ' => 'l', 'व' => 'v',
        'श' => 'sh', 'ष' => 'sh', 'स' => 's', 'ह' => 'h',
    ];
    private const MARKS = [
        'ं' => 'n', 'ँ' => 'n', 'ः' => 'h', '़' => '', 'ॐ' => 'om', '।' => ' ', '₹' => ' rs ', '&' => ' and ', '+' => ' plus ',
        '०' => '0', '१' => '1', '२' => '2', '३' => '3', '४' => '4', '५' => '5', '६' => '6', '७' => '7', '८' => '8', '९' => '9',
    ];

    /** "Lucent's सामान्य ज्ञान 2026" => "lucents-samanya-gyan-2026"; $fallback when nothing readable is left. */
    public static function make(string $text, string $fallback = 'item', int $max = 120): string
    {
        $text = self::devanagari(mb_strtolower($text));
        // é => &eacute; => e
        $text = preg_replace('/&([a-z]{1,2})(?:acute|uml|circ|grave|ring|cedil|slash|tilde|caron|lig|orn|th);/i', '$1', htmlentities($text, ENT_NOQUOTES | ENT_SUBSTITUTE));
        $text = html_entity_decode($text);
        $slug = trim(preg_replace('/[^a-z0-9]+/', '-', str_replace(["'", '’'], '', $text)), '-');
        return rtrim(substr($slug, 0, $max), '-') ?: $fallback;
    }

    /**
     * A slug no other row uses: "indian-polity", "indian-polity-2"…
     *
     * @param int|null $ignoreId the row being edited
     * @param array<string, string> $scope extra unique columns, e.g. ['type' => 'exam'] for terms
     */
    public static function unique(string $table, string $text, ?int $ignoreId = null, array $scope = []): string
    {
        $base = self::make($text);
        $where = 'slug LIKE ? AND id <> ?';
        foreach (array_keys($scope) as $column) {
            $where .= " AND $column = ?";
        }
        $taken = array_flip(Db::column("SELECT slug FROM $table WHERE $where", ["$base%", $ignoreId ?? 0, ...array_values($scope)]));
        $slug = $base;
        for ($n = 2; isset($taken[$slug]); $n++) {
            $slug = "$base-$n";
        }
        return $slug;
    }

    /** A consonant carries an "a" unless a vowel sign follows or it ends the word (conjuncts keep it: samanya). */
    private static function devanagari(string $text): string
    {
        $text = str_replace(['ज्ञ', 'क़', 'ख़', 'ग़', 'ज़', 'ड़', 'ढ़', 'फ़'], ['ग्य', 'क', 'ख', 'ग', 'ज', 'ड', 'ढ', 'फ'], $text);
        $signs = implode('', array_keys(self::SIGNS));
        $consonants = implode('', array_keys(self::CONSONANTS));
        $text = preg_replace("/((?<=्)[$consonants]|[$consonants](?=़?[\p{L}\p{M}]))़?(?![{$signs}़])/u", '$1a', $text);
        return strtr($text, self::VOWELS + self::SIGNS + self::CONSONANTS + self::MARKS);
    }
}
