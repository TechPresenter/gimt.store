<?php
declare(strict_types=1);

namespace Gimt\Core;

use RuntimeException;

/**
 * An error that is meant for the client. The named constructors cover every code in docs/API.md;
 * messages are shown to customers as they are.
 */
final class ApiException extends RuntimeException
{
    /**
     * @param array<string, string> $fields  input field => message
     * @param array<string, string> $headers
     * @param array<string, mixed> $extra    merged into the error object, e.g. redirect_to
     */
    public function __construct(
        public readonly string $errorCode,
        string $message,
        public readonly int $status,
        public readonly array $fields = [],
        public readonly array $headers = [],
        public readonly array $extra = [],
    ) {
        parent::__construct($message);
    }

    /** @param array<string, string> $fields */
    public static function validation(array $fields = [], string $message = 'Please check the highlighted fields.'): self
    {
        return new self('validation_failed', $message, 422, $fields);
    }

    public static function unauthenticated(string $message = 'Please log in to continue.'): self
    {
        return new self('unauthenticated', $message, 401);
    }

    public static function forbidden(string $message = 'You do not have permission to do this.'): self
    {
        return new self('forbidden', $message, 403);
    }

    public static function notFound(string $message = 'We could not find what you are looking for.', array $extra = []): self
    {
        return new self('not_found', $message, 404, extra: $extra);
    }

    /** A function that is switched off under Appearance: 404 for a page, 403 for an action. */
    public static function featureOff(int $status = 403, ?string $message = null): self
    {
        return new self('feature_off', $message ?? 'This is not available in our shop at the moment.', $status);
    }

    /** Visitors cannot do anything while the shop is closed. */
    public static function maintenance(string $message): self
    {
        return new self('maintenance', $message, 503, headers: ['Retry-After' => '600']);
    }

    public static function conflict(string $message): self
    {
        return new self('conflict', $message, 409);
    }

    public static function priceChanged(string $message = 'Prices in your cart have changed. Please review the new total.'): self
    {
        return new self('price_changed', $message, 409);
    }

    public static function outOfStock(string $message = 'This product is out of stock.'): self
    {
        return new self('out_of_stock', $message, 409);
    }

    public static function rateLimited(int $retryAfter, ?string $message = null): self
    {
        $wait = $retryAfter <= 60 ? 'a minute' : ceil($retryAfter / 60) . ' minutes';
        return new self('rate_limited', $message ?? "Too many attempts. Please try again in $wait.", 429, headers: ['Retry-After' => (string) $retryAfter]);
    }

    public static function payment(string $message = 'The payment service is not responding. Please try again.'): self
    {
        return new self('payment_error', $message, 502);
    }

    /** @param list<string> $allowed */
    public static function methodNotAllowed(array $allowed): self
    {
        return new self('method_not_allowed', 'This action is not available here.', 405, headers: ['Allow' => implode(', ', $allowed)]);
    }
}
