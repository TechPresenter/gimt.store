<?php
declare(strict_types=1);

namespace Gimt\Email\Flows;

use Gimt\Email\Design;
use Gimt\Email\Fields;
use Gimt\Email\Rules;
use Gimt\Email\Schema;

/**
 * The plan of a flow (FlowDoc in frontend/src/types/email.ts): trigger, who may enter, goal and a tree of steps. After
 * the "yes" and "no" ways of a condition, everybody goes on with the step below it.
 */
final class FlowDoc
{
    private const MAX_STEPS = 60;
    private const MAX_DEPTH = 5;

    private int $count = 0;
    /** @var array<string, true> */
    private array $ids = [];

    /** @param list<string> $groups variables and data the trigger offers */
    private function __construct(private readonly Fields $fields, private readonly array $groups, private readonly bool $mayServe)
    {
    }

    /**
     * Checks a plan from the editor and returns it complete and clean, or throws with one message per field.
     *
     * @param bool $isDraft required fields may still be empty
     * @return array{doc: array, missing: array<string, string>} missing = what must be filled in before the flow can start
     */
    public static function clean(mixed $input, bool $isDraft): array
    {
        $input = is_array($input) ? $input : [];
        $type = is_string($input['trigger']['type'] ?? null) ? $input['trigger']['type'] : '';
        $trigger = Schema::get('triggers')[$type] ?? null;
        $fields = new Fields($trigger === null ? null : Schema::variables($trigger['groups']), $trigger['groups'] ?? []);
        if ($trigger === null) {
            $fields->fail('trigger.type', 'Choose how the flow starts.');
            $fields->assert();
        }
        $entry = is_array($input['entry'] ?? null) ? $input['entry'] : [];
        $goals = array_values(array_filter(Schema::get('goals'), static fn (array $goal): bool => $goal['needs'] === [] || array_intersect($goal['needs'], $trigger['groups']) !== []));
        $doc = [
            'trigger' => ['type' => $type, 'settings' => $fields->object($trigger['fields'], $input['trigger']['settings'] ?? [], 'trigger.settings')],
            'entry' => [
                'limit' => $fields->value(['type' => 'select', 'options' => Schema::get('entry_limits'), 'default' => 'once'], $entry['limit'] ?? null, 'entry.limit'),
                'days' => $fields->value(['type' => 'number', 'min' => 1, 'max' => 730, 'default' => 30], $entry['days'] ?? null, 'entry.days'),
                'rules' => Rules::clean($fields, $entry['rules'] ?? null, 'entry.rules', $trigger['groups']),
            ],
            'goal' => $fields->value(['type' => 'select', 'options' => $goals, 'default' => 'none'], $input['goal'] ?? null, 'goal'),
            'steps' => (new self($fields, $trigger['groups'], $trigger['service']))->steps($input['steps'] ?? null, 'steps', 0),
        ];
        if ($doc['steps'] === []) {
            $fields->missing['steps'] = 'Add at least one step.';
        }
        $fields->assert($isDraft);
        return ['doc' => $doc, 'missing' => $fields->missing];
    }

    /** @return list<array> */
    private function steps(mixed $input, string $path, int $depth): array
    {
        $input = is_array($input) ? array_values($input) : [];
        $this->count += count($input);
        if ($this->count > self::MAX_STEPS || $depth > self::MAX_DEPTH) {
            $this->fields->fail($path, 'This flow is too large. Use ' . self::MAX_STEPS . ' steps and ' . self::MAX_DEPTH . ' levels of conditions at most.');
            return [];
        }
        $steps = [];
        foreach ($input as $i => $step) {
            $type = is_array($step) && is_string($step['type'] ?? null) ? $step['type'] : '';
            $schema = Schema::get('steps')[$type] ?? null;
            if ($schema === null) {
                $this->fields->fail("$path.$i", 'This step is not known.');
                continue;
            }
            $steps[] = $this->step($type, $schema, $step, "$path.$i", $depth);
        }
        return $steps;
    }

    private function step(string $type, array $schema, array $step, string $path, int $depth): array
    {
        $id = is_string($step['id'] ?? null) && preg_match('/^[\w-]{1,40}$/', $step['id']) && !isset($this->ids[$step['id']]) ? $step['id'] : bin2hex(random_bytes(4));
        $this->ids[$id] = true;
        $values = is_array($step['settings'] ?? null) ? $step['settings'] : [];
        $settings = $this->fields->object(array_values(array_filter($schema['fields'], static fn (array $field): bool => $field['type'] !== 'design')), $values, "$path.settings");
        if ($type === 'email') {
            $isService = $settings['purpose'] === 'service';
            if ($isService && !$this->mayServe) {
                $this->fields->fail("$path.settings.purpose", 'This flow does not start with an order or a quotation, so its mails are marketing.');
            }
            $settings['design'] = Design::read($this->fields, $values['design'] ?? null, $this->groups, $isService, "$path.settings.design");
        }
        if ($type === 'coupon' && $settings['type'] === 'percent' && $settings['value'] > 90) {
            $this->fields->fail("$path.settings.value", 'Enter 90 percent at most.');
        }
        $clean = ['id' => $id, 'type' => $type, 'settings' => $settings];
        return $type === 'condition'
            ? $clean + ['yes' => $this->steps($step['yes'] ?? null, "$path.yes", $depth + 1), 'no' => $this->steps($step['no'] ?? null, "$path.no", $depth + 1)]
            : $clean;
    }

    // ── Finding the way ─────────────────────────────────────

    /**
     * Every step by its id, with the step that follows; a condition also has the first steps of its two ways.
     *
     * @return array<string, array{step: array, next: ?string, yes?: ?string, no?: ?string}>
     */
    public static function index(array $steps, ?string $after = null): array
    {
        $index = [];
        foreach ($steps as $i => $step) {
            $next = $steps[$i + 1]['id'] ?? $after;
            $index[$step['id']] = ['step' => array_diff_key($step, ['yes' => 1, 'no' => 1]), 'next' => $next];
            foreach (['yes', 'no'] as $way) {
                if (isset($step[$way])) {
                    $index[$step['id']][$way] = $step[$way][0]['id'] ?? $next;
                    $index += self::index($step[$way], $next);
                }
            }
        }
        return $index;
    }

    /** Where somebody goes on after the plan was changed: at the same step, or at the first later one that still exists. */
    public static function resolve(array $old, array $new, ?string $id): ?string
    {
        while ($id !== null && !isset($new[$id])) {
            $id = $old[$id]['next'] ?? null;
        }
        return $id;
    }

    /** A step with the defaults of the schema, for the ready-made flows. */
    public static function make(string $type, array $settings = [], array $yes = [], array $no = []): array
    {
        $step = ['id' => bin2hex(random_bytes(4)), 'type' => $type, 'settings' => $settings + array_column(Schema::get('steps')[$type]['fields'], 'default', 'key')];
        return $type === 'condition' ? $step + ['yes' => $yes, 'no' => $no] : $step;
    }
}
