<?php
declare(strict_types=1);

namespace Gimt\Admin\Integrations;

use Gimt\Core\ApiException;
use Gimt\Core\Request;

/** Keys and passwords belong to super admins, whatever else a role may change. */
final class SuperAdmin
{
    public static function is(Request $request): bool
    {
        return $request->admin['role'] === 'super_admin';
    }

    public static function required(Request $request, string $message = 'Only a Super Admin can change or check these keys.'): void
    {
        if (!self::is($request)) {
            throw ApiException::forbidden($message);
        }
    }
}
