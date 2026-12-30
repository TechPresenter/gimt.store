<?php
declare(strict_types=1);

namespace Gimt\Admin\Appearance;

use Gimt\Admin\Common\ContentChange;
use Gimt\Admin\Integrations\SuperAdmin;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Messaging\WhatsApp;
use Gimt\Support\Audit;
use Gimt\Support\Features;
use Gimt\Support\Format;
use Gimt\Support\Integrations;
use Gimt\Support\Permissions;
use Gimt\Support\Search\SearchIndexer;
use Gimt\Support\Settings;

/** /admin/features: the switches of config/features.php, their history and the notice of the closed shop. */
final class FeatureController
{
    public const LOCKED = 'Only a Super Admin can switch this.';
    private const HISTORY = 50;
    private const CONFIRM = ['confirm' => 'array|max:200', 'confirm.*' => 'string|max:40'];

    /** FeatureCenter in appearance.ts */
    public function show(Request $request): Response
    {
        $changed = array_column(Db::all('SELECT s.feature_key, s.changed_at, u.name FROM feature_switches s LEFT JOIN users u ON u.id = s.user_id'), null, 'feature_key');
        $features = Features::all();
        $canEdit = Permissions::can($request->admin['role'], 'features', 'edit');
        $describe = static function (string $key) use ($features, $changed, $request): array {
            $feature = $features[$key];
            $state = Features::state($key);
            return [
                'key' => $key,
                'label' => $feature['label'],
                'when_off' => $feature['when_off'],
                'icon' => $feature['icon'],
                'on' => $state['on'],
                'devices' => $feature['devices'] ? $state['devices'] : null,
                'critical' => $feature['critical'],
                'requires' => $feature['requires'],
                'affects' => Features::atStake($key),
                'managed_in' => $feature['managed'] === null ? null : array_combine(['label', 'href'], $feature['managed']),
                'locked' => self::isLocked($request, $key) ? self::LOCKED : null,
                'changed_at' => Format::iso($changed[$key]['changed_at'] ?? null),
                'changed_by' => $changed[$key]['name'] ?? null,
            ];
        };
        $config = Features::config();
        return Response::json([
            'groups' => array_map(
                static fn (string $key, array $group): array => ['key' => $key, 'label' => $group['label'], 'icon' => $group['icon'], 'features' => array_map($describe, $group['keys'])],
                array_keys($config['groups']),
                array_values($config['groups']),
            ),
            'presets' => array_map(
                static fn (string $key, array $preset): array => ['key' => $key, 'label' => $preset[0], 'description' => $preset[1], 'changes' => self::preset($preset[2])],
                array_keys($config['presets']),
                array_values($config['presets']),
            ),
            'maintenance' => Features::notice(),
            'can_edit' => $canEdit,
        ]);
    }

    /** PUT {changes?: {key: {on?, devices?}}, confirm?: list<key>, maintenance?: {title, text, until}} */
    public function update(Request $request): Response
    {
        $input = $request->validate(self::CONFIRM);
        $wanted = self::changes($request->body()['changes'] ?? []);
        $notice = $request->body()['maintenance'] ?? null;
        if ($notice !== null) {
            SuperAdmin::required($request, 'Only a Super Admin can change this notice.');
        }
        $keys = Db::tx(static function () use ($request, $wanted, $notice, $input): array {
            if (is_array($notice) && Settings::update(['maintenance' => $notice]) !== []) {
                Audit::log($request, 'features.notice', 'feature', 'shop_open', 'Changed the notice for the time the shop is closed');
            }
            return self::apply($request, $wanted, $input['confirm'] ?? []);
        });
        self::published($keys);
        return $this->show($request);
    }

    /** FeatureChange[], newest first */
    public function history(Request $request): Response
    {
        return Response::json(array_map(static function (array $row) use ($request): array {
            $changes = Format::json($row['changes']);
            return [
                'id' => $row['id'],
                'changes' => array_map(static fn (array $change): array => ['label' => Features::all()[$change['key']]['label'] ?? $change['key']] + $change, $changes),
                'changed_at' => Format::iso($row['created_at']),
                'changed_by' => $row['name'],
                'can_undo' => self::canUndo($changes) && array_filter($changes, static fn (array $change): bool => self::isLocked($request, $change['key'])) === [],
            ];
        }, Db::all('SELECT c.id, c.changes, c.created_at, u.name FROM feature_changes c LEFT JOIN users u ON u.id = c.user_id ORDER BY c.id DESC LIMIT ' . self::HISTORY)));
    }

    /** POST /admin/features/history/{id}/undo {confirm?: list<key>}: critical switches that go off with it are confirmed as in PUT */
    public function undo(Request $request, int $id): Response
    {
        ['confirm' => $confirmed] = $request->validate(self::CONFIRM);
        $keys = Db::tx(static function () use ($request, $id, $confirmed): array {
            $changes = Format::json(Db::value('SELECT changes FROM feature_changes WHERE id = ?', [$id]) ?? throw ApiException::notFound('This change no longer exists.'));
            if (!self::canUndo($changes)) {
                throw ApiException::conflict('These switches have been changed again since. Please set them by hand.');
            }
            $back = [];
            foreach ($changes as $change) {
                $back[$change['key']] = ['on' => $change['from']] + (isset($change['devices']) ? ['devices' => $change['devices']['from']] : []);
            }
            return self::apply($request, $back, $confirmed ?? []);
        });
        self::published($keys);
        return $this->show($request);
    }

    /** Is it a switch for Super Admins, and this person none? */
    public static function isLocked(Request $request, string $key): bool
    {
        return (Features::all()[$key]['super'] ?? true) && !SuperAdmin::is($request);
    }

    // ── Internals ───────────────────────────────────────────

    /**
     * Writes what really changes, with its history. Call inside a transaction.
     *
     * @param array<string, array{on?: bool, devices?: string}> $wanted
     * @param list<string> $confirmed critical switches that may go off
     * @return list<string> the changed switches
     */
    private static function apply(Request $request, array $wanted, array $confirmed): array
    {
        Db::all('SELECT feature_key FROM feature_switches FOR UPDATE');
        Settings::flush();
        self::checkPayment($wanted);
        $log = $words = [];
        foreach ($wanted as $key => $change) {
            $feature = Features::all()[$key];
            $now = Features::state($key);
            $new = $change + $now;
            if ($new === $now || ($new['on'] === $now['on'] && $new['devices'] === $now['devices'])) {
                continue;
            }
            if (self::isLocked($request, $key)) {
                throw ApiException::forbidden("Only a Super Admin can switch “{$feature['label']}”.");
            }
            if ($now['on'] && !$new['on'] && $feature['critical'] && !in_array($key, $confirmed, true)) {
                throw ApiException::validation(['confirm' => "Please confirm that you want to switch off “{$feature['label']}”. {$feature['when_off']}"], "Switching off “{$feature['label']}” has to be confirmed.");
            }
            if ($feature['managed'] !== null) {
                self::switchManaged($key, $new['on']);
            } else {
                Db::exec(
                    'INSERT INTO feature_switches (feature_key, is_on, devices, user_id) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE is_on = VALUES(is_on), devices = VALUES(devices), user_id = VALUES(user_id), changed_at = NOW()',
                    [$key, $new['on'], $new['devices'], $request->admin['id']],
                );
            }
            $log[] = ['key' => $key, 'from' => $now['on'], 'to' => $new['on']] + ($new['devices'] === $now['devices'] ? [] : ['devices' => ['from' => $now['devices'], 'to' => $new['devices']]]);
            $words[] = "{$feature['label']}: " . ($new['on'] === $now['on'] ? 'other devices' : ($new['on'] ? 'on' : 'off'));
        }
        if ($log === []) {
            return [];
        }
        Db::insert('feature_changes', ['changes' => $log, 'user_id' => $request->admin['id']]);
        Audit::log($request, 'features.update', 'feature', null, 'Website features: ' . implode(', ', $words), ['changes' => $log]);
        return array_column($log, 'key');
    }

    /** A shop that sells needs at least one way to pay. */
    private static function checkPayment(array $wanted): void
    {
        [$sells, $cod, $online] = array_map(static fn (string $key): bool => $wanted[$key]['on'] ?? Features::state($key)['on'], ['buying', 'cod', 'online_payment']);
        if ($sells && !$cod && !$online && array_intersect_key($wanted, ['buying' => 1, 'cod' => 1, 'online_payment' => 1]) !== []) {
            throw ApiException::conflict('Nobody could pay then. Leave online payment or cash on delivery on, or switch off “Buying in the shop”.');
        }
    }

    /** @param list<string> $keys */
    private static function published(array $keys): void
    {
        ContentChange::published();
        if (in_array('ebooks', $keys, true)) {
            SearchIndexer::update(Db::column("SELECT id FROM products WHERE type = 'digital'"));
        }
        if (in_array('whatsapp_updates', $keys, true) && Features::on('whatsapp_updates')) {
            WhatsApp::resume();
        }
    }

    private static function switchManaged(string $key, bool $on): void
    {
        match ($key) {
            'cod' => Settings::update(['cod_enabled' => $on]),
            'online_payment' => Integrations::toggle('cashfree', $on),
            'whatsapp_updates' => Integrations::toggle('snapkio', $on),
        };
    }

    /** Only while everything still is as that change left it. */
    private static function canUndo(array $changes): bool
    {
        foreach ($changes as $change) {
            $now = isset(Features::all()[$change['key']]) ? Features::state($change['key']) : null;
            if ($now === null || $now['on'] !== $change['to'] || ($now['devices'] !== ($change['devices']['to'] ?? $now['devices']))) {
                return false;
            }
        }
        return true;
    }

    /** @return array<string, array{on?: bool, devices?: string}> */
    private static function changes(mixed $input): array
    {
        $errors = $changes = [];
        foreach (is_array($input) ? $input : [] as $key => $change) {
            $feature = Features::all()[$key] ?? null;
            $change = is_array($change) ? array_intersect_key($change, ['on' => 1, 'devices' => 1]) : [];
            $errors += match (true) {
                $feature === null => ["changes.$key" => 'This switch does not exist.'],
                isset($change['on']) && !is_bool($change['on']) => ["changes.$key.on" => 'Choose on or off.'],
                isset($change['devices']) && !$feature['devices'] => ["changes.$key.devices" => 'This switch covers all devices.'],
                isset($change['devices']) && !in_array($change['devices'], Features::DEVICES, true) => ["changes.$key.devices" => 'Choose computers, tablets, phones or a mix of them.'],
                default => [],
            };
            $changes[$key] = array_filter($change, static fn (mixed $value): bool => $value !== null);
        }
        if ($errors !== []) {
            throw ApiException::validation($errors);
        }
        return $changes;
    }

    /** "*" in a preset: every switch but those of Super Admins. So no set opens or closes the shop or its sign-in, or touches what is managed elsewhere. @return array<string, bool> */
    private static function preset(array $changes): array
    {
        $open = array_filter(Features::all(), static fn (array $feature): bool => !$feature['super']);
        $all = $changes['*'] ?? null;
        unset($changes['*']);
        return $changes + ($all === null ? [] : array_fill_keys(array_keys($open), $all));
    }
}
