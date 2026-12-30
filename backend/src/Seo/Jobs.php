<?php
declare(strict_types=1);

namespace Gimt\Seo;

use Gimt\Core\Logger;
use Gimt\Seo\Backlinks\BingLinks;
use Gimt\Seo\Backlinks\Checker;
use Gimt\Seo\Backlinks\VisitLinks;
use Gimt\Seo\Indexing\Inspector;
use Gimt\Seo\Rankings\Sync;
use Throwable;

/**
 * The periodic work of the suite, for cron and for the button "Do it now". Every task is cut into short steps, mostly one
 * request each, and the tasks take turns: a long one does not keep the others waiting.
 */
final class Jobs
{
    /** name => one step; it returns true when there may be more to do */
    public const STEPS = [
        'rankings' => [Sync::class, 'step'],
        'indexing' => [Inspector::class, 'step'],
        'links' => [Checker::class, 'step'],
        'bing' => [BingLinks::class, 'step'],
        'visits' => [VisitLinks::class, 'step'],
        'vitals' => [FieldData::class, 'step'],
    ];
    private const CLAIM_SECONDS = 120;

    /**
     * Works for about $seconds, on one task or on all that have something to do.
     *
     * @return int steps done
     */
    public static function run(float $seconds, ?string $only = null): int
    {
        $deadline = microtime(true) + $seconds;
        $waiting = $only === null ? array_keys(self::STEPS) : [$only];
        for ($steps = 0; $waiting !== [] && microtime(true) < $deadline; ) {
            $name = array_shift($waiting);
            if (self::step($name)) {
                $steps++;
                $waiting[] = $name;
            }
        }
        return $steps;
    }

    private static function step(string $name): bool
    {
        $job = Job::claim($name, self::CLAIM_SECONDS);
        if ($job === null) {
            return false;
        }
        try {
            return (self::STEPS[$name])($job);
        } catch (ServiceException $e) {
            $job->pause($e->isLimit ? '+30 minutes' : '+1 hour', $e->getMessage());
        } catch (Throwable $e) {
            Logger::exception($e, ['job' => "seo:$name"]);
            $job->pause('+1 hour', 'This task stopped because of an error. It is tried again in an hour; the details are in the log of the server.');
        } finally {
            $job->release();
        }
        return false;
    }
}
