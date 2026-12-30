<?php
declare(strict_types=1);

namespace Gimt\Store\Checkout;

use Gimt\Core\RateLimiter;
use Gimt\Core\Request;
use Gimt\Core\Response;

final class CheckoutController
{
    /** POST /checkout/quote */
    public function quote(Request $request): Response
    {
        return Response::json(CheckoutService::quote($request->user, $request->validate([
            'address_id' => 'int|min:1',
            'shipping_method' => 'string|max:30',
            'payment_method' => 'in:cashfree,cod',
        ])));
    }

    /** POST /checkout */
    public function place(Request $request): Response
    {
        $input = $request->validate([
            'address_id' => 'int|min:1',
            'shipping_method' => 'string|max:30',
            'payment_method' => 'required|in:cashfree,cod',
            'gstin' => 'gstin',
            'business_name' => 'string|max:160',
            'customer_note' => 'text|max:500',
            'expected_total' => 'required|numeric|min:0',
            'whatsapp_opt_in' => 'bool',
            'idempotency_key' => 'required|string|min:16|max:64',
        ]);
        RateLimiter::hit('checkout', (string) $request->user['id'], 30, 600);
        return Response::json(CheckoutService::place($request->user, $input));
    }
}
