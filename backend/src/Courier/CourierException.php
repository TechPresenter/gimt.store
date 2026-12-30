<?php
declare(strict_types=1);

namespace Gimt\Courier;

use RuntimeException;

/** Why a shipping partner did not do what was asked. The message is written for staff and holds no keys. */
final class CourierException extends RuntimeException
{
    /**
     * @param 'account'|'refused'|'temporary' $kind account = keys, wallet, rights or an account that is not active;
     *     refused = this parcel; temporary = busy or no answer
     * @param bool $isUnclear the request may have worked all the same: ask before sending it again
     */
    public function __construct(string $message, public readonly string $kind, public readonly bool $isUnclear = false, public readonly ?int $retryAfter = null)
    {
        parent::__construct($message);
    }
}
