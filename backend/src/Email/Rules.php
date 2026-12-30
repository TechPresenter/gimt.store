<?php
declare(strict_types=1);

namespace Gimt\Email;

/**
 * A set of conditions, for the audience of a campaign or a way through a flow:
 * {match: "all" | "any", rules: [{rule: "orders", op: "at_least", value: 2}]}. See "conditions" in config/email.php.
 */
final class Rules
{
    public const EVERYBODY = ['match' => 'all', 'rules' => []];
    private const MAX = 20;

    /** @param ?list<string> $groups what the flow is about; null = an audience, which knows nothing of one flow */
    public static function clean(Fields $fields, mixed $value, string $path, ?array $groups, bool $isRequired = false): array
    {
        $value = is_array($value) ? $value : [];
        $rules = is_array($value['rules'] ?? null) ? array_values($value['rules']) : [];
        if (count($rules) > self::MAX) {
            $fields->fail("$path.rules", 'Use ' . self::MAX . ' conditions at most.');
            return self::EVERYBODY;
        }
        if ($rules === [] && $isRequired) {
            $fields->missing["$path.rules"] ??= 'Add a condition.';
        }
        $known = array_column(Schema::get('conditions'), null, 'key');
        $clean = [];
        foreach ($rules as $i => $rule) {
            $key = is_array($rule) && is_string($rule['rule'] ?? null) ? $rule['rule'] : '';
            $definition = $known[$key] ?? null;
            if ($definition === null) {
                $fields->fail("$path.rules.$i.rule", 'This condition is not known.');
                continue;
            }
            if (($definition['flow_only'] && $groups === null) || ($definition['needs'] !== [] && array_intersect($definition['needs'], $groups ?? []) === [])) {
                $fields->fail("$path.rules.$i.rule", "\"{$definition['label']}\" cannot be used here.");
                continue;
            }
            $clean[] = [
                'rule' => $key,
                'op' => $fields->value(['type' => 'select', 'options' => $definition['operators'], 'default' => $definition['operators'][0]['value']], $rule['op'] ?? null, "$path.rules.$i.op"),
                'value' => $definition['value'] === null ? null : $fields->value(['required' => true] + $definition['value'], $rule['value'] ?? $definition['value']['default'], "$path.rules.$i.value"),
            ];
        }
        return ['match' => ($value['match'] ?? '') === 'any' ? 'any' : 'all', 'rules' => $clean];
    }
}
