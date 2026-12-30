<?php
declare(strict_types=1);

namespace Gimt\Admin\Integrations;

use Gimt\Admin\Common\ListQuery;
use Gimt\Core\ApiException;
use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Core\RateLimiter;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Messaging\Snapkio;
use Gimt\Messaging\SnapkioException;
use Gimt\Messaging\WebhookController;
use Gimt\Messaging\WhatsApp;
use Gimt\Messaging\WhatsAppEvents;
use Gimt\Support\Audit;
use Gimt\Support\Format;
use Gimt\Support\Integrations;
use Gimt\Support\Phone;
use Gimt\Support\Settings;

/** /admin/whatsapp: the Snapkio account, one rule per event, the message log, consent and opt-outs. */
final class WhatsAppController
{
    private const SECRETS = ['api_key', 'webhook_secret'];
    private const TEMPLATES = 'whatsapp:templates';
    private const TEMPLATE_RULES = ['template' => 'required|string|max:190', 'language' => 'required|string|max:15'];

    /** WhatsAppOverview in admin.ts */
    public function show(Request $request): Response
    {
        $config = (Integrations::row('snapkio') ?? ['config' => []])['config'];
        $last = Db::one('SELECT type, created_at FROM whatsapp_webhooks ORDER BY created_at DESC LIMIT 1');
        $messages = Db::one(
            "SELECT COALESCE(SUM(status = 'queued'), 0) AS waiting, COALESCE(SUM(status = 'sent' AND sent_at >= CURDATE()), 0) AS sent_today,
                    COALESCE(SUM(status = 'sent' AND created_at > NOW() - INTERVAL 7 DAY), 0) AS sent, COALESCE(SUM(status = 'failed' AND created_at > NOW() - INTERVAL 7 DAY), 0) AS failed,
                    COALESCE(SUM(status = 'skipped' AND created_at > NOW() - INTERVAL 7 DAY), 0) AS skipped FROM whatsapp_outbox WHERE purpose <> 'test'",
        );
        $consents = Db::one("SELECT COALESCE(SUM(whatsapp_opt_in), 0) AS orders, COALESCE(SUM(whatsapp_marketing_opt_in), 0) AS marketing FROM users WHERE role = 'customer' AND phone IS NOT NULL");
        return Response::json([
            'connection' => Integrations::describe('snapkio', self::SECRETS, SuperAdmin::is($request)),
            'settings' => ['phone_number_id' => $config['phone_number_id'] ?? '', 'staff_phones' => $config['staff_phones'] ?? []],
            'webhook' => [
                'url' => Config::webhook('snapkio'),
                'is_reachable' => str_starts_with(Config::webhook('snapkio'), 'https://'),
                'last' => $last === null ? null : ['at' => Format::iso($last['created_at']), 'type' => $last['type']],
                'refused_at' => Format::iso(FileCache::get(WebhookController::REFUSED)),
            ],
            'messages' => array_map('intval', $messages),
            'consents' => array_map('intval', $consents) + ['opt_outs' => Db::value('SELECT COUNT(*) FROM whatsapp_opt_outs')],
            'active_rules' => Db::value('SELECT COUNT(*) FROM whatsapp_rules WHERE is_active = 1'),
        ]);
    }

    // ── Connection (resource "settings") ────────────────────

    public function connect(Request $request): Response
    {
        SuperAdmin::required($request);
        $input = $request->validate([
            'api_key' => 'raw|max:200',
            'webhook_secret' => 'raw|max:200',
            'phone_number_id' => 'required|string|max:36',
            'staff_phones' => 'array|max:5',
            'staff_phones.*' => 'required|phone',
            'is_active' => 'bool',
        ]);
        $secrets = self::secrets($input);
        if ($secrets['api_key'] === '') {
            throw ApiException::validation(['api_key' => 'Enter the API key from Snapkio.']);
        }
        if (!preg_match('/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i', $input['phone_number_id'])) {
            throw ApiException::validation(['phone_number_id' => 'This is not a sending number ID. It has 36 characters, for example 1f0c2d3e-4a5b-6c7d-8e9f-0a1b2c3d4e5f.']);
        }
        $config = [
            'phone_number_id' => strtolower($input['phone_number_id']),
            'staff_phones' => array_values(array_unique(array_map(Phone::e164(...), $input['staff_phones']))),
        ];
        $changed = array_keys(array_filter(['API key' => trim((string) $input['api_key']) !== '', 'webhook secret' => trim((string) $input['webhook_secret']) !== '']));
        Db::tx(static function () use ($request, $input, $config, $secrets, $changed): void {
            Integrations::save('snapkio', $config, $secrets, $input['is_active']);
            Audit::log($request, 'integration.update', 'integration', 'snapkio', 'Saved the WhatsApp connection' . ($input['is_active'] ? '' : ' (switched off)') . ($changed === [] ? '' : ' with a new ' . implode(' and ', $changed)), ['phone_number_id' => $config['phone_number_id'], 'staff_numbers' => count($config['staff_phones'])]);
        });
        FileCache::forget(self::TEMPLATES);
        WhatsApp::resume();
        return $this->show($request);
    }

    public function disconnect(Request $request): Response
    {
        SuperAdmin::required($request);
        Db::tx(static function () use ($request): void {
            Integrations::remove('snapkio');
            Audit::log($request, 'integration.delete', 'integration', 'snapkio', 'Removed the WhatsApp connection and its keys');
        });
        FileCache::forget(self::TEMPLATES);
        return $this->show($request);
    }

    /** POST …/check {api_key?}: the typed key, or the stored one */
    public function check(Request $request): Response
    {
        SuperAdmin::required($request);
        $key = self::secrets($request->validate(['api_key' => 'raw|max:200']))['api_key'];
        if ($key === '') {
            throw ApiException::validation(['api_key' => 'Enter the API key from Snapkio.']);
        }
        RateLimiter::hit('check-snapkio', (string) $request->admin['id'], 20, 600);
        $result = (new Snapkio($key))->check();
        if ($key === (Integrations::row('snapkio')['secrets']['api_key'] ?? '')) {
            Integrations::checked('snapkio', $result['ok'], $result['message']);
        }
        return Response::json($result);
    }

    // ── Messages (resource "marketing") ─────────────────────

    /** GET …/templates ?refresh=1 */
    public function templates(Request $request): Response
    {
        $key = Integrations::snapkio()['api_key'];
        if ($key === '') {
            throw ApiException::conflict('Connect Snapkio first. Then your templates appear here.');
        }
        if ($request->bool('refresh')) {
            RateLimiter::hit('snapkio-templates', (string) $request->admin['id'], 10, 60);
            FileCache::forget(self::TEMPLATES);
        }
        try {
            return Response::json(FileCache::remember(self::TEMPLATES, 600, static fn (): array => (new Snapkio($key))->templates()));
        } catch (SnapkioException $e) {
            throw ApiException::conflict('The templates could not be loaded. ' . $e->getMessage());
        }
    }

    /** WhatsAppRule[] in admin.ts, one per event, whether set up or not */
    public function rules(Request $request): Response
    {
        $rules = array_column(Db::all('SELECT * FROM whatsapp_rules'), null, 'event');
        return Response::json(array_map(static fn (string $event, array $definition): array => self::rule($event, $definition, $rules[$event] ?? null), array_keys(WhatsAppEvents::all()), WhatsAppEvents::all()));
    }

    /** PUT …/rules/{event} */
    public function saveRule(Request $request, string $event): Response
    {
        $definition = self::definition($event);
        $input = $request->validate([
            'is_active' => 'bool',
            'template' => 'string|max:190',
            'language' => 'required|string|max:15',
            'params' => 'array|max:20',
            'params.*.type' => 'required|in:value,text',
            'params.*.value' => 'required|string|max:200',
            'delay_hours' => $definition['delay'] === null ? 'int' : 'required|int|min:1|max:720',
        ]);
        $errors = [];
        if ($input['is_active'] && $input['template'] === null) {
            $errors['template'] = 'Choose the approved template first.';
        }
        if (!preg_match('/^[a-z]{2,3}(_[A-Za-z]{2,4})?$/', $input['language'])) {
            $errors['language'] = 'Use the code of the template, for example en or en_US.';
        }
        foreach ($input['params'] as $index => $param) {
            if ($param['type'] === 'value' && !in_array($param['value'], $definition['values'], true)) {
                $errors["params.$index.value"] = 'This event does not have this value.';
            }
        }
        if ($errors !== []) {
            throw ApiException::validation($errors);
        }
        $row = [
            'is_active' => $input['is_active'],
            'template' => $input['template'] ?? '',
            'language' => $input['language'],
            'params' => $input['params'],
            'delay_hours' => $definition['delay'] === null ? null : $input['delay_hours'],
        ];
        Db::tx(static function () use ($request, $event, $definition, $row): void {
            $before = Db::one('SELECT is_active, template, language, params, delay_hours FROM whatsapp_rules WHERE event = ?', [$event]) ?? [];
            Audit::compare(['is_active' => (bool) ($before['is_active'] ?? false), 'params' => Format::json($before['params'] ?? null)] + $before, $row);
            Db::exec(
                'INSERT INTO whatsapp_rules (event, is_active, template, language, params, delay_hours) VALUES (?, ?, ?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE is_active = VALUES(is_active), template = VALUES(template), language = VALUES(language), params = VALUES(params), delay_hours = VALUES(delay_hours)',
                [$event, ...array_values($row)],
            );
            Audit::log($request, 'whatsapp.rule', 'whatsapp', $event, "WhatsApp message \"{$definition['label']}\" " . ($row['is_active'] ? "on, template {$row['template']}" : 'off'));
        });
        return Response::json(self::rule($event, $definition, Db::one('SELECT * FROM whatsapp_rules WHERE event = ?', [$event])));
    }

    /** POST …/test {event?, template, language, params, phone} sends one message with example values. */
    public function test(Request $request): Response
    {
        $input = $request->validate(self::TEMPLATE_RULES + [
            'event' => 'string|max:40',
            'params' => 'array|max:20',
            'params.*.type' => 'required|in:value,text',
            'params.*.value' => 'required|string|max:200',
            'phone' => 'required|phone',
        ]);
        if ($input['event'] !== null) {
            self::definition($input['event']);
        }
        if (!Settings::whatsappConfigured()) {
            throw ApiException::conflict('Connect Snapkio first.');
        }
        RateLimiter::hit('whatsapp-test', (string) $request->admin['id'], 10, 600);
        $samples = array_map(static fn (array $value): string => $value[1], WhatsAppEvents::VALUES);
        $result = WhatsApp::test($input['phone'], $input['template'], $input['language'], WhatsApp::body($input['params'], $samples), $request->admin['id'], $input['event']);
        Audit::log($request, 'whatsapp.test', 'whatsapp', null, "Sent the test message {$input['template']} to {$input['phone']}" . ($result['ok'] ? '' : ', which failed'));
        return Response::json($result);
    }

    /** GET …/log ?status= &event= &q= &from= &to= */
    public function log(Request $request): Response
    {
        $events = WhatsAppEvents::all();
        return ListQuery::from($request)
            ->search('w.phone', 'w.template', 'u.name', 'o.order_number')
            ->filter('w.status', $request->enum('status', ['queued', 'sent', 'failed', 'skipped']))
            ->filter('w.event', $request->enum('event', array_keys($events)))
            ->dates('w.created_at')
            ->sort(['newest' => 'w.id DESC'], 'newest')
            ->respond('w.*, u.name AS user_name, o.order_number', 'whatsapp_outbox w LEFT JOIN users u ON u.id = w.user_id LEFT JOIN orders o ON o.id = w.order_id', static fn (array $row): array => [
                'id' => $row['id'],
                'label' => $row['purpose'] === 'test' ? 'Test message' : $events[$row['event']]['label'] ?? 'Campaign',
                'purpose' => $row['purpose'],
                'phone' => $row['phone'],
                'customer' => $row['user_id'] === null || in_array($row['purpose'], ['test', 'staff'], true) ? null : ['id' => $row['user_id'], 'name' => $row['user_name']],
                'order' => $row['order_id'] === null ? null : ['id' => $row['order_id'], 'order_number' => $row['order_number']],
                'template' => $row['template'],
                'language' => $row['language'],
                'body' => json_decode($row['body'], true),
                'status' => $row['status'],
                'reason' => $row['reason'],
                'attempts' => $row['attempts'],
                'can_retry' => $row['status'] === 'failed' && $row['purpose'] !== 'test',
                'next_at' => $row['status'] === 'queued' ? Format::iso($row['next_at']) : null,
                'sent_at' => Format::iso($row['sent_at']),
                'created_at' => Format::iso($row['created_at']),
            ]);
    }

    /** POST …/log/{id}/retry */
    public function retry(Request $request, int $id): Response
    {
        Db::tx(static function () use ($request, $id): void {
            if (!WhatsApp::retry($id)) {
                throw ApiException::conflict('Only a failed message can be sent again.');
            }
            Audit::log($request, 'whatsapp.retry', 'whatsapp', $id, 'Queued a failed WhatsApp message again');
        });
        return Response::json(['message' => 'The message goes out within a minute.']);
    }

    // ── Consent ─────────────────────────────────────────────

    /** GET …/consents ?kind= &q= : every yes and no, newest first */
    public function consents(Request $request): Response
    {
        return ListQuery::from($request)
            ->search('c.phone', 'u.name', 'c.source')
            ->filter('c.kind', $request->enum('kind', ['orders', 'marketing']))
            ->sort(['newest' => 'c.id DESC'], 'newest')
            ->respond('c.*, u.name AS user_name', 'whatsapp_consents c LEFT JOIN users u ON u.id = c.user_id', static fn (array $row): array => [
                'id' => $row['id'],
                'phone' => $row['phone'],
                'customer' => $row['user_id'] === null ? null : ['id' => $row['user_id'], 'name' => $row['user_name']],
                'kind' => $row['kind'],
                'is_granted' => (bool) $row['is_granted'],
                'source' => $row['source'],
                'created_at' => Format::iso($row['created_at']),
            ]);
    }

    /** GET …/opt-outs ?q= */
    public function optOuts(Request $request): Response
    {
        return ListQuery::from($request)
            ->search('x.phone', 'x.note')
            ->sort(['newest' => 'x.created_at DESC, x.phone'], 'newest')
            ->respond('x.*, u.name AS staff_name', 'whatsapp_opt_outs x LEFT JOIN users u ON u.id = x.created_by', static fn (array $row): array => [
                'phone' => $row['phone'],
                'note' => $row['note'],
                'added_by' => $row['staff_name'],
                'created_at' => Format::iso($row['created_at']),
            ]);
    }

    /** POST …/opt-outs {phone, note?} */
    public function addOptOut(Request $request): Response
    {
        $input = $request->validate(['phone' => 'required|phone', 'note' => 'string|max:200']);
        $phone = Phone::e164($input['phone']);
        Db::tx(static function () use ($request, $input, $phone): void {
            Db::exec('INSERT INTO whatsapp_opt_outs (phone, note, created_by) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE note = VALUES(note)', [$phone, $input['note'], $request->admin['id']]);
            Audit::log($request, 'whatsapp.opt_out', 'whatsapp', $phone, "Put $phone on the WhatsApp opt-out list");
        });
        return Response::json(['message' => "$phone gets no more WhatsApp messages."], status: 201);
    }

    /** DELETE …/opt-outs/{phone} */
    public function removeOptOut(Request $request, string $phone): Response
    {
        Db::tx(static function () use ($request, $phone): void {
            if (Db::delete('whatsapp_opt_outs', ['phone' => $phone]) === 0) {
                throw ApiException::notFound('This number is not on the list.');
            }
            Audit::log($request, 'whatsapp.opt_in', 'whatsapp', $phone, "Took $phone off the WhatsApp opt-out list");
        });
        return Response::json(['message' => "$phone can get messages again, if the customer has agreed."]);
    }

    // ── Internals ───────────────────────────────────────────

    /** Typed secrets, or the stored ones where a field was left blank. */
    private static function secrets(array $input): array
    {
        $stored = Integrations::row('snapkio')['secrets'] ?? [];
        $secrets = [];
        foreach (array_intersect(self::SECRETS, array_keys($input)) as $name) {
            $typed = trim((string) $input[$name]);
            $secrets[$name] = $typed !== '' ? $typed : $stored[$name] ?? '';
        }
        return $secrets;
    }

    private static function definition(string $event): array
    {
        return WhatsAppEvents::find($event) ?? throw ApiException::notFound('This event does not exist.');
    }

    private static function rule(string $event, array $definition, ?array $row): array
    {
        $suggestion = WhatsAppEvents::suggestion($definition);
        return [
            'event' => $event,
            'label' => $definition['label'],
            'help' => $definition['help'],
            'purpose' => $definition['purpose'],
            'values' => array_map(static fn (string $key): array => ['key' => $key, 'label' => WhatsAppEvents::VALUES[$key][0], 'sample' => WhatsAppEvents::VALUES[$key][1]], $definition['values']),
            'is_active' => (bool) ($row['is_active'] ?? false),
            'template' => $row['template'] ?? '',
            'language' => $row['language'] ?? 'en',
            'params' => $row === null ? array_map(static fn (string $key): array => ['type' => 'value', 'value' => $key], $definition['params']) : json_decode($row['params'], true),
            'delay_hours' => $row['delay_hours'] ?? $definition['delay'],
            'suggestion' => [
                'name' => $definition['template'],
                'category' => $definition['purpose'] === 'marketing' ? 'Marketing' : 'Utility',
                'language' => 'en',
                'text' => $suggestion,
                'params' => $definition['params'],
            ],
        ];
    }
}
