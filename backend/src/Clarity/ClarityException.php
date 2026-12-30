<?php
declare(strict_types=1);

namespace Gimt\Clarity;

use RuntimeException;

/** Clarity did not answer as hoped. The message is read by the shop owner. */
final class ClarityException extends RuntimeException
{
    /** @param int $status HTTP status; 0 = no answer, 200 = an answer the shop cannot read */
    public function __construct(public readonly int $status)
    {
        parent::__construct(self::explain($status));
    }

    /** The token itself is the problem, so asking again does not help. */
    public function isRefusal(): bool
    {
        return in_array($this->status, [401, 403], true);
    }

    public static function explain(int $status): string
    {
        return match (true) {
            $status === 0 => 'Clarity did not answer. Check the internet connection of the server and try again later.',
            $status === 200 => 'Clarity answered, but not in a way this shop can read. No numbers were saved.',
            $status === 400 => 'Clarity did not accept the question of this shop.',
            $status === 401 => 'Clarity does not accept the token. It is wrong, was deleted or has expired. Create a new one in Clarity under Settings → Data Export and enter it here.',
            $status === 403 => 'This token has no right to read the numbers. Ask an admin of your Clarity project to create a token under Settings → Data Export.',
            $status === 429 => 'The ten requests that Clarity allows per day are used up. Try again tomorrow.',
            $status >= 500 => 'Clarity has a problem at the moment. Try again later.',
            default => "Clarity refused the request (status $status).",
        };
    }
}
