<?php
declare(strict_types=1);

namespace Gimt\Analytics;

use Gimt\Core\ApiException;
use Gimt\Core\Logger;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Throwable;

/** POST /visits: always the same answer. Whatever goes wrong here must neither disturb the shop nor tell anybody something. */
final class VisitController
{
    public function store(Request $request): Response
    {
        try {
            Collector::take($request);
        } catch (ApiException) {
            // the body was not JSON
        } catch (Throwable $e) {
            if (!Setup::isMissing($e)) {
                Logger::error('A visit was not counted', ['reason' => $e->getMessage(), 'at' => basename($e->getFile()) . ':' . $e->getLine()]);
            }
        }
        return Response::empty();
    }
}
