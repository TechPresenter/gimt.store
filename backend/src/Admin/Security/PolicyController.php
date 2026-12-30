<?php
declare(strict_types=1);

namespace Gimt\Admin\Security;

use Gimt\Core\ApiException;
use Gimt\Core\Crypto;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Security\Policy;
use Gimt\Security\Security;
use Gimt\Support\Audit;
use Gimt\Support\Permissions;

/** /admin/security/policy: the rules for signing in. */
final class PolicyController
{
    /** SecurityPolicy */
    public function show(Request $request): Response
    {
        $roles = Permissions::roles();
        $policy = Policy::all();
        // A role that was deleted since then could not be saved again.
        $policy['two_factor_roles'] = array_values(array_intersect($policy['two_factor_roles'], array_keys($roles)));
        return Response::json($policy + [
            'limits' => Policy::LIMITS,
            'roles' => array_map(static fn (string $key, array $role): array => ['key' => $key, 'label' => $role['label']], array_keys($roles), array_values($roles)),
            'mail_ready' => Security::mailReady(),
        ]);
    }

    public function update(Request $request): Response
    {
        $input = $request->validate(array_map(static fn (array $limit): string => "required|int|min:$limit[0]|max:$limit[1]", Policy::LIMITS) + [
            'block_address' => 'bool',
            'email_codes' => 'bool',
            'otp_login' => 'bool',
            'two_factor_roles' => 'array|max:100',
            'two_factor_roles.*' => 'required|in:' . implode(',', array_keys(Permissions::roles())),
        ]);
        if ($input['email_codes'] && !Security::mailReady()) {
            throw ApiException::validation(['email_codes' => 'First set up Settings › E-mail server, or nobody would get a code.']);
        }
        $input['two_factor_roles'] = array_values(array_unique($input['two_factor_roles']));
        if ($input['two_factor_roles'] !== [] && !Crypto::isReady()) {
            throw ApiException::validation(['two_factor_roles' => 'This server has no APP_KEY yet, so nobody could set up the second step. Add it to backend/.env first.']);
        }
        Db::tx(static function () use ($request, $input): void {
            Policy::save($input);
            Audit::log($request, 'security.policy', summary: 'Changed the rules for signing in');
        });
        return $this->show($request);
    }
}
