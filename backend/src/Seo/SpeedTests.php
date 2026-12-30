<?php
declare(strict_types=1);

namespace Gimt\Seo;

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Seo\Google\Google;
use Gimt\Seo\Google\GoogleException;
use Gimt\Seo\Google\PageSpeed;
use Gimt\Store\Content\Design;
use Gimt\Store\Seo\Sitemap;
use Throwable;

/**
 * Speed tests with PageSpeed Insights. A test takes up to two minutes, longer than a browser waits: it is queued, then
 * done by whoever comes first, the admin page or cron. Results stay for the history.
 */
final class SpeedTests
{
    /** A test that has run longer than this was interrupted. */
    private const LOST_AFTER_MINUTES = 5;

    /** One page of each kind: they share their design, so one stands for all. @return list<array{name: string, path: string}> */
    public static function templates(): array
    {
        $first = static fn (string $sql): ?string => Db::value($sql);
        $sitemap = Sitemap::data();
        $landing = Design::pages()[0]['slug'] ?? null;
        $best = $first("SELECT CONCAT('/product/', slug) FROM products WHERE status = 'active' ORDER BY sold_count DESC, id LIMIT 1");
        return array_values(array_filter([
            ['name' => 'Homepage', 'path' => '/'],
            ['name' => 'Product page', 'path' => $best],
            ['name' => 'Category page', 'path' => $sitemap['categories'][0]['path'] ?? null],
            ['name' => 'All products', 'path' => '/shop'],
            ['name' => 'Exam page', 'path' => $first("SELECT CONCAT('/exam/', slug) FROM terms WHERE type = 'exam' AND is_active = 1 ORDER BY sort_order, id LIMIT 1")],
            ['name' => 'Blog article', 'path' => $sitemap['posts'][0]['path'] ?? null],
            ['name' => 'Landing page', 'path' => $landing === null ? null : "/p/$landing"],
        ], static fn (array $page): bool => $page['path'] !== null));
    }

    /** The pages of templates(), then others that staff have tested. @return list<array{name: string, path: string}> */
    public static function pages(): array
    {
        $names = array_column(self::templates(), 'name', 'path');
        $others = Db::column('SELECT path FROM seo_speed_tests GROUP BY path ORDER BY MAX(id) DESC LIMIT 20');
        return array_map(static fn (string $path): array => ['name' => $names[$path] ?? 'Other page', 'path' => $path], array_values(array_unique([...array_keys($names), ...$others])));
    }

    /** Queues a test, or returns the one that is waiting already. */
    public static function queue(string $path, string $strategy): int
    {
        return Db::value("SELECT id FROM seo_speed_tests WHERE path = ? AND strategy = ? AND status IN ('queued', 'running') LIMIT 1", [$path, $strategy])
            ?? Db::insert('seo_speed_tests', ['path' => $path, 'strategy' => $strategy]);
    }

    /** Runs a queued test. Does nothing when somebody else has taken it. */
    public static function run(int $id): void
    {
        self::dropLost();
        if (Db::exec("UPDATE seo_speed_tests SET status = 'running', started_at = NOW() WHERE id = ? AND status = 'queued'", [$id]) === 0) {
            return;
        }
        $test = Db::one('SELECT path, strategy FROM seo_speed_tests WHERE id = ?', [$id]);
        try {
            $result = ['status' => 'done'] + PageSpeed::test(Config::url($test['path']), $test['strategy'], Google::pageSpeedKey());
        } catch (GoogleException $e) {
            $result = ['status' => 'failed', 'message' => mb_substr($e->getMessage(), 0, 255)];
        } catch (Throwable $e) {
            Db::update('seo_speed_tests', ['status' => 'failed', 'message' => 'The test was interrupted.', 'finished_at' => date('Y-m-d H:i:s')], ['id' => $id]);
            throw $e;
        }
        Db::update('seo_speed_tests', $result + ['finished_at' => date('Y-m-d H:i:s')], ['id' => $id]);
    }

    /** For cron: the next waiting test. Once a week, with a key and a public address, every kind of page is tested again. */
    public static function next(): bool
    {
        if (Site::isPublic() && Google::pageSpeedKey() !== '' && Db::value("SELECT COUNT(*) FROM seo_speed_tests WHERE path = '/' AND created_at > NOW() - INTERVAL 7 DAY") === 0) {
            foreach (self::templates() as $page) {
                self::queue($page['path'], 'mobile');
            }
        }
        $id = Db::value("SELECT id FROM seo_speed_tests WHERE status = 'queued' ORDER BY id LIMIT 1");
        if ($id !== null) {
            self::run($id);
        }
        return $id !== null;
    }

    /** Tests whose server or browser went away. */
    public static function dropLost(): void
    {
        Db::exec(
            "UPDATE seo_speed_tests SET status = 'failed', message = 'The test was interrupted. Start it again.', finished_at = NOW() WHERE status = 'running' AND started_at < NOW() - INTERVAL ? MINUTE",
            [self::LOST_AFTER_MINUTES],
        );
    }
}
