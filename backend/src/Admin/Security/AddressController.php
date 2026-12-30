<?php
declare(strict_types=1);

namespace Gimt\Admin\Security;

use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Security\AddressRules;
use Gimt\Support\Audit;

/** /admin/security/addresses: internet addresses that are blocked or allowed. Every answer is AddressRules. */
final class AddressController
{
    public function index(Request $request): Response
    {
        return Response::json(AddressRules::describe($request->ip()));
    }

    public function store(Request $request): Response
    {
        $input = $request->validate(['type' => 'required|in:block,allow', 'range' => 'required|string|max:60', 'note' => 'string|max:160', 'hours' => 'in:1,24,168']);
        $hours = $input['hours'] === null ? null : (int) $input['hours'];
        AddressRules::add($input['type'], $input['range'], $input['note'], $hours, $request->ip(), $request->admin['id'], static fn (string $range) => Audit::log(
            $request,
            "security.address_{$input['type']}",
            summary: ($input['type'] === 'block' ? 'Blocked' : 'Allowed') . " the address $range" . ($hours === null ? '' : " for $hours hours"),
        ));
        return $this->index($request);
    }

    public function destroy(Request $request, int $id): Response
    {
        AddressRules::remove($id, $request->ip(), static fn (array $rule) => Audit::log(
            $request,
            'security.address_remove',
            summary: ($rule['type'] === 'block' ? 'No longer blocks' : 'No longer allows') . " the address {$rule['address']}",
        ));
        return $this->index($request);
    }

    public function allowOnly(Request $request): Response
    {
        ['on' => $on] = $request->validate(['on' => 'required|bool']);
        AddressRules::allowOnly($on, $request->ip(), static fn () => Audit::log(
            $request,
            'security.allow_only',
            summary: $on ? 'Opened the admin panel for allowed addresses only' : 'Opened the admin panel for all addresses',
        ));
        return $this->index($request);
    }
}
