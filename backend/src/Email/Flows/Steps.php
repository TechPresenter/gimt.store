<?php
declare(strict_types=1);

namespace Gimt\Email\Flows;

use DateTimeImmutable;
use Gimt\Core\Db;
use Gimt\Email\Context;
use Gimt\Email\Design;
use Gimt\Email\People;
use Gimt\Email\Sends;
use Gimt\Email\Variables;
use Gimt\Messaging\WhatsApp;
use Gimt\Support\Features;
use Gimt\Support\Mailer;
use Gimt\Support\MailTemplates;
use Gimt\Support\Notifier;
use Gimt\Support\Settings;

/**
 * What the steps of a flow do. Everything is a row in the database, written in the transaction that also moves the person
 * on: a crash undoes the step completely, and the next run repeats it.
 */
final class Steps
{
    public const COUPONS_OFF = 'Coupon codes are switched off in the shop.';
    public const NO_COUPON = 'The mail is about a personal coupon, and this person has none that works.';
    private const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

    /**
     * @param array $flow Flows::latest()
     * @param array $run row of email_flow_runs with "context" decoded
     * @return array{outcome: string, detail: ?string, coupon_id?: int}|DateTimeImmutable a time: try again then
     */
    public static function perform(array $flow, array $run, array $step): array|DateTimeImmutable
    {
        $settings = $step['settings'];
        return match ($step['type']) {
            'condition' => ['outcome' => Goals::meets($settings['rules'], $flow['trigger_type'], $run) ? 'yes' : 'no', 'detail' => null],
            'email' => self::email($flow, $run, $step['id'], $settings),
            'whatsapp' => self::whatsapp($flow, $run, $settings),
            'coupon' => self::coupon($flow, $run, $step['id'], $settings),
            'notify' => self::notify($flow, $run, $settings),
            'tag' => self::tag($run['email'], $settings['tag']),
            'stop' => ['outcome' => 'done', 'detail' => null],
        };
    }

    private static function email(array $flow, array $run, string $stepId, array $settings): array|DateTimeImmutable
    {
        $isMarketing = $settings['purpose'] === 'marketing';
        $quiet = $isMarketing ? Clock::quietUntil() : null;
        if ($quiet !== null) {
            return $quiet;
        }
        $person = People::find($run['email'], $run['user_id']);
        $context = Occasion::context($flow['trigger_type'], $run['context'], $person);
        if (self::lacksCoupon($settings['design'], $context)) {
            return ['outcome' => 'skipped', 'detail' => self::NO_COUPON];
        }
        $refusal = Sends::queue(
            ['kind' => 'flow', 'source_id' => $run['flow_id'], 'name' => $flow['name'], 'step_id' => $stepId, 'run_id' => $run['id']],
            $person,
            $settings['design'],
            $context,
            $isMarketing,
        );
        return $refusal === null ? ['outcome' => 'sent', 'detail' => null] : ['outcome' => 'skipped', 'detail' => $refusal];
    }

    /**
     * Would the mail promise a personal coupon that the person does not have? A text for that case in the subject, as in
     * {{coupon_value|A last reminder}}, says that the mail makes sense without one, too.
     */
    public static function lacksCoupon(array $design, Context $context): bool
    {
        if (($context->data['coupon'] ?? null) !== null || preg_match('/\{\{\s*coupon_\w+\s*\|/', $design['subject'])) {
            return false;
        }
        foreach (Design::flat($design['blocks']) as $block) {
            if ($block['type'] === 'coupon' && $block['settings']['source'] === 'personal' && $block['show_if'] === null) {
                return true;
            }
        }
        return preg_match('/\{\{\s*coupon_\w+\s*\}\}/', $design['subject'] . $design['preheader']) === 1;
    }

    private static function whatsapp(array $flow, array $run, array $settings): array|DateTimeImmutable
    {
        $quiet = Clock::quietUntil();
        if ($quiet !== null) {
            return $quiet;
        }
        $person = People::find($run['email'], $run['user_id']);
        if ($person['phone'] === null) {
            return ['outcome' => 'skipped', 'detail' => 'No phone number is known.'];
        }
        $values = self::values($settings['values'], Occasion::context($flow['trigger_type'], $run['context'], $person));
        if (in_array('', $values, true)) {
            return ['outcome' => 'skipped', 'detail' => 'One of the values is empty for this person, and WhatsApp refuses empty values.'];
        }
        $id = WhatsApp::sendTemplate($person['phone'], $settings['template'], $settings['language'], $values, ['user_id' => $run['user_id'], 'order_id' => $run['context']['order_id'] ?? null, 'purpose' => 'marketing']);
        Sends::assertTransaction();
        return $id === null ? ['outcome' => 'skipped', 'detail' => 'No consent to offers on WhatsApp, or Snapkio is not connected.'] : ['outcome' => 'sent', 'detail' => null];
    }

    /** @return list<string> */
    public static function values(array $texts, Context $context): array
    {
        return array_map(static fn (string $text): string => trim(Variables::fill($text, $context->variables)), $texts);
    }

    private static function coupon(array $flow, array $run, string $stepId, array $settings): array
    {
        if (!Features::on('coupons')) {
            return ['outcome' => 'skipped', 'detail' => self::COUPONS_OFF];
        }
        if ($settings['once']) {
            People::lock($run['email']);
            $earlier = Db::one(
                'SELECT c.id, c.code, c.used_count = 0 AND c.is_active = 1 AND c.ends_at > NOW() AS is_open FROM email_coupons e JOIN coupons c ON c.id = e.coupon_id WHERE e.email = ? AND e.flow_id = ? AND e.step_id = ? ORDER BY c.id DESC LIMIT 1',
                [$run['email'], $run['flow_id'], $stepId],
            );
            if ($earlier !== null) {
                return $earlier['is_open']
                    ? ['outcome' => 'done', 'detail' => "Still has the coupon {$earlier['code']} from before.", 'coupon_id' => $earlier['id']]
                    : ['outcome' => 'skipped', 'detail' => 'Has already had a coupon from this step.'];
            }
        }
        $isPercent = $settings['type'] === 'percent';
        $coupon = [
            'title' => mb_substr("Personal coupon: {$flow['name']}", 0, 120), 'type' => $settings['type'], 'value' => $settings['value'], 'max_discount' => $isPercent ? $settings['max_discount'] : null,
            'min_subtotal' => $settings['min_subtotal'], 'first_order_only' => $settings['first_order_only'], 'usage_limit' => 1, 'per_user_limit' => 1, 'is_public' => false,
            'ends_at' => date('Y-m-d 23:59:59', strtotime("+{$settings['days']} days")),
        ];
        do {
            $code = self::code($settings['prefix']);
        } while (Db::value('SELECT 1 FROM coupons WHERE code = ?', [$code]) !== null);
        $id = Db::insert('coupons', ['code' => $code] + $coupon);
        Db::insert('email_coupons', ['coupon_id' => $id, 'flow_id' => $run['flow_id'], 'step_id' => $stepId, 'run_id' => $run['id'], 'email' => $run['email']]);
        return ['outcome' => 'done', 'detail' => $code, 'coupon_id' => $id];
    }

    /** "THANKS-7KQ4MX": no letters that look like digits, and too many possibilities to guess. */
    private static function code(string $prefix): string
    {
        $code = '';
        for ($i = 0; $i < 6; $i++) {
            $code .= self::CODE_LETTERS[random_int(0, strlen(self::CODE_LETTERS) - 1)];
        }
        $prefix = strtoupper(preg_replace('/[^A-Za-z0-9]+/', '', $prefix));
        return $prefix === '' ? $code : "$prefix-$code";
    }

    private static function notify(array $flow, array $run, array $settings): array
    {
        $person = People::find($run['email'], $run['user_id']);
        $ids = $run['context'];
        [$title, $text] = self::values([$settings['title'], (string) $settings['text']], Occasion::context($flow['trigger_type'], $ids, $person));
        $link = match (true) {
            isset($ids['order_id']) => "/admin/orders/{$ids['order_id']}",
            isset($ids['quote_id']) => "/admin/bulk-orders/{$ids['quote_id']}",
            $run['user_id'] !== null => "/admin/customers/{$run['user_id']}",
            default => '/admin/subscribers?q=' . rawurlencode($run['email']),
        };
        Notifier::add(isset($ids['quote_id']) ? 'bulk_quote' : 'contact', $title, trim("$text\n{$run['email']}"), $link);
        if ($settings['email']) {
            $facts = ['Person' => $run['email'], 'Flow' => $flow['name']] + ($text === '' ? [] : ['Note' => $text]);
            Mailer::queue(Settings::get('order_alert_email') ?: Settings::get('support_email'), Settings::get('store_name'), MailTemplates::staffAlert($title, $facts, $link));
        }
        return ['outcome' => 'done', 'detail' => null];
    }

    private static function tag(string $email, string $tag): array
    {
        Db::exec('INSERT IGNORE INTO email_tags (email, tag) VALUES (?, ?)', [$email, $tag]);
        return ['outcome' => 'done', 'detail' => null];
    }
}
