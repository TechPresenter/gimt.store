<?php
declare(strict_types=1);

namespace Gimt\Store\Cart;

use Gimt\Core\ApiException;
use Gimt\Core\RateLimiter;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Store\Checkout\Coupons;
use Gimt\Support\Auth;

/** /cart/*: works for guests and customers. */
final class CartController
{
    public function show(Request $request): Response
    {
        return Response::json(CartService::show(CartService::find($request), Auth::user($request)['id'] ?? null));
    }

    public function add(Request $request): Response
    {
        $input = $request->validate(['product_id' => 'required|int|min:1', 'qty' => 'int|min:1|max:1000|default:1']);
        CartService::add($request, [$input['product_id'] => $input['qty']]);
        return $this->show($request);
    }

    public function addMany(Request $request): Response
    {
        ['items' => $items] = $request->validate([
            'items' => 'required|array|max:50',
            'items.*.product_id' => 'required|int|min:1',
            'items.*.qty' => 'int|min:1|max:1000|default:1',
        ]);
        $quantities = [];
        foreach ($items as $item) {
            $quantities[$item['product_id']] = ($quantities[$item['product_id']] ?? 0) + $item['qty'];
        }
        CartService::add($request, $quantities);
        return $this->show($request);
    }

    public function update(Request $request, int $id): Response
    {
        ['qty' => $qty] = $request->validate(['qty' => 'required|int|min:0|max:1000']);
        CartService::setQty($request, $id, $qty);
        return $this->show($request);
    }

    public function remove(Request $request, int $id): Response
    {
        CartService::remove($request, $id);
        return $this->show($request);
    }

    public function applyCoupon(Request $request): Response
    {
        ['code' => $code] = $request->validate(['code' => 'required|string|max:30']);
        RateLimiter::hit('coupon', $request->ip(), 30, 600);
        $cart = CartService::find($request);
        $lines = $cart === null ? [] : CartService::lines($cart['id']);
        if ($lines === []) {
            throw ApiException::validation(['code' => 'Your cart is empty.'], 'Your cart is empty.');
        }
        $result = Coupons::apply($code, $lines, Auth::user($request)['id'] ?? null);
        if ($result['coupon'] === null) {
            throw ApiException::validation(['code' => $result['message']], $result['message']);
        }
        CartService::setCoupon($cart['id'], $result['coupon']['code']);
        return $this->show($request);
    }

    public function removeCoupon(Request $request): Response
    {
        $cart = CartService::find($request);
        if ($cart !== null) {
            CartService::setCoupon($cart['id'], null);
        }
        return $this->show($request);
    }
}
