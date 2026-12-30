<?php
declare(strict_types=1);

namespace Gimt\Email;

use Gimt\Core\Db;
use Gimt\Support\Audit;
use Gimt\Support\Format;

/** The look all mails share, and the limits that protect customers. Stored in email_settings. */
final class Brand
{
    /** @var array<string, array> */
    private static array $loaded = [];

    /** @return array<string, mixed> every field of config/email.php "brand" */
    public static function look(): array
    {
        return self::load('brand');
    }

    /** @return array{quiet: bool, quiet_from: string, quiet_to: string, weekly_cap: int, credit_days: int} */
    public static function rules(): array
    {
        return self::load('rules');
    }

    /** @param 'brand'|'rules' $name */
    public static function save(string $name, array $values, ?int $userId): array
    {
        $before = self::load($name);
        $clean = self::check($name, $values + $before);
        Audit::compare($before, $clean);
        Db::exec('INSERT INTO email_settings (name, value, updated_by) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value), updated_by = VALUES(updated_by)', [$name, $clean, $userId]);
        self::flush();
        Db::afterCommit(self::flush(...));
        return $clean;
    }

    /** Checks a look that is only being tried out in the editor. */
    public static function check(string $name, array $values): array
    {
        $fields = new Fields();
        $clean = $fields->object(Schema::get($name), $values);
        $fields->assert();
        return $clean;
    }

    public static function flush(): void
    {
        self::$loaded = [];
    }

    private static function load(string $name): array
    {
        return self::$loaded[$name] ??= (static function () use ($name): array {
            $stored = Format::json(Db::value('SELECT value FROM email_settings WHERE name = ?', [$name]));
            // A field added later starts with its default; a stored value always passed check().
            return array_intersect_key($stored, array_flip(array_column(Schema::get($name), 'key'))) + array_column(Schema::get($name), 'default', 'key');
        })();
    }
}
