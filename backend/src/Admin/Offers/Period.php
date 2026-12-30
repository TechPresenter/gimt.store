<?php
declare(strict_types=1);

namespace Gimt\Admin\Offers;

use Gimt\Core\ApiException;
use Gimt\Core\Request;

/** starts_at and ends_at of coupons and deals. */
final class Period
{
    /** @return array{starts_at: ?string, ends_at: ?string} a bare end date means the end of that day */
    public static function read(Request $request, bool $required = false): array
    {
        $rule = ($required ? 'required|' : '') . 'datetime';
        $period = $request->validate(['starts_at' => $rule, 'ends_at' => $rule]);
        if (preg_match('/^\s*\d{4}-\d\d-\d\d\s*$/', (string) ($request->body()['ends_at'] ?? ''))) {
            $period['ends_at'] = substr($period['ends_at'], 0, 10) . ' 23:59:59';
        }
        if ($period['starts_at'] !== null && $period['ends_at'] !== null && $period['ends_at'] <= $period['starts_at']) {
            throw ApiException::validation(['ends_at' => 'The end must be after the start.']);
        }
        return $period;
    }
}
