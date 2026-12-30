<?php
declare(strict_types=1);

namespace Gimt\Support;

use Gimt\Core\Db;
use Gimt\Core\Logger;
use Throwable;

/**
 * Lets one module react to another without depending on it. Register in a routes file; console commands load those too.
 * Listeners run after the transaction has committed. One that fails is logged and never breaks the shop.
 *
 *   user.login             (array $user, Request $request)     after a store login or registration
 *   user.registered        (array $user, Request $request)
 *   order.placed           (array $order, array $items)        confirmed: cash on delivery placed, or paid online
 *   order.payment_pending  (array $order)                      an online order waits for its payment
 *   order.paid             (array $order)                      paid online
 *   order.status           (array $order, string $from, string $to, bool $notify)  every later step, cancelling included;
 *                          $notify is false when the customer must not hear about it
 *   order.shipped          (array $order, array $shipment)     fired after order.status
 *   order.refunded         (array $order, array $refund)       the money has gone back
 *   ebook.ready            (array $order, array $titles)
 *   newsletter.subscribed  (string $email, ?string $source)    new or returning, not when already on the list
 *   quote.received         (array $quote)
 *   quote.sent             (array $quote)
 *   product.restocked      (int $productId)                    from sold out to available
 *   product.price_changed  (int $productId, int $oldPaise, int $newPaise)  what customers pay, deals included
 *
 * Users, orders, items, shipments, refunds and quotes are database rows.
 */
final class Hooks
{
    /** @var array<string, list<callable>> */
    private static array $listeners = [];

    public static function on(string $event, callable $listener): void
    {
        self::$listeners[$event][] = $listener;
    }

    public static function fire(string $event, mixed ...$arguments): void
    {
        $listeners = self::$listeners[$event] ?? [];
        if ($listeners === []) {
            return;
        }
        Db::afterCommit(static function () use ($event, $listeners, $arguments): void {
            foreach ($listeners as $listener) {
                try {
                    $listener(...$arguments);
                } catch (Throwable $e) {
                    Logger::exception($e, ['event' => $event]);
                }
            }
        });
    }

    public static function clear(): void
    {
        self::$listeners = [];
    }
}
