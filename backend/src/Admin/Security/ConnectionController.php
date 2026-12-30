<?php
declare(strict_types=1);

namespace Gimt\Admin\Security;

use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Security\Connections;

/** /admin/security/connections → SecurityConnection[] */
final class ConnectionController
{
    public function index(Request $request): Response
    {
        return Response::json(Connections::all($request));
    }
}
