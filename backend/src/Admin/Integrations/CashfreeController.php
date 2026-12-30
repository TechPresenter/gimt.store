<?php
declare(strict_types=1);

namespace Gimt\Admin\Integrations;

use Gimt\Core\ApiException;
use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Core\RateLimiter;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Store\Payments\CashfreeGateway;
use Gimt\Store\Payments\WebhookController;
use Gimt\Support\Audit;
use Gimt\Support\Format;
use Gimt\Support\Integrations;
use Gimt\Support\Settings;

/** /admin/settings/payments: the Cashfree account. The cash on delivery rules are ordinary settings (PUT /admin/settings). */
final class CashfreeController
{
    private const DAYS = 30;

    /** PaymentSettings in admin.ts */
    public function show(Request $request): Response
    {
        $keys = Integrations::cashfree();
        return Response::json([
            'connection' => Integrations::describe('cashfree', ['secret_key'], SuperAdmin::is($request)),
            'settings' => ['app_id' => $keys['app_id'], 'mode' => $keys['mode'], 'methods' => $keys['methods'] ?: array_keys(CashfreeGateway::METHODS)],
            'cod' => array_intersect_key(Settings::all(), ['cod_enabled' => 1, 'cod_fee' => 1, 'cod_min_order' => 1, 'cod_max_order' => 1]),
            'is_simulated' => Settings::paymentSimulator(),
            'webhook' => self::webhook(),
            'stats' => self::stats(),
        ]);
    }

    public function update(Request $request): Response
    {
        SuperAdmin::required($request);
        $input = self::read($request, [
            'methods' => 'array|max:10',
            'methods.*' => 'in:' . implode(',', array_keys(CashfreeGateway::METHODS)),
            'is_active' => 'bool',
        ]);
        if ($input['is_active'] && $input['methods'] === []) {
            throw ApiException::validation(['methods' => 'Choose at least one way to pay.']);
        }
        $config = ['app_id' => $input['app_id'], 'mode' => $input['mode'], 'methods' => array_values(array_unique($input['methods']))];
        $before = Integrations::cashfree();
        Db::tx(static function () use ($request, $input, $config, $before): void {
            Integrations::saveCashfree($config, $input['secret_key'], $input['is_active']);
            $notes = array_filter([
                $input['is_active'] === $before['is_active'] ? '' : ($input['is_active'] ? 'switched on' : 'switched off'),
                $config['mode'] === $before['mode'] ? '' : ($config['mode'] === 'production' ? 'now live' : 'now in test mode'),
                $input['secret_key'] === $before['secret_key'] ? '' : 'new secret key',
            ]);
            Audit::log($request, 'integration.update', 'integration', 'cashfree', 'Saved the Cashfree account' . ($notes === [] ? '' : ': ' . implode(', ', $notes)), $config + ['is_active' => $input['is_active']]);
        });
        return $this->show($request);
    }

    public function destroy(Request $request): Response
    {
        SuperAdmin::required($request);
        Db::tx(static function () use ($request): void {
            Integrations::remove('cashfree');
            Audit::log($request, 'integration.delete', 'integration', 'cashfree', 'Removed the Cashfree keys');
        });
        return $this->show($request);
    }

    /** POST …/check {app_id, secret_key?, mode}, saved or not */
    public function check(Request $request): Response
    {
        SuperAdmin::required($request);
        $input = self::read($request);
        RateLimiter::hit('check-cashfree', (string) $request->admin['id'], 20, 600);
        $result = (new CashfreeGateway())->check($input);
        $stored = Integrations::cashfree();
        if ([$input['app_id'], $input['secret_key'], $input['mode']] === [$stored['app_id'], $stored['secret_key'], $stored['mode']]) {
            Integrations::checked('cashfree', $result['ok'], $result['message']);
        }
        return Response::json($result);
    }

    /** App ID, secret and mode belong together: a blank secret means the stored one only while the other two are unchanged. */
    private static function read(Request $request, array $rules = []): array
    {
        $input = $request->validate(['app_id' => 'required|string|max:100', 'secret_key' => 'raw|max:200', 'mode' => 'required|in:sandbox,production'] + $rules);
        if (!preg_match('/^[\w-]+$/', $input['app_id'])) {
            throw ApiException::validation(['app_id' => 'The App ID contains letters and numbers only.']);
        }
        $stored = Integrations::cashfree();
        $input['secret_key'] = trim($input['secret_key'] ?? '');
        if ($input['secret_key'] === '' && $input['app_id'] === $stored['app_id'] && $input['mode'] === $stored['mode']) {
            $input['secret_key'] = $stored['secret_key'];
        }
        if ($input['secret_key'] === '') {
            throw ApiException::validation(['secret_key' => $stored['secret_key'] === '' ? 'Enter the secret key.' : 'Enter the secret key that belongs to this App ID. Test and live mode have different keys.']);
        }
        return $input;
    }

    private static function webhook(): array
    {
        $url = Config::webhook('cashfree');
        $last = Db::one("SELECT event_type, processed_at, error, created_at FROM payment_webhooks WHERE gateway = 'cashfree' ORDER BY id DESC LIMIT 1");
        return [
            'url' => $url,
            'is_reachable' => str_starts_with($url, 'https://'),
            'last' => $last === null ? null : [
                'at' => Format::iso($last['created_at']),
                'type' => $last['event_type'],
                'ok' => $last['processed_at'] !== null,
                'message' => $last['error'] ?? ($last['processed_at'] === null ? 'Not finished. Cashfree will send it again.' : 'Used by the store.'),
            ],
            'refused_at' => Format::iso(FileCache::get(WebhookController::REFUSED)),
        ];
    }

    /**
     * Orders of the last days whose customers got as far as paying online, without the other mode: tests say nothing about
     * real customers. An order that was paid at the second try counts as paid.
     */
    private static function stats(): array
    {
        $other = CashfreeGateway::mode() === 'production' ? 'sandbox' : 'production';
        $scope = "p.gateway = 'cashfree' AND COALESCE(p.account, '') NOT LIKE '$other:%' AND p.created_at > NOW() - INTERVAL " . self::DAYS . " DAY AND (o.status <> 'pending_payment' OR p.status = 'failed')";
        $sums = Db::one("SELECT COUNT(DISTINCT p.order_id) AS orders, COUNT(DISTINCT CASE WHEN p.status IN ('success', 'refunded') THEN p.order_id END) AS paid FROM payments p JOIN orders o ON o.id = p.order_id WHERE $scope");
        $reasons = Db::all(
            "SELECT COALESCE(NULLIF(p.error_message, ''), 'No reason given') AS reason, COUNT(*) AS count FROM payments p JOIN orders o ON o.id = p.order_id WHERE $scope AND p.status = 'failed' GROUP BY reason ORDER BY count DESC, reason LIMIT 5",
        );
        return [
            'days' => self::DAYS,
            'orders' => $sums['orders'],
            'paid' => $sums['paid'],
            'success_rate' => $sums['orders'] === 0 ? null : (int) round(100 * $sums['paid'] / $sums['orders']),
            'failures' => $reasons,
        ];
    }
}
