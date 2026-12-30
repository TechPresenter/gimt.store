<?php
declare(strict_types=1);

namespace Gimt\Store\Payments;

use RuntimeException;

/** The payment provider refused a call, or could not be reached ($unreachable: the outcome is unknown, try again). */
final class GatewayException extends RuntimeException
{
    public function __construct(string $message, public readonly bool $unreachable)
    {
        parent::__construct($message);
    }
}
