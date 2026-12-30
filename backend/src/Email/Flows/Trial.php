<?php
declare(strict_types=1);

namespace Gimt\Email\Flows;

use DateTimeImmutable;
use Gimt\Email\Audience;
use Gimt\Email\Brand;
use Gimt\Email\Context;
use Gimt\Email\People;
use Gimt\Email\Render\Renderer;
use Gimt\Email\Schema;
use Gimt\Support\Features;

/** Walks through a flow in an instant and tells what each step would do. Nothing is stored or sent. */
final class Trial
{
    private DateTimeImmutable $now;
    private Context $context;
    /** @var array<string, int> */
    private array $ids = [];
    /** @var list<DateTimeImmutable> when marketing mails would leave */
    private array $marketing = [];
    private bool $isReal;

    /**
     * @param ?array{email: string, user_id: ?int, name: ?string, phone: ?string} $person null = an invented customer
     * @param array<string, 'yes'|'no'> $choices way to take at a condition, by step id
     */
    private function __construct(private readonly array $doc, private readonly ?array $person, private readonly array $choices)
    {
        $this->now = new DateTimeImmutable();
        $ids = $person === null ? null : Occasion::latest($doc['trigger']['type'], $person);
        $this->isReal = $ids !== null;
        $this->ids = $ids ?? [];
        $this->context = $ids === null ? Context::example(Schema::triggerGroups($doc['trigger']['type']), $doc['trigger']['type']) : Occasion::context($doc['trigger']['type'], $ids, $person);
        if ($person !== null && $ids === null) {
            $this->context = $this->context->person($person['name']);
        }
        // The coupon exists only once its step was reached.
        $this->context = $this->context->coupon(null);
    }

    /** @return array FlowTrial in frontend/src/types/email.ts */
    public static function walk(array $doc, ?array $person, array $choices): array
    {
        $trial = new self($doc, $person, $choices);
        $start = $trial->now;
        $index = FlowDoc::index($doc['steps']);
        $steps = [];
        for ($id = $doc['steps'][0]['id'] ?? null; $id !== null;) {
            $entry = $index[$id];
            $result = $trial->step($entry['step']);
            $steps[] = ['step_id' => $id, 'type' => $entry['step']['type'], 'at' => $trial->now->format(DATE_ATOM)] + $result + ['detail' => null, 'is_assumed' => false, 'mail' => null];
            $id = match ($entry['step']['type']) {
                'stop' => null,
                'condition' => $entry[$result['outcome']],
                default => $entry['next'],
            };
        }
        return [
            'started_at' => $start->format(DATE_ATOM),
            'ended_at' => $trial->now->format(DATE_ATOM),
            'person' => $person === null ? null : ['email' => $person['email'], 'name' => $person['name']],
            'uses_example' => !$trial->isReal,
            'may_enter' => $person === null || Audience::includes($doc['entry']['rules'], $person['email'], $person['user_id'], $trial->occasion()),
            'steps' => $steps,
        ];
    }

    /** @return array{outcome: string, detail?: ?string, is_assumed?: bool, mail?: array} */
    private function step(array $step): array
    {
        $settings = $step['settings'];
        switch ($step['type']) {
            case 'wait':
                $this->now = Clock::waitUntil($settings, $this->now);
                return ['outcome' => 'waited', 'detail' => Clock::describe($settings)];
            case 'condition':
                $choice = $this->choices[$step['id']] ?? null;
                if ($choice === null && $this->isReal) {
                    $isTrue = Audience::includes($settings['rules'], $this->person['email'], $this->person['user_id'], $this->occasion());
                    return ['outcome' => $isTrue ? 'yes' : 'no', 'detail' => 'As things are today.'];
                }
                return ['outcome' => $choice ?? 'yes', 'detail' => $choice === null ? 'Nobody can know this yet, so the trial takes "yes".' : 'The way you chose.', 'is_assumed' => true];
            case 'email':
                return $this->mail($settings);
            case 'whatsapp':
                $this->now = Clock::quietUntil($this->now) ?? $this->now;
                return ['outcome' => 'sent', 'detail' => trim("Template {$settings['template']}: " . implode(' | ', Steps::values($settings['values'], $this->context)), ': ')];
            case 'coupon':
                if (!Features::on('coupons')) {
                    return ['outcome' => 'skipped', 'detail' => Steps::COUPONS_OFF];
                }
                $this->context = $this->context->coupon([
                    'code' => strtoupper($settings['prefix']) . '-EXAMPLE', 'type' => $settings['type'], 'value' => $settings['value'], 'max_discount' => $settings['max_discount'], 'min_subtotal' => $settings['min_subtotal'],
                    'ends_at' => $this->now->modify("+{$settings['days']} days")->format('Y-m-d 23:59:59'),
                ]);
                return ['outcome' => 'done', 'detail' => $this->context->variables['coupon_value'] . ', until ' . $this->context->variables['coupon_ends']];
            case 'notify':
                return ['outcome' => 'done', 'detail' => Steps::values([$settings['title']], $this->context)[0]];
            case 'tag':
                return ['outcome' => 'done', 'detail' => $settings['tag']];
            default:
                return ['outcome' => 'done'];
        }
    }

    private function mail(array $settings): array
    {
        $isMarketing = $settings['purpose'] === 'marketing';
        if ($isMarketing) {
            $this->now = Clock::quietUntil($this->now) ?? $this->now;
        }
        $mail = Renderer::render($settings['design'], $this->context);
        $refusal = Steps::lacksCoupon($settings['design'], $this->context) ? Steps::NO_COUPON : ($isMarketing ? $this->refusal() : null);
        if ($isMarketing && $refusal === null) {
            $this->marketing[] = $this->now;
        }
        return ['outcome' => $refusal === null ? 'sent' : 'skipped', 'detail' => $refusal, 'mail' => ['subject' => $mail['subject'], 'html' => $mail['html']]];
    }

    private function refusal(): ?string
    {
        $refusal = $this->person === null ? null : People::refusal($this->person['email']);
        $weekAgo = $this->now->modify('-7 days');
        $count = count(array_filter($this->marketing, static fn (DateTimeImmutable $at): bool => $at > $weekAgo));
        $cap = Brand::rules()['weekly_cap'];
        return $refusal ?? ($count >= $cap ? "Would be marketing mail number " . ($count + 1) . " in 7 days; your limit is $cap." : null);
    }

    /** What the conditions may ask about. */
    private function occasion(): array
    {
        return ['id' => 0, 'created_at' => date('Y-m-d H:i:s'), 'context' => $this->ids, 'known_order' => $this->ids['order_id'] ?? null];
    }
}
