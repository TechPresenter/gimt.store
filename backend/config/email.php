<?php
declare(strict_types=1);

/**
 * Everything the e-mail studio can be told to do, in the form the editor builds its forms from.
 * Fields use the FieldSchema of frontend/src/types/design.ts plus the types listed in types/email.ts;
 * Gimt\Email\Fields checks what comes back.
 */
$field = static fn (string $type, string $key, string $label, mixed $default = null, array $more = []): array => ['key' => $key, 'type' => $type, 'label' => $label, 'default' => $default] + $more;
$options = static fn (array $labels): array => array_map(static fn (string|int $value, string $label): array => ['value' => $value, 'label' => $label], array_keys($labels), $labels);
$select = static fn (string $key, string $label, string|int $default, array $labels, array $more = []): array => $field('select', $key, $label, $default, ['options' => $options($labels)] + $more);
$optional = ['nullable' => true];
$style = ['tab' => 'style'];
$when = static fn (string $key, string|int|bool ...$values): array => ['when' => ['key' => $key, 'in' => $values]];

$align = $select('align', 'Position', 'left', ['left' => 'Left', 'center' => 'Centre', 'right' => 'Right'], $style);
$centered = ['default' => 'center'] + $align;
$color = static fn (string $key, string $label): array => $field('color', $key, $label, null, $optional + $style + ['help' => 'Empty: the colour from your e-mail look.']);
$icons = $options([
    'check' => 'Tick', 'truck' => 'Delivery van', 'package' => 'Parcel', 'wallet' => 'Wallet', 'book-open' => 'Open book', 'gift' => 'Gift', 'rotate-ccw' => 'Return arrow', 'x' => 'Cross',
    'school' => 'School', 'mail' => 'Envelope', 'key-round' => 'Key', 'heart' => 'Heart', 'clock' => 'Clock', 'bell' => 'Bell', 'star' => 'Star', 'percent' => 'Percent', 'shopping-cart' => 'Cart',
    'graduation-cap' => 'Graduation cap', 'sparkles' => 'Sparkles', 'message-circle' => 'Speech bubble', 'store' => 'Shop', 'headphones' => 'Headphones', 'map-pin' => 'Map pin', 'lightbulb' => 'Light bulb',
]);
$url = static fn (string $key, string $label, string $default = '', array $more = []): array => $field('url', $key, $label, $default, ['max' => 500] + $more);

$yesNo = $options(['yes' => 'Yes', 'no' => 'No']);
$number = $options(['at_least' => 'at least', 'at_most' => 'at most', 'is' => 'exactly']);
$ago = $options(['within' => 'in the last … days', 'before' => 'not in the last … days']);
$oneOf = $options(['any_of' => 'any of', 'none_of' => 'none of']);
$days = $field('number', 'value', 'Days', 30, ['min' => 1, 'max' => 3650, 'unit' => 'days']);
$inFlow = static fn (string ...$needs): array => ['flow_only' => true, 'needs' => $needs];
$rule = static fn (string $key, string $label, string $group, array $operators, ?array $value = null, array $more = []): array => $more + ['key' => $key, 'label' => $label, 'group' => $group, 'operators' => $operators, 'value' => $value, 'flow_only' => false, 'needs' => []];

return [
    // ── Look shared by all mails ────────────────────────────
    'brand' => [
        $select('header_style', 'Top of the mail', 'band', ['band' => 'Coloured band', 'plain' => 'Logo on white', 'none' => 'No logo']),
        $field('image', 'logo', 'Logo', '/images/email/logo-teal-light.png', $optional + ['help' => 'On a coloured band use the logo with light letters. PNG or JPEG.']),
        $field('image', 'logo_dark', 'Logo for dark mode', '/images/email/logo-teal-light.png', $optional + $when('header_style', 'plain') + ['help' => 'Shown on phones that use dark mode, where dark letters would disappear.']),
        $field('range', 'logo_width', 'Logo width', 168, ['min' => 60, 'max' => 320, 'unit' => 'px']),
        $select('logo_align', 'Logo position', 'left', ['left' => 'Left', 'center' => 'Centre']),
        $field('color', 'band_from', 'Band colour, left', '#00384d', $when('header_style', 'band')),
        $field('color', 'band_to', 'Band colour, right', '#0b6f8b', $when('header_style', 'band')),
        $field('color', 'accent', 'Buttons and icons', '#006282', $style),
        $field('color', 'accent_text', 'Text on buttons', '#ffffff', $style),
        $field('color', 'heading', 'Headings', '#00384d', $style),
        $field('color', 'text', 'Text', '#41606d', $style),
        $field('color', 'link', 'Links', '#006282', $style),
        $field('color', 'page', 'Background around the mail', '#eef6f9', $style),
        $field('color', 'card', 'Background of the mail', '#ffffff', $style),
        $field('color', 'soft', 'Tinted boxes', '#f0f8fb', $style),
        $select('font', 'Font', 'modern', ['modern' => 'Modern (system font of the device)', 'arial' => 'Arial', 'verdana' => 'Verdana', 'trebuchet' => 'Trebuchet', 'georgia' => 'Georgia', 'times' => 'Times'], $style + ['help' => 'These fonts exist on every phone and computer.']),
        $select('web_font', 'Extra font', '', ['' => 'None', 'Poppins' => 'Poppins', 'Inter' => 'Inter', 'Nunito' => 'Nunito', 'Noto Sans' => 'Noto Sans', 'Montserrat' => 'Montserrat', 'Lora' => 'Lora', 'Merriweather' => 'Merriweather'], $style + ['help' => 'Loaded from Google Fonts. Apple Mail and Thunderbird show it; Gmail and Outlook use the font above instead.']),
        $field('range', 'button_radius', 'Round corners of buttons', 26, $style + ['min' => 0, 'max' => 30, 'unit' => 'px']),
        $field('range', 'card_radius', 'Round corners of the mail', 16, $style + ['min' => 0, 'max' => 30, 'unit' => 'px']),
        $field('textarea', 'footer_text', 'Line at the bottom', '', ['max' => 400, 'help' => 'For example your opening hours or a promise to customers.']),
        $field('toggle', 'footer_contact', 'Show phone and e-mail address', true),
        $field('toggle', 'footer_address', 'Show the postal address', true, ['help' => 'Taken from Settings, General. Marketing mails should always carry it.']),
        $field('toggle', 'footer_social', 'Show social media icons', true),
        $field('toggle', 'footer_legal', 'Show the legal line', true),
    ],
    'brand_presets' => [
        ['key' => 'gimt', 'label' => 'GIMT colours', 'brand' => []],
        ['key' => 'purple', 'label' => 'GIMT purple', 'brand' => ['logo' => '/images/email/logo-light.png', 'logo_dark' => '/images/email/logo-light.png', 'band_from' => '#3d0ca8', 'band_to' => '#6a12e8', 'accent' => '#5b14d6', 'heading' => '#10112e', 'text' => '#4a4b68', 'link' => '#5b14d6', 'page' => '#f3f1fa', 'soft' => '#f6f2ff']],
        ['key' => 'clean', 'label' => 'Clean white', 'brand' => ['header_style' => 'plain', 'logo' => '/images/email/logo-teal.png', 'logo_align' => 'center', 'page' => '#f5f5f8', 'soft' => '#f7f6fb', 'card_radius' => 8, 'button_radius' => 8]],
        ['key' => 'midnight', 'label' => 'Midnight blue', 'brand' => ['band_from' => '#0d103a', 'band_to' => '#2e1a8c', 'accent' => '#2e1a8c', 'link' => '#2e1a8c', 'logo_align' => 'center', 'page' => '#eef0f7', 'soft' => '#f0f2fb', 'button_radius' => 10, 'card_radius' => 12]],
        ['key' => 'letter', 'label' => 'Quiet letter', 'brand' => ['header_style' => 'plain', 'logo' => '/images/email/logo-teal.png', 'font' => 'georgia', 'page' => '#ffffff', 'soft' => '#f8f7fd', 'card_radius' => 0, 'button_radius' => 4]],
    ],

    // ── Limits that protect customers ───────────────────────
    'rules' => [
        $field('toggle', 'quiet', 'Quiet hours', true, ['help' => 'Offers and reminders that fall into this time wait until it is over. Mails about orders always leave at once.']),
        $field('time', 'quiet_from', 'From', '21:00', $when('quiet', true)),
        $field('time', 'quiet_to', 'Until', '09:00', $when('quiet', true)),
        $field('number', 'weekly_cap', 'Most marketing mails per person in 7 days', 4, ['min' => 1, 'max' => 20, 'help' => 'Flows and campaigns together. Whoever has had this many does not get the next one.']),
        $field('number', 'credit_days', 'Days in which an order counts for a mail', 5, ['min' => 1, 'max' => 30, 'help' => 'An order belongs to the last mail in which the customer clicked a link, if it is not older than this.']),
    ],

    // ── Words that are replaced when a mail is sent ─────────
    'variables' => [
        'store' => ['store_name' => ['Name of the shop', 'GIMT.Store'], 'store_url' => ['Address of the shop', 'https://gimt.store/', true], 'support_phone' => ['Support phone', '+91 96254 46477'], 'support_email' => ['Support e-mail', 'support@gimt.store'], 'support_hours' => ['Support hours', 'Mon – Sat, 9 AM – 7 PM']],
        'person' => ['first_name' => ['First name', 'Asha'], 'customer_name' => ['Full name', 'Asha Verma']],
        'order' => ['order_number' => ['Order number', 'GIMT2456'], 'order_total' => ['Order total', '₹1,247'], 'order_date' => ['Order date', '27 Dec 2026'], 'payment_method' => ['Payment method', 'Cash on delivery'], 'cod_amount' => ['Cash to pay on delivery', '₹1,247'], 'invoice_number' => ['Invoice number', 'GS/2026-27/000123'], 'delivery_city' => ['Delivery city', 'Lucknow'], 'order_url' => ['Link to the order', 'https://gimt.store/account/orders/GIMT2456', true]],
        'status' => ['status_message' => ['Message typed by your team', 'Our courier will call before the delivery.']],
        'shipment' => ['courier' => ['Courier', 'Delhivery'], 'tracking_number' => ['Tracking number', 'DL123456789IN'], 'tracking_url' => ['Tracking link', 'https://gimt.store/account/orders/GIMT2456', true], 'expected_date' => ['Expected delivery', '31 Dec 2026']],
        'refund' => ['refund_amount' => ['Refund amount', '₹299'], 'refund_reason' => ['Reason of the refund', 'One book arrived damaged']],
        'quote_ref' => ['quote_number' => ['Reference number', 'BQ1012']],
        'quote' => ['quote_number' => ['Reference number', 'BQ1012'], 'institution_name' => ['Institution', 'Sunrise Public School'], 'quote_amount' => ['Quoted amount', '₹48,500'], 'quote_valid_until' => ['Quotation valid until', '15 Jan 2027'], 'quote_message' => ['Message in the quotation', "Thank you for your enquiry.\nThe price includes delivery to your school."], 'quote_url' => ['Link to accept or decline', 'https://gimt.store/account/quotes', true]],
        'action' => ['action_url' => ['Secure link', 'https://gimt.store/verify-email?token=example', true]],
        'staff' => ['staff_role' => ['Role', 'Manager']],
        'alert' => ['alert_title' => ['Title of the alert', 'New order GIMT2456'], 'admin_url' => ['Link into the admin panel', 'https://gimt.store/admin/orders', true]],
        'cart' => ['cart_total' => ['Value of the cart', '₹1,247'], 'cart_count' => ['Products in the cart', '3']],
        'product' => ['product_name' => ['Product', 'Indian Polity by M. Laxmikanth'], 'product_price' => ['Price now', '₹749'], 'product_old_price' => ['Price before', '₹899'], 'product_url' => ['Link to the product', 'https://gimt.store/shop', true]],
        'coupon' => ['coupon_code' => ['Personal coupon code', 'THANKS-7KQ4MX'], 'coupon_value' => ['What the coupon gives', '10% off'], 'coupon_ends' => ['Last day of the coupon', '5 Jan 2027']],
    ],

    // ── Building blocks of a mail ───────────────────────────
    // needs: groups of variables a mail must have for the block; nested: may stand inside columns.
    'blocks' => [
        'hero' => ['label' => 'Big banner', 'description' => 'Colourful opening with title, picture and button', 'icon' => 'panel-top', 'group' => 'Content', 'padding' => [0, 0], 'fields' => [
            $field('text', 'eyebrow', 'Small line above the title', null, $optional + ['max' => 80]),
            $field('text', 'title', 'Title', 'Your title', ['required' => true, 'max' => 160]),
            $field('textarea', 'text', 'Text', null, $optional + ['max' => 600]),
            $field('text', 'button_label', 'Button', 'Shop now', $optional + ['max' => 50]),
            $url('button_url', 'Button leads to', '/shop'),
            $field('image', 'image', 'Picture', null, $optional),
            $field('text', 'image_alt', 'Picture described in words', '', ['max' => 160, 'help' => 'Shown while pictures are switched off, and read aloud to blind readers.']),
            $select('image_position', 'Picture position', 'right', ['right' => 'Right of the text', 'bottom' => 'Below the text', 'top' => 'Above the text, full width'], $style),
            $field('color', 'background_from', 'Background, left', '#00384d', $style),
            $field('color', 'background_to', 'Background, right', '#0b6f8b', $style),
            $field('color', 'text_color', 'Text colour', '#ffffff', $style),
            $field('color', 'button_color', 'Button colour', '#ffb900', $style),
            $field('color', 'button_text', 'Text on the button', '#00384d', $style),
        ]],
        'icon' => ['label' => 'Icon', 'description' => 'A round symbol, for example above a heading', 'icon' => 'badge-check', 'group' => 'Content', 'nested' => true, 'padding' => [32, 4], 'fields' => [
            $field('select', 'icon', 'Icon', 'check', ['options' => $icons]),
            $field('range', 'size', 'Size', 56, $style + ['min' => 32, 'max' => 96, 'unit' => 'px']),
            $color('color', 'Colour of the circle'),
            $centered,
        ]],
        'heading' => ['label' => 'Heading', 'description' => 'A title', 'icon' => 'heading', 'group' => 'Content', 'nested' => true, 'padding' => [16, 4], 'fields' => [
            $field('text', 'text', 'Text', 'Your heading', ['required' => true, 'max' => 200]),
            $select('size', 'Size', 'large', ['large' => 'Large', 'medium' => 'Medium', 'small' => 'Small'], $style),
            $color('color', 'Colour'),
            $align,
        ]],
        'text' => ['label' => 'Text', 'description' => 'A paragraph with bold words, links and lists', 'icon' => 'text', 'group' => 'Content', 'nested' => true, 'padding' => [8, 8], 'fields' => [
            $field('html', 'html', 'Text', '<p>Write your text here.</p>', ['max' => 20_000]),
            $select('size', 'Size', 'normal', ['small' => 'Small', 'normal' => 'Normal', 'large' => 'Large'], $style),
            $color('color', 'Colour'),
            $align,
        ]],
        'list' => ['label' => 'Tick list', 'description' => 'Benefits or steps, one per line', 'icon' => 'list-checks', 'group' => 'Content', 'nested' => true, 'padding' => [8, 8], 'fields' => [
            $field('strings', 'items', 'Lines', ['First point', 'Second point'], ['max' => 12, 'item_max' => 200]),
            $select('marker', 'Sign in front', 'check', ['check' => 'Green tick', 'number' => 'Numbers', 'dot' => 'Dots'], $style),
        ]],
        'notice' => ['label' => 'Highlighted note', 'description' => 'A tinted box for something important', 'icon' => 'info', 'group' => 'Content', 'nested' => true, 'padding' => [8, 8], 'fields' => [
            $field('html', 'html', 'Text', '<p>Good to know: …</p>', ['max' => 5000]),
            $select('tone', 'Colour', 'brand', ['brand' => 'Your colour', 'success' => 'Green', 'warning' => 'Yellow', 'info' => 'Blue'], $style),
        ]],
        'button' => ['label' => 'Button', 'description' => 'The one thing readers should do', 'icon' => 'mouse-pointer-click', 'group' => 'Content', 'nested' => true, 'padding' => [12, 16], 'fields' => [
            $field('text', 'label', 'Text on the button', 'Open the shop', ['required' => true, 'max' => 60]),
            $url('url', 'Leads to', '/shop', ['required' => true]),
            $select('style', 'Look', 'primary', ['primary' => 'Filled', 'outline' => 'Outlined', 'link' => 'Text link'], $style),
            $field('toggle', 'full_width', 'As wide as the mail', false, $style),
            $centered,
        ]],
        'image' => ['label' => 'Picture', 'description' => 'A photo or graphic, with a link if you like', 'icon' => 'image', 'group' => 'Content', 'nested' => true, 'padding' => [8, 8], 'fields' => [
            $field('image', 'image', 'Picture', null, $optional),
            $field('text', 'alt', 'Picture described in words', '', ['max' => 160, 'help' => 'Shown while pictures are switched off, and read aloud to blind readers.']),
            $url('url', 'Leads to', '', $optional),
            $field('range', 'width', 'Width', 100, $style + ['min' => 10, 'max' => 100, 'unit' => '%']),
            $field('range', 'radius', 'Round corners', 10, $style + ['min' => 0, 'max' => 40, 'unit' => 'px']),
            $centered,
        ]],
        'columns' => ['label' => 'Columns', 'description' => 'Two or three blocks side by side; one below the other on phones', 'icon' => 'columns-2', 'group' => 'Layout', 'padding' => [8, 8], 'fields' => [
            $select('layout', 'Layout', '1-1', ['1-1' => 'Two equal columns', '1-2' => 'Narrow and wide', '2-1' => 'Wide and narrow', '1-1-1' => 'Three equal columns']),
            $select('valign', 'Vertical position', 'top', ['top' => 'Top', 'middle' => 'Middle'], $style),
            $field('toggle', 'boxed', 'Tinted boxes', false, $style),
        ]],
        'products' => ['label' => 'Products', 'description' => 'Always with the price of the moment the mail is sent', 'icon' => 'package', 'group' => 'Shop', 'padding' => [12, 12], 'fields' => [
            $select('source', 'Which products', 'bestsellers', ['manual' => 'Picked by hand', 'context' => 'What this mail is about (cart, order or wishlist)', 'bestsellers' => 'Bestsellers', 'new' => 'New arrivals', 'trending' => 'Trending', 'discount' => 'Biggest discounts', 'combos' => 'Combo offers', 'ebooks' => 'E-books', 'category' => 'From a category', 'collection' => 'From a collection', 'term' => 'For an exam, class or subject']),
            $field('products', 'ids', 'Products', [], ['max' => 12] + $when('source', 'manual')),
            $field('category', 'category', 'Category', null, $optional + $when('source', 'category')),
            $field('collection', 'collection', 'Collection', null, $optional + $when('source', 'collection')),
            $field('term', 'term', 'Exam, class or subject', null, $optional + $when('source', 'term')),
            $field('range', 'limit', 'How many at most', 4, ['min' => 1, 'max' => 12]),
            $select('layout', 'Layout', 'grid2', ['grid2' => 'Two side by side', 'grid3' => 'Three side by side', 'list' => 'List'], $style),
            $field('text', 'button_label', 'Button below each product', 'View', $optional + ['max' => 30]),
        ]],
        'coupon' => ['label' => 'Coupon', 'description' => 'A code to cut out, with its conditions', 'icon' => 'ticket-percent', 'group' => 'Shop', 'padding' => [12, 12], 'fields' => [
            $select('source', 'Which coupon', 'fixed', ['fixed' => 'One of my coupons', 'personal' => 'The personal coupon of this flow']),
            $field('coupon', 'code', 'Coupon', '', ['max' => 30] + $when('source', 'fixed')),
            $field('text', 'title', 'Title', null, $optional + ['max' => 120, 'help' => 'Empty: what the coupon gives, for example "10% off".']),
            $field('text', 'text', 'Text below the code', null, $optional + ['max' => 200, 'help' => 'Empty: minimum order and last day are added by themselves.']),
            $field('text', 'button_label', 'Button', 'Shop now', $optional + ['max' => 40]),
            $url('button_url', 'Button leads to', '/shop'),
        ]],
        'order_progress' => ['label' => 'Order progress', 'description' => 'Placed, packed, shipped, delivered', 'icon' => 'list-ordered', 'group' => 'Order', 'needs' => ['order'], 'padding' => [12, 12], 'fields' => []],
        'order_summary' => ['label' => 'Order summary', 'description' => 'Products with pictures and the amounts', 'icon' => 'receipt-text', 'group' => 'Order', 'needs' => ['order'], 'padding' => [12, 12], 'fields' => [
            $field('text', 'title', 'Title', 'Your order', $optional + ['max' => 80]),
            $field('toggle', 'show_images', 'Show pictures', true, $style),
            $field('toggle', 'show_totals', 'Show discount, delivery and total', true, $style),
        ]],
        'address' => ['label' => 'Delivery address', 'description' => 'Where the parcel goes, and how it is paid', 'icon' => 'map-pin', 'group' => 'Order', 'needs' => ['order'], 'padding' => [8, 8], 'fields' => [
            $field('text', 'title', 'Title', 'Delivering to', ['max' => 80]),
            $field('toggle', 'show_payment', 'Show the payment method next to it', true),
        ]],
        'tracking' => ['label' => 'Tracking', 'description' => 'Courier, tracking number and expected day', 'icon' => 'truck', 'group' => 'Order', 'needs' => ['shipment'], 'padding' => [8, 8], 'fields' => [
            $field('text', 'button_label', 'Button', 'Track your order', ['max' => 40]),
        ]],
        'ebooks' => ['label' => 'E-book list', 'description' => 'The bought titles with a button to the library', 'icon' => 'tablet-smartphone', 'group' => 'Order', 'needs' => ['order'], 'padding' => [8, 8], 'fields' => [
            $field('text', 'button_label', 'Button', 'Open my library', ['max' => 40]),
        ]],
        'review' => ['label' => 'Review stars', 'description' => 'Asks for a rating of every bought product', 'icon' => 'star', 'group' => 'Order', 'needs' => ['order'], 'padding' => [8, 8], 'fields' => [
            $field('text', 'button_label', 'Link below the stars', 'Write a review', ['max' => 40]),
            $field('range', 'limit', 'How many products at most', 3, ['min' => 1, 'max' => 6]),
        ]],
        'quote_items' => ['label' => 'Quotation', 'description' => 'Items, quantities and prices of the quotation', 'icon' => 'file-text', 'group' => 'Order', 'needs' => ['quote'], 'padding' => [8, 8], 'fields' => []],
        'facts' => ['label' => 'Details of the alert', 'description' => 'What happened, line by line', 'icon' => 'table', 'group' => 'Order', 'needs' => ['alert'], 'padding' => [8, 8], 'fields' => []],
        'details' => ['label' => 'Small table', 'description' => 'Names on the left, values on the right; empty lines are left out', 'icon' => 'table-2', 'group' => 'Content', 'padding' => [8, 8], 'fields' => [
            $field('list', 'rows', 'Lines', [], ['max' => 12, 'title_key' => 'label', 'new_item' => ['label' => 'Name', 'value' => ''], 'fields' => [$field('text', 'label', 'Name', '', ['required' => true, 'max' => 60]), $field('text', 'value', 'Value', '', ['max' => 200])]]),
        ]],
        'divider' => ['label' => 'Line', 'description' => 'Separates two parts', 'icon' => 'minus', 'group' => 'Layout', 'nested' => true, 'padding' => [12, 12], 'fields' => [
            $color('color', 'Colour'),
            $field('range', 'thickness', 'Thickness', 1, $style + ['min' => 1, 'max' => 6, 'unit' => 'px']),
        ]],
        'spacer' => ['label' => 'Space', 'description' => 'Empty room', 'icon' => 'move-vertical', 'group' => 'Layout', 'nested' => true, 'padding' => [0, 0], 'fields' => [
            $field('range', 'height', 'Height', 24, ['min' => 4, 'max' => 120, 'unit' => 'px']),
        ]],
        'social' => ['label' => 'Social media', 'description' => 'Icons with the links from Settings, General', 'icon' => 'share-2', 'group' => 'Content', 'padding' => [8, 8], 'fields' => [$centered]],
        'action' => ['label' => 'Secure button', 'description' => 'Always part of this mail: you can move it and change its words', 'icon' => 'shield-check', 'group' => 'Content', 'needs' => ['action'], 'locked' => true, 'padding' => [12, 16], 'fields' => [
            $field('text', 'label', 'Text on the button', 'Continue', ['required' => true, 'max' => 60]),
            $centered,
        ]],
        'footer' => ['label' => 'Footer', 'description' => 'Contact, address and unsubscribe link. Without this block the standard footer is added', 'icon' => 'panel-bottom', 'group' => 'Layout', 'padding' => [0, 0], 'fields' => [
            $field('textarea', 'text', 'Line at the bottom', null, $optional + ['max' => 400, 'help' => 'Empty: the line from your e-mail look.']),
        ]],
    ],
    'block_style' => [
        $field('color', 'background', 'Background', null, $optional + $style),
        $field('range', 'padding_top', 'Space above', null, $optional + $style + ['min' => 0, 'max' => 80, 'unit' => 'px', 'help' => 'Empty: as designed.']),
        $field('range', 'padding_bottom', 'Space below', null, $optional + $style + ['min' => 0, 'max' => 80, 'unit' => 'px', 'help' => 'Empty: as designed.']),
    ],

    // ── Mails the shop sends by itself ──────────────────────
    // groups: variables and data the mail has. Mails to addresses nobody has confirmed get no group with typed text.
    'templates' => [
        'order_placed' => ['Order received', 'Right after a customer has ordered', 'Orders', ['person', 'order']],
        'payment_received' => ['Payment received', 'When an online payment has arrived', 'Orders', ['person', 'order']],
        'order_processing' => ['Order in preparation', 'When you mark an order as "processing"', 'Orders', ['person', 'order', 'status']],
        'order_packed' => ['Order packed', 'When you mark an order as "packed"', 'Orders', ['person', 'order', 'status']],
        'order_shipped' => ['Order shipped', 'When you enter courier and tracking number', 'Orders', ['person', 'order', 'shipment', 'status']],
        'order_out_for_delivery' => ['Out for delivery', 'On the day the parcel arrives', 'Orders', ['person', 'order', 'status']],
        'order_delivered' => ['Order delivered', 'When the parcel has arrived', 'Orders', ['person', 'order', 'status']],
        'order_cancelled' => ['Order cancelled', 'When you or the customer cancel an order', 'Orders', ['person', 'order', 'status']],
        'return_approved' => ['Return approved', 'When you approve a return', 'Orders', ['person', 'order', 'status', 'product']],
        'return_rejected' => ['Return not accepted', 'When you reject a return', 'Orders', ['person', 'order', 'status', 'product']],
        'order_returned' => ['Return received', 'When a returned order has arrived', 'Orders', ['person', 'order', 'status']],
        'refund' => ['Refund', 'When money has been paid back', 'Orders', ['person', 'order', 'refund']],
        'ebook_ready' => ['E-books ready', 'When e-books can be downloaded', 'Orders', ['person', 'order']],
        'welcome' => ['Welcome', 'After a new account: asks to confirm the e-mail address', 'Account', ['action']],
        'verify_email' => ['Confirm e-mail address', 'When a customer asks for a new confirmation link', 'Account', ['action']],
        'reset_password' => ['Reset password', 'When somebody has forgotten the password', 'Account', ['person', 'action']],
        'quote_received' => ['Quote request received', 'Automatic answer to an institution', 'Institutions', ['quote_ref']],
        'quote_sent' => ['Quotation', 'When you send a quotation', 'Institutions', ['person', 'quote']],
        'contact_received' => ['Message received', 'Automatic answer to the contact form', 'Institutions', []],
        'vendor_applied' => ['Vendor application received', 'Automatic answer to a new vendor', 'Institutions', []],
        'staff_alert' => ['Alert for your team', 'New orders, messages and enquiries', 'Team', ['alert']],
        'staff_invite' => ['Staff invitation', 'When you add a colleague', 'Team', ['person', 'staff', 'action']],
    ],

    // ── Flows ───────────────────────────────────────────────
    // service: may also send mails that belong to a purchase or account and need no consent to marketing.
    'triggers' => [
        'account_created' => ['label' => 'Account created', 'description' => 'A customer registers in the shop.', 'icon' => 'user-plus', 'groups' => ['person', 'coupon'], 'service' => false, 'fields' => []],
        'newsletter' => ['label' => 'Newsletter sign-up', 'description' => 'Somebody enters the address in a newsletter form.', 'icon' => 'mail-plus', 'groups' => ['person', 'coupon'], 'service' => false, 'fields' => []],
        'popup' => ['label' => 'Popup sign-up', 'description' => 'Somebody enters the address in a popup.', 'icon' => 'panel-top-open', 'groups' => ['person', 'coupon'], 'service' => false, 'fields' => [
            $field('text', 'popup', 'Only this popup', null, $optional + ['max' => 40, 'help' => 'Id of the popup from the editor. Empty: every popup.']),
        ]],
        'cart_abandoned' => ['label' => 'Cart abandoned', 'description' => 'A signed-in customer leaves products in the cart and does not order.', 'icon' => 'shopping-cart', 'groups' => ['person', 'cart', 'coupon'], 'service' => false, 'fields' => [
            $field('number', 'after_minutes', 'Counts as abandoned after', 60, ['min' => 30, 'max' => 1440, 'unit' => 'minutes']),
            $field('number', 'min_value', 'Only carts worth at least', 0, ['min' => 0, 'max' => 100_000, 'unit' => '₹']),
        ]],
        'order_placed' => ['label' => 'Order placed', 'description' => 'A cash order is placed or an online order is paid.', 'icon' => 'shopping-bag', 'groups' => ['person', 'order', 'coupon'], 'service' => true, 'fields' => [
            $field('toggle', 'first_only', 'Only the first order of a customer', false),
        ]],
        'payment_pending' => ['label' => 'Payment pending', 'description' => 'A customer goes to the online payment and has not paid yet.', 'icon' => 'hourglass', 'groups' => ['person', 'order', 'coupon'], 'service' => true, 'fields' => []],
        'order_shipped' => ['label' => 'Order shipped', 'description' => 'You enter courier and tracking number.', 'icon' => 'truck', 'groups' => ['person', 'order', 'shipment', 'coupon'], 'service' => true, 'fields' => []],
        'order_delivered' => ['label' => 'Order delivered', 'description' => 'A parcel is marked as delivered.', 'icon' => 'package-check', 'groups' => ['person', 'order', 'coupon'], 'service' => true, 'fields' => []],
        'ebook_bought' => ['label' => 'E-book bought', 'description' => 'E-books are ready in the library of a customer.', 'icon' => 'tablet-smartphone', 'groups' => ['person', 'order', 'coupon'], 'service' => true, 'fields' => []],
        'inactive' => ['label' => 'No order for a while', 'description' => 'The last order of a customer is a number of days old.', 'icon' => 'calendar-x', 'groups' => ['person', 'coupon'], 'service' => false, 'fields' => [
            $field('number', 'days', 'Days without an order', 90, ['min' => 14, 'max' => 730, 'unit' => 'days']),
        ]],
        'wishlist_cheaper' => ['label' => 'Wishlist product cheaper', 'description' => 'The price of a product on the wishlist goes down.', 'icon' => 'badge-percent', 'groups' => ['person', 'product', 'coupon'], 'service' => false, 'fields' => [
            $field('number', 'min_percent', 'Cheaper by at least', 5, ['min' => 1, 'max' => 90, 'unit' => '%']),
        ]],
        'back_in_stock' => ['label' => 'Back in stock', 'description' => 'A sold-out product on the wishlist can be bought again.', 'icon' => 'package-plus', 'groups' => ['person', 'product', 'coupon'], 'service' => false, 'fields' => []],
        'quote_received' => ['label' => 'Quote requested', 'description' => 'An institution asks for a quotation.', 'icon' => 'school', 'groups' => ['quote_ref'], 'service' => true, 'fields' => []],
        'quote_sent' => ['label' => 'Quotation sent', 'description' => 'You send a quotation to an institution.', 'icon' => 'file-text', 'groups' => ['person', 'quote'], 'service' => true, 'fields' => []],
        'coupon_expiring' => ['label' => 'Coupon about to expire', 'description' => 'A personal coupon from another flow has not been used and ends soon.', 'icon' => 'ticket-percent', 'groups' => ['person', 'coupon'], 'service' => false, 'fields' => [
            $field('number', 'days_before', 'Days before the last day', 2, ['min' => 1, 'max' => 30, 'unit' => 'days']),
        ]],
    ],
    'steps' => [
        'wait' => ['label' => 'Wait', 'description' => 'Pause before the next step', 'icon' => 'clock', 'fields' => [
            $select('mode', 'Wait', 'time', ['time' => 'For some time', 'until' => 'Until a time of day']),
            $field('number', 'amount', 'How long', 1, ['min' => 1, 'max' => 365] + $when('mode', 'time')),
            $select('unit', 'Unit', 'days', ['minutes' => 'Minutes', 'hours' => 'Hours', 'days' => 'Days'], $when('mode', 'time')),
            $field('time', 'time', 'Time of day', '10:00', $when('mode', 'until')),
            $field('weekdays', 'weekdays', 'Only on', [], ['help' => 'Empty: every day.'] + $when('mode', 'until')),
        ]],
        'condition' => ['label' => 'Condition', 'description' => 'Two ways on: yes or no', 'icon' => 'split', 'fields' => [
            $field('rules', 'rules', 'Is this true?', ['match' => 'all', 'rules' => []], ['required' => true]),
        ]],
        'email' => ['label' => 'Send e-mail', 'description' => 'A mail you design', 'icon' => 'mail', 'fields' => [
            $select('purpose', 'Kind of mail', 'marketing', ['marketing' => 'Marketing: only with consent, with unsubscribe link', 'service' => 'About the order or account: no offers allowed'], ['help' => 'Service mails must not contain products to buy or coupons.']),
            $field('design', 'design', 'Mail', null, ['required' => true]),
        ]],
        'whatsapp' => ['label' => 'Send WhatsApp', 'description' => 'A template approved in Snapkio; only with WhatsApp consent', 'icon' => 'message-circle', 'fields' => [
            $field('whatsapp_template', 'template', 'Template', '', ['required' => true, 'max' => 190]),
            $field('text', 'language', 'Language', 'en', ['max' => 15]),
            $field('strings', 'values', 'Values for {{1}}, {{2}} …', [], ['max' => 10, 'item_max' => 200, 'help' => 'Text or variables such as {{first_name|there}}.']),
        ]],
        'coupon' => ['label' => 'Personal coupon', 'description' => 'Makes a code that works once', 'icon' => 'ticket-percent', 'fields' => [
            $select('type', 'Discount', 'percent', ['percent' => 'Percent', 'fixed' => 'Rupees']),
            $field('number', 'value', 'Value', 10, ['min' => 1, 'max' => 5000]),
            $field('number', 'max_discount', 'At most', null, $optional + ['min' => 1, 'max' => 50_000, 'unit' => '₹'] + $when('type', 'percent')),
            $field('number', 'min_subtotal', 'From an order value of', 0, ['min' => 0, 'max' => 100_000, 'unit' => '₹']),
            $field('number', 'days', 'Valid for', 7, ['min' => 1, 'max' => 365, 'unit' => 'days']),
            $field('text', 'prefix', 'Start of the code', 'THANKS', ['max' => 12]),
            $field('toggle', 'first_order_only', 'Only for the first order', false),
            $field('toggle', 'once', 'Only one per person, however often the flow runs', true),
        ]],
        'notify' => ['label' => 'Tell the team', 'description' => 'A note in the admin panel, by e-mail if you like', 'icon' => 'bell', 'fields' => [
            $field('text', 'title', 'Title', 'Please follow up', ['required' => true, 'max' => 120]),
            $field('textarea', 'text', 'Text', null, $optional + ['max' => 300]),
            $field('toggle', 'email', 'Also by e-mail', false, ['help' => 'Goes to the address for new orders in Settings, Orders & invoice, else to the support address.']),
        ]],
        'tag' => ['label' => 'Add a tag', 'description' => 'Marks the person, for later campaigns', 'icon' => 'tag', 'fields' => [
            $field('text', 'tag', 'Tag', '', ['required' => true, 'max' => 40]),
        ]],
        'stop' => ['label' => 'Stop', 'description' => 'The flow ends here for this person', 'icon' => 'octagon-x', 'fields' => []],
    ],
    // needs: groups of variables of which the trigger must have one.
    'goals' => [
        ['value' => 'none', 'label' => 'No goal: everybody goes to the end', 'needs' => []],
        ['value' => 'ordered', 'label' => 'Has placed an order', 'needs' => []],
        ['value' => 'clicked', 'label' => 'Has clicked a link in one of the mails', 'needs' => []],
        ['value' => 'reviewed', 'label' => 'Has reviewed a product of the order', 'needs' => ['order']],
        ['value' => 'quote_answered', 'label' => 'Has accepted or declined the quotation', 'needs' => ['quote', 'quote_ref']],
    ],
    'entry_limits' => $options(['once' => 'Only once ever', 'days' => 'Again after some days', 'every' => 'Every time']),

    // ── Conditions for audiences and flows ──────────────────
    'conditions' => [
        $rule('newsletter', 'Newsletter subscriber', 'Consent', $yesNo),
        $rule('has_account', 'Has an account', 'Person', $yesNo),
        $rule('joined', 'Registered or signed up', 'Person', $ago, $days),
        $rule('state', 'State', 'Person', $oneOf, $field('states', 'value', 'States', [], ['max' => 40])),
        $rule('tag', 'Tag', 'Person', $oneOf, $field('tags', 'value', 'Tags', [], ['max' => 20, 'item_max' => 40])),
        $rule('source', 'Signed up through', 'Person', $oneOf, $field('strings', 'value', 'Source', [], ['max' => 20, 'item_max' => 40, 'help' => 'For example footer, blog or popup.'])),
        $rule('orders', 'Number of orders', 'Shopping', $number, $field('number', 'value', 'Orders', 1, ['min' => 0, 'max' => 10_000])),
        $rule('spent', 'Money spent', 'Shopping', $number, $field('number', 'value', 'Amount', 1000, ['min' => 0, 'max' => 10_000_000, 'unit' => '₹'])),
        $rule('last_order', 'Placed an order', 'Shopping', $ago, $days, ['help' => '"Not in the last … days" includes people who have never ordered. Add "Number of orders at least 1" to leave them out.']),
        $rule('bought_category', 'Bought from category', 'Shopping', $oneOf, $field('categories', 'value', 'Categories', [], ['max' => 30])),
        $rule('bought_term', 'Bought for exam, class or subject', 'Shopping', $oneOf, $field('terms', 'value', 'Exams, classes, subjects', [], ['max' => 30])),
        $rule('bought_product', 'Bought product', 'Shopping', $oneOf, $field('products', 'value', 'Products', [], ['max' => 30])),
        $rule('bought_ebook', 'Has bought an e-book', 'Shopping', $yesNo),
        $rule('cart', 'Has products in the cart', 'Shopping', $yesNo),
        $rule('wishlist', 'Has products on the wishlist', 'Shopping', $yesNo),
        $rule('opened', 'Opened a marketing mail', 'E-mail', $ago, $days, ['help' => 'Some mail programs open every mail by themselves, and others hide it. Clicks are more reliable.']),
        $rule('clicked', 'Clicked in a marketing mail', 'E-mail', $ago, $days),
        $rule('ordered_since', 'Has ordered since the flow began', 'This flow', $yesNo, null, $inFlow()),
        $rule('opened_last', 'Opened the last mail of this flow', 'This flow', $yesNo, null, $inFlow()),
        $rule('clicked_last', 'Clicked in the last mail of this flow', 'This flow', $yesNo, null, $inFlow()),
        $rule('coupon_used', 'Used the coupon of this flow', 'This flow', $yesNo, null, $inFlow('coupon')),
        $rule('consent', 'May get offers by e-mail', 'Consent', $yesNo, null, $inFlow()),
        $rule('whatsapp_consent', 'May get offers on WhatsApp', 'Consent', $yesNo, null, $inFlow()),
        $rule('order_value', 'Value of this order', 'This order', $number, $field('number', 'value', 'Amount', 1000, ['min' => 0, 'max' => 10_000_000, 'unit' => '₹']), $inFlow('order')),
        $rule('order_category', 'This order contains', 'This order', $oneOf, $field('categories', 'value', 'Categories', [], ['max' => 30]), $inFlow('order')),
        $rule('order_paid', 'This order is paid', 'This order', $yesNo, null, $inFlow('order')),
        $rule('reviewed', 'Has reviewed a product of this order', 'This order', $yesNo, null, $inFlow('order')),
        $rule('quote_answered', 'Has answered the quotation', 'This quotation', $yesNo, null, $inFlow('quote', 'quote_ref')),
    ],
];
