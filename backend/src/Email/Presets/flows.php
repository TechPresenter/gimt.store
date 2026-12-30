<?php
declare(strict_types=1);

use Gimt\Email\Design;
use Gimt\Email\Flows\FlowDoc;

/**
 * Ready-made flows: key => [name, what it does, icon, doc]. They are installed as paused drafts, so that the owner reads
 * the mails and the size of the coupons before anybody gets one.
 */
$step = FlowDoc::make(...);
$wait = static fn (int $amount, string $unit = 'days'): array => $step('wait', ['amount' => $amount, 'unit' => $unit]);
$until = static fn (string $time, array $weekdays = []): array => $step('wait', ['mode' => 'until', 'time' => $time, 'weekdays' => $weekdays]);
$mail = static fn (string $subject, string $preheader, array $blocks, string $purpose = 'marketing'): array => $step('email', ['purpose' => $purpose, 'design' => Design::compose($subject, $preheader, $blocks)]);
$service = static fn (string $subject, string $preheader, array $blocks): array => $mail($subject, $preheader, $blocks, 'service');
$is = static fn (string $rule, string $op = 'yes', mixed $value = null): array => ['match' => 'all', 'rules' => [['rule' => $rule, 'op' => $op, 'value' => $value]]];
$flow = static fn (string $trigger, array $settings, array $entry, string $goal, array $steps): array => [
    'trigger' => ['type' => $trigger, 'settings' => $settings],
    'entry' => $entry + ['limit' => 'once', 'days' => 30, 'rules' => ['match' => 'all', 'rules' => []]],
    'goal' => $goal,
    'steps' => $steps,
];
// People who have not agreed to offers would only walk past every mail.
$agreed = ['rules' => $is('consent')];

$opening = static fn (string $icon, string $title, string $html): array => [
    ['icon', ['icon' => $icon], ['style' => ['padding_top' => 36, 'padding_bottom' => 6]]],
    ['heading', ['text' => $title, 'align' => 'center'], ['style' => ['padding_top' => 12]]],
    ['text', ['html' => $html, 'align' => 'center']],
];
$letter = static fn (string $title, string $html): array => [['heading', ['text' => $title], ['style' => ['padding_top' => 32]]], ['text', ['html' => $html]]];
$button = static fn (string $label, string $url, array $more = []): array => ['button', ['label' => $label, 'url' => $url] + $more, ['style' => ['padding_bottom' => 28]]];
$coupon = ['coupon', ['source' => 'personal', 'button_label' => 'Use my coupon']];
$products = static fn (string $source, int $limit = 4, array $more = []): array => ['products', ['source' => $source, 'limit' => $limit] + $more];
$small = static fn (string $title): array => ['heading', ['text' => $title, 'size' => 'medium'], ['style' => ['padding_top' => 24]]];
$end = ['spacer', ['height' => 16]];

return [
    'welcome' => ['Welcome series', 'Three friendly mails for new customers: how the shop helps, a small coupon for the first order, and a last hint. Ends as soon as they order.', 'sparkles', $flow('account_created', [], $agreed, 'ordered', [
        $wait(1),
        $mail('Good to have you here, {{first_name|friend}}', 'Three things that make studying with us easier.', [
            ['hero', ['eyebrow' => 'Welcome to {{store_name}}', 'title' => 'Everything for your next chapter', 'text' => 'Books, stationery and learning kits, all in one place.', 'button_label' => 'Look around', 'button_url' => '/shop', 'image' => '/images/email/student.png', 'image_alt' => 'A student with books']],
            ['text', ['html' => '<p>Hello {{first_name|there}},</p><p>Thank you for opening an account. Here is what it does for you:</p>'], ['style' => ['padding_top' => 24]]],
            ['list', ['items' => ['Find books by class, exam or subject', 'Follow every order and download the invoice', 'Keep all your e-books in one digital library']]],
            $small('Where would you like to start?'),
            ['columns', ['layout' => '1-1', 'boxed' => true], ['columns' => [
                [['heading', ['text' => 'For school', 'size' => 'small']], ['text', ['html' => '<p>Textbooks, notebooks and kits for every class.</p>', 'size' => 'small']], ['button', ['label' => 'Browse categories', 'url' => '/categories', 'style' => 'link', 'align' => 'left']]],
                [['heading', ['text' => 'For exams', 'size' => 'small']], ['text', ['html' => '<p>Guides and practice papers, sorted by exam.</p>', 'size' => 'small']], ['button', ['label' => 'Choose your exam', 'url' => '/exams', 'style' => 'link', 'align' => 'left']]],
            ]]],
            $end,
        ]),
        $wait(3),
        $step('coupon', ['value' => 10, 'max_discount' => 100, 'min_subtotal' => 499, 'days' => 10, 'prefix' => 'WELCOME', 'first_order_only' => true]),
        $mail('{{coupon_value}} on your first order', 'Your personal code is inside. It works until {{coupon_ends}}.', [
            ...$opening('gift', 'A small gift to start with', '<p>Hello {{first_name|there}}, this code is only for you. Type it in at the cart and the discount is yours.</p>'),
            $coupon,
            $small('Popular with other students'),
            $products('bestsellers'),
            $end,
        ]),
        $wait(5),
        $mail('Need help choosing, {{first_name|friend}}?', 'Tell us your class or exam.', [
            ...$letter('Not sure which book is right?', '<p>Hello {{first_name|there}},</p><p>There are many books for the same subject, and it is not easy to see which one fits. Tell us your class or exam, and we will help you choose.</p><p>Just reply to this e-mail or call {{support_phone}} ({{support_hours}}).</p>'),
            ['notice', ['html' => '<p>Your code <strong>{{coupon_code}}</strong> is still waiting. It works until {{coupon_ends}}.</p>'], ['show_if' => ['variable' => 'coupon_code', 'is' => 'filled']]],
            $button('Browse the shop', '/shop'),
        ]),
    ])],

    'newsletter_welcome' => ['Newsletter welcome', 'Greets people who signed up for the newsletter and shows them the new arrivals.', 'mail-plus', $flow('newsletter', [], [], 'none', [
        $wait(5, 'minutes'),
        $mail('You are on the list', 'New books, study material and offers, straight to your inbox.', [
            ...$opening('mail', 'Thank you for signing up', '<p>Hello {{first_name|there}}, from now on you hear from us when something new or useful is in the shop: books, study material and offers. You can leave the list whenever you like.</p>'),
            $button('See the offers', '/offers'),
            $small('Just arrived'),
            $products('new'),
            $end,
        ]),
    ])],

    'cart' => ['Abandoned cart', 'Reminds signed-in customers of their cart after 1 hour, 24 hours and 72 hours. The last mail has a small coupon. Ends as soon as they order.', 'shopping-cart', $flow('cart_abandoned', ['after_minutes' => 60], ['limit' => 'days', 'days' => 14] + $agreed, 'ordered', [
        $mail('Your cart is waiting', 'We have kept everything for you.', [
            ...$opening('shopping-cart', 'Still thinking about it?', '<p>Hello {{first_name|there}}, you left {{cart_count}} items in your cart. We have kept them for you.</p>'),
            $products('context', 4, ['layout' => 'list', 'button_label' => null]),
            ['details', ['rows' => [['label' => 'Value of your cart', 'value' => '{{cart_total}}']]]],
            $button('Go to my cart', '/cart'),
        ]),
        $wait(23, 'hours'),
        $mail('Can we help you with your order?', 'Delivery, payment, returns: the answers are here.', [
            ...$letter('Something unclear?', '<p>Hello {{first_name|there}},</p><p>Your cart is still there. If a question kept you from ordering, here are the answers we give most often.</p>'),
            ['list', ['items' => ['Pay online by UPI, card or net banking, or in cash where your PIN code allows it', 'Enter your PIN code at the checkout to see the delivery time and charge', 'If something arrives damaged, open the order and ask for a return']]],
            $products('context', 3, ['layout' => 'list', 'button_label' => null]),
            $button('Finish my order', '/cart'),
            ['text', ['html' => '<p>Another question? Just reply to this e-mail.</p>', 'size' => 'small', 'align' => 'center'], ['style' => ['padding_top' => 0, 'padding_bottom' => 28]]],
        ]),
        $wait(48, 'hours'),
        $step('coupon', ['value' => 5, 'max_discount' => 100, 'min_subtotal' => 499, 'days' => 3, 'prefix' => 'CART']),
        $mail('{{coupon_value|A last reminder}}: your cart is still here', 'After this we will not remind you again.', [
            ...$opening('percent', 'One last reminder', '<p>Hello {{first_name|there}}, the products in your cart are still available. After this mail we will not remind you again.</p>'),
            $coupon,
            $products('context', 4, ['layout' => 'list', 'button_label' => null]),
            $button('Go to my cart', '/cart'),
        ]),
    ])],

    'payment' => ['Payment reminder', 'Tells customers whose online payment did not go through how to try again, before the order is cancelled.', 'hourglass', $flow('payment_pending', [], ['limit' => 'every'], 'ordered', [
        $wait(10, 'minutes'),
        $service('Your order {{order_number}} is not paid yet', 'You can try the payment again from your order page.', [
            ...$opening('wallet', 'Shall we try the payment again?', '<p>Hello {{first_name|there}}, we have not received a payment for order <strong>{{order_number}}</strong> yet. If money has already left your account, please wait a few minutes: it usually arrives by itself, or your bank sends it back.</p>'),
            ['order_summary', ['title' => 'Your order']],
            $button('Open my order', '{{order_url}}'),
            ['text', ['html' => '<p>Orders that stay unpaid are cancelled automatically, so that the products go back on the shelf.</p>', 'size' => 'small', 'align' => 'center'], ['style' => ['padding_top' => 0, 'padding_bottom' => 28]]],
        ]),
    ])],

    'first_order' => ['First order thank you', 'A personal thank you after the first order, and two weeks later a look at what is new.', 'heart', $flow('order_placed', ['first_only' => true], [], 'none', [
        $wait(3, 'hours'),
        $service('Thank you for your first order, {{first_name|friend}}', 'A few words about what happens now.', [
            ...$letter('Thank you for trusting us', '<p>Hello {{first_name|there}},</p><p>This is your first order with us, and we want everything to be right. This is what happens now with order <strong>{{order_number}}</strong>:</p>'),
            ['list', ['items' => ['We pack your order carefully', 'You get a mail with the tracking number when it leaves', 'You can see every step on your order page'], 'marker' => 'number']],
            ['notice', ['html' => '<p><strong>Something not right?</strong> Reply to this e-mail or call {{support_phone}}. We answer {{support_hours}}.</p>']],
            $button('View my order', '{{order_url}}'),
        ]),
        $wait(14),
        $step('condition', ['rules' => $is('consent')], [
            $mail('What to read next, {{first_name|friend}}?', 'New in the shop since your last visit.', [
                ...$letter('Ready for the next one?', '<p>Hello {{first_name|there}},</p><p>We hope your order is already in use. Here is what has arrived since then.</p>'),
                $products('new'),
                $button('See everything new', '/collection/new-arrivals'),
            ]),
        ]),
    ])],

    'review' => ['Review request', 'Asks for a review 7 days after the delivery, and once more a week later. Ends when a review has been written.', 'star', $flow('order_delivered', [], ['limit' => 'days', 'days' => 14] + $agreed, 'reviewed', [
        $wait(7),
        $until('11:00'),
        $mail('How do you like it, {{first_name|friend}}?', 'Your opinion helps other students choose.', [
            ...$opening('star', 'How was your order?', '<p>Hello {{first_name|there}}, you have had some time with your order now. Would you tell others what you think? One or two sentences are enough.</p>'),
            ['review'],
            ['text', ['html' => '<p>Are you not happy with something? Please reply to this e-mail first, so that we can put it right.</p>', 'size' => 'small', 'align' => 'center'], ['style' => ['padding_bottom' => 28]]],
        ]),
        $wait(7),
        $until('18:00'),
        $mail('A minute for other students?', 'Tap the stars to begin.', [
            ...$letter('Your view counts', '<p>Hello {{first_name|there}},</p><p>Before buying a book, most of us want to know what others think of it. If you have a minute, share what was good and what was not.</p>'),
            ['review', ['limit' => 2]],
            $end,
        ]),
    ])],

    'win_back' => ['Win-back', 'Writes to customers who have not ordered for 90 days and offers a personal coupon.', 'calendar-x', $flow('inactive', ['days' => 90], ['limit' => 'days', 'days' => 180] + $agreed, 'ordered', [
        $until('10:00'),
        $step('coupon', ['value' => 10, 'max_discount' => 150, 'min_subtotal' => 499, 'days' => 14, 'prefix' => 'AGAIN']),
        $mail('It has been a while, {{first_name|friend}}', 'A lot is new, and there is a code for you inside.', [
            ['hero', ['title' => 'Good to see you again', 'text' => 'New books, new practice papers, and a little something for you.', 'button_label' => 'See what is new', 'button_url' => '/collection/new-arrivals', 'image' => '/images/email/exam-books.png', 'image_alt' => 'A stack of books']],
            ['text', ['html' => '<p>Hello {{first_name|there}},</p><p>Your last order was some time ago. If you are starting something new, we would like to help again.</p>'], ['style' => ['padding_top' => 24]]],
            $coupon,
            $small('Popular right now'),
            $products('trending'),
            $end,
        ]),
        $wait(8),
        $step('condition', ['rules' => $is('opened_last')], [
            $mail('Your coupon ends on {{coupon_ends}}', 'After that the code stops working.', [
                ...$opening('clock', 'Only a few days left', '<p>Hello {{first_name|there}}, your personal code still works until {{coupon_ends}}.</p>'),
                $coupon,
                $end,
            ]),
        ]),
    ])],

    'ebook_tips' => ['E-book reader tips', 'Explains the digital library after the first e-book, and shows more e-books ten days later.', 'tablet-smartphone', $flow('ebook_bought', [], [], 'none', [
        $wait(1),
        $service('Getting the most out of your e-book', 'Four small tips for reading on a phone or laptop.', [
            ...$opening('lightbulb', 'Read better on a screen', '<p>Hello {{first_name|there}}, thank you for choosing an e-book. These tips make studying with it easier.</p>'),
            ['list', ['items' => ['Download the file on Wi-Fi, then read without internet', 'Turn the phone sideways for tables and diagrams', 'Use the search of your reader to jump to a topic', 'Look away from the screen for a moment every 20 minutes'], 'marker' => 'number']],
            ['ebooks'],
            ['text', ['html' => '<p>Your e-books stay in your digital library, so you can download them again on a new device.</p>', 'size' => 'small', 'align' => 'center'], ['style' => ['padding_bottom' => 28]]],
        ]),
        $wait(10),
        $step('condition', ['rules' => $is('consent')], [
            $mail('More e-books for your library', 'Ready to read as soon as they are paid.', [
                ...$letter('What will you study next?', '<p>Hello {{first_name|there}},</p><p>An e-book is with you the moment you have paid for it: no parcel, no waiting. Perhaps one of these fits.</p>'),
                $products('ebooks'),
                $button('All e-books', '/ebooks'),
            ]),
        ]),
    ])],

    'quote' => ['Quotation follow-up', 'Asks institutions whether they have questions about a quotation, and reminds your team to call. Ends when the quotation is accepted or declined.', 'school', $flow('quote_sent', [], ['limit' => 'every'], 'quote_answered', [
        $wait(3),
        $until('11:00', [1, 2, 3, 4, 5]),
        $service('Any questions about quotation {{quote_number}}?', 'We are happy to change quantities or titles.', [
            ...$letter('Is our quotation right for you?', '<p>Dear {{customer_name|customer}},</p><p>A few days ago we sent you quotation <strong>{{quote_number}}</strong> for {{institution_name|your institution}}. Would you like to change titles or quantities, or do you have a question? Just reply to this e-mail.</p>'),
            ['quote_items'],
            ['button', ['label' => 'Accept or decline', 'url' => '{{quote_url}}'], ['show_if' => ['variable' => 'quote_url', 'is' => 'filled']]],
            $end,
        ]),
        $wait(4),
        $step('notify', ['title' => 'Please call about quotation {{quote_number}}', 'text' => 'No answer for a week. Amount: {{quote_amount}}, valid until {{quote_valid_until}}.', 'email' => true]),
    ])],

    // A sale makes many wishes cheaper at once. One mail that leads to the whole wishlist, not one for each.
    'wishlist' => ['Wishlist price drop', 'Tells customers when something on their wishlist becomes cheaper, at most every third day.', 'badge-percent', $flow('wishlist_cheaper', ['min_percent' => 5], ['limit' => 'days', 'days' => 3] + $agreed, 'ordered', [
        $mail('Now cheaper: {{product_name}}', 'From {{product_old_price}} to {{product_price}}.', [
            ...$opening('heart', 'Your wish has become cheaper', '<p>Hello {{first_name|there}}, <strong>{{product_name}}</strong> is on your wishlist. It now costs <strong>{{product_price}}</strong> instead of {{product_old_price}}.</p>'),
            $products('context', 1, ['layout' => 'list', 'button_label' => null]),
            ['button', ['label' => 'View the product', 'url' => '{{product_url}}']],
            $button('See the prices of my whole wishlist', '/wishlist', ['style' => 'link']),
        ]),
    ])],

    'back_in_stock' => ['Back in stock', 'Tells customers when a sold-out product on their wishlist can be bought again, at most once a day.', 'package-plus', $flow('back_in_stock', [], ['limit' => 'days', 'days' => 1] + $agreed, 'ordered', [
        $mail('Back in stock: {{product_name}}', 'You had it on your wishlist.', [
            ...$opening('package', 'It is back', '<p>Hello {{first_name|there}}, <strong>{{product_name}}</strong> from your wishlist can be ordered again.</p>'),
            $products('context', 1, ['layout' => 'list', 'button_label' => null]),
            ['button', ['label' => 'View the product', 'url' => '{{product_url}}']],
            $button('See my whole wishlist', '/wishlist', ['style' => 'link']),
        ]),
    ])],

    'coupon_reminder' => ['Coupon reminder', 'Reminds people of a personal coupon two days before it ends, if it has not been used.', 'ticket-percent', $flow('coupon_expiring', ['days_before' => 2], ['limit' => 'every'] + $agreed, 'ordered', [
        $until('10:00'),
        $mail('Your {{coupon_value}} ends on {{coupon_ends}}', 'A short reminder, so that it does not get lost.', [
            ...$opening('clock', 'Your coupon ends soon', '<p>Hello {{first_name|there}}, you have not used your personal coupon yet. It works until <strong>{{coupon_ends}}</strong>.</p>'),
            $coupon,
            $end,
        ]),
    ])],
];
