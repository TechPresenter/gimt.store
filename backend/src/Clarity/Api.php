<?php
declare(strict_types=1);

namespace Gimt\Clarity;

use Gimt\Core\Config;
use Gimt\Core\Http;
use Gimt\Core\Logger;
use RuntimeException;

/** The Data Export API of Microsoft Clarity. The facts it relies on are in docs/INTEGRATIONS.md. */
final class Api
{
    private const TIMEOUT = 20;

    /**
     * @param int $days 1, 2 or 3: the last 24, 48 or 72 hours before this moment
     * @param string|null $dimension splits the numbers, e.g. "URL"
     * @return list<mixed> one entry per metric, as Clarity sent it
     * @throws ClarityException
     */
    public static function ask(#[\SensitiveParameter] string $token, int $days, ?string $dimension): array
    {
        $query = http_build_query(['numOfDays' => $days] + ($dimension === null ? [] : ['dimension1' => $dimension]));
        try {
            $answer = Http::request('GET', Config::str('clarity.api') . "/project-live-insights?$query", null, ['Authorization' => "Bearer $token", 'Content-Type' => 'application/json'], self::TIMEOUT);
        } catch (RuntimeException) {
            throw new ClarityException(0);
        }
        if ($answer['status'] === 200 && is_array($answer['json']) && array_is_list($answer['json'])) {
            return $answer['json'];
        }
        $body = mb_substr(str_replace($token, '[removed]', $answer['body']), 0, 500);
        Logger::warning('Clarity did not send numbers', ['dimension' => $dimension, 'status' => $answer['status'], 'answer' => $body]);
        throw new ClarityException($answer['status']);
    }
}
