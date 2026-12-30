<?php
declare(strict_types=1);

namespace Gimt\Seo;

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Seo\Google\ChromeReport;
use Gimt\Seo\Google\Google;

/** Once a day: what visitors with Chrome measured, for the whole shop and the pages of the speed test. */
final class FieldData
{
    private const DEVICES = ['phone', 'computer'];
    /** Rows of pages that are no longer asked about. */
    private const KEPT_DAYS = 14;

    /** @return list<array{name: string, path: string}> path '' = the whole shop */
    public static function pages(): array
    {
        return [['name' => 'Whole shop', 'path' => ''], ...SpeedTests::pages()];
    }

    /** One page on one kind of device. */
    public static function step(Job $job): bool
    {
        $key = Google::pageSpeedKey();
        if ($key === '' || !Site::isPublic() || !$job->isDue()) {
            return false;
        }
        $state = $job->state();
        $waiting = $state['waiting'] ?? self::questions();
        [$path, $device] = array_shift($waiting);
        $about = $path === '' ? ['origin' => rtrim(Config::url('/'), '/')] : ['url' => Config::url($path)];
        $numbers = ChromeReport::now($about, $device, $key);
        $history = $numbers === null ? null : ChromeReport::history($about, $device, $key);
        Db::exec('REPLACE INTO seo_field_data (path, device, numbers, history, checked_at) VALUES (?, ?, ?, ?, NOW())', [$path, $device, $numbers, $history]);
        if ($waiting !== []) {
            $job->keep(['waiting' => $waiting]);
            return true;
        }
        Db::exec('DELETE FROM seo_field_data WHERE checked_at < NOW() - INTERVAL ? DAY', [self::KEPT_DAYS]);
        $job->finish('+1 day');
        return false;
    }

    /** @return list<array{string, string}> path and device */
    private static function questions(): array
    {
        $questions = [];
        foreach (self::pages() as $page) {
            foreach (self::DEVICES as $device) {
                $questions[] = [$page['path'], $device];
            }
        }
        return $questions;
    }
}
