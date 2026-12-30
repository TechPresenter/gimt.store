<?php
declare(strict_types=1);

namespace Gimt\Email;

use Gimt\Core\ApiException;
use Gimt\Core\Config;
use Gimt\Email\Flows\Occasion;
use Gimt\Email\Render\Renderer;

/** Shows a design as it would arrive, before it is saved or sent. */
final class Preview
{
    /** Stands in links of previews and test mails; the unsubscribe page explains it. */
    public const TEST_TOKEN = 'test';

    /**
     * @param array{type: 'template'|'flow'|'campaign', key: ?string, is_service: bool} $use where the design belongs: key of the template or of the trigger
     * @param ?array $person People::find(); null = an invented customer
     * @param bool $isMarked with the marks the editor needs to find its blocks in the HTML
     * @return array MailPreview in frontend/src/types/email.ts
     */
    public static function make(array $design, array $use, ?array $look = null, ?array $person = null, bool $isMarked = false): array
    {
        $context = self::context($use, $person);
        $mail = Renderer::render($design, $context, $look);
        $bytes = strlen($mail['html']);
        $mail = $isMarked ? Renderer::render($design, $context, $look, true) : $mail;
        return $mail + ['bytes' => $bytes, 'max_bytes' => Renderer::MAX_BYTES, 'warnings' => Design::warnings($design), 'uses_example' => $person === null || ($use['type'] !== 'campaign' && self::latest($use, $person) === null)];
    }

    /** @return list<string> variables and data a design may use */
    public static function groups(array $use): array
    {
        return match ($use['type']) {
            'template' => Schema::templateGroups($use['key']),
            'flow' => Schema::triggerGroups($use['key']),
            'campaign' => Campaigns::GROUPS,
        };
    }

    /** The latest order, cart or quotation of the person that the mail can be about; [] when it is about nothing of the kind. */
    private static function latest(array $use, array $person): ?array
    {
        return Occasion::latest($use['type'] === 'flow' ? $use['key'] : self::occasionOf($use['key']), $person);
    }

    /** The trigger with the same data as a mail of the shop. */
    private static function occasionOf(string $template): string
    {
        $groups = Schema::templateGroups($template);
        return match (true) {
            $template === 'ebook_ready' => 'ebook_bought',
            in_array('order', $groups, true) => 'order_placed',
            default => $template,
        };
    }

    private static function context(array $use, ?array $person): Context
    {
        $ids = $person !== null && $use['type'] !== 'campaign' ? self::latest($use, $person) : null;
        $context = $ids === null || $use['type'] === 'template' ? Context::example(self::groups($use), $use['key']) : Occasion::context($use['key'], $ids, $person);
        if ($person !== null) {
            $context = $context->person($person['name']);
        }
        if ($ids && $use['type'] === 'template') {
            $context = self::real($context, Occasion::context(self::occasionOf($use['key']), $ids, $person));
        } elseif ($ids !== null && in_array('coupon', self::groups($use), true)) {
            $context = $context->coupon(Context::example(['coupon'])->data['coupon']);
        }
        $context->unsubscribeUrl = $use['type'] === 'template' || $use['is_service'] ? null : Config::url('/unsubscribe?token=' . self::TEST_TOKEN);
        return $context;
    }

    /** The real order or quotation in place of the invented one, as far as the mail expects it to have got. */
    private static function real(Context $example, Context $real): Context
    {
        if (!isset($real->data['order'])) {
            return $example->with($real->variables, $real->data);
        }
        $order = ['status' => $example->data['order']['status']] + $real->data['order'];
        $titles = array_column(array_filter($real->data['items'], static fn (array $item): bool => $item['type'] === 'digital'), 'name');
        // Mails about an order greet with the name typed at checkout.
        return $example->with($real->variables, ['order' => $order, 'titles' => $titles] + $real->data)->person($order['contact_name']);
    }

    /** Gmail hides the end of longer mails, and with it the unsubscribe link. */
    public static function assertSize(array $design, array $use, string $path = 'design'): void
    {
        if (strlen(Renderer::render($design, self::context($use, null))['html']) > Renderer::MAX_BYTES) {
            throw ApiException::validation(["$path.blocks" => 'This mail is too long: Gmail would cut it off. Remove some blocks or products.']);
        }
    }
}
