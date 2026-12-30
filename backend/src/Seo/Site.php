<?php
declare(strict_types=1);

namespace Gimt\Seo;

use Gimt\Core\Config;
use Gimt\Seo\Audit\Fetcher;
use Gimt\Seo\Google\Google;

final class Site
{
    /** Can the internet reach this shop? False on a developer's computer. */
    public static function isPublic(): bool
    {
        $host = (string) parse_url(Config::str('app.url'), PHP_URL_HOST);
        return $host !== 'localhost' && !preg_match('/\.(localhost|test|local)$/', $host) && filter_var(trim($host, '[]'), FILTER_VALIDATE_IP) === false;
    }

    /** @return list<string> names under which the shop is known: its address and the website chosen in Search Console, each with and without "www." */
    public static function hosts(): array
    {
        $property = Google::account()['site'] ?? '';
        $hosts = [
            (string) parse_url(Config::str('app.url'), PHP_URL_HOST),
            str_starts_with($property, 'sc-domain:') ? substr($property, strlen('sc-domain:')) : (string) parse_url($property, PHP_URL_HOST),
        ];
        $bare = array_unique(array_map(self::withoutWww(...), array_filter($hosts, 'strlen')));
        return array_merge(...array_map(static fn (string $host): array => [$host, "www.$host"], array_values($bare)));
    }

    /** The path of an address of this shop, written with or without the host; null for other websites. */
    public static function path(string $url): ?string
    {
        $parts = parse_url(trim($url));
        if ($parts === false || !in_array(strtolower($parts['scheme'] ?? 'https'), ['http', 'https'], true) || (isset($parts['host']) ? !in_array(strtolower($parts['host']), self::hosts(), true) : !str_starts_with($parts['path'] ?? '', '/'))) {
            return null;
        }
        return Fetcher::path('/' . ltrim($parts['path'] ?? '', '/') . (isset($parts['query']) ? "?{$parts['query']}" : ''));
    }

    public static function withoutWww(string $host): string
    {
        return preg_replace('/^www\./', '', strtolower($host));
    }
}
