<?php
declare(strict_types=1);

namespace Gimt\Admin\Shipping;

use Gimt\Admin\Integrations\SuperAdmin;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\RateLimiter;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Courier\Bookings;
use Gimt\Courier\CourierException;
use Gimt\Courier\Partners;
use Gimt\Support\Audit;
use Gimt\Support\Integrations;
use Gimt\Support\Settings;

/** /admin/shipping/partners: the accounts at Shiprocket, Shipway and Shadowfax. The usual box is an ordinary setting (PUT /admin/settings). */
final class PartnerController
{
    /** CourierPartners in admin.ts */
    public function index(Request $request): Response
    {
        $isSuperAdmin = SuperAdmin::is($request);
        return Response::json([
            'partners' => array_map(static fn (string $name): array => Partners::describe($name, $isSuperAdmin), Partners::NAMES),
            'parcel' => Settings::get('parcel'),
            'dispatch' => Settings::dispatch(),
            'dispatch_missing' => Partners::dispatchMissing(),
        ]);
    }

    /** PUT …/{name} {email?, secret?, pickup_id?, mode?, is_active} */
    public function update(Request $request, string $name): Response
    {
        SuperAdmin::required($request);
        self::known($name);
        $input = self::read($request, $name);
        $before = Partners::config($name);
        $config = self::withPickup($name, $input, $before);
        if ($config['mode'] !== $before['mode'] && Partners::openBookings($name) > 0) {
            throw ApiException::conflict('Test and live mode do not know the parcels of each other. Finish or cancel the open bookings first.');
        }
        $secrets = Partners::secrets($name);
        Db::tx(static function () use ($request, $name, $input, $config, $secrets): void {
            $row = Integrations::row($name);
            Integrations::save($name, $config, ['secret' => $input['secret'], 'webhook_token' => $secrets['webhook_token'] ?: bin2hex(random_bytes(20))], $input['is_active']);
            $notes = array_filter([
                $input['is_active'] === ($row['is_active'] ?? null) ? '' : ($input['is_active'] ? 'switched on' : 'switched off'),
                $input['secret'] === $secrets['secret'] ? '' : 'new key',
            ]);
            Audit::log($request, 'integration.update', 'integration', $name, 'Saved the ' . Partners::label($name) . ' account' . ($notes === [] ? '' : ': ' . implode(', ', $notes)), $config + ['is_active' => $input['is_active']]);
        });
        return Response::json(Partners::describe($name, true));
    }

    public function destroy(Request $request, string $name): Response
    {
        SuperAdmin::required($request);
        self::known($name);
        $open = Partners::openBookings($name);
        if ($open > 0) {
            throw ApiException::conflict('The shop still follows ' . ($open === 1 ? 'a parcel' : "$open parcels") . ' with these keys. Switch ' . Partners::label($name) . ' off now and remove the keys later.');
        }
        Db::tx(static function () use ($request, $name): void {
            Integrations::remove($name);
            Audit::log($request, 'integration.delete', 'integration', $name, 'Removed the ' . Partners::label($name) . ' keys');
        });
        return Response::json(Partners::describe($name, true));
    }

    /** POST …/{name}/check with the fields of PUT, saved or not */
    public function check(Request $request, string $name): Response
    {
        SuperAdmin::required($request);
        self::known($name);
        $input = self::read($request, $name);
        RateLimiter::hit("check-$name", (string) $request->admin['id'], 20, 600);
        $stored = Partners::config($name);
        $partner = Partners::with($name, array_intersect_key($input, $stored) + $stored, ['secret' => $input['secret']]);
        $result = $partner->check();
        $pickups = [];
        if ($result['ok']) {
            try {
                $pickups = $partner->pickups();
            } catch (CourierException $e) {
                $result = ['ok' => false, 'message' => $e->getMessage()];
            }
        }
        if ([$input['email'], $input['mode'], $input['secret']] === [$stored['email'], $stored['mode'], Partners::secrets($name)['secret']]) {
            Integrations::checked($name, $result['ok'], $result['message']);
        }
        return Response::json($result + ['pickups' => $pickups]);
    }

    private static function known(string $name): void
    {
        in_array($name, Partners::NAMES, true) || throw ApiException::notFound('This shipping partner does not exist.');
    }

    /**
     * The key belongs to an e-mail address, or to a mode: a blank one means the stored one only while that is unchanged.
     *
     * @return array{email: string, secret: string, pickup_id: string, mode: string, is_active: bool}
     */
    private static function read(Request $request, string $name): array
    {
        $stored = Partners::config($name);
        $hasEmail = Partners::hasPickups($name);
        $input = $request->fill(['email' => $stored['email'], 'pickup_id' => $stored['pickup_id'], 'mode' => $stored['mode'], 'is_active' => Integrations::row($name)['is_active'] ?? false])->validate([
            'email' => $hasEmail ? 'required|email' : 'string',
            'pickup_id' => 'string|max:100',
            'mode' => 'required|in:test,live',
            'secret' => 'raw|max:500',
            'is_active' => 'bool',
        ]);
        $input['email'] = $hasEmail ? $input['email'] : '';
        $input['mode'] = $hasEmail ? 'live' : $input['mode'];
        $input['pickup_id'] = $hasEmail ? (string) $input['pickup_id'] : '';
        $input['secret'] = trim($input['secret'] ?? '');
        $secret = Partners::secrets($name)['secret'];
        if ($input['secret'] === '' && $input['email'] === $stored['email'] && $input['mode'] === $stored['mode']) {
            $input['secret'] = $secret;
        }
        if ($input['secret'] === '') {
            [$word, $owner] = ['shiprocket' => ['password', 'this e-mail address'], 'shipway' => ['license key', 'this e-mail address'], 'shadowfax' => ['token', 'this mode']][$name];
            throw ApiException::validation(['secret' => $secret === '' ? "Enter the $word." : "Enter the $word that belongs to $owner."]);
        }
        return $input;
    }

    /** What is stored. A pickup address that is new, or in another account, is looked up there: parcels are collected at it. */
    private static function withPickup(string $name, array $input, array $before): array
    {
        $config = ['email' => $input['email'], 'mode' => $input['mode'], 'pickup_id' => $input['pickup_id']];
        if ($config['pickup_id'] === '') {
            return $config + ['pickup_name' => '', 'pickup_pincode' => ''];
        }
        if ([$config['pickup_id'], $config['email']] === [$before['pickup_id'], $before['email']]) {
            return $config + $before;
        }
        foreach (Bookings::ask(static fn (): array => Partners::with($name, $config, ['secret' => $input['secret']])->pickups()) as $pickup) {
            if ($pickup['id'] === $config['pickup_id']) {
                return $config + ['pickup_name' => $pickup['name'], 'pickup_pincode' => $pickup['pincode']];
            }
        }
        throw ApiException::validation(['pickup_id' => Partners::label($name) . ' does not have this address any more. Check the connection and choose again.']);
    }
}
