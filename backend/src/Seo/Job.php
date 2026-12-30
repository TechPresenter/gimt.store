<?php
declare(strict_types=1);

namespace Gimt\Seo;

use Gimt\Core\Db;
use Gimt\Support\Format;

/** One periodic task: when it is due, why it waits, and where it goes on. Its row in seo_jobs. */
final class Job
{
    private function __construct(public readonly string $name, private array $row)
    {
    }

    public static function find(string $name): self
    {
        $row = Db::one('SELECT * FROM seo_jobs WHERE name = ?', [$name]);
        return new self($name, $row ?? ['next_at' => date('Y-m-d H:i:s'), 'done_at' => null, 'message' => null, 'state' => null]);
    }

    /** The task for one worker alone; null while somebody else is working on it. */
    public static function claim(string $name, int $seconds): ?self
    {
        Db::exec('INSERT IGNORE INTO seo_jobs (name) VALUES (?)', [$name]);
        $claimed = Db::exec('UPDATE seo_jobs SET claimed_until = NOW() + INTERVAL ? SECOND WHERE name = ? AND (claimed_until IS NULL OR claimed_until < NOW())', [$seconds, $name]);
        return $claimed === 0 ? null : self::find($name);
    }

    public function isDue(): bool
    {
        return $this->row['next_at'] <= date('Y-m-d H:i:s');
    }

    /** Something went wrong and it is not yet time to try again. */
    public function isPaused(): bool
    {
        return $this->row['message'] !== null && !$this->isDue();
    }

    public function state(): array
    {
        return Format::json($this->row['state']);
    }

    /** Remembers where to go on; there is more to do right away. */
    public function keep(array $state): void
    {
        $this->save(['state' => $state, 'message' => null]);
    }

    /** @param string $next for strtotime(): "+1 day" */
    public function finish(string $next, array $state = []): void
    {
        $this->save(['state' => $state, 'message' => null, 'done_at' => date('Y-m-d H:i:s'), 'next_at' => date('Y-m-d H:i:s', strtotime($next))]);
    }

    /** @param string $until for strtotime() */
    public function pause(string $until, string $message): void
    {
        $this->save(['message' => mb_substr($message, 0, 500), 'next_at' => date('Y-m-d H:i:s', strtotime($until))]);
    }

    /** Lets the task run with the next step, for "do it now". */
    public function wake(): void
    {
        $this->save(['message' => null, 'next_at' => date('Y-m-d H:i:s')]);
    }

    /** SeoSync */
    public function describe(): array
    {
        return [
            'done_at' => Format::iso($this->row['done_at']),
            'next_at' => Format::iso($this->row['next_at']),
            'message' => $this->row['message'],
        ];
    }

    public function release(): void
    {
        Db::update('seo_jobs', ['claimed_until' => null], ['name' => $this->name]);
    }

    private function save(array $fields): void
    {
        Db::update('seo_jobs', $fields, ['name' => $this->name]);
        $this->row = array_map(static fn (mixed $value): mixed => is_array($value) ? json_encode($value, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR) : $value, $fields) + $this->row;
    }
}
