<?php
declare(strict_types=1);

namespace Gimt\Admin\Security;

use Gimt\Admin\Appearance\FeatureController;
use Gimt\Admin\Integrations\SuperAdmin;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Security\Incidents;
use Gimt\Security\Lockdown;
use Gimt\Security\Security;
use Gimt\Security\StaffSessions;
use Gimt\Support\Audit;
use Gimt\Support\Auth;
use Gimt\Support\Features;
use Gimt\Support\Format;
use Gimt\Support\Permissions;

/** /admin/security/emergency: the page "Site control". Its switches are those of config/features.php and are changed with PUT /admin/features. */
final class EmergencyController
{
    private const SWITCHES = ['shop_open', 'buying', 'sign_in', 'registration', 'online_payment', 'cod'];

    /** EmergencyState */
    public function show(Request $request): Response
    {
        ['since' => $since, 'by' => $by] = Lockdown::state();
        $canSwitch = Permissions::can($request->admin['role'], 'features', 'edit');
        return Response::json([
            'lockdown' => ['on' => $since !== null, 'since' => Format::iso($since), 'by' => $by],
            'shop_closed' => !Features::on('shop_open'),
            'switches' => array_map(static fn (string $key): array => [
                'key' => $key,
                'label' => Features::all()[$key]['label'],
                'when_off' => Features::all()[$key]['when_off'],
                'on' => Features::state($key)['on'],
                'affects' => Features::atStake($key),
                'locked' => match (true) {
                    FeatureController::isLocked($request, $key) => FeatureController::LOCKED,
                    !$canSwitch => 'Your role cannot switch this.',
                    default => null,
                },
                'blocked_by' => Features::blockedBy($key),
            ], self::SWITCHES),
            'notice' => Features::notice(),
            'signed_in' => ['customers' => self::customerDevices(), 'staff' => StaffSessions::others($request->admin['session_id'])],
        ]);
    }

    /** Everybody who can change security settings may pull the brake; only a Super Admin is still there to release it. */
    public function lockdown(Request $request): Response
    {
        ['on' => $on] = $request->validate(['on' => 'required|bool']);
        $isOn = Lockdown::state()['since'] !== null;
        $name = $request->admin['name'];
        if ($on && !$isOn) {
            Security::confirm($request);
            Db::tx(static function () use ($request, $name): void {
                Lockdown::start($name);
                Audit::log($request, 'security.lockdown', summary: 'Closed the admin panel for everybody except Super Admins');
            });
            Incidents::report('lockdown', '', 'high', 'The admin panel is locked down', "$name closed it for everybody except Super Admins.", $request->admin['id']);
        }
        if (!$on && $isOn) {
            Db::tx(static function () use ($request): void {
                Lockdown::end();
                Audit::log($request, 'security.lockdown_end', summary: 'Opened the admin panel again');
            });
            Incidents::settle('lockdown', '', "$name opened the panel again.");
        }
        return $this->show($request);
    }

    /** Ends sessions and closes nothing: whoever may sign in can come back at once. Trusted computers stay, they only skip the second step. */
    public function signOut(Request $request): Response
    {
        SuperAdmin::required($request, 'Only a Super Admin can sign everybody out.');
        ['who' => $who] = $request->validate(['who' => 'required|in:customers,staff']);
        Security::confirm($request);
        $current = $request->admin['session_id'];
        $devices = $who === 'staff' ? StaffSessions::others($current) : self::customerDevices();
        $number = number_format($devices) . ($devices === 1 ? ' device' : ' devices');
        Db::tx(static function () use ($request, $who, $current, $number): void {
            if ($who === 'staff') {
                StaffSessions::endOthers($current);
                Audit::log($request, 'staff.sign_out', summary: "Signed the whole team out on $number");
            } else {
                Db::delete('sessions', ['scope' => Auth::STORE]);
                Audit::log($request, 'customer.sign_out', summary: "Signed all customers out of the shop on $number");
            }
        });
        if ($who === 'staff' && $devices > 0) {
            // Like the removal of a second step, it is what a thief would do: the other Super Admins should hear of it.
            Incidents::report('sign_out', '', 'medium', 'The whole team was signed out', "{$request->admin['name']} signed everybody out on $number. They can sign in again.", $request->admin['id']);
        }
        return $this->show($request);
    }

    /** Devices that are signed in to the shop now. */
    private static function customerDevices(): int
    {
        return (int) Db::value("SELECT COUNT(*) FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.scope = ? AND s.expires_at > NOW() AND u.status = 'active'", [Auth::STORE]);
    }
}
