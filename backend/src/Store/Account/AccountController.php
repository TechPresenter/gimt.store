<?php
declare(strict_types=1);

namespace Gimt\Store\Account;

use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Store\Orders\OrderView;
use Gimt\Support\Auth;

final class AccountController
{
    private const RECENT = 5;

    /** GET /account: AccountOverview */
    public function show(Request $request): Response
    {
        $id = $request->user['id'];
        $counts = Db::one(
            "SELECT (SELECT COUNT(*) FROM orders WHERE user_id = ?) AS order_count,
                    (SELECT COUNT(*) FROM orders WHERE user_id = ? AND status IN ('placed', 'processing', 'packed', 'shipped', 'out_for_delivery')) AS active_order_count,
                    (SELECT COUNT(*) FROM wishlists WHERE user_id = ?) AS wishlist_count,
                    (SELECT COUNT(*) FROM digital_entitlements WHERE user_id = ? AND revoked_at IS NULL) AS library_count",
            [$id, $id, $id, $id],
        );
        return Response::json(['user' => Auth::publicUser($request->user)] + $counts + [
            'recent_orders' => OrderView::cards(Db::all('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT ' . self::RECENT, [$id])),
        ]);
    }
}
