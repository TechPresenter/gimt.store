<?php
declare(strict_types=1);

/**
 * Built-in designs of the mails the shop sends by itself: key => [subject, preview text, blocks for Design::compose()].
 * The safety text below a secure button is not part of the design (MailTemplates), so nobody can delete it.
 */
$opening = static fn (string $icon, string $title, string $text, array $style = []): array => [
    ['icon', ['icon' => $icon], ['style' => ['padding_top' => 36, 'padding_bottom' => 6]]],
    ['heading', ['text' => $title, 'align' => 'center'], ['style' => ['padding_top' => 12]]],
    ['text', ['html' => $text, 'align' => 'center'], ['style' => $style]],
];
$toOrder = ['button', ['label' => 'View your order', 'url' => '{{order_url}}'], ['style' => ['padding_top' => 16, 'padding_bottom' => 32]]];
$staffMessage = ['notice', ['html' => '<p>{{status_message}}</p>'], ['show_if' => ['variable' => 'status_message', 'is' => 'filled']]];
$filled = static fn (string $variable): array => ['show_if' => ['variable' => $variable, 'is' => 'filled']];
$empty = static fn (string $variable): array => ['show_if' => ['variable' => $variable, 'is' => 'empty']];
$end = ['spacer', ['height' => 20]];

return [
    'order_placed' => ['Order {{order_number}} received', 'Thank you for shopping with us. Here is everything you ordered.', [
        ...$opening('check', 'Thank you for your order', '<p>Hello {{first_name|there}}, we have received your order <strong>{{order_number}}</strong>.</p>'),
        ['text', ['html' => '<p>We will let you know as soon as it is on its way. You can pay in cash when it arrives.</p>', 'align' => 'center'], ['style' => ['padding_top' => 0]] + $filled('cod_amount')],
        ['text', ['html' => '<p>Your payment has arrived and we are getting everything ready.</p>', 'align' => 'center'], ['style' => ['padding_top' => 0]] + $empty('cod_amount')],
        ['order_progress', [], ['style' => ['padding_top' => 20, 'padding_bottom' => 16]]],
        ['order_summary', ['title' => 'Your order']],
        ['address', [], ['style' => ['padding_top' => 12]]],
        $toOrder,
    ]],
    'payment_received' => ['Payment received for order {{order_number}}', 'Your payment was successful.', [
        ...$opening('wallet', 'Payment received', '<p>Hello {{first_name|there}}, thank you. Your payment of <strong>{{order_total}}</strong> for order <strong>{{order_number}}</strong> was successful.</p>'),
        ['details', ['rows' => [['label' => 'Order', 'value' => '{{order_number}}'], ['label' => 'Amount', 'value' => '{{order_total}}'], ['label' => 'Invoice', 'value' => '{{invoice_number}}']]]],
        ['text', ['html' => '<p>You can download the invoice from your order page.</p>', 'align' => 'center'], $filled('invoice_number')],
        $toOrder,
    ]],
    'order_processing' => ['We are preparing order {{order_number}}', 'Your order is in good hands.', [
        ...$opening('package', 'We are preparing your order', '<p>Hello {{first_name|there}}, we have started preparing your order <strong>{{order_number}}</strong>.</p>'),
        $staffMessage,
        ['order_progress', [], ['style' => ['padding_top' => 20]]],
        ['order_summary', ['title' => 'Your order']],
        $toOrder,
    ]],
    'order_packed' => ['Order {{order_number}} is packed', 'It is waiting for the courier.', [
        ...$opening('package', 'Packed and ready to go', '<p>Hello {{first_name|there}}, your order <strong>{{order_number}}</strong> is packed and waiting for the courier. You will get the tracking number as soon as it leaves.</p>'),
        $staffMessage,
        ['order_progress', [], ['style' => ['padding_top' => 20]]],
        ['order_summary', ['title' => 'In the parcel', 'show_totals' => false]],
        $toOrder,
    ]],
    'order_shipped' => ['Order {{order_number}} has been shipped', 'Your order is on its way. Here is the tracking number.', [
        ...$opening('truck', 'Your order is on its way', '<p>Hello {{first_name|there}}, we have handed order <strong>{{order_number}}</strong> to the courier.</p>'),
        $staffMessage,
        ['order_progress', [], ['style' => ['padding_top' => 20]]],
        ['tracking'],
        ['notice', ['html' => '<p>Please keep <strong>{{cod_amount}}</strong> ready for the delivery person.</p>', 'tone' => 'warning'], $filled('cod_amount')],
        ['order_summary', ['title' => 'In the parcel', 'show_totals' => false]],
        ['address', ['show_payment' => false]],
        $end,
    ]],
    'order_out_for_delivery' => ['Order {{order_number}} arrives today', 'Please keep your phone reachable.', [
        ...$opening('map-pin', 'Arriving today', '<p>Hello {{first_name|there}}, your order <strong>{{order_number}}</strong> is out for delivery. Please keep your phone reachable, because the delivery person may call.</p>'),
        $staffMessage,
        ['notice', ['html' => '<p>Please keep <strong>{{cod_amount}}</strong> ready for the delivery person.</p>', 'tone' => 'warning'], $filled('cod_amount')],
        ['address', ['show_payment' => false]],
        $toOrder,
    ]],
    'order_delivered' => ['Order {{order_number}} has been delivered', 'We hope you like it.', [
        ...$opening('gift', 'Delivered', '<p>Hello {{first_name|there}}, your order <strong>{{order_number}}</strong> has arrived. We hope everything is just right.</p>'),
        $staffMessage,
        ['order_progress', [], ['style' => ['padding_top' => 20]]],
        ['order_summary', ['title' => 'What you received', 'show_totals' => false]],
        ['notice', ['html' => '<p><strong>Something damaged or missing?</strong> Open your order and ask for a return, or write to our support team at {{support_email}}. We will sort it out.</p>']],
        $toOrder,
    ]],
    'order_cancelled' => ['Order {{order_number}} has been cancelled', 'Here is what happens next.', [
        ...$opening('x', 'Your order was cancelled', '<p>Hello {{first_name|there}}, order <strong>{{order_number}}</strong> has been cancelled.</p>'),
        $staffMessage,
        ['text', ['html' => '<p>If you have already paid, we send the money back to the account or card you used. You will get another mail when the refund is on its way.</p>', 'align' => 'center']],
        ['order_summary', ['title' => 'Cancelled order', 'show_totals' => false]],
        $toOrder,
    ]],
    'return_approved' => ['Your return for order {{order_number}} is approved', 'Here is what happens next.', [
        ...$opening('rotate-ccw', 'Your return is approved', '<p>Hello {{first_name|there}}, we have approved the return of <strong>{{product_name}}</strong> from order <strong>{{order_number}}</strong>.</p>'),
        $staffMessage,
        ['text', ['html' => '<p>Please pack the product safely with everything that came with it. You will get another mail when your refund is on its way.</p>', 'align' => 'center']],
        $toOrder,
    ]],
    'return_rejected' => ['About your return for order {{order_number}}', 'We could not accept your request.', [
        ...$opening('x', 'We cannot accept this return', '<p>Hello {{first_name|there}}, we have checked your request to return <strong>{{product_name}}</strong> from order <strong>{{order_number}}</strong>. We are sorry that we cannot accept it.</p>'),
        $staffMessage,
        ['text', ['html' => '<p>Do you have a question about this? Write to us at {{support_email}}.</p>', 'align' => 'center']],
        $toOrder,
    ]],
    'order_returned' => ['We have received your return for order {{order_number}}', 'Thank you for sending it back.', [
        ...$opening('rotate-ccw', 'Your return has arrived', '<p>Hello {{first_name|there}}, we have received the products you sent back from order <strong>{{order_number}}</strong>.</p>'),
        $staffMessage,
        ['text', ['html' => '<p>We check them now. If a refund is due, you will get another mail when the money is on its way.</p>', 'align' => 'center']],
        $toOrder,
    ]],
    'refund' => ['Refund for order {{order_number}}', 'Your money is on its way back to you.', [
        ...$opening('wallet', 'Your refund is on its way', '<p>Hello {{first_name|there}}, we have sent back <strong>{{refund_amount}}</strong> for order <strong>{{order_number}}</strong>.</p>'),
        ['details', ['rows' => [['label' => 'Order', 'value' => '{{order_number}}'], ['label' => 'Refund', 'value' => '{{refund_amount}}'], ['label' => 'Reason', 'value' => '{{refund_reason}}']]]],
        ['notice', ['html' => '<p>Banks usually take 5 to 7 working days to show the amount in your account.</p>', 'tone' => 'info']],
        $toOrder,
    ]],
    'ebook_ready' => ['Your e-books are ready', 'Open them in your digital library.', [
        ...$opening('book-open', 'Your e-books are ready', '<p>Hello {{first_name|there}}, the e-books from order <strong>{{order_number}}</strong> are now in your digital library.</p>'),
        ['ebooks'],
        ['text', ['html' => '<p>Tip: download them while you are on Wi-Fi, then you can study anywhere without internet.</p><p>E-books are for your personal use. Please do not share the files.</p>', 'size' => 'small', 'align' => 'center'], ['style' => ['padding_top' => 14, 'padding_bottom' => 28]]],
    ]],
    'welcome' => ['Welcome to {{store_name}}', 'Please confirm your e-mail address to finish setting up your account.', [
        ...$opening('sparkles', 'Welcome to {{store_name}}', '<p>Hello, your account is ready. Please confirm your e-mail address, so that order updates and e-book links reach you.</p>'),
        ['action', ['label' => 'Confirm e-mail address']],
        ['divider'],
        ['list', ['items' => ['Books, stationery and learning kits in one place', 'Follow your orders and download invoices', 'All your e-books in one digital library']], ['style' => ['padding_bottom' => 28]]],
    ]],
    'verify_email' => ['Confirm your e-mail address', 'One tap and you are done.', [
        ...$opening('mail', 'Confirm your e-mail address', '<p>Hello, please confirm that this is your e-mail address.</p>'),
        ['action', ['label' => 'Confirm e-mail address'], ['style' => ['padding_bottom' => 32]]],
    ]],
    'reset_password' => ['Reset your password', 'Use this link to choose a new password.', [
        ...$opening('key-round', 'Choose a new password', '<p>Hello {{first_name|there}}, we received a request to reset the password of your account.</p>'),
        ['action', ['label' => 'Choose a new password'], ['style' => ['padding_bottom' => 32]]],
    ]],
    'quote_received' => ['Quote request {{quote_number}} received', 'Our institutional team will contact you.', [
        ...$opening('school', 'Thank you for your enquiry', '<p>Hello, we have received your request. Our team will look at it and send you a quotation.</p>'),
        ['details', ['rows' => [['label' => 'Your reference', 'value' => '{{quote_number}}']]]],
        ['heading', ['text' => 'What happens next', 'size' => 'small'], ['style' => ['padding_top' => 20]]],
        ['list', ['items' => ['We check titles, quantities and availability', 'You get a quotation by e-mail', 'You accept it, and we arrange payment and delivery'], 'marker' => 'number'], ['style' => ['padding_bottom' => 28]]],
    ]],
    'quote_sent' => ['Your quotation {{quote_number}}', 'Your quotation is ready.', [
        ['heading', ['text' => 'Your quotation is ready'], ['style' => ['padding_top' => 32]]],
        ['text', ['html' => '<p>Dear {{customer_name|customer}},</p><p>{{quote_message}}</p>'], $filled('quote_message')],
        ['text', ['html' => '<p>Dear {{customer_name|customer}},</p><p>Thank you for your enquiry. Please find our quotation below.</p>'], $empty('quote_message')],
        ['quote_items'],
        ['button', ['label' => 'Accept or decline', 'url' => '{{quote_url}}'], $filled('quote_url')],
        ['text', ['html' => '<p>Do you have a question, or need a change? Just reply to this e-mail.</p>'], ['style' => ['padding_bottom' => 28]]],
    ]],
    'contact_received' => ['We have received your message', 'Our support team will reply soon.', [
        ...$opening('message-circle', 'Thank you for writing to us', '<p>Hello, your message has arrived. Our support team will reply to this e-mail address.</p>'),
        ['details', ['rows' => [['label' => 'Support hours', 'value' => '{{support_hours}}'], ['label' => 'Phone', 'value' => '{{support_phone}}']]], ['style' => ['padding_bottom' => 28]]],
    ]],
    'vendor_applied' => ['Vendor application received', 'Thank you for your interest in selling with us.', [
        ...$opening('store', 'Thank you for your application', '<p>Hello, we have received your application to sell with {{store_name}}. Our team will review the details and contact you.</p>', ['padding_bottom' => 32]),
    ]],
    'staff_alert' => ['{{alert_title}}', '', [
        ['heading', ['text' => '{{alert_title}}', 'size' => 'medium'], ['style' => ['padding_top' => 28]]],
        ['facts'],
        ['button', ['label' => 'Open in admin', 'url' => '{{admin_url}}', 'align' => 'left'], ['style' => ['padding_top' => 16, 'padding_bottom' => 28]]],
    ]],
    'staff_invite' => ['Your staff account is ready', 'Choose a password to start.', [
        ...$opening('key-round', 'Welcome to the team', '<p>Hello {{first_name|there}}, you now have access to the {{store_name}} admin panel as <strong>{{staff_role}}</strong>.</p>'),
        ['action', ['label' => 'Choose a password'], ['style' => ['padding_bottom' => 32]]],
    ]],
];
