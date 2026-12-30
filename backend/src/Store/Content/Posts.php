<?php
declare(strict_types=1);

namespace Gimt\Store\Content;

use Gimt\Core\Db;
use Gimt\Support\Format;

/** Published blog articles as BlogPostCard (api.ts). */
final class Posts
{
    /** Words are counted by spaces, which also works for Hindi. 200 words a minute. */
    public const CARD = "slug, title, excerpt, cover, topic, author_name, published_at, GREATEST(1, CEIL((LENGTH(body) - LENGTH(REPLACE(body, ' ', '')) + 1) / 200)) AS read_minutes";
    public const PUBLISHED = "status = 'published' AND published_at <= NOW()";

    /** @return list<array> BlogPostCard[] */
    public static function cards(string $whereAndOrder, array $params): array
    {
        return array_map(self::card(...), Db::all('SELECT ' . self::CARD . " FROM blog_posts WHERE $whereAndOrder", $params));
    }

    /** @return list<array> BlogPostCard[] */
    public static function latest(int $limit): array
    {
        return self::cards(self::PUBLISHED . ' ORDER BY published_at DESC, id DESC LIMIT ?', [$limit]);
    }

    public static function card(array $row): array
    {
        return ['published_at' => Format::iso($row['published_at']), 'read_minutes' => (int) $row['read_minutes']] + $row;
    }
}
