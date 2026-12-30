<?php
declare(strict_types=1);

namespace Gimt\Analytics\Report;

use DateTimeImmutable;
use Gimt\Analytics\Lists;
use Gimt\Core\Db;

/** Dimension in analytics.ts: what the numbers can be split by. Aliases: s = visit_sessions, t = visit_views. */
final class Dimension
{
    /** Values as text; '' = not known. Regions and cities carry what they belong to, because names repeat: "Punjab, IN" and "Punjab, PK". */
    private const VISITS = [
        'channel' => 's.channel',
        'source' => 's.source',
        'referrer' => "COALESCE(s.referrer, '')",
        'campaign' => "COALESCE(s.campaign, '')",
        'medium' => "COALESCE(s.medium, '')",
        'term' => "COALESCE(s.term, '')",
        'content' => "COALESCE(s.content, '')",
        'landing' => 's.landing',
        'exit' => 's.exit_path',
        'country' => 's.country',
        'region' => "IF(s.region = '', '', CONCAT(s.region, ', ', s.country))",
        'city' => "IF(s.city = '', '', CONCAT_WS(', ', s.city, NULLIF(s.region, ''), s.country))",
        'language' => 's.language',
        'device' => 's.device',
        'browser' => 's.browser',
        'os' => 's.os',
        'screen' => "IF(s.screen = 0, '', s.screen)",
        'visitor' => "IF(s.is_returning, 'returning', 'new')",
        'day' => 's.day',
        'weekday' => 'WEEKDAY(s.day) + 1',
        'hour' => 'HOUR(s.started_at)',
    ];
    /** Something a visit can have several of: it then counts in several rows. */
    private const VIEWS = ['page' => 't.path', 'kind' => 't.kind', 'product' => "COALESCE(t.product_id, '')"];
    /** Most visits have none, and that is not worth a row. */
    private const OPTIONAL = ['referrer', 'campaign', 'medium', 'term', 'content', 'product'];

    public const CHANNELS = [
        'direct' => 'Direct', 'search' => 'Search engines', 'ads' => 'Advertising', 'social' => 'Social media', 'messaging' => 'Messages', 'ai' => 'AI assistants',
        'email' => 'E-mail', 'referral' => 'Other websites', 'campaign' => 'Other campaigns',
    ];
    public const KINDS = [
        'home' => 'Homepage', 'product' => 'Product pages', 'category' => 'Categories', 'listing' => 'Product lists', 'search' => 'Search', 'cart' => 'Cart', 'checkout' => 'Checkout',
        'account' => 'Customer account', 'content' => 'Articles and information', 'other' => 'Other pages',
    ];
    private const DEVICES = ['phone' => 'Phone', 'tablet' => 'Tablet', 'computer' => 'Computer'];
    /** Somebody who does not agree to be recognised is always new. */
    private const VISITORS = ['new' => 'New or not recognised', 'returning' => 'Returning'];
    private const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

    public readonly string $sql;
    /** Counted from the pages, not from the visits. */
    public readonly bool $isOfViews;
    public readonly bool $isOptional;
    /** Has an order of its own, and rows for days or hours without a visit. */
    public readonly bool $isTime;
    /** The key is the address of a page. */
    public readonly bool $isPath;

    public function __construct(public readonly string $name)
    {
        $this->sql = self::VISITS[$name] ?? self::VIEWS[$name];
        $this->isOfViews = isset(self::VIEWS[$name]);
        $this->isOptional = in_array($name, self::OPTIONAL, true);
        $this->isTime = in_array($name, ['day', 'weekday', 'hour'], true);
        $this->isPath = in_array($name, ['page', 'landing', 'exit'], true);
    }

    /** @return list<string> */
    public static function names(): array
    {
        return [...array_keys(self::VISITS), ...array_keys(self::VIEWS)];
    }

    /** Every key of a time, also without visits: a chart needs them. @return list<string> */
    public function keys(Period $period): array
    {
        if ($this->name === 'day') {
            $days = [];
            for ($day = $period->from; $day <= $period->to; $day = date('Y-m-d', strtotime("$day +1 day"))) {
                $days[] = $day;
            }
            return $days;
        }
        return array_map(strval(...), $this->name === 'hour' ? range(0, 23) : range(1, 7));
    }

    /**
     * What to show for a key: a name, and for some a second line. The titles of pages come from titles().
     *
     * @param list<string> $keys
     * @return array<string, array{string, ?string}>
     */
    public function describe(array $keys): array
    {
        $products = $this->name === 'product' ? array_column(Db::all('SELECT id, name, slug FROM products WHERE id IN (' . Db::in($keys) . ')', $keys), null, 'id') : [];
        $described = [];
        foreach ($keys as $key) {
            $described[$key] = match ($this->name) {
                'channel' => [self::CHANNELS[$key] ?? $key, null],
                'source' => [$key === '' ? 'Direct' : $key, null],
                'referrer' => [preg_replace('~^[a-z-]+://(?:www\.)?|/$~', '', $key), null],
                'kind' => [self::KINDS[$key] ?? $key, null],
                'product' => isset($products[$key]) ? [$products[$key]['name'], "/product/{$products[$key]['slug']}"] : ['Deleted product', null],
                'device' => [self::DEVICES[$key] ?? $key, null],
                'visitor' => [self::VISITORS[$key], null],
                'day' => [(new DateTimeImmutable($key))->format('M j, Y'), (new DateTimeImmutable($key))->format('l')],
                'weekday' => [self::WEEKDAYS[(int) $key - 1], null],
                'hour' => [sprintf('%02d:00 – %02d:00', $key, (int) $key + 1), null],
                default => $key === '' ? ['Not known', null] : $this->place((string) $key),
            };
        }
        return $described;
    }

    /** @param list<string> $paths @return array<string, string> address => newest title */
    public static function titles(array $paths): array
    {
        $titles = [];
        foreach (array_chunk($paths, 500) as $chunk) {
            $list = implode(' UNION ALL ', array_fill(0, count($chunk), 'SELECT ? AS path'));
            $titles += Db::pairs("SELECT p.path, COALESCE((SELECT t.title FROM visit_views t WHERE t.path = p.path ORDER BY t.day DESC, t.session_id DESC, t.id DESC LIMIT 1), '') FROM ($list) p", $chunk);
        }
        return $titles;
    }

    /** @return array{string, ?string} */
    private function place(string $key): array
    {
        $parts = explode(', ', $key);
        return match ($this->name) {
            'country' => [Lists::country($key), null],
            'region' => [implode(', ', array_slice($parts, 0, -1)), Lists::country(end($parts))],
            'city' => [$parts[0], implode(', ', [...array_slice($parts, 1, -1), Lists::country(end($parts))])],
            'language' => [Lists::language($key), null],
            'screen' => ["$key pixels wide", null],
            default => [$key, null],
        };
    }
}
