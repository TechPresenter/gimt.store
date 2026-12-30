<?php
declare(strict_types=1);

namespace Gimt\Seo;

use RuntimeException;

/** Google or Bing did not answer as hoped. The message is read by the shop owner. */
abstract class ServiceException extends RuntimeException
{
    /**
     * @param int $status of the answer; 0 = there was none
     * @param bool $isLimit the service allows no more requests for now
     */
    final public function __construct(string $message, public readonly int $status = 0, public readonly bool $isLimit = false)
    {
        parent::__construct($message);
    }
}
