<?php
declare(strict_types=1);

namespace Gimt\Support;

use RuntimeException;

/** The mail server says that this address does not exist or takes no mail. */
final class MailRecipientException extends RuntimeException
{
}
