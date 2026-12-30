<?php
declare(strict_types=1);

namespace Gimt\Seo\Audit;

use Gimt\Seo\TextWidth;

/** The problems that can be seen on one page alone. Checks that compare pages are in Report. */
final class Rules
{
    private const SLOW_MS = 1800;
    private const SLOWISH_MS = 800;
    private const FEW_WORDS = 80;
    private const SHORT_TITLE = 20;
    private const SHORT_DESCRIPTION = 60;

    public static function isHidden(array $facts): bool
    {
        return preg_match('/\b(noindex|none)\b/', $facts['robots']) === 1;
    }

    /**
     * @param array $facts from PageReader
     * @param array{path: string, ms: int, bytes: int} $answer
     * @return list<array{string, ?string}> code and detail
     */
    public static function check(array $facts, array $answer): array
    {
        ['path' => $path, 'ms' => $ms, 'bytes' => $bytes] = $answer;
        if (self::isHidden($facts)) {
            return $path === '/' ? [['home_hidden', null]] : [];
        }
        $found = [];
        $add = static function (string $code, ?string $detail = null) use (&$found): void {
            $found[] = [$code, $detail];
        };

        $isLaterPage = str_contains($path, '?page='); // repeats the texts of the first page
        $title = $facts['title'] ?? '';
        match (true) {
            $title === '' => $add('title_missing'),
            $isLaterPage => null,
            TextWidth::title($title) > TextWidth::TITLE_MAX => $add('title_long', mb_strlen($title) . ' letters: ' . $title),
            mb_strlen($title) < self::SHORT_TITLE => $add('title_short', $title),
            default => null,
        };
        $description = $facts['description'] ?? '';
        match (true) {
            $description === '' => $add('description_missing'),
            $isLaterPage => null,
            TextWidth::description($description) > TextWidth::DESCRIPTION_MAX + 60 => $add('description_long', mb_strlen($description) . ' letters'),
            mb_strlen($description) < self::SHORT_DESCRIPTION => $add('description_short', $description),
            default => null,
        };

        if (($facts['canonical'] ?? '') === '') {
            $add('canonical_missing');
        } elseif ($facts['canonicals'] > 1) {
            $add('canonical_broken', 'The page names ' . $facts['canonicals'] . ' main addresses');
        } elseif (Fetcher::path($facts['canonical']) === null) {
            $add('canonical_broken', 'It points to another website: ' . $facts['canonical']);
        }

        $levels = array_column($facts['headings'], 'level');
        $main = count(array_keys($levels, 1, true));
        if ($main !== 1) {
            $add($main === 0 ? 'h1_missing' : 'h1_multiple', $main === 0 ? null : "$main main headings");
        }
        foreach ($levels as $i => $level) {
            if ($i > 0 && $level > $levels[$i - 1] + 1) {
                $add('heading_order', "H$level after H{$levels[$i - 1]}: {$facts['headings'][$i]['text']}");
                break;
            }
        }
        if ($facts['words'] < self::FEW_WORDS) {
            $add('thin_content', "{$facts['words']} words");
        }

        $withoutAlt = array_values(array_filter($facts['images'], static fn (array $image): bool => $image['alt'] === null));
        if ($withoutAlt !== []) {
            $add('image_alt', count($withoutAlt) . ' of ' . count($facts['images']) . ', for example ' . $withoutAlt[0]['src']);
        }
        $unsized = array_values(array_filter($facts['images'], static fn (array $image): bool => !$image['sized']));
        if ($unsized !== []) {
            $add('image_unsized', count($unsized) . ' of ' . count($facts['images']) . ', for example ' . $unsized[0]['src']);
        }

        foreach (['missing' => 'jsonld_error', 'advice' => 'jsonld_advice'] as $level => $code) {
            $texts = array_map(static fn (array $f): string => "{$f['type']}: {$f['text']}", array_filter($facts['findings'], static fn (array $f): bool => $f['level'] === $level));
            if ($texts !== []) {
                $add($code, implode(' ', $texts));
            }
        }
        $missing = array_diff(['title', 'image'], array_keys($facts['og']));
        if ($missing !== []) {
            $add('og_missing', 'Missing: ' . implode(' and ', $missing));
        }

        if ($bytes > Fetcher::MAX_BYTES) {
            $add('too_big', round($bytes / 1_000_000, 1) . ' MB');
        }
        if ($ms > self::SLOWISH_MS) {
            $add($ms > self::SLOW_MS ? 'slow' : 'slowish', round($ms / 1000, 1) . ' seconds');
        }
        if ($facts['insecure'] !== []) {
            $add('insecure_content', implode(' ', array_slice($facts['insecure'], 0, 3)));
        }
        if (!$facts['viewport']) {
            $add('viewport_missing');
        }
        if ($facts['lang'] === null) {
            $add('lang_missing');
        }
        return $found;
    }
}
