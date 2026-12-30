<?php
declare(strict_types=1);

namespace Gimt\Store\Shipping;

use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Core\Validator;

final class ShippingController
{
    /** GET /shipping/check?pincode= */
    public function check(Request $request): Response
    {
        ['pincode' => $pincode] = Validator::check(['pincode' => $request->query('pincode')], ['pincode' => 'required|pincode']);
        return Response::json(ShippingService::check($pincode))->cachePublic();
    }
}
