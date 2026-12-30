<?php
declare(strict_types=1);

use Gimt\Admin\Common\Sales;
use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Support\Money;

/**
 * Believable visitor statistics for pictures and for tests of the interface. Replaces the statistics that are there:
 *
 *   DB_NAME=gimtstore_test_panel php tests/analytics_sample.php [visits=6000] [days=90] [seed=1]
 *
 * The database needs its tables (console migrate); products and orders are used when there are some. The same numbers
 * give the same traffic, seen from the present moment: the last visits are still going on.
 */
final class SampleTraffic
{
    private const PORTION = 2000;
    private const HOURS = [2, 1, 1, 1, 1, 2, 4, 7, 10, 13, 15, 16, 15, 14, 14, 15, 17, 19, 22, 25, 26, 22, 14, 6];
    /** weight, channel, source, referrer, medium, campaign, how many pages and orders it brings */
    private const ARRIVALS = [
        [34, 'search', 'Google', 'https://www.google.com', null, null, 1.1], [3, 'search', 'Bing', 'https://www.bing.com', null, null, 1.1], [1, 'search', 'DuckDuckGo', 'https://duckduckgo.com', null, null, 1.0],
        [20, 'direct', '', null, null, null, 1.2], [13, 'messaging', 'WhatsApp', null, null, null, 1.0], [2, 'messaging', 'Telegram', 'https://t.me', null, null, 0.8],
        [7, 'social', 'Instagram', 'https://l.instagram.com', null, null, 0.6], [4, 'social', 'Facebook', 'https://l.facebook.com', null, null, 0.6], [2, 'social', 'YouTube', 'https://www.youtube.com', null, null, 0.8],
        [5, 'ads', 'Google', 'https://www.google.com', 'cpc', 'board exams 2027', 1.3], [3, 'social', 'Instagram', 'https://l.instagram.com', 'story', 'winter sale', 0.7],
        [2, 'email', 'newsletter', null, 'email', 'winter sale', 1.6], [1, 'campaign', 'school flyer', null, 'print', 'patna schools', 1.2],
        [2, 'ai', 'ChatGPT', 'https://chatgpt.com', null, null, 1.3], [1, 'ai', 'Perplexity', 'https://www.perplexity.ai', null, null, 1.2],
        [2, 'referral', 'examprep.example', 'https://examprep.example/books', null, null, 0.9], [1, 'referral', 'patna-tutors.example', 'https://patna-tutors.example/links', null, null, 0.9],
    ];
    private const PLACES = [
        [16, 'IN', 'Bihar', 'Patna'], [6, 'IN', 'Bihar', 'Gaya'], [4, 'IN', 'Bihar', 'Muzaffarpur'], [12, 'IN', 'Uttar Pradesh', 'Lucknow'], [6, 'IN', 'Uttar Pradesh', 'Varanasi'], [4, 'IN', 'Uttar Pradesh', 'Kanpur'],
        [10, 'IN', 'Delhi', 'Delhi'], [6, 'IN', 'Rajasthan', 'Jaipur'], [5, 'IN', 'Rajasthan', 'Kota'], [6, 'IN', 'Jharkhand', 'Ranchi'], [5, 'IN', 'Madhya Pradesh', 'Bhopal'], [4, 'IN', 'West Bengal', 'Kolkata'],
        [5, 'IN', 'Maharashtra', 'Pune'], [4, 'IN', 'Karnataka', 'Bengaluru'], [3, 'IN', 'Telangana', 'Hyderabad'], [3, 'IN', 'Haryana', ''], [2, 'IN', '', ''], [1, 'NP', 'Bagmati', 'Kathmandu'], [1, 'AE', 'Dubai', 'Dubai'], [1, 'US', 'California', 'San Jose'], [1, '', '', ''],
    ];
    /** weight, device, browser, system, width, factor for loading times */
    private const DEVICES = [
        [52, 'phone', 'Chrome', 'Android', 412, 1.3], [9, 'phone', 'Samsung Internet', 'Android', 384, 1.4], [7, 'phone', 'Safari', 'iOS', 393, 0.9], [4, 'phone', 'Instagram', 'Android', 384, 1.6], [3, 'phone', 'WhatsApp', 'Android', 384, 1.4], [2, 'phone', 'UC Browser', 'Android', 360, 2.0],
        [15, 'computer', 'Chrome', 'Windows', 1536, 0.7], [3, 'computer', 'Edge', 'Windows', 1366, 0.8], [1, 'computer', 'Firefox', 'Windows', 1920, 0.8], [1, 'computer', 'Safari', 'macOS', 1470, 0.6], [2, 'tablet', 'Chrome', 'Android', 800, 1.1], [1, 'tablet', 'Safari', 'iOS', 820, 0.8],
    ];
    private const LANGUAGES = [[60, 'en-IN'], [28, 'hi-IN'], [6, 'en-US'], [3, 'en-GB'], [2, 'bn-IN'], [1, 'ta-IN']];
    private const CATEGORIES = [[8, '/category/school-books', 'School books'], [6, '/category/competitive-exams', 'Competitive exams'], [4, '/category/stationery', 'Stationery'], [2, '/category/art-supplies', 'Art supplies']];
    private const ARTICLES = [[4, '/blog/how-to-prepare-for-board-exams', 'How to prepare for board exams'], [2, '/blog/best-books-for-class-10', 'Best books for class 10'], [2, '/contact', 'Contact us'], [1, '/about', 'About us'], [1, '/policies/returns', 'Returns']];
    private const WORDS = [[9, 'ncert class 10'], [6, 'rs aggarwal'], [5, 'class 12 physics'], [4, 'geometry box'], [3, 'upsc books'], [2, 'hindi grammar'], [1, 'atlas']];
    /** What follows on a page, when somebody goes on. */
    private const NEXT = [
        'home' => [[5, 'category'], [4, 'product'], [2, 'search'], [1, 'listing'], [1, 'content']], 'category' => [[8, 'product'], [2, 'category'], [1, 'search'], [1, 'home']], 'listing' => [[8, 'product'], [2, 'category']],
        'product' => [[5, 'product'], [3, 'category'], [1, 'search'], [1, 'home']], 'search' => [[8, 'product'], [2, 'search'], [1, 'home']], 'content' => [[3, 'product'], [2, 'category'], [2, 'home'], [1, 'content']], 'account' => [[1, 'home']],
    ];
    private const CLICKED = [
        'product' => [[4, 'Add to cart'], [3, 'Description'], [2, 'Reviews'], [1, 'Buy now']], 'home' => [[4, 'School books'], [3, 'Search'], [2, 'Offers']],
        'cart' => [[4, 'Go to checkout'], [1, 'Remove']], 'checkout' => [[3, 'Place order'], [1, 'Change address']],
    ];
    private const CLICKED_IN_VAIN = ['Picture of the product', 'Free delivery', 'Class 10', 'Price'];

    /** @var list<array{int, string, string, ?int}> weight, address, title, id */
    private array $products;
    /** @var array<string, list<array{id: int, value: int}>> orders of the shop by day, each used once */
    private array $orders = [];
    private int $sessionId;
    private int $viewId;
    private array $rows = ['visit_sessions' => [], 'visit_views' => [], 'visit_events' => []];
    private array $clicks = [];
    /** @var array<string, list<string>> visitors of the day */
    private array $visitors = [];

    private function __construct(private readonly int $visits, private readonly int $days, private readonly int $now)
    {
        $products = Db::all("SELECT id, name, slug FROM products WHERE status = 'active' ORDER BY id LIMIT 40");
        $made = array_map(static fn (int $n): array => ['id' => null, 'name' => "Practice book $n", 'slug' => "practice-book-$n"], range(1, 20));
        foreach ($products === [] ? $made : $products as $n => $product) {
            $this->products[] = [(int) ceil(60 / ($n + 1)), "/product/{$product['slug']}", $product['name'], $product['id']];
        }
        foreach (Db::all('SELECT o.id, o.grand_total, DATE(o.placed_at) AS day FROM orders o WHERE ' . Sales::COUNTED . ' ORDER BY o.placed_at DESC') as $order) {
            $this->orders[$order['day']][] = ['id' => $order['id'], 'value' => Money::paise($order['grand_total'])];
        }
        [$this->sessionId, $this->viewId] = array_map(static fn (string $table): int => (Db::value("SELECT MAX(id) FROM $table") ?? 0) + 1, ['visit_sessions', 'visit_views']);
    }

    public static function fill(int $visits, int $days, int $seed): void
    {
        mt_srand($seed);
        $sample = new self($visits, $days, time());
        foreach (['visit_sessions', 'visit_clicks', 'visit_days'] as $table) {
            Db::exec("DELETE FROM $table");
        }
        Db::exec('SET unique_checks = 0, foreign_key_checks = 0'); // the numbers above are free, and it is much faster
        foreach ($sample->starts() as $i => $start) {
            $sample->visit($start);
            if ($i % self::PORTION === 0) {
                $sample->save();
            }
        }
        $sample->save();
        Db::tx(static fn () => Db::insertMany('visit_clicks', array_values($sample->clicks)));
        Db::exec('SET unique_checks = 1, foreign_key_checks = 1');
    }

    /** @return list<int> times, oldest first: more every week, most in the evening, some a moment ago */
    private function starts(): array
    {
        $weights = [];
        for ($n = $this->days - 1; $n >= 0; $n--) {
            $day = date('Y-m-d', strtotime("-$n days", $this->now));
            $weights[$day] = (0.6 + 0.4 * (1 - $n / $this->days)) * (date('N', strtotime($day)) >= 6 ? 1.2 : 1.0) * mt_rand(85, 115) / 100;
        }
        $hours = array_map(static fn (int $weight, int $hour): array => [$weight, $hour], self::HOURS, array_keys(self::HOURS));
        $starts = [];
        foreach ($weights as $day => $weight) {
            for ($i = 0, $count = (int) round($this->visits * $weight / array_sum($weights)); $i < $count; $i++) {
                $starts[] = strtotime($day) + self::pick($hours)[1] * 3600 + mt_rand(0, 3599);
            }
        }
        $starts = array_filter($starts, fn (int $start): bool => $start < $this->now - 1800);
        for ($i = 0; $i < 30; $i++) {
            $starts[] = $this->now - ($i < 14 ? mt_rand(5, 280) : mt_rand(300, 1700));
        }
        sort($starts);
        return $starts;
    }

    /** One visit from the first page to the last. */
    private function visit(int $start): void
    {
        [, $channel, $source, $referrer, $medium, $campaign, $interest] = self::pick(self::ARRIVALS);
        [, $country, $region, $city] = self::pick(self::PLACES);
        [, $device, $browser, $os, $screen, $slowness] = self::pick(self::DEVICES);
        $day = date('Y-m-d', $start);
        $known = $this->visitors[$day] ?? [];
        $isAgain = $known !== [] && self::happens(0.12);
        $visitor = $isAgain ? $known[mt_rand(0, count($known) - 1)] : self::token();
        $this->visitors = [$day => [...$known, $visitor]];
        $visit = ['id' => $this->sessionId++, 'day' => $day, 'device' => $device, 'slowness' => $slowness, 'orders' => 0, 'revenue' => 0, 'events' => 0, 'step' => 0, 'has_cart' => false, 'opened' => []];
        $kind = self::pick(match ($channel) {
            'search', 'ads', 'ai', 'referral' => [[6, 'product'], [3, 'category'], [2, 'content'], [1, 'home']],
            'social', 'messaging', 'email', 'campaign' => [[4, 'product'], [3, 'home'], [2, 'listing']],
            default => [[7, 'home'], [2, 'product'], [1, 'account']],
        })[1];
        $pages = [];
        for ($at = $start; $kind !== null && $at < $this->now && count($pages) < 25; ) {
            $page = $this->page($kind);
            $seconds = min($this->now - $at, (int) round(self::spread($kind === 'product' ? 45 : 25, 0.9)));
            $pages[] = ['path' => $page[1], 'seconds' => $seconds];
            $this->open($visit, $kind, $page, $at, $seconds);
            $at += $seconds + mt_rand(1, 4);
            $kind = $this->next($visit, $kind, $interest, count($pages));
        }
        $this->rows['visit_sessions'][] = [
            'id' => $visit['id'], 'token' => self::token(), 'visitor' => $visitor, 'day' => $day, 'started_at' => date('Y-m-d H:i:s', $start), 'last_at' => date('Y-m-d H:i:s', min($at, $this->now)), 'has_arrival' => 1,
            'is_returning' => $isAgain || self::happens(0.14), 'channel' => $channel, 'source' => $source, 'referrer' => $referrer, 'medium' => $medium, 'campaign' => $campaign, 'country' => $country, 'region' => $region, 'city' => $city,
            'device' => $device, 'browser' => $browser, 'os' => $os, 'screen' => $screen, 'language' => self::pick(self::LANGUAGES)[1], 'landing' => $pages[0]['path'], 'exit_path' => end($pages)['path'], 'views' => count($pages),
            'events' => $visit['events'], 'seconds' => array_sum(array_column($pages, 'seconds')), 'step' => $visit['step'], 'orders' => $visit['orders'], 'revenue' => $visit['revenue'],
        ];
    }

    /** @return array{int, string, string, ?int} */
    private function page(string $kind): array
    {
        return match ($kind) {
            'home' => [1, '/', 'GIMT.Store', null],
            'product' => self::happens(0.01) ? [1, '/product/an-old-address', 'Page not found', null] : self::pick($this->products),
            'category' => [...self::pick(self::CATEGORIES), null],
            'content' => [...self::pick(self::ARTICLES), null],
            'listing' => [1, '/offers', 'Offers', null],
            'account' => [1, '/account', 'My account', null],
            'checkout done' => [1, '/checkout/result', 'Thank you', null],
            default => [1, "/$kind", ucfirst($kind), null],
        };
    }

    /** Where somebody goes from here; null = away. */
    private function next(array $visit, string $kind, float $interest, int $pages): ?string
    {
        $isPhone = $visit['device'] === 'phone';
        if ($kind === 'cart') {
            return self::happens($isPhone ? 0.55 : 0.68) ? 'checkout' : (self::happens(0.4) ? 'product' : null);
        }
        if ($kind === 'checkout') {
            return self::happens($isPhone ? 0.58 : 0.72) ? 'checkout done' : null;
        }
        if ($visit['has_cart'] && $visit['step'] === 2 && self::happens(0.45)) {
            return 'cart';
        }
        return isset(self::NEXT[$kind]) && self::happens(min(0.93, ($pages === 1 ? 0.52 : 0.74) * $interest)) ? self::pick(self::NEXT[$kind])[1] : null;
    }

    private function open(array &$visit, string $kind, array $page, int $at, int $seconds): void
    {
        [, $path, $title, $product] = $page;
        $isMissing = $title === 'Page not found';
        $isMeasured = self::happens(0.85);
        $speed = static fn (float $middle): ?int => $isMeasured ? (int) round(self::spread($middle * $visit['slowness'], 0.45)) : null;
        $view = $this->viewId++;
        $this->rows['visit_views'][] = [
            'id' => $view, 'session_id' => $visit['id'], 'token' => self::token(), 'day' => $visit['day'], 'at' => date('Y-m-d H:i:s', $at), 'path' => $path, 'title' => $title, 'kind' => strtok($kind, ' '), 'product_id' => $product,
            'is_missing' => $isMissing, 'is_first' => !isset($visit['opened'][$path]), 'is_first_of_kind' => !isset($visit['opened'][strtok($kind, ' ')]), 'seconds' => $seconds, 'scroll' => min(100, max(8, (int) round(self::spread($kind === 'product' ? 48 : 60, 0.5)))),
            'lcp' => $speed(1700), 'inp' => $isMeasured && self::happens(0.7) ? $speed(110) : null, 'cls' => $isMeasured ? (int) round(self::spread(30, 1.0)) : null, 'fcp' => $speed(1100), 'ttfb' => $speed(420),
        ];
        $visit['opened'] += [$path => true, strtok($kind, ' ') => true];
        $goal = function (string $name, ?string $label = null, ?int $product = null, ?int $order = null, int $value = 0) use (&$visit, $view, $at, $seconds): void {
            $visit['events'] += (int) ($name !== 'view_item');
            $this->rows['visit_events'][] = ['session_id' => $visit['id'], 'view_id' => $view, 'token' => self::token(), 'day' => $visit['day'], 'at' => date('Y-m-d H:i:s', $at + mt_rand(0, $seconds)), 'name' => $name, 'label' => $label, 'product_id' => $product, 'order_id' => $order, 'value' => $value];
        };
        $this->click($visit, $path, $kind);
        if ($kind === 'product' && !$isMissing) {
            $visit['step'] = max(1, $visit['step']);
            $goal('view_item', product: $product);
            if (self::happens(0.13)) {
                [$visit['has_cart'], $visit['step']] = [true, max(2, $visit['step'])];
                $goal('add_to_cart', product: $product);
            }
        } elseif ($kind === 'search') {
            $goal('search', self::pick(self::WORDS)[1]);
        } elseif ($kind === 'checkout') {
            $visit['step'] = 3;
            $goal('begin_checkout');
            if (self::happens(0.8)) {
                $goal('add_payment_info', self::happens(0.6) ? 'cod' : 'online');
            }
        } elseif ($kind === 'checkout done') {
            $order = isset($this->orders[$visit['day']]) ? array_shift($this->orders[$visit['day']]) : null;
            $order ??= ['id' => null, 'value' => mt_rand(24, 180) * 1000 + 900];
            [$visit['orders'], $visit['revenue'], $visit['step']] = [1, $order['value'], 4];
            $goal('purchase', order: $order['id'], value: $order['value']);
        } elseif ($path === '/contact' && self::happens(0.3)) {
            $goal('generate_lead', 'contact');
        }
        foreach (['whatsapp_click' => 0.02, 'phone_click' => 0.005, 'newsletter' => 0.004] as $name => $chance) {
            if (self::happens($chance)) {
                $goal($name);
            }
        }
    }

    private function click(array $visit, string $path, string $kind): void
    {
        $add = function (string $target, string $what) use ($visit, $path): void {
            $row = &$this->clicks["{$visit['day']}|$path|$target|{$visit['device']}"];
            $row ??= ['day' => $visit['day'], 'path' => $path, 'target' => $target, 'device' => $visit['device'], 'clicks' => 0, 'rage' => 0, 'dead' => 0];
            $row[$what]++;
        };
        if (self::happens(0.7)) {
            $add(self::pick(self::CLICKED[$kind] ?? [[3, 'Menu'], [2, 'Search'], [1, 'Next page']])[1], 'clicks');
        }
        if (self::happens(0.05)) {
            $add(self::CLICKED_IN_VAIN[mt_rand(0, 3)], 'dead');
        }
        if (self::happens($kind === 'checkout' ? 0.05 : 0.008)) {
            $add($kind === 'checkout' ? 'Place order' : 'Menu', 'rage');
        }
    }

    private function save(): void
    {
        Db::tx(function (): void {
            foreach ($this->rows as $table => $rows) {
                Db::insertMany($table, $rows);
            }
        });
        $this->rows = array_map(static fn (): array => [], $this->rows);
    }

    private static function happens(float $chance): bool
    {
        return mt_rand(0, 9999) < $chance * 10_000;
    }

    /** One of the rows; the first value is its weight. */
    private static function pick(array $rows): array
    {
        $at = mt_rand(1, array_sum(array_column($rows, 0)));
        foreach ($rows as $row) {
            $at -= $row[0];
            if ($at <= 0) {
                break;
            }
        }
        return $row;
    }

    /** A positive number around $middle, sometimes much higher, as times on websites are. */
    private static function spread(float $middle, float $width): float
    {
        return $middle * exp($width * sqrt(-2 * log(mt_rand(1, 10_000) / 10_000)) * cos(2 * M_PI * mt_rand(0, 9999) / 10_000));
    }

    private static function token(): string
    {
        return substr(md5(mt_rand() . '-' . mt_rand()), 0, 22);
    }
}

if (realpath($argv[0]) === __FILE__) {
    if (!str_starts_with((string) getenv('DB_NAME'), 'gimtstore_test')) {
        fwrite(STDERR, "Refusing to run: DB_NAME must name a database that begins with \"gimtstore_test\". Its visitor statistics are replaced.\n");
        exit(1);
    }
    require dirname(__DIR__) . '/src/bootstrap.php';
    if (Config::str('db.name') !== getenv('DB_NAME')) {
        fwrite(STDERR, "Refusing to run: the shop would use another database.\n");
        exit(1);
    }
    $started = microtime(true);
    SampleTraffic::fill(max(1, (int) ($argv[1] ?? 6000)), min(400, max(1, (int) ($argv[2] ?? 90))), (int) ($argv[3] ?? 1));
    printf("%s: %d visits, %d pages in %.1f s\n", getenv('DB_NAME'), Db::value('SELECT COUNT(*) FROM visit_sessions'), Db::value('SELECT COUNT(*) FROM visit_views'), microtime(true) - $started);
}
