<?php
declare(strict_types=1);

namespace Gimt\Support;

use RuntimeException;

/** No mail can be sent at the moment, whatever the message: the server is unreachable or refuses the login. */
final class MailServerException extends RuntimeException
{
}
