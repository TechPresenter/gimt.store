<?php
declare(strict_types=1);

namespace Gimt\Admin\Email;

use Gimt\Core\ApiException;
use Gimt\Core\Request;
use Gimt\Email\Design;
use Gimt\Email\Fields;
use Gimt\Email\People;
use Gimt\Email\Preview;
use Gimt\Email\Rules;
use Gimt\Email\Schema;

/** Parts of request bodies that several controllers of the studio read. */
final class Input
{
    /** The JSON object under this name, not cleaned yet. */
    public static function json(Request $request, string $name): array
    {
        $value = $request->body()[$name] ?? null;
        return is_array($value) ? $value : throw ApiException::validation([$name => 'This part is missing.']);
    }

    /** "use" of MailUse: where a design belongs. @return array{type: string, key: ?string, is_service: bool} */
    public static function mailUse(Request $request): array
    {
        $use = self::json($request, 'use');
        $type = $use['type'] ?? null;
        $key = is_string($use['key'] ?? null) ? $use['key'] : '';
        $isKnown = match ($type) {
            'template' => isset(Schema::get('templates')[$key]),
            'flow' => isset(Schema::get('triggers')[$key]),
            'campaign' => true,
            default => false,
        };
        if (!$isKnown) {
            throw ApiException::validation(['use' => 'It is not known where this mail belongs.']);
        }
        return ['type' => $type, 'key' => $type === 'campaign' ? null : $key, 'is_service' => $type === 'template' || ($type === 'flow' && ($use['is_service'] ?? false) === true)];
    }

    /** A design that may be unfinished, for previews and tests. */
    public static function design(Request $request, array $use): array
    {
        return Design::clean(self::json($request, 'design'), Preview::groups($use), $use['is_service'], isDraft: true);
    }

    public static function rules(Request $request, string $name = 'rules'): array
    {
        $fields = new Fields();
        $rules = Rules::clean($fields, $request->body()[$name] ?? null, $name, null);
        $fields->assert();
        return $rules;
    }

    /** The person whose data a preview shows; null = example data. */
    public static function person(Request $request): ?array
    {
        $email = $request->validate(['email' => 'email'])['email'];
        return $email === null ? null : People::find($email);
    }
}
