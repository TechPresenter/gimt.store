<?php
declare(strict_types=1);

namespace Gimt\Messaging;

use RuntimeException;

/** Snapkio did not take a request. The message is read by the shop owner. */
final class SnapkioException extends RuntimeException
{
    /**
     * @param string $kind
     *   account    keys, plan, balance or connection: nothing can be sent until that is solved
     *   busy       too many requests: try again after $retryAfter seconds
     *   temporary  their server had a problem with this message: try again
     *   refused    this message will never be accepted as it is
     * @param bool $wasRefused true when Snapkio answered "no", so the message cannot have gone out
     */
    public function __construct(string $message, public readonly string $kind, public readonly bool $wasRefused = true, public readonly int $retryAfter = 0)
    {
        parent::__construct($message);
    }
}
