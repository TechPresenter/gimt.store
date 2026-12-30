<?php
declare(strict_types=1);

namespace Gimt\Analytics;

use Gimt\Core\Config;

/** Where a visit comes from: Channel in analytics.ts and the name of the source. The first rule that fits decides. */
final class Arrival
{
    /** Links from newsletters and account pages may carry them; nothing about a person is stored. */
    private const MAIL_ADDRESS = '/[^\s\/]+@\p{L}[^\s\/]*/u';
    private const PHONE = '/(?<!\d)(?:\+?91[\s-]?|0)?[6-9]\d{9}(?!\d)/';

    /**
     * @param array<string, string> $tags utm_… and marks of a click
     * @param string $referrer address without query, '' = none
     * @param string $browser name from Agent
     * @return array{channel: string, source: string, referrer: ?string, medium: ?string, campaign: ?string, term: ?string, content: ?string}
     */
    public static function read(array $tags, string $referrer, string $browser): array
    {
        $host = self::host($referrer);
        if (preg_match(self::MAIL_ADDRESS, $referrer) === 1 || preg_match(self::PHONE, $referrer) === 1) {
            $referrer = preg_replace('~^([a-z-]+://[^/]+).*$~is', '$1/', $referrer);
        }
        // A few letters become two. Long numbers stay: they are the names of advertisements.
        $tag = static fn (string $name): string => mb_substr(mb_strtolower(preg_replace(self::MAIL_ADDRESS, '', $tags["utm_$name"] ?? '')), 0, 120);
        [$source, $channel] = self::source($tags, $tag, $host, $browser);
        return [
            'channel' => $channel,
            'source' => mb_substr($source, 0, 80),
            'referrer' => $host === '' ? null : $referrer,
            'medium' => mb_substr($tag('medium'), 0, 80) ?: null,
            'campaign' => $tag('campaign') ?: null,
            'term' => preg_replace(self::PHONE, '', $tag('term')) ?: null,
            'content' => $tag('content') ?: null,
        ];
    }

    /** @return array{string, string} name and channel */
    private static function source(array $tags, callable $tag, string $host, string $browser): array
    {
        [$named, $medium] = [$tag('source'), $tag('medium')];
        $byTag = $named === '' ? null : Lists::get('sources')[$named] ?? self::website($named);
        $byHost = $host === '' ? null : self::website($host);
        $byMedium = Lists::get('mediums')[$medium] ?? null;

        // 1. The mark of a paid click.
        $paid = current(array_intersect_key(Lists::get('paid_clicks'), $tags));
        if ($paid !== false) {
            return [$byTag[0] ?? ($named ?: $paid), 'ads'];
        }
        // 2. A link with utm words: what the shop itself, or a partner, wrote into it. Advertising and mail are recognised by
        //    the medium, the rest by the source.
        if ($named !== '' || $medium !== '' || $tag('campaign') !== '') {
            $name = $byTag[0] ?? ($named ?: $byHost[0] ?? ($host ?: ($tag('campaign') ?: $medium)));
            $isDecided = in_array($byMedium, ['ads', 'email'], true);
            return [$name, $isDecided ? $byMedium : $byTag[1] ?? $byMedium ?? 'campaign'];
        }
        // 3. Every link that is opened on Facebook or Instagram.
        if (isset($tags['fbclid'])) {
            return $byHost !== null && $byHost[1] === 'social' ? $byHost : ['Facebook', 'social'];
        }
        // 4. The website before.
        if ($host !== '') {
            return $byHost ?? [$host, 'referral'];
        }
        // 5. The browser inside an app, 6. nothing: typed in, a bookmark, or an app that does not say.
        $app = Lists::get('apps')[$browser] ?? null;
        return $app === null ? ['', 'direct'] : [$browser, $app];
    }

    /** '' for no address, the shop itself, and a station on the way through the shop. */
    private static function host(string $referrer): string
    {
        $clean = static fn (string $host): string => preg_replace('/^www\./', '', mb_strtolower($host));
        $host = preg_match('~^(?:https?|android-app)://([^/:?#]+)~i', $referrer, $m) === 1 ? $clean($m[1]) : '';
        foreach ([$clean((string) parse_url(Config::str('app.url'), PHP_URL_HOST)), ...Lists::get('stations')] as $station) {
            if ($host === $station || str_ends_with($host, ".$station")) {
                return '';
            }
        }
        return $host;
    }

    /** @return array{string, string}|null name and channel of a website that is known by name */
    private static function website(string $host): ?array
    {
        $websites = Lists::get('websites');
        for ($name = $host; str_contains($name, '.'); $name = substr($name, strpos($name, '.') + 1)) {
            if (isset($websites[$name])) {
                return $websites[$name];
            }
        }
        return preg_match('/^(?:www\.|m\.)?([a-z]+)\.(?:[a-z]{2,3}|(?:com?|net|org)\.[a-z]{2})$/', $host, $m) === 1 ? $websites["$m[1].*"] ?? null : null;
    }
}
