<?php
declare(strict_types=1);

namespace Gimt\Analytics;

/**
 * VisitBatch in analytics.ts, cleaned. Anybody can send anything here: what is too long is cut, what is unknown is left
 * out, and only without a proper page nothing is counted.
 */
final class Batch
{
    public const KINDS = ['home', 'product', 'category', 'listing', 'search', 'cart', 'checkout', 'account', 'content', 'other'];
    public const VITALS = ['lcp', 'inp', 'cls', 'fcp', 'ttfb'];
    public const GOALS = [
        'view_item', 'add_to_cart', 'remove_from_cart', 'begin_checkout', 'add_payment_info', 'purchase', 'search', 'sign_up', 'login', 'generate_lead',
        'newsletter', 'whatsapp_click', 'phone_click', 'email_click', 'download', 'outbound',
    ];
    /** Nobody reads one page longer; the tab was forgotten. */
    private const MAX_SECONDS = 1800;
    private const MAX_VITAL = 60_000;
    private const MAX_EVENTS = 40;
    private const MAX_CLICKS = 60;
    private const MAX_COUNT = 200;
    private const TAGS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'gbraid', 'wbraid', 'fbclid', 'msclkid'];
    private const NOT_COUNTED = '#^/(?:admin|studio-preview|api)(?:/|$)#i';
    /** Also one that was cut off before its end. */
    private const MAIL_ADDRESS = '/\S+@\p{L}\S*/u';

    /**
     * @param array{referrer: string, tags: array<string, string>, screen: int, language: string, timezone: string}|null $arrival
     * @param array<string, int> $vitals
     * @param list<array{id: string, name: string, label: ?string, product_id: ?int, order_number: ?string}> $events
     * @param array<string, array{click: int, rage: int, dead: int}> $clicks by target
     */
    private function __construct(
        public readonly string $visit,
        public readonly string $visitor,
        public readonly bool $isReturning,
        public readonly ?array $arrival,
        public readonly string $view,
        public readonly string $path,
        public readonly string $title,
        public readonly string $kind,
        public readonly bool $isMissing,
        public readonly int $seconds,
        public readonly int $scroll,
        public readonly array $vitals,
        public readonly array $events,
        public readonly array $clicks,
    ) {
    }

    /** Null when there is nothing to count. */
    public static function read(array $body): ?self
    {
        $view = is_array($body['view'] ?? null) ? $body['view'] : [];
        [$visit, $visitor, $id] = [self::id($body['visit'] ?? null), self::id($body['visitor'] ?? null), self::id($view['id'] ?? null)];
        $path = self::path($view['path'] ?? null);
        if ($visit === null || $visitor === null || $id === null || $path === null) {
            return null;
        }
        $kind = in_array($view['kind'] ?? null, self::KINDS, true) ? $view['kind'] : 'other';
        $title = self::text($view['title'] ?? null, 190);
        return new self(
            $visit,
            $visitor,
            ($body['is_returning'] ?? null) === true,
            is_array($body['arrival'] ?? null) ? self::arrival($body['arrival']) : null,
            $id,
            $path,
            match ($kind) {
                'account', 'checkout' => self::text(preg_replace('/\S*\d{3,}\S*/u', '', $title), 190), // no numbers of orders
                'search' => 'Search', // the title repeats what somebody typed
                default => $title,
            },
            $kind,
            ($view['is_missing'] ?? null) === true,
            self::number($body['seconds'] ?? null, self::MAX_SECONDS),
            self::number($body['scroll'] ?? null, 100),
            self::vitals($body['vitals'] ?? null),
            self::events($body['events'] ?? null),
            self::clicks($body['clicks'] ?? null),
        );
    }

    /** Without query and end slash; the number of an order becomes "*", because it leads to a person. */
    private static function path(mixed $value): ?string
    {
        $path = strtok(self::text($value, 1000), '?#');
        // The panel links to it: "//" and "/\" would lead to another website.
        if ($path === false || preg_match('~^/(?![/\\\\])~', $path) !== 1 || preg_match(self::NOT_COUNTED, $path) === 1) {
            return null;
        }
        return mb_substr(preg_replace('~^(/account/\w+/)[^/]+~', '$1*', rtrim($path, '/') ?: '/'), 0, 190);
    }

    private static function arrival(array $input): array
    {
        $tags = is_array($input['tags'] ?? null) ? array_intersect_key($input['tags'], array_flip(self::TAGS)) : [];
        $language = self::text($input['language'] ?? null, 40);
        return [
            'referrer' => mb_substr((string) strtok(self::text($input['referrer'] ?? null, 1000), '?#'), 0, 255),
            'tags' => array_filter(array_map(static fn (mixed $tag): string => self::text($tag, 120), $tags), static fn (string $tag): bool => $tag !== '' && preg_match(self::MAIL_ADDRESS, $tag) !== 1),
            'screen' => self::number($input['screen'] ?? null, 20_000),
            'language' => preg_match('/^([a-z]{2,3})(?:-[a-z]{4})?(?:-([a-z]{2}))?(?:-|$)/i', $language, $m) === 1 ? strtolower($m[1]) . (isset($m[2]) ? '-' . strtoupper($m[2]) : '') : '',
            'timezone' => self::text($input['timezone'] ?? null, 64),
        ];
    }

    private static function vitals(mixed $input): array
    {
        $vitals = [];
        foreach (is_array($input) ? self::VITALS : [] as $name) {
            if (is_int($input[$name] ?? null) || is_float($input[$name] ?? null)) {
                $vitals[$name] = self::number($input[$name], self::MAX_VITAL);
            }
        }
        return $vitals;
    }

    private static function events(mixed $input): array
    {
        $events = [];
        foreach (is_array($input) ? array_slice($input, 0, self::MAX_EVENTS) : [] as $event) {
            $id = is_array($event) ? self::id($event['id'] ?? null) : null;
            if ($id === null || !in_array($event['name'] ?? null, self::GOALS, true)) {
                continue;
            }
            $label = self::text($event['label'] ?? null, 190);
            $events[] = [
                'id' => $id,
                'name' => $event['name'],
                'label' => $label === '' || str_contains($label, '@') ? null : $label, // somebody typed an e-mail address into the search
                'product_id' => self::number($event['product_id'] ?? null, 2_147_483_647) ?: null,
                'order_number' => preg_match('/^[A-Z0-9-]{4,20}$/D', self::text($event['order_number'] ?? null, 40), $m) === 1 ? $m[0] : null,
            ];
        }
        return $events;
    }

    private static function clicks(mixed $input): array
    {
        $clicks = [];
        foreach (is_array($input) ? array_slice($input, 0, self::MAX_CLICKS) : [] as $click) {
            $target = is_array($click) ? preg_replace(self::MAIL_ADDRESS, '…', self::text($click['target'] ?? null, 80)) : '';
            $kind = $click['kind'] ?? null;
            if ($target !== '' && in_array($kind, ['click', 'rage', 'dead'], true)) {
                $clicks[$target] ??= ['click' => 0, 'rage' => 0, 'dead' => 0];
                $clicks[$target][$kind] = min(self::MAX_COUNT, $clicks[$target][$kind] + self::number($click['count'] ?? 1, self::MAX_COUNT));
            }
        }
        ksort($clicks, SORT_STRING); // requests that arrive together lock the rows in the same order
        return $clicks;
    }

    private static function id(mixed $value): ?string
    {
        return is_string($value) && preg_match('/^[A-Za-z0-9]{22}$/D', $value) === 1 ? $value : null;
    }

    private static function number(mixed $value, int $max): int
    {
        return is_int($value) || is_float($value) ? (int) round(max(0, min($max, $value))) : 0;
    }

    /** One line without control characters; '' for anything that is not text. */
    private static function text(mixed $value, int $max): string
    {
        return is_string($value) && mb_check_encoding($value, 'UTF-8') ? mb_substr(trim(preg_replace('/[\s\p{Cc}]+/u', ' ', $value)), 0, $max) : '';
    }
}
