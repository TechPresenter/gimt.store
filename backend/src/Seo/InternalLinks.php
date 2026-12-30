<?php
declare(strict_types=1);

namespace Gimt\Seo;

use Gimt\Core\Db;

/**
 * Pages that few others link to, and texts of the shop where a link would fit: those that mention the page by name or
 * focus keyword, then those about a similar topic. Counts come from the last finished site check.
 */
final class InternalLinks
{
    /** Links from other texts and lists below which a page counts as weak. */
    public const FEW = 3;
    private const SUGGESTIONS = 3;
    /** Words that say nothing about the topic. */
    private const COMMON = ['and', 'the', 'for', 'of', 'in', 'to', 'with', 'a', 'an', 'by', 'on', 'or', 'your', 'how', 'what', 'books', 'book', 'guide', 'online', 'best', 'all', 'new', 'students', 'study'];

    /**
     * @param list<array{id: int, path: string, title: ?string, name: ?string, keyword: ?string}> $pages
     * @return array<string, list<array{path: string, name: string, edit_url: string, reason: string}>> by path
     */
    public static function suggestions(array $pages): array
    {
        $sources = self::sources();
        $result = [];
        foreach ($pages as $page) {
            $name = $page['name'] ?? $page['title'] ?? '';
            $phrases = array_filter([$page['keyword'] ?? '', preg_replace('/\s*[\[(|:–].*$/u', '', $name)], static fn (string $text): bool => mb_strlen($text) >= 4);
            $words = self::words($name . ' ' . ($page['keyword'] ?? ''));
            $found = [];
            foreach ($sources as $source) {
                if ($source['path'] === $page['path'] || str_contains($source['html'], '"' . $page['path'] . '"')) {
                    continue; // itself, or the link is there already
                }
                $mentions = array_filter($phrases, static fn (string $phrase): bool => preg_match('/(?<![\p{L}\p{N}])' . preg_quote($phrase, '/') . '(?![\p{L}\p{N}])/iu', $source['text']) === 1);
                $mention = array_values($mentions)[0] ?? null;
                $shared = array_intersect($words, $source['words']);
                if ($mention !== null || count($shared) >= min(2, max(1, count($words)))) {
                    $found[] = [
                        'rank' => ($mention === null ? 0 : 100) + count($shared),
                        'path' => $source['path'],
                        'name' => $source['name'],
                        'edit_url' => $source['edit_url'],
                        'reason' => $mention === null ? 'Similar topic: ' . implode(', ', array_slice($shared, 0, 3)) : "The text mentions “{$mention}”",
                    ];
                }
            }
            usort($found, static fn (array $a, array $b): int => $b['rank'] <=> $a['rank']);
            $result[$page['path']] = array_map(static fn (array $row): array => array_diff_key($row, ['rank' => 1]), array_slice($found, 0, self::SUGGESTIONS));
        }
        return $result;
    }

    /** Texts that staff can put a link into. @return list<array{path: string, name: string, edit_url: string, html: string, text: string, words: list<string>}> */
    private static function sources(): array
    {
        $rows = [
            ...Db::all("SELECT CONCAT('/blog/', slug) AS path, title AS name, CONCAT('/admin/cms/blog/', id) AS edit_url, body AS html FROM blog_posts WHERE status = 'published' AND published_at <= NOW() ORDER BY published_at DESC LIMIT 500"),
            ...Db::all(
                "SELECT CONCAT('/category/', IF(p.id IS NULL, '', CONCAT(p.slug, '/')), c.slug) AS path, c.name, '/admin/categories' AS edit_url, c.seo_content AS html
                 FROM categories c LEFT JOIN categories p ON p.id = c.parent_id WHERE c.is_active = 1 AND COALESCE(c.seo_content, '') <> ''",
            ),
        ];
        return array_map(static fn (array $row): array => $row + ['text' => Patterns::excerpt($row['html'], 100_000), 'words' => self::words($row['name'])], $rows);
    }

    /** @return list<string> */
    private static function words(string $text): array
    {
        preg_match_all('/[\p{L}\p{N}]{2,}/u', mb_strtolower($text), $m);
        return array_values(array_unique(array_diff($m[0], self::COMMON)));
    }
}
