<?php
declare(strict_types=1);

namespace Gimt\Support\Design;

use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Support\Format;

/** What the stored designs and blocks point to: categories, collections, brands and terms by slug, coupons by code, pictures by path. */
final class References
{
    private const TABLES = ['design_versions', 'design_blocks'];
    /** Lists of addresses in popups. They decide where a popup opens and lead nowhere. */
    private const PAGE_RULES = ['show_on', 'hide_on'];
    /** Where the entries are kept that menus, links and product lists name by slug. */
    private const ENTRIES = ['category' => 'categories', 'collection' => 'collections', 'brand' => 'brands', 'author' => 'authors', 'class' => 'terms', 'course' => 'terms', 'exam' => 'terms'];

    /**
     * Follows a changed slug in product sources, menu entries, links and page rules of popups, or a changed coupon code.
     * Call it in the same transaction.
     *
     * @param string $name first part of the address as well: category, collection, brand, author, exam, class… or "coupon"
     */
    public static function rename(string $name, string $old, string $new): void
    {
        foreach (self::TABLES as $table) {
            foreach (Db::all("SELECT * FROM $table WHERE doc LIKE ? FOR UPDATE", ["%$old%"]) as $row) {
                $before = Format::json($row['doc']);
                $after = self::replace($before, $name, $old, $new);
                if ($after !== $before) {
                    $revision = ($row['status'] ?? null) === 'draft' ? ['revision' => $row['revision'] + 1] : [];
                    Db::update($table, ['doc' => $table === 'design_versions' ? Document::encode($after) : $after] + $revision, ['id' => $row['id']]);
                }
            }
        }
    }

    /** Does the published design or the draft show this category, collection… or coupon, or link to it? */
    public static function isUsed(string $name, string $slug): bool
    {
        foreach (Db::column('SELECT doc FROM design_versions WHERE current_status IS NOT NULL AND doc LIKE ?', ["%$slug%"]) as $json) {
            if (self::names(Format::json($json), $name, $slug)) {
                return true;
            }
        }
        return false;
    }

    /** @throws ApiException conflict when hiding or deleting this entry would leave a dead link or an empty section in the shop */
    public static function checkUnused(string $name, string $slug, string $label): void
    {
        if (self::isUsed($name, $slug)) {
            throw ApiException::conflict("The menu or a section of your shop shows this $label or links to it. Change that in the visual editor first.");
        }
    }

    /**
     * Where a picture of the media library is used, in words that finish "… shows this image". Earlier versions do not
     * count: after restoring one, Document reports the pictures that are gone.
     */
    public static function pictureUse(string $path): ?string
    {
        $like = ['%/media/' . addcslashes($path, '%_\\') . '%'];
        $status = Db::value('SELECT current_status FROM design_versions WHERE current_status IS NOT NULL AND doc LIKE ? ORDER BY current_status DESC LIMIT 1', $like);
        $block = $status === null ? Db::value('SELECT name FROM design_blocks WHERE doc LIKE ? LIMIT 1', $like) : null;
        return match (true) {
            $status === 'published' => 'The design of your shop',
            $status === 'draft' => 'The draft in the visual editor',
            $block !== null => "The saved block \"$block\"",
            default => null,
        };
    }

    /**
     * Links and lists that lead to a deleted or hidden entry, by path of the document. The shop keeps such entries as long as
     * its design uses them, but an earlier version or a file may bring old links back. What visitors cannot see does not count.
     *
     * @return array<string, string>
     */
    public static function gone(array $doc): array
    {
        $used = [];
        foreach (self::uses($doc, '') as [$path, $name, $slug]) {
            $used[$name][$slug][] = $path;
        }
        $gone = [];
        foreach ($used as $name => $paths) {
            $slugs = array_map('strval', array_keys($paths));
            $table = self::ENTRIES[$name];
            $known = Db::column("SELECT slug FROM $table WHERE is_active = 1 AND slug IN (" . Db::in($slugs) . ')' . ($table === 'terms' ? ' AND type = ?' : ''), [...$slugs, ...($table === 'terms' ? [$name] : [])]);
            foreach (array_diff($slugs, $known) as $slug) {
                $gone += array_fill_keys($paths[$slug], "The $name “{$slug}” was deleted or is hidden.");
            }
        }
        return $gone;
    }

    /** @return iterable<array{string, string, string}> path, name and slug of every entry that is shown or linked to */
    private static function uses(array $node, string $path): iterable
    {
        if (($node['hidden'] ?? false) === true || ($node['active'] ?? true) === false) {
            return;
        }
        $kind = array_key_exists('ids', $node) ? $node['type'] : $node['kind'] ?? '';
        if (isset(self::ENTRIES[$kind], $node['slug'])) {
            yield [isset($node['url']) ? "$path.url" : $path, $kind, $node['slug']];
        }
        foreach ($node as $key => $value) {
            $at = $path === '' ? (string) $key : "$path.$key";
            if (is_array($value)) {
                yield from self::uses($value, $at);
                continue;
            }
            $links = match ($key) {
                'url' => [(string) $value],
                'html' => preg_match_all('/ href="([^"]*)"/', (string) $value, $found) > 0 ? $found[1] : [],
                default => [],
            };
            foreach ($links as $url) {
                $segments = explode('/', trim((string) strtok($url, '?#'), '/'));
                foreach (isset(self::ENTRIES[$segments[0]]) ? array_slice($segments, 1) : [] as $slug) {
                    yield [$at, $segments[0], $slug];
                }
            }
        }
    }

    private static function replace(array $node, string $name, string $old, string $new): array
    {
        $isNamed = self::isNamed($node, $name, $old);
        foreach ($node as $key => $value) {
            $node[$key] = match (true) {
                in_array($key, self::PAGE_RULES, true) && is_array($value) => array_map(static fn (mixed $rule): mixed => self::link($rule, $name, $old, $new), $value),
                is_array($value) => self::replace($value, $name, $old, $new),
                $key === 'slug' && $isNamed, $key === 'coupon_code' && $name === 'coupon' && $value === $old => $new,
                $key === 'url' => self::link($value, $name, $old, $new),
                default => $value,
            };
        }
        return $node;
    }

    private static function link(mixed $url, string $name, string $old, string $new): mixed
    {
        if (!is_string($url) || !str_starts_with($url, "/$name/")) {
            return $url;
        }
        preg_match('/^([^?#]*)(.*)$/s', $url, $m);
        $segments = explode('/', $m[1]);
        return implode('/', array_map(static fn (string $part, int $i): string => $i > 1 && $part === $old ? $new : $part, $segments, array_keys($segments))) . $m[2];
    }

    private static function names(array $node, string $name, string $slug): bool
    {
        if (self::isNamed($node, $name, $slug)) {
            return true;
        }
        foreach ($node as $key => $value) {
            $isFound = match (true) {
                is_array($value) => self::names($value, $name, $slug),
                $key === 'coupon_code' => $name === 'coupon' && $value === $slug,
                $key === 'url' => self::leadsTo((string) $value, $name, $slug),
                $key === 'html' => preg_match_all('/ href="([^"]*)"/', (string) $value, $links) > 0 && array_any($links[1], static fn (string $url): bool => self::leadsTo($url, $name, $slug)),
                default => false,
            };
            if ($isFound) {
                return true;
            }
        }
        return false;
    }

    /** To the page of that entry, or to one below it. */
    private static function leadsTo(string $url, string $name, string $slug): bool
    {
        return str_starts_with($url, "/$name/") && in_array($slug, array_slice(explode('/', strtok($url, '?#')), 2), true);
    }

    /** Is this node a product source or a menu entry of that category, collection…? */
    private static function isNamed(array $node, string $name, string $slug): bool
    {
        return ($node['slug'] ?? null) === $slug && ((array_key_exists('ids', $node) ? $node['type'] : $node['kind'] ?? null) === $name);
    }
}
