<?php
declare(strict_types=1);

namespace Gimt\Seo;

use Gimt\Core\ApiException;
use Gimt\Core\Config;
use Gimt\Core\Db;

/**
 * robots.txt: fixed rules that keep private pages out, plus the owner's own. Rules that would hide the shop itself from
 * search engines are refused. allowed() reads a robots.txt the way Google documents it (RFC 9309).
 */
final class Robots
{
    /** Always part of the file, for every robot. */
    public const FIXED = [
        'allow' => ['/', '/api/v1/products/*/sample'],
        'disallow' => ['/admin', '/account', '/cart', '/checkout', '/api/', '/dev/', '/unsubscribe'],
    ];

    /** AI robots that can be sent away. token => [company, what it does, does blocking cost visitors] */
    public const AI_BOTS = [
        'GPTBot' => ['OpenAI', 'Collects pages to train ChatGPT', false],
        'OAI-SearchBot' => ['OpenAI', 'Finds pages that ChatGPT search shows with a link', true],
        'ChatGPT-User' => ['OpenAI', 'Opens a page when somebody asks ChatGPT about it', true],
        'ClaudeBot' => ['Anthropic', 'Collects pages to train Claude', false],
        'Claude-SearchBot' => ['Anthropic', 'Finds pages that Claude shows with a link', true],
        'PerplexityBot' => ['Perplexity', 'Finds pages that Perplexity shows with a link', true],
        'Google-Extended' => ['Google', 'Lets Google train Gemini with your pages. Google Search is not affected', false],
        'Applebot-Extended' => ['Apple', 'Lets Apple train its AI with your pages. Siri and Spotlight are not affected', false],
        'meta-externalagent' => ['Meta', 'Collects pages to train Meta AI', false],
        'CCBot' => ['Common Crawl', 'Collects pages for a public archive that many AI companies use', false],
        'Bytespider' => ['ByteDance', 'Collects pages to train AI models', false],
        'Amazonbot' => ['Amazon', 'Collects pages for Alexa and Amazon AI', false],
    ];

    /** Search engines and tools that must always reach the shop. */
    private const NEEDED_BOTS = ['*', 'Googlebot', 'Googlebot-Image', 'Storebot-Google', 'AdsBot-Google', 'Bingbot', 'facebookexternalhit', 'Twitterbot', 'WhatsApp'];

    public static function text(?array $settings = null): string
    {
        ['rules' => $rules, 'blocked_bots' => $blocked] = $settings ?? SeoSettings::get('robots');
        $fixed = [
            ...array_map(static fn (string $path): string => "Allow: $path", self::FIXED['allow']),
            ...array_map(static fn (string $path): string => "Disallow: $path", self::FIXED['disallow']),
        ];
        $write = static fn (array $rules): array => array_map(static fn (array $rule): string => ucfirst($rule['type']) . ": {$rule['path']}", $rules);
        $for = static fn (string $agent): array => array_values(array_filter($rules, static fn (array $rule): bool => strcasecmp($rule['agent'], $agent) === 0));

        $groups = [['User-agent: *', ...$fixed, ...$write($for('*'))]];
        // A robot follows only the group with its own name, so that group repeats the rules for everybody.
        foreach (array_unique(array_map('strtolower', array_column($rules, 'agent'))) as $agent) {
            if ($agent !== '*') {
                $own = $for($agent);
                $groups[] = ["User-agent: {$own[0]['agent']}", ...$fixed, ...$write([...$for('*'), ...$own])];
            }
        }
        if ($blocked !== []) {
            $groups[] = [...array_map(static fn (string $bot): string => "User-agent: $bot", $blocked), 'Disallow: /'];
        }
        return implode("\n\n", array_map(static fn (array $lines): string => implode("\n", $lines), $groups)) . "\n\nSitemap: " . Config::url('/sitemap.xml') . "\n";
    }

    /**
     * Refuses settings that hide the shop.
     *
     * @param array{rules: list<array{agent: string, type: string, path: string}>, blocked_bots: list<string>} $settings
     */
    public static function check(array $settings): void
    {
        $errors = [];
        foreach ($settings['rules'] as $i => $rule) {
            $bot = self::inList($rule['agent'], array_keys(self::AI_BOTS));
            $errors["rules.$i.agent"] = match (true) {
                $rule['agent'] !== '*' && !preg_match('/^[A-Za-z][A-Za-z0-9_-]*$/', $rule['agent']) => 'Enter * for every robot, or one name such as Bingbot.',
                $bot && self::inList($rule['agent'], $settings['blocked_bots']) => 'This robot is switched off under "AI assistants". Remove one of the two.',
                default => null,
            };
            $errors["rules.$i.path"] = match (true) {
                !preg_match('#^/[^\s\#]*$#', $rule['path']) => 'Start with "/" and leave out spaces.',
                default => null,
            };
            if ($errors["rules.$i.path"] === null && $rule['type'] === 'disallow' && ($hidden = self::hiddenBy($rule)) !== null) {
                $errors["rules.$i.path"] = "This rule would hide $hidden from search engines.";
            }
        }
        $errors = array_filter($errors);
        if ($errors !== []) {
            throw ApiException::validation($errors);
        }
        // Together, or with rules for robots whose names begin alike, single rules may still do harm.
        $text = self::text($settings);
        foreach (self::NEEDED_BOTS as $bot) {
            foreach (self::neededPages() as $path => $name) {
                if (!self::allowed($text, $bot, $path)) {
                    throw ApiException::validation(['rules' => "These rules would hide $name from $bot."]);
                }
            }
        }
    }

    /** Is a robot allowed to read a path? The longest matching rule wins, and "allow" wins a tie. */
    public static function allowed(string $robots, string $agent, string $path): bool
    {
        $best = [-1, true];
        foreach (self::rulesFor($robots, $agent) as [$allow, $pattern]) {
            $length = strlen($pattern);
            if ($pattern !== '' && ($length > $best[0] || ($length === $best[0] && $allow)) && self::matches($pattern, $path)) {
                $best = [$length, $allow];
            }
        }
        return $best[1];
    }

    /** @return list<string> the addresses of sitemaps named in the file */
    public static function sitemaps(string $robots): array
    {
        preg_match_all('/^\s*sitemap\s*:\s*(\S+)/mi', $robots, $m);
        return $m[1];
    }

    /** @return list<array{bool, string}> allow?, pattern */
    private static function rulesFor(string $robots, string $agent): array
    {
        // Files of other websites come here too: only the groups that count are kept.
        $agent = strtolower($agent);
        $groups = [];
        $names = [];
        $isNaming = false;
        foreach (preg_split('/\r\n|\r|\n/', $robots) as $line) {
            if (!preg_match('/^\s*([a-z-]+)\s*:\s*([^#]*)/i', $line, $m)) {
                continue;
            }
            [$field, $value] = [strtolower($m[1]), trim($m[2])];
            if ($field === 'user-agent') {
                $names = $isNaming ? $names : [];
                $name = strtolower($value);
                if ($name === '*' || ($name !== '' && str_starts_with($agent, $name))) {
                    $names[$name] = $name;
                    $groups[$name] ??= [];
                }
                $isNaming = true;
            } elseif ($field === 'allow' || $field === 'disallow') {
                foreach ($names as $name) {
                    $groups[$name][] = [$field === 'allow', $value];
                }
                $isNaming = false;
            }
        }
        // The longest name is the closest one; "*" is as short as a name can be, so it goes last.
        uksort($groups, static fn (string|int $a, string|int $b): int => [$a === '*', strlen((string) $b)] <=> [$b === '*', strlen((string) $a)]);
        return reset($groups) ?: [];
    }

    /** "*" stands for anything, "$" at the end for the end of the path. Every part is looked for once, from left to right. */
    private static function matches(string $pattern, string $path): bool
    {
        $isEnd = str_ends_with($pattern, '$');
        $parts = explode('*', $isEnd ? substr($pattern, 0, -1) : $pattern);
        $first = array_shift($parts);
        if (!str_starts_with($path, $first)) {
            return false;
        }
        $at = strlen($first);
        $last = $isEnd ? array_pop($parts) : null;
        foreach ($parts as $part) {
            $found = strpos($path, $part, $at);
            if ($found === false) {
                return false;
            }
            $at = $found + strlen($part);
        }
        return !$isEnd || ($last === null ? $at === strlen($path) : strlen($path) - $at >= strlen($last) && str_ends_with($path, $last));
    }

    /** The first page of the shop that a "disallow" rule covers. */
    private static function hiddenBy(array $rule): ?string
    {
        foreach (self::neededPages() as $path => $name) {
            if (self::matches($rule['path'], $path)) {
                return $name;
            }
        }
        return null;
    }

    /** One address of everything a search engine needs. @return array<string, string> path => name */
    private static function neededPages(): array
    {
        $product = Db::value("SELECT slug FROM products WHERE status = 'active' ORDER BY sold_count DESC, id LIMIT 1") ?? 'name';
        $category = Db::value('SELECT slug FROM categories WHERE is_active = 1 AND parent_id IS NULL ORDER BY sort_order, id LIMIT 1') ?? 'name';
        return [
            '/' => 'the homepage', "/product/$product" => 'your product pages', '/product/name' => 'your product pages', "/category/$category" => 'your category pages', '/category/name/name' => 'your category pages',
            '/shop' => 'the page with all products', '/sitemap.xml' => 'the sitemap', '/sitemaps/products-1.xml' => 'the sitemap', '/_next/static/chunks/app.js' => 'files that your pages need',
            '/images/logo.webp' => 'your pictures', '/media/w640/products/name.webp' => 'your pictures', '/exam/name' => 'your exam pages', '/collection/name' => 'your collections',
            '/brand/name' => 'your brand pages', '/author/name' => 'your author pages', '/blog/name' => 'your blog', '/p/name' => 'your landing pages', '/feeds/google.xml' => 'the product feed',
        ];
    }

    private static function inList(string $name, array $list): bool
    {
        return in_array(strtolower($name), array_map('strtolower', $list), true);
    }
}
