<?php
declare(strict_types=1);

namespace Gimt\Email;

use Gimt\Core\Config;

/** Addresses written into mails. */
final class Links
{
    /** A page of the shop, a full web address, mailto:, tel:, or one variable that holds a link. */
    public static function isAllowed(string $url): bool
    {
        if (str_contains($url, '{{')) {
            return preg_match('/^\{\{(\w+)\}\}$/', $url, $m) === 1 && (Schema::variables(array_keys(Schema::get('variables')))[$m[1]][2] ?? false);
        }
        if ($url === '' || preg_match('#^/(?![/\\\\])[^\s\\\\]*$#', $url)) {
            return true;
        }
        if (preg_match('#^https?://[^\s\\\\]+$#i', $url)) {
            $parts = parse_url($url);
            // "https://gimt.store@evil.example" looks like the shop but is not.
            return $parts !== false && !isset($parts['user']) && preg_match('/^[a-z0-9.-]+$/i', $parts['host'] ?? '') === 1;
        }
        return preg_match('/^(mailto:[^\s@?]+@[^\s@?]+|tel:\+?[\d-]+)$/i', $url) === 1;
    }

    public static function absolute(string $url): string
    {
        return str_starts_with($url, '/') ? Config::url($url) : $url;
    }

    public static function isWeb(string $url): bool
    {
        return preg_match('#^https?://#i', $url) === 1;
    }

    public static function isOwn(string $url): bool
    {
        $shop = Config::url();
        return $url === $shop || str_starts_with($url, "$shop/") || str_starts_with($url, "$shop?");
    }

    /** The path of a page of the shop, null for every other address. */
    public static function shopPath(string $url): ?string
    {
        return str_starts_with($url, '/') || self::isOwn($url) ? parse_url($url, PHP_URL_PATH) ?: '/' : null;
    }

    /** Adds what Google Analytics needs to know the mail; only to pages of the shop, and never over what is already there. */
    public static function withSource(string $url, string $campaign): string
    {
        if (!self::isOwn($url) || str_contains($url, 'utm_')) {
            return $url;
        }
        [$page, $anchor] = explode('#', $url, 2) + [1 => null];
        $query = http_build_query(['utm_source' => 'newsletter', 'utm_medium' => 'email', 'utm_campaign' => $campaign]);
        return $page . (str_contains($page, '?') ? '&' : '?') . $query . ($anchor === null ? '' : "#$anchor");
    }

    /** The page of the shop a link leads to, without the parameters above, for statistics. */
    public static function label(string $url): string
    {
        $url = preg_replace(['/([?&])utm_[^=&#]+=[^&#]*(?=&|#|$)/', '/\?&+/', '/[?&]+(?=#|$)/'], ['$1', '?', ''], $url);
        return self::isOwn($url) ? (substr($url, strlen(Config::url())) ?: '/') : $url;
    }
}
