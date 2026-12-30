<?php
declare(strict_types=1);

use Gimt\Support\Design\Field as F;

/**
 * Every field of the design document (frontend/src/types/design.ts): the server validates with it and the visual editor
 * builds its forms from it. Texts here are read by the shop owner. Colours that may stay empty follow the theme.
 */

$when = static fn (string $key, string|int|bool ...$values): array => ['key' => $key, 'in' => $values];
$btn = static fn (string $label, string $url): array => ['label' => $label, 'url' => $url];
$slug = ['/^[a-z0-9]+(-[a-z0-9]+)*$/', 'Use small letters, numbers and hyphens only.'];
$path = ['#^/[\w./-]*$#', 'Start with a slash, for example /category/ or /ebooks.'];
$videoSite = ['#^https://(www\.|m\.)?(youtube\.com/(watch\?|shorts/|embed/|live/)|youtu\.be/|vimeo\.com/|player\.vimeo\.com/)#i', 'Copy the address of a video on YouTube or Vimeo.'];

$devices = [
    'all' => 'All devices', 'desktop' => 'Computers only', 'tablet' => 'Tablets only', 'phone' => 'Phones only',
    'desktop_tablet' => 'Computers and tablets', 'desktop_phone' => 'Computers and phones', 'tablet_phone' => 'Tablets and phones',
];
$entrances = ['none' => 'None', 'fade' => 'Fade in', 'rise' => 'Rise up', 'zoom' => 'Zoom in', 'slide-left' => 'Slide in from the right', 'slide-right' => 'Slide in from the left'];
$ofTheme = 'Leave it empty to follow your theme.';

$schedule = F::on(
    'behaviour',
    F::datetime('starts_at', 'Show from', nullable: true, help: 'Leave it empty to show it right away.'),
    F::datetime('ends_at', 'Show until', nullable: true, help: 'It disappears by itself at this time.'),
);
$audiences = ['all' => 'Everybody', 'new' => 'First visit', 'returning' => 'Visitors who come back', 'guest' => 'Not signed in', 'customer' => 'Signed-in customers'];
$onlyOn = 'Beginnings of addresses, for example /category/ or /ebooks. A single / means the homepage. Empty: every page.';

/** Sizes that may differ on computers, tablets and phones. */
$ranges = static fn (string $key, string $label, int $min, int $max, array $defaults, string $unit = '', int $step = 1, string $help = ''): array => F::perDevice(
    $key,
    $label,
    static fn (string $device, string $name, int $default): array => F::range($device, $name, $min, $max, ...array_filter(['step' => $step > 1 ? $step : null, 'unit' => $unit]), default: $default),
    $defaults,
    ...array_filter(['help' => $help]),
);
$percent = static fn (string $key, string $label, int $min, int $max, int $step, string $help): array => $ranges($key, $label, $min, $max, [100, 100, 100], '%', $step, $help);

/** ThemeDesign.colors. @param array<string, string> $colors defaults by key */
$palette = static fn (array $colors): array => [
    F::color('brand', 'Main colour', default: $colors['brand'], help: 'Links, icons, menus and the dark areas are made from it.'),
    F::color('accent', 'Highlight colour', default: $colors['accent'], help: 'Highlighted words and buttons on banners.'),
    F::color('heading', 'Headings', default: $colors['heading']),
    F::color('text', 'Text', default: $colors['text'], help: 'Keep it dark, so that everybody can read it easily.'),
    F::color('sale', 'Offers and discounts', default: $colors['sale']),
    F::color('success', 'Savings and "in stock"', default: $colors['success']),
    F::color('star', 'Rating stars', default: $colors['star']),
    F::color('soft', 'Soft background', default: $colors['soft'], help: 'A light tint behind every second section.'),
    F::color('line', 'Lines and borders', default: $colors['line']),
    F::color('page', 'Page', default: $colors['page'], help: 'Behind everything.'),
    F::color('surface', 'Cards and windows', default: $colors['surface'], help: 'Also menus and fields.'),
];
$light = ['brand' => '#6d28d9', 'accent' => '#ffda45', 'heading' => '#10112e', 'text' => '#4a4b68', 'sale' => '#e11d48', 'success' => '#0b8a4b', 'star' => '#f5a623', 'soft' => '#f7f4fe', 'line' => '#e9e7f3', 'page' => '#ffffff', 'surface' => '#ffffff'];

// ── Banners ─────────────────────────────────────────────────
$chip = [
    F::text('label', 'Title', max: 24, required: true),
    F::text('text', 'Small text', max: 32),
    F::url('url', 'Link', required: true),
    F::icon('icon', 'Icon', required: true, default: 'sparkles'),
    F::select('tint', 'Colour', ['pink' => 'Pink', 'lilac' => 'Lilac', 'mint' => 'Mint', 'blue' => 'Blue', 'peach' => 'Peach', 'violet' => 'Violet']),
];
$banner = [
    F::select('look', 'Design', [
        'student' => 'Student (blue violet)', 'exam' => 'Exam (purple)', 'ebooks' => 'E-books (violet)', 'school' => 'School (blue)', 'stem' => 'STEM (bright blue)', 'institution' => 'Institution (indigo)',
    ], help: 'Sets the colours and pictures. You can replace any of them below.'),
    F::text('eyebrow', 'Small line above the title', max: 40, nullable: true),
    F::text('title', 'Title', max: 90, required: true),
    F::text('highlight', 'Highlighted words', max: 60, nullable: true, help: 'Type words from the title. They appear in the highlight colour.'),
    F::textarea('subtitle', 'Text below the title', max: 200, nullable: true),
    F::strings('bullets', 'Points', 6, help: 'Short points with a tick, two to four words each.'),
    F::text('badge', 'Offer label', max: 24, nullable: true, help: 'For example: Up to 40% OFF'),
    F::icon('icon', 'Small picture next to the title', nullable: true),
    F::button('cta', 'Button'),
    F::button('cta2', 'Second button'),
    F::image('image', 'Main picture', nullable: true, help: 'A picture with a transparent background looks best. Empty: the picture of the design.'),
    F::image('side_image', 'Picture at the right edge', nullable: true, help: 'Only visible on wide screens. Empty: the picture of the design.'),
    F::list('chips', 'Floating cards', 6, 'label', $chip, ['label' => 'New card', 'text' => 'Short text', 'url' => '/shop'], help: 'Up to six small link cards around the picture: three left, three right.'),
    ...F::on(
        'style',
        F::background('background', 'Background', nullable: true, help: 'Empty: the colours of the design.'),
        F::color('title_color', 'Title colour', nullable: true, help: 'Empty: the colour of the design.'),
        F::color('text_color', 'Text colour', nullable: true, help: 'Empty: the colour of the design.'),
        F::color('highlight_color', 'Highlight colour', nullable: true, help: 'Empty: the accent colour of your theme.'),
    ),
    ...F::on('behaviour', F::toggle('hidden', 'Hide this banner')),
    ...$schedule,
];
/** The banner with as many points as this kind of banner has room for. */
$withPoints = static fn (int $max, array $fields): array => array_map(static fn (array $field): array => $field['key'] === 'bullets' ? ['max' => $max] + $field : $field, $fields);
$newBanner = ['title' => 'Your new banner', 'subtitle' => 'Say in one line what is special', 'cta' => $btn('Shop Now', '/shop')];
$heroBanner = $withPoints(4, F::hide($banner, 'badge', 'icon'));
$promoBanner = F::hide($banner, 'eyebrow', 'highlight', 'bullets', 'badge', 'cta2', 'side_image', 'chips', 'highlight_color');
$trioBanner = $withPoints(3, F::hide($banner, 'eyebrow', 'highlight', 'icon', 'cta2', 'side_image', 'chips', 'highlight_color'));
$wideBanner = $withPoints(4, F::hide($banner, 'eyebrow', 'badge', 'icon', 'cta2', 'chips'));

// ── Building blocks shared by sections ──────────────────────
$heading = static fn (string $title = 'Title'): array => [
    F::text('title', $title, max: 90),
    F::text('subtitle', 'Text below the title', max: 200, nullable: true),
    F::icon('icon', 'Picture next to the title', nullable: true),
];
$viewAll = F::button('view_all', '"View all" link', help: 'Shown at the right of the title.');
$limit = static fn (string $label, int $max, int $default): array => F::range('limit', $label, 1, $max, default: $default);
$promises = [
    F::icon('icon', 'Icon', required: true, default: 'shield-check'),
    F::text('title', 'Title', max: 40, required: true),
    F::text('text', 'Text', max: 60),
];
$tile = [
    F::text('label', 'Name', max: 40, required: true),
    F::text('text', 'Small text', max: 40, nullable: true),
    F::url('url', 'Link', required: true),
    F::image('image', 'Picture', nullable: true),
    F::icon('icon', 'Icon', nullable: true, help: 'Used when there is no picture.'),
    F::color('tint', 'Background colour', nullable: true, help: $ofTheme),
];
$newTile = ['label' => 'New tile', 'url' => '/shop', 'icon' => 'book-open'];
$soft = ['style' => ['background' => ['type' => 'color', 'color' => null]]];
$columns = static fn (array $options, int $default, mixed ...$more): array => F::select('columns', 'Cards in a row', array_combine($options, array_map('strval', $options)), ...$more, default: $default, tab: 'style', help: 'On computers. Phones show fewer.');

// ── What a section does differently on tablets and phones ───
$override = static fn (string $key, string $label, string $larger): array => F::group($key, $label, [
    F::range('padding_top', 'Space inside, above', 0, 200, nullable: true, unit: 'px', help: "Empty: as on $larger."),
    F::range('padding_bottom', 'Space inside, below', 0, 200, nullable: true, unit: 'px', help: "Empty: as on $larger."),
    F::range('heading_scale', 'Size of the title', 70, 160, nullable: true, unit: '%', help: "Empty: as on $larger."),
    F::select('align', 'Title', ['left' => 'Left', 'center' => 'Centred'], nullable: true, help: "Empty: as on $larger."),
    F::select('columns', 'Cards in a row', [1 => '1', 2 => '2', 3 => '3', 4 => '4'], nullable: true, help: 'Empty: as designed.'),
    F::number('order', 'Place on the page', 1, 60, nullable: true, help: "1 is the first place. Empty: as on $larger."),
], nullable: true, tab: 'style', help: 'Only what you fill in here differs.');

// ── Floating elements ───────────────────────────────────────
$rules = F::group('rules', 'Who sees it, and when', [
    F::select('devices', 'Show on', $devices),
    F::strings('show_on', 'Only on these pages', 20, pattern: $path, help: $onlyOn),
    F::strings('hide_on', 'Never on these pages', 20, pattern: $path, help: 'Checkout, sign-in and account pages are always left alone.'),
    F::select('audience', 'Who sees it', $audiences),
    F::range('after_seconds', 'Appears after', 0, 120, unit: 's'),
    F::range('after_percent', 'Appears after scrolling', 0, 100, step: 5, unit: '%', help: 'Part of the page. 0: right away.'),
    F::group('hours', 'Only at certain hours', [
        F::days('days', 'Days', required: true, default: [1, 2, 3, 4, 5, 6]),
        F::time('from', 'From', required: true, default: '09:00'),
        F::time('to', 'To', required: true, default: '19:00', help: 'Indian time. Earlier than the start: until the next morning.'),
    ], nullable: true, help: 'For example only while your team answers.'),
    F::datetime('starts_at', 'Show from', nullable: true, help: 'Leave it empty to show it right away.'),
    F::datetime('ends_at', 'Show until', nullable: true, help: 'It disappears by itself at this time.'),
], tab: 'behaviour');
$corners = ['bottom-right' => 'Bottom right', 'bottom-left' => 'Bottom left', 'bottom-center' => 'Bottom middle', 'middle-right' => 'Middle right', 'middle-left' => 'Middle left', 'top-right' => 'Top right', 'top-left' => 'Top left'];
$floatingItem = [
    F::text('name', 'Name in your list', max: 60, required: true, help: 'Only you see it.'),
    F::select('kind', 'What it does', [
        'link' => 'Opens a page', 'whatsapp' => 'Opens a WhatsApp chat', 'call' => 'Calls you', 'mail' => 'Writes an e-mail', 'cart' => 'Opens the cart',
        'back_to_top' => 'Goes back to the top', 'group' => 'Opens more buttons', 'social' => 'Shows your social media',
    ]),
    F::text('label', 'Text', max: 30, required: true, help: 'Also read out to visitors who cannot see the icon.'),
    F::select('show_label', 'Show the text', ['always' => 'Next to the icon', 'hover' => 'When pointing at it', 'never' => 'Never'], help: 'Phones show only the icon.'),
    F::icon('icon', 'Icon', nullable: true, help: 'Empty: the icon that fits.'),
    F::url('url', 'Link', nullable: true, help: 'WhatsApp, calls and e-mail use the number and address from Settings, General while this is empty.', when: $when('kind', 'link', 'whatsapp', 'call', 'mail')),
    F::textarea('message', 'Message the visitor starts with', max: 300, nullable: true, help: '{page_title} and {page_url} are filled in with the page the visitor is on.', when: $when('kind', 'whatsapp')),
    F::list('items', 'Buttons inside', 8, 'label', [
        F::icon('icon', 'Icon', required: true, default: 'message-circle'),
        F::text('label', 'Text', max: 30, required: true),
        F::url('url', 'Link', required: true, help: '{whatsapp_url} opens a WhatsApp chat, tel:{support_phone} calls you.'),
        F::color('color', 'Colour', nullable: true, help: $ofTheme),
    ], ['label' => 'Contact us', 'url' => '/contact'], when: $when('kind', 'group')),
    ...F::on(
        'style',
        F::perDevice('place', 'Place', static fn (string $device, string $name, array $at): array => F::group($device, $name, [
            F::select('corner', 'Corner', $corners),
            F::range('x', 'Distance to the side', 0, 200, default: $at[0], unit: 'px'),
            F::range('y', 'Distance to the top or bottom', 0, 200, default: $at[1], unit: 'px'),
        ]), [[24, 24], [12, 16], [12, 16]], help: 'Buttons in the same corner stand above each other; the first one sets the distance.'),
        F::select('size', 'Size', ['small' => 'Small', 'medium' => 'Medium', 'large' => 'Large'], default: 'medium'),
        F::select('shape', 'Shape', ['round' => 'Round', 'rounded' => 'Rounded corners', 'pill' => 'Pill'], help: 'A pill has room for the text.'),
        F::color('background', 'Background', nullable: true, help: 'Empty: the colour of the design.'),
        F::color('color', 'Icon and text', nullable: true, help: 'Empty: the colour of the design.'),
        F::select('effect', 'Draws attention', ['none' => 'Not at all', 'pulse' => 'Pulses', 'bounce' => 'Bounces', 'ring' => 'Rings like a phone'], help: 'Now and then, and never for visitors who switched animations off.'),
    ),
    ...F::on('behaviour', F::toggle('active', 'Switched on', default: true)),
    $rules,
];
$tabs = array_map(static fn (array $t): array => ['id' => "tab-$t[0]", 'icon' => $t[1], 'label' => $t[2], 'url' => $t[3], 'badge' => null], [
    ['home', 'house', 'Home', '/'], ['categories', 'layout-grid', 'Categories', '/categories'], ['offers', 'badge-percent', 'Offers', '/offers'], ['track', 'package', 'Track Order', '/track-order'], ['account', 'user', 'Account', '/account'],
]);
$bar = [
    F::text('name', 'Name in your list', max: 60, required: true, help: 'Only you see it.'),
    F::list('texts', 'Messages', 8, 'text', [
        F::icon('icon', 'Icon', nullable: true),
        F::text('text', 'Text', max: 120, required: true, help: 'You can use {free_shipping_above}, {support_phone}, {support_hours} and {store_name}.'),
        F::url('url', 'Link', nullable: true),
    ], ['text' => 'New message', 'icon' => 'megaphone'], required: true, help: 'With more than one, they take turns.'),
    F::button('cta', 'Button'),
    F::coupon('coupon_code', 'Coupon code', help: 'Shown with a copy button. While the coupon is switched off, over or used up, the bar stays away.'),
    F::datetime('countdown_to', 'Countdown to', nullable: true, help: 'The bar disappears when the time is over. Empty: no countdown.'),
    ...F::on(
        'style',
        F::select('position', 'Place', ['top' => 'Above the page', 'bottom' => 'At the bottom edge']),
        F::background('background', 'Background', ['type' => 'gradient'], help: $ofTheme),
        F::color('text_color', 'Text colour'),
        F::select('change', 'Change of messages', ['fade' => 'Fade', 'slide' => 'Slide', 'run' => 'Run through the bar'], help: 'When there is more than one message.'),
        F::range('seconds', 'Time for one message', 2, 30, default: 5, unit: 's'),
    ),
    ...F::on(
        'behaviour',
        F::toggle('active', 'Switched on', default: true),
        F::toggle('sticky', 'Stays visible while scrolling'),
        F::toggle('closable', 'Visitors can close it', default: true),
        F::number('every_days', 'Show again after', 0, 365, default: 7, unit: 'days', help: 'After somebody closed it. 0: at every visit.', when: $when('closable', true)),
    ),
    $rules,
];

// ── Theme presets and popup templates ───────────────────────
/**
 * A ready look. Nine colours, from the main colour to the lines; "ground" is page and surface.
 */
$theme = static fn (array $colors, array $button, array $fonts, array $card = [], array $motion = [], ?array $ground = null): array => [
    'colors' => array_combine(['brand', 'accent', 'heading', 'text', 'sale', 'success', 'star', 'soft', 'line'], $colors) + ($ground === null ? [] : array_combine(['page', 'surface'], $ground)) + $light,
    'button' => $button + ['style' => 'gradient', 'text' => '#ffffff', 'radius' => 10],
    'fonts' => $fonts + ['heading_weight' => 700, 'heading_scale' => 100, 'body_scale' => 100, 'heading_spacing' => 0],
    'card' => $card + ['radius' => 12, 'shadow' => 'none', 'border' => true, 'show_author' => true, 'show_rating' => true, 'show_discount' => true, 'show_wishlist' => true, 'button' => 'icon'],
    'motion' => $motion + ['level' => 'subtle', 'entrance' => 'rise', 'duration' => 500, 'card_hover' => 'lift', 'button_hover' => 'lift'],
];
$gradient = static fn (string $from, string $to, int $angle = 135): array => ['type' => 'gradient', 'from' => $from, 'to' => $to, 'angle' => $angle];
$plain = static fn (string $color): array => ['type' => 'color', 'color' => $color];
$quiet = ['/cart', '/checkout', '/account', '/login', '/register', '/forgot-password', '/reset-password'];
$inDays = static fn (int $days): string => date('Y-m-d', strtotime("+$days days")) . 'T23:59';

return [
    'theme' => [
        F::group('colors', 'Colours', $palette($light)),
        F::group('layout', 'Layout', [
            F::range('width', 'Widest content', 1080, 1760, step: 8, default: 1536, unit: 'px', help: 'On larger screens the rest stays empty at both sides.'),
            $ranges('gutter', 'Space at the left and right', 0, 80, [24, 24, 16], 'px'),
            $percent('spacing', 'Distance between sections', 40, 200, 5, '100 % is the designed distance.'),
            $percent('heading', 'Size of headings', 85, 125, 1, 'On top of the size chosen under Fonts.'),
            $percent('body', 'Size of text', 85, 125, 1, 'On top of the size chosen under Fonts.'),
            F::group('listing', 'Product lists', [
                F::perDevice('columns', 'Products in a row', static fn (string $device, string $name, array $range): array => F::range($device, $name, $range[0], $range[1], default: $range[2]), [[2, 7, 5], [2, 5, 3], [1, 3, 2]], help: 'On wide screens. Smaller computers show one or two fewer.'),
                F::select('filters', 'Filters on computers', ['left' => 'At the left', 'right' => 'At the right', 'drawer' => 'Behind a button']),
                F::select('card', 'Products as', ['grid' => 'Cards', 'list' => 'Rows with more text']),
            ]),
            F::group('product', 'Product page', [
                F::select('gallery', 'Small pictures', ['below' => 'Below the large picture', 'left' => 'At its left side'], help: 'On computers.'),
                F::select('details', 'Description and details', ['tabs' => 'Behind tabs', 'accordion' => 'Open one by one', 'open' => 'All below each other']),
                F::toggle('sticky_buy_box', 'Price and button stay visible while scrolling', default: true, help: 'On wide screens.'),
            ]),
            F::select('header', 'Header', ['designed' => 'As designed', 'stacked' => 'Logo above a centred menu', 'compact' => 'One row, menu behind a button'], help: 'On computers.'),
        ]),
        F::group('elements', 'Fields, labels and lines', [
            F::group('field', 'Form fields', [
                F::range('radius', 'Round corners', 0, 24, default: 10, unit: 'px'),
                F::select('height', 'Height', ['compact' => 'Low', 'designed' => 'Medium', 'tall' => 'High'], default: 'designed', help: 'In forms such as address and sign-in.'),
                F::select('style', 'Style', ['outline' => 'With a border', 'filled' => 'Filled'], help: 'In forms such as address and sign-in.'),
            ]),
            F::group('badge', 'Small labels', [
                F::range('radius', 'Round corners', 0, 16, default: 6, unit: 'px'),
                F::select('style', 'Style', ['soft' => 'Pale', 'solid' => 'Strong colour', 'outline' => 'With a border']),
            ]),
            F::group('icon', 'Icons', [F::range('stroke', 'Thickness of the lines', 1, 3, step: 0.25, default: 2, help: '2 is the designed thickness.')]),
            F::range('shadow', 'Strength of shadows', 0, 200, step: 10, default: 100, unit: '%'),
            F::select('line_width', 'Thickness of borders', [1 => 'Thin', 2 => 'Strong']),
            F::select('heading_mark', 'Lines beside centred titles', ['designed' => 'As designed', 'line' => 'One line below', 'none' => 'None']),
            F::select('link_underline', 'Links in texts', ['hover' => 'Underlined when pointing at them', 'always' => 'Always underlined']),
            F::select('scrollbar', 'Scroll bar and marked text', ['browser' => 'As in the browser', 'brand' => 'In your main colour']),
        ]),
        F::group('button', 'Buttons', [
            F::select('style', 'Style', ['gradient' => 'Two colours', 'solid' => 'One colour', 'outline' => 'Outline']),
            F::color('from', 'Colour', default: '#4a10bf'),
            F::color('to', 'Second colour', default: '#6a12e8', when: $when('style', 'gradient')),
            F::color('text', 'Text colour', default: '#ffffff', when: $when('style', 'gradient', 'solid')),
            F::range('radius', 'Round corners', 0, 30, default: 10, unit: 'px'),
        ]),
        F::group('cart', '"Add to cart" button', [
            F::select('style', 'Style', [
                'designed' => 'Like your other buttons', 'solid' => 'One colour', 'gradient' => 'Two colours', 'outline' => 'Outline', 'sweep' => 'Outline, fills when pointing at it',
                'soft' => 'Pale', 'raised' => 'Raised like a key', 'split' => 'Icon on a darker ground', 'glow' => 'Glowing', 'text' => 'Only words and icon',
            ]),
            F::color('from', 'Colour', nullable: true, help: 'Empty: the colour of your other buttons.', when: $when('style', 'solid', 'gradient', 'outline', 'sweep', 'soft', 'raised', 'split', 'glow', 'text')),
            F::color('to', 'Second colour', nullable: true, help: 'Empty: one that goes well with the first.', when: $when('style', 'gradient', 'glow')),
            F::color('text', 'Text colour', nullable: true, help: 'Empty: white or dark, whichever is easier to read.', when: $when('style', 'solid', 'gradient', 'raised', 'split', 'glow')),
            F::select('shape', 'Corners', ['designed' => 'Like your other buttons', 'square' => 'Square', 'soft' => 'Slightly rounded', 'pill' => 'Fully round']),
            F::select('icon', 'Icon', ['cart' => 'Cart', 'bag' => 'Bag', 'basket' => 'Basket', 'plus' => 'Plus', 'none' => 'None']),
            F::text('label', 'Words on the button', max: 24, nullable: true, help: 'Empty: "Add to cart", in Hindi for visitors who read Hindi.'),
            F::select('attention', 'Draws attention', ['none' => 'No', 'shine' => 'Light runs over it', 'pulse' => 'Pulses', 'wiggle' => 'The icon wiggles'], help: 'On product pages and the deal of the day, not on every small card.'),
            F::select('after', 'After a click', ['message' => 'Short message', 'tick' => 'Message and a tick on the button', 'stepper' => 'Button becomes − 1 +', 'drawer' => 'The cart opens at the side']),
        ]),
        F::group('fonts', 'Fonts', [
            F::font('heading', 'Headings', required: true, default: 'noto-sans'),
            F::font('body', 'Text', required: true, default: 'noto-sans', help: 'Choose one that is easy to read in small sizes.'),
            F::select('heading_weight', 'Boldness of headings', [500 => 'Medium', 600 => 'Semi-bold', 700 => 'Bold', 800 => 'Extra bold', 900 => 'Black'], default: 700),
            F::range('heading_scale', 'Size of headings', 85, 125, default: 100, unit: '%'),
            F::range('body_scale', 'Size of text', 85, 125, default: 100, unit: '%'),
            F::range('heading_spacing', 'Space between letters of headings', -5, 5, default: 0),
        ]),
        F::group('card', 'Product cards', [
            F::range('radius', 'Round corners', 0, 30, default: 12, unit: 'px'),
            F::select('shadow', 'Shadow', ['none' => 'None', 'soft' => 'Soft', 'strong' => 'Strong']),
            F::toggle('border', 'Thin border', default: true),
            F::toggle('show_author', 'Show the author', default: true),
            F::toggle('show_rating', 'Show the stars', default: true),
            F::toggle('show_discount', 'Show the discount', default: true),
            F::toggle('show_wishlist', 'Show the heart', default: true),
            F::select('button', '"Add to cart" button', ['icon' => 'Small cart icon', 'full' => 'Full width button', 'hover' => 'Appears when pointing at the card']),
        ]),
        F::group('motion', 'Animation', [
            F::select('level', 'How much movement', ['none' => 'None', 'subtle' => 'A little', 'lively' => 'Lively'], default: 'subtle', help: 'Visitors who switched animations off on their device never see any.'),
            F::select('entrance', 'How sections appear', $entrances, when: $when('level', 'subtle', 'lively')),
            F::range('duration', 'Speed', 150, 1200, step: 50, default: 500, unit: 'ms', help: 'Smaller is faster.', when: $when('level', 'subtle', 'lively')),
            F::select('card_hover', 'Pointing at a card', ['none' => 'Nothing', 'lift' => 'Lifts up', 'zoom' => 'Picture grows', 'glow' => 'Glows'], default: 'lift', when: $when('level', 'subtle', 'lively')),
            F::select('button_hover', 'Pointing at a button', ['none' => 'Nothing', 'lift' => 'Lifts up', 'shine' => 'Light runs over it', 'pulse' => 'Pulses'], when: $when('level', 'subtle', 'lively')),
        ]),
    ],

    'header' => [
        F::image('logo', 'Logo', required: true, default: '/images/brand/logo.svg', help: 'A wide logo with a transparent background, about 500 × 100 pixels.'),
        F::image('favicon', 'Small icon in the browser tab', nullable: true, help: 'A square picture of at least 192 × 192 pixels. Empty: the original icon.'),
        F::image('share_image', 'Picture when a page is shared', nullable: true, help: 'For WhatsApp and Facebook, 1200 × 630 pixels. Used by pages without a picture of their own. Empty: the original picture.'),
        F::range('logo_height', 'Height of the logo', 24, 80, default: 47, unit: 'px', help: 'Phones show it a little smaller.'),
        F::color('background', 'Background', default: '#ffffff', tab: 'style'),
        F::color('text', 'Text and icons', default: '#0b0b2b', tab: 'style'),
        F::group('topbar', 'Thin bar at the top', [
            F::toggle('show', 'Show it', default: true),
            F::list('items', 'Messages', 6, 'text', [
                F::icon('icon', 'Icon', nullable: true),
                F::text('text', 'Text', max: 80, required: true, help: 'You can use {free_shipping_above}, {support_phone}, {support_email}, {support_hours} and {store_name}: they always show the values from Settings.'),
                F::url('url', 'Link', nullable: true, help: '{app_url} opens your app in the store, {whatsapp_url} opens a WhatsApp chat.'),
            ], ['text' => 'New message', 'icon' => 'megaphone'], help: 'Phones show only the first message.', when: $when('show', true)),
            F::background('background', 'Background', ['type' => 'color'], help: $ofTheme, when: $when('show', true)),
            F::color('text', 'Text colour', when: $when('show', true)),
            F::toggle('show_language', 'Language choice (English, Hindi)', default: true, when: $when('show', true)),
            F::toggle('show_currency', 'Currency', default: true, when: $when('show', true)),
        ]),
        F::group('search', 'Search field', [
            F::text('placeholder', 'Text in the empty field', max: 80, default: 'Search for Books, E-books, Stationery, Exams, Courses...'),
            F::strings('popular', 'Popular searches', 10, help: 'Suggested when somebody clicks the field. Empty: what your visitors search most.'),
        ]),
        F::group('links', 'Icons on the right', [
            F::toggle('track', 'Track order', default: true),
            F::toggle('wishlist', 'Wishlist', default: true),
            F::toggle('cart', 'Cart', default: true),
            F::toggle('account', 'Sign in and account', default: true),
        ]),
        F::group('menu', 'Menu', [
            F::background('background', 'Background', ['type' => 'color', 'color' => '#ffffff']),
            F::color('text', 'Text colour', default: '#0b0b2b'),
            F::toggle('show_all_categories', '"All Categories" button', default: true),
            F::list('items', 'Menu entries', 12, 'label', [
                F::text('label', 'Name', max: 30, required: true),
                F::select('kind', 'What it does', ['link' => 'Opens a page', 'category' => 'Opens a category with its subcategories', 'exams' => 'Opens the list of exams']),
                F::text('slug', 'Category', max: 120, nullable: true, required: true, pattern: $slug, when: $when('kind', 'category')),
                F::url('url', 'Link', required: true),
                F::icon('icon', 'Icon', nullable: true),
                F::text('badge', 'Small label', max: 12, nullable: true, help: 'For example: New'),
                F::toggle('highlight', 'Make it stand out'),
                F::toggle('hidden', 'Hide this entry'),
            ], ['label' => 'New entry', 'url' => '/shop'], help: 'Eight or nine short names fit in one row. All of them are in the menu on phones.'),
            F::group('button', 'Button at the end', [
                F::text('label', 'Name', max: 30, required: true),
                F::url('url', 'Link', required: true),
                F::icon('icon', 'Icon', nullable: true),
            ], nullable: true, new_item: ['label' => 'New button', 'url' => '/shop', 'icon' => null]),
        ]),
    ],

    'footer' => [
        F::background('background', 'Background', ['type' => 'color'], help: $ofTheme, tab: 'style'),
        F::color('text', 'Text colour', tab: 'style'),
        F::color('accent', 'Lines under titles', nullable: true, help: $ofTheme, tab: 'style'),
        F::group('trust', 'Promises above the footer', [
            F::toggle('show', 'Show them', default: true),
            F::background('background', 'Background', ['type' => 'gradient'], help: $ofTheme, when: $when('show', true)),
            F::list('items', 'Promises', 8, 'title', $promises, ['title' => 'New promise', 'text' => 'Short text'], when: $when('show', true)),
        ]),
        ['key' => 'columns', 'type' => 'list', 'label' => 'Columns', 'max' => 6, 'title_key' => 'title', 'help' => 'Six columns fit on wide screens; phones show them below each other.', 'default' => []],
        F::group('payments', 'Payment methods', [
            F::toggle('show', 'Show them', default: true),
            F::text('title', 'Title', max: 40, default: 'Secure Payments', when: $when('show', true)),
            F::list('images', 'Logos', 12, 'label', [F::image('image', 'Logo', required: true), F::text('label', 'Name', max: 40, required: true, help: 'Read out to visitors who cannot see the logo.')], ['image' => '/images/payments/upi.webp', 'label' => 'UPI'], when: $when('show', true)),
        ]),
        F::group('secure', 'Safety labels', [
            F::toggle('show', 'Show them', default: true),
            F::list('items', 'Labels', 4, 'title', $promises, ['title' => 'Safe', 'text' => 'Shopping'], when: $when('show', true)),
        ]),
        F::group('apps', 'App download', [F::toggle('show', 'Show the app buttons', default: true), F::text('title', 'Title', max: 60, default: 'Download GIMT.Store App', when: $when('show', true))]),
        F::group('contact', 'Contact line', [F::toggle('show', 'Show place, phone and e-mail', default: true, help: 'Taken from Settings.')]),
        F::text('copyright', 'Copyright', max: 120, default: '© {year} {store_name}', help: '{year} is always the present year.'),
        F::text('legal', 'Line after it', max: 160, default: '{legal_line}. All Rights Reserved.', help: '{legal_line} comes from Settings.'),
    ],

    'footer_columns' => [
        'about' => ['label' => 'About the shop', 'fields' => [
            F::text('title', 'Title', max: 40),
            F::image('logo', 'Logo', required: true, default: '/images/brand/logo-light.svg'),
            F::textarea('text', 'Text', max: 400),
            F::strings('points', 'Points', 6),
            F::image('image', 'Picture below', nullable: true),
        ], 'blank' => ['title' => '', 'text' => 'Tell visitors in two lines who you are.', 'points' => ['Genuine products', 'Delivery across India']]],
        'links' => ['label' => 'Links', 'fields' => [
            F::text('title', 'Title', max: 40),
            F::list('links', 'Links', 12, 'label', [F::text('label', 'Name', max: 60, required: true), F::url('url', 'Link', required: true), F::icon('icon', 'Icon', nullable: true)], ['label' => 'New link', 'url' => '/about', 'icon' => 'chevron-right']),
        ], 'blank' => ['title' => 'Useful Links', 'links' => [['id' => 'link-1', 'label' => 'Contact us', 'url' => '/contact', 'icon' => 'phone'], ['id' => 'link-2', 'label' => 'Offers', 'url' => '/offers', 'icon' => 'tag']]]],
        'categories' => ['label' => 'Main categories', 'fields' => [F::text('title', 'Title', max: 40, help: 'The links are your main categories.')], 'blank' => ['title' => 'Shop by Category']],
        'exams' => ['label' => 'Popular exams', 'fields' => [F::text('title', 'Title', max: 40, help: 'The links are the exams marked as popular.')], 'blank' => ['title' => 'Popular Exams']],
        'newsletter' => ['label' => 'Newsletter and social media', 'fields' => [
            F::text('title', 'Title', max: 40),
            F::textarea('text', 'Text', max: 200),
            F::text('button', 'Name of the button', max: 20, required: true, default: 'Subscribe'),
            F::toggle('show_social', 'Show social media icons', default: true, help: 'The addresses are in Settings.'),
        ], 'blank' => ['title' => 'Stay Updated', 'text' => 'New arrivals, exam updates and offers by e-mail.']],
    ],

    'floating' => [
        F::list('items', 'Floating buttons', 12, 'name', $floatingItem, ['name' => 'New button', 'label' => 'Contact us', 'url' => '/contact', 'icon' => 'message-circle'], help: 'Small buttons that stay at the edge of the window.'),
        F::list('bars', 'Announcement bars', 6, 'name', $bar, ['name' => 'New bar', 'texts' => [['id' => 'text-1', 'icon' => 'megaphone', 'text' => 'Write your news here', 'url' => null]]], help: 'Lines above the whole shop or at the bottom edge.'),
        F::group('sticky', 'Parts that stay visible', [
            F::perDevice('header', 'Header while scrolling', static fn (string $device, string $name, string $default): array => F::select($device, $name, ['always' => 'Always visible', 'up' => 'Comes back when scrolling up', 'no' => 'Scrolls away'], default: $default), ['always', 'always', 'always']),
            F::select('add_to_cart', '"Add to cart" on product pages', $devices + ['none' => 'Nowhere'], default: 'tablet_phone', help: 'A bar with price and button, once the real button is out of sight.'),
            F::group('tabs', 'Buttons at the bottom edge', [
                F::select('show', 'Show on', ['tablet_phone' => $devices['tablet_phone'], 'phone' => $devices['phone'], 'tablet' => $devices['tablet'], 'none' => 'Nowhere']),
                F::list('items', 'Buttons', 5, 'label', [
                    F::icon('icon', 'Icon', required: true, default: 'house'),
                    F::text('label', 'Text', max: 16, required: true),
                    F::url('url', 'Link', required: true),
                    F::select('badge', 'Number on it', ['cart' => 'Items in the cart', 'wishlist' => 'Items on the wishlist'], nullable: true, help: 'Empty: no number.'),
                ], ['label' => 'New', 'url' => '/shop'], help: 'Three to five fit well.', when: $when('show', 'tablet_phone', 'phone', 'tablet'), default: $tabs),
            ]),
        ]),
    ],

    'offers' => [
        F::text('title', 'Title of the page', max: 90, required: true),
        F::textarea('subtitle', 'Text below the title', max: 200, nullable: true),
        F::list('banners', 'Banners', 6, 'title', $promoBanner, $newBanner),
    ],

    'page' => [
        F::text('title', 'Name of the page', max: 90, required: true),
        F::text('slug', 'Address', max: 80, required: true, pattern: $slug, help: 'The page opens at /p/ followed by this. Small letters, numbers and hyphens.'),
        F::toggle('active', 'Page is online', default: true, help: 'Switched off, the address shows "page not found".'),
        F::text('seo_title', 'Title in Google', max: 70, nullable: true, help: 'Empty: the name of the page.'),
        F::textarea('seo_description', 'Description in Google', max: 170, nullable: true, help: 'One or two sentences that make people want to open the page.'),
        F::image('og_image', 'Picture when the page is shared', nullable: true),
        F::toggle('noindex', 'Hide from search engines', help: 'For pages that you only share by link.'),
    ],

    'section_base' => [
        F::text('name', 'Name in your list', max: 60, nullable: true, help: 'Only you see it.'),
        ...F::on('behaviour', F::toggle('hidden', 'Hide this section'), F::select('devices', 'Show on', $devices)),
        ...$schedule,
    ],
    'section_style' => F::on(
        'style',
        F::background('background', 'Background'),
        F::color('heading_color', 'Colour of the title', nullable: true, help: $ofTheme),
        F::color('text_color', 'Colour of the text', nullable: true, help: $ofTheme),
        F::range('padding_top', 'Space inside, above', 0, 200, nullable: true, unit: 'px', help: 'Empty: as designed.'),
        F::range('padding_bottom', 'Space inside, below', 0, 200, nullable: true, unit: 'px', help: 'Empty: as designed.'),
        F::range('margin_top', 'Distance to the section above', 0, 200, nullable: true, unit: 'px', help: 'Empty: as designed.'),
        F::select('width', 'Width', ['contained' => 'As wide as the page', 'full' => 'Whole screen']),
        F::select('align', 'Title', ['left' => 'Left', 'center' => 'Centred'], nullable: true, help: 'Empty: as designed.'),
        F::range('heading_scale', 'Size of the title', 70, 160, default: 100, unit: '%'),
        F::select('entrance', 'How it appears', $entrances, nullable: true, help: 'Empty: as set in the theme.'),
        $override('tablet', 'Different on tablets', 'computers'),
        $override('phone', 'Different on phones', 'tablets'),
    ),

    // no_style: fields of section_style, and of its parts for tablets and phones, that this section has nothing for.
    'sections' => [
        'hero' => [
            'label' => 'Big banner slider', 'description' => 'Large slides at the top of the page, with buttons and floating cards.', 'icon' => 'gallery-horizontal-end', 'group' => 'Banners', 'repeatable' => false,
            'no_style' => ['background', 'heading_color', 'text_color', 'align', 'width', 'columns'],
            'fields' => [
                F::list('slides', 'Slides', 10, 'title', $heroBanner, ['look' => 'student'] + $newBanner, help: 'Three to five slides work best.'),
                ...F::on(
                    'behaviour',
                    F::range('autoplay_seconds', 'Next slide after', 0, 20, step: 0.5, default: 6.5, unit: 's', help: '0 stops the slides from changing by themselves.'),
                    F::select('transition', 'Change of slides', ['slide' => 'Slide', 'fade' => 'Fade', 'zoom' => 'Zoom']),
                    F::toggle('show_arrows', 'Arrows', default: true),
                    F::toggle('show_dots', 'Dots', default: true),
                    F::toggle('float_chips', 'Floating cards move gently'),
                ),
                F::select('height', 'Height', ['compact' => 'Low', 'designed' => 'Medium', 'tall' => 'High'], default: 'designed', tab: 'style'),
            ],
            'blank' => ['settings' => ['slides' => [
                ['id' => 'slide-1', 'look' => 'student', 'eyebrow' => 'New here?', 'title' => 'Everything for Your Studies in One Place', 'highlight' => 'One Place', 'subtitle' => 'Books • E-books • Stationery • Kits', 'bullets' => ['Fast Delivery', '100% Genuine', 'Easy Returns'], 'cta' => $btn('Shop Now', '/shop'), 'cta2' => $btn('See Offers', '/offers')],
                ['id' => 'slide-2', 'look' => 'exam', 'eyebrow' => 'Exam season', 'title' => 'The Right Books for Your Next Exam', 'highlight' => 'Next Exam', 'subtitle' => 'Guides • Practice Sets • Mock Tests', 'bullets' => ['Updated editions', 'Practice sets'], 'cta' => $btn('Shop Exam Books', '/exams')],
            ]]],
        ],
        'category_strip' => [
            'label' => 'Small category tiles', 'description' => 'One row of small tiles with a picture and two short lines.', 'icon' => 'layout-grid', 'group' => 'Categories', 'repeatable' => true,
            'no_style' => ['align', 'heading_scale'],
            'fields' => [
                F::list('tiles', 'Tiles', 20, 'label', $tile, $newTile, help: 'Ten tiles fill one row on computers.'),
                F::select('shape', 'Shape', ['card' => 'Card', 'circle' => 'Circle'], tab: 'style'),
            ],
            'blank' => ['settings' => ['tiles' => array_map(static fn (array $t): array => ['id' => "tile-$t[0]", 'label' => $t[1], 'text' => $t[2], 'image' => "/images/strip/$t[0].webp", 'tint' => $t[3], 'url' => $t[4]], [
                ['school-books', 'School Books', '(Class 1–12)', '#eff2fc', '/category/books-textbooks/school-books'],
                ['competitive', 'Competitive', 'Exams', '#f6e8fb', '/category/books-textbooks/competitive-exam-books'],
                ['ebooks', 'E-books', 'Digital Reading', '#f7eefc', '/ebooks'],
                ['stationery', 'Stationery', 'Daily Essentials', '#fbf2ef', '/category/school-college-stationery'],
                ['stem', 'STEM & Kits', 'Learn by Doing', '#fef4ec', '/category/stem-educational-kits'],
            ])]],
        ],
        'promo_cards' => [
            'label' => 'Promo cards', 'description' => 'Two to four small banners next to each other.', 'icon' => 'panels-top-left', 'group' => 'Banners', 'repeatable' => true,
            'no_style' => ['heading_color', 'text_color', 'align'],
            'fields' => [F::list('banners', 'Banners', 8, 'title', $promoBanner, ['look' => 'ebooks', 'icon' => '/images/icons/bolt.webp'] + $newBanner), $columns([2, 3, 4], 4)],
            'blank' => ['settings' => ['banners' => [
                ['id' => 'card-1', 'look' => 'exam', 'title' => 'Exam Books', 'subtitle' => 'Guides, practice sets and mock tests', 'icon' => '/images/icons/trophy.webp', 'cta' => $btn('Explore Books', '/exams')],
                ['id' => 'card-2', 'look' => 'ebooks', 'title' => 'E-books', 'subtitle' => 'Download after payment and start learning', 'icon' => '/images/icons/ebook.webp', 'cta' => $btn('Browse E-books', '/ebooks')],
            ], 'columns' => 2]],
        ],
        'exam_banner' => [
            'label' => 'Wide banner', 'description' => 'One wide banner with a person, a stack of books and up to four points.', 'icon' => 'rectangle-horizontal', 'group' => 'Banners', 'repeatable' => true,
            'no_style' => ['heading_color', 'text_color', 'align', 'columns'],
            'fields' => [F::group('banner', 'Banner', $wideBanner, id: true)],
            'blank' => ['settings' => ['banner' => [
                'id' => 'banner-1', 'look' => 'exam', 'title' => 'Prepare for Your Dream Exam', 'highlight' => 'Dream Exam', 'subtitle' => 'Books, practice sets and e-books chosen for you',
                'bullets' => ['Best Exam Books', 'Expert Recommended', 'Practice Sets & Mock Tests', 'Updated Edition'], 'cta' => $btn('Shop Exam Books', '/exams'),
            ]]],
        ],
        'trio_banners' => [
            'label' => 'Large banners in a row', 'description' => 'Two or three larger banners with points and an offer label.', 'icon' => 'columns-3', 'group' => 'Banners', 'repeatable' => true,
            'no_style' => ['heading_color', 'text_color', 'align'],
            'fields' => [F::list('banners', 'Banners', 6, 'title', $trioBanner, ['look' => 'school'] + $newBanner), $columns([2, 3], 3)],
            'blank' => ['settings' => ['banners' => [
                ['id' => 'card-1', 'look' => 'ebooks', 'title' => 'E-books Collection', 'subtitle' => 'Study anytime, anywhere', 'bullets' => ['PDF E-books', 'Study Notes', 'Practice Papers'], 'cta' => $btn('Explore E-books', '/ebooks')],
                ['id' => 'card-2', 'look' => 'school', 'title' => 'Back to School', 'subtitle' => 'All learning essentials for the new year', 'badge' => 'Value packs', 'cta' => $btn('Shop Now', '/collection/back-to-school')],
                ['id' => 'card-3', 'look' => 'stem', 'title' => 'STEM Kits', 'bullets' => ['Robotics Kits', 'Science Kits', 'Coding Kits'], 'cta' => $btn('Explore Kits', '/category/stem-educational-kits')],
            ]]],
        ],
        'products' => [
            'label' => 'Products', 'description' => 'A row or a grid of products: from a category, a collection, bestsellers, or picked by hand.', 'icon' => 'shopping-bag', 'group' => 'Products', 'repeatable' => true,
            'fields' => [
                ...$heading(),
                F::products('source', 'Which products'),
                $viewAll,
                F::select('layout', 'Arrangement', ['rail' => 'One row to swipe', 'grid' => 'Grid'], tab: 'style'),
                $columns([4, 5, 6], 6, when: $when('layout', 'grid')),
                F::toggle('autoplay', 'Move by itself', tab: 'behaviour', when: $when('layout', 'rail')),
            ],
            'blank' => ['settings' => ['title' => 'New Arrivals', 'subtitle' => 'Fresh in the shop this week', 'icon' => 'sparkles', 'source' => ['type' => 'new'], 'view_all' => $btn('View All', '/collection/new-arrivals')]],
        ],
        'bestsellers' => [
            'label' => 'Bestsellers with tabs', 'description' => 'Products behind tabs, with the Deal of the Day beside them.', 'icon' => 'flame', 'group' => 'Products', 'repeatable' => true,
            'fields' => [
                ...$heading(),
                F::list('tabs', 'Tabs', 8, 'label', [F::text('label', 'Name', max: 30, required: true), F::products('source', 'Which products')], ['label' => 'New tab']),
                F::toggle('show_deal', 'Show the Deal of the Day', default: true, help: 'You choose the product under Offers, Deals.'),
                $viewAll,
            ],
            'blank' => ['settings' => ['title' => 'Bestselling Books', 'icon' => '/images/icons/fire.webp', 'view_all' => $btn('View All', '/collection/best-sellers'), 'tabs' => [
                ['id' => 'tab-1', 'label' => 'All', 'source' => ['type' => 'bestsellers']],
                ['id' => 'tab-2', 'label' => 'New', 'source' => ['type' => 'new']],
                ['id' => 'tab-3', 'label' => 'Biggest savings', 'source' => ['type' => 'discount']],
            ]]],
        ],
        'recently_viewed' => [
            'label' => 'Recently viewed', 'description' => 'The products this visitor opened before. Stays hidden for new visitors.', 'icon' => 'history', 'group' => 'Products', 'repeatable' => false,
            'fields' => $heading(),
            'blank' => ['settings' => ['title' => 'Recently Viewed Products']],
        ],
        'books_by_exam' => [
            'label' => 'Exams in one line', 'description' => 'The exams of your shop as small buttons in one line.', 'icon' => 'target', 'group' => 'Categories', 'repeatable' => false,
            'no_style' => ['columns'],
            'fields' => [...$heading(), $limit('Number of exams', 20, 10), $viewAll],
            'blank' => ['settings' => ['title' => 'Books by Exam', 'icon' => '/images/icons/target.webp', 'view_all' => $btn('View All Exams', '/exams')]],
        ],
        'shop_by_category' => [
            'label' => 'Category cards', 'description' => 'Large cards of your main categories, or cards you make yourself.', 'icon' => 'layout-dashboard', 'group' => 'Categories', 'repeatable' => true,
            'fields' => [
                ...$heading(),
                F::select('source', 'Cards', ['catalog' => 'My main categories', 'custom' => 'My own cards'], help: 'Pictures of categories are changed under Catalogue, Categories.'),
                F::list('tiles', 'Own cards', 24, 'label', $tile, $newTile, when: $when('source', 'custom')),
            ],
            'blank' => $soft + ['settings' => ['title' => 'Shop by Category', 'subtitle' => 'Find what you need in a moment', 'icon' => 'book-open']],
        ],
        'shop_by_goal' => [
            'label' => 'Class, course or exam', 'description' => 'Three tabs that lead to the books of a class, a course or an exam.', 'icon' => 'graduation-cap', 'group' => 'Categories', 'repeatable' => false,
            'fields' => [...$heading(), F::toggle('show_classes', 'Classes', default: true), F::toggle('show_courses', 'Courses', default: true), F::toggle('show_exams', 'Exams', default: true)],
            'blank' => ['settings' => ['title' => 'Shop by Class, Course or Exam', 'subtitle' => 'Go straight to the books and supplies you need']],
        ],
        'brands' => [
            'label' => 'Brands and publishers', 'description' => 'Logos of the brands you marked as featured.', 'icon' => 'badge-check', 'group' => 'Categories', 'repeatable' => true,
            'fields' => [...$heading(), $limit('Number of logos', 24, 12), F::select('style', 'Style', ['card' => 'Cards with a border', 'plain' => 'Only the logos', 'marquee' => 'Logos moving slowly'], tab: 'style')],
            'blank' => ['settings' => ['title' => 'Top Brands & Publishers', 'style' => 'marquee']],
        ],
        'offers' => [
            'label' => 'Coupons', 'description' => 'Your public coupon codes, ready to copy.', 'icon' => 'ticket-percent', 'group' => 'Marketing', 'repeatable' => false,
            'fields' => [...$heading(), $limit('Number of coupons', 12, 6), $viewAll],
            'blank' => ['settings' => ['title' => 'Special Offers', 'subtitle' => 'Copy a code and use it in the cart', 'icon' => '/images/icons/bolt.webp', 'view_all' => $btn('View All', '/offers')]],
        ],
        'reviews' => [
            'label' => 'Customer reviews', 'description' => 'Real reviews that you marked as featured.', 'icon' => 'star', 'group' => 'Marketing', 'repeatable' => true,
            'fields' => [...$heading(), $limit('Number of reviews', 12, 6), F::select('layout', 'Arrangement', ['rail' => 'One row to swipe', 'grid' => 'Grid'], tab: 'style')],
            'blank' => ['settings' => ['title' => 'What Our Customers Say', 'layout' => 'grid']],
        ],
        'trust_bar' => [
            'label' => 'Promises', 'description' => 'Delivery, genuine products, returns and support in one line.', 'icon' => 'shield-check', 'group' => 'Marketing', 'repeatable' => true,
            'no_style' => ['align', 'heading_scale'],
            'fields' => [F::list('items', 'Promises', 6, 'title', $promises, ['title' => 'New promise', 'text' => 'Short text'])],
            'blank' => ['settings' => ['items' => [
                ['id' => 'item-1', 'icon' => 'truck', 'title' => 'Fast Delivery', 'text' => 'Across India'],
                ['id' => 'item-2', 'icon' => 'shield-check', 'title' => '100% Genuine', 'text' => 'Original editions'],
                ['id' => 'item-3', 'icon' => 'refresh-cw', 'title' => 'Easy Returns', 'text' => 'Quick and simple'],
                ['id' => 'item-4', 'icon' => 'headset', 'title' => 'Friendly Support', 'text' => '{support_hours}'],
            ]]],
        ],
        'image_banner' => [
            'label' => 'Picture banner', 'description' => 'One wide picture, with or without text and a button on it.', 'icon' => 'image', 'group' => 'Banners', 'repeatable' => true,
            'no_style' => ['align', 'columns'],
            'fields' => [
                F::image('image', 'Picture', nullable: true, required: true, help: 'At least 1600 pixels wide.'),
                F::image('mobile_image', 'Picture for phones', nullable: true, help: 'A square or upright picture. Empty: the same picture.'),
                F::text('alt', 'What the picture shows', max: 160, help: 'For search engines and for visitors who cannot see it.'),
                F::text('title', 'Title on the picture', max: 90, nullable: true),
                F::textarea('text', 'Text on the picture', max: 240, nullable: true),
                F::button('cta', 'Button'),
                F::url('url', 'Link of the whole picture', nullable: true, help: 'Used when there is no button.'),
                ...F::on(
                    'style',
                    F::range('height', 'Height', 160, 720, step: 10, default: 360, unit: 'px', help: 'On computers. Phones show it lower.'),
                    F::select('content_position', 'Place of the text', ['left' => 'Left', 'center' => 'Middle', 'right' => 'Right']),
                ),
                F::toggle('parallax', 'Picture moves slower than the page', tab: 'behaviour'),
            ],
            'blank' => ['settings' => ['image' => '/images/hero/desk.webp', 'alt' => 'Books, notebooks and pens on a desk', 'title' => 'A Desk Ready for Success', 'text' => 'Notebooks, pens and lamps for long study hours.', 'cta' => $btn('Shop Stationery', '/category/school-college-stationery')], 'style' => ['background' => $gradient('#241a78', '#5b14d6', 100), 'heading_color' => '#ffffff', 'text_color' => '#ffffff']],
        ],
        'image_text' => [
            'label' => 'Picture and text', 'description' => 'A picture on one side, text with points and buttons on the other.', 'icon' => 'panel-left', 'group' => 'Content', 'repeatable' => true,
            'no_style' => ['columns'],
            'fields' => [
                ...$heading(),
                F::textarea('text', 'Text', max: 1200),
                F::strings('bullets', 'Points', 8),
                F::image('image', 'Picture', nullable: true),
                F::button('cta', 'Button'),
                F::button('cta2', 'Second button'),
                F::select('image_side', 'Side of the picture', ['left' => 'Left', 'right' => 'Right'], tab: 'style'),
            ],
            'blank' => ['settings' => [
                'title' => 'Special Prices for Schools and Colleges', 'text' => 'Tell us what you need and how many. You get a quotation within one working day.', 'image' => '/images/promo/institution.webp',
                'bullets' => ['Bulk discounts', 'Book sets made for your classes', 'One invoice for everything'], 'cta' => $btn('Request a Quote', '/bulk-order'), 'cta2' => $btn('Contact Us', '/contact'), 'image_side' => 'right',
            ]] + $soft,
        ],
        'rich_text' => [
            'label' => 'Free text', 'description' => 'Your own text with headings, lists, links and pictures.', 'icon' => 'pilcrow', 'group' => 'Content', 'repeatable' => true,
            'no_style' => ['columns'],
            'fields' => [F::html('html', 'Text', required: true), F::range('max_width', 'Widest line', 480, 1536, step: 16, default: 800, unit: 'px', tab: 'style', help: 'Lines of about 800 pixels are easy to read.')],
            'blank' => ['settings' => ['html' => '<h2>Your heading</h2><p>Write your text here. Keep paragraphs short and use <strong>bold words</strong> for what matters most.</p>']],
        ],
        'features' => [
            'label' => 'Icons with text', 'description' => 'Cards with an icon, a title and a short text.', 'icon' => 'sparkles', 'group' => 'Content', 'repeatable' => true,
            'fields' => [
                ...$heading(),
                F::list('items', 'Cards', 12, 'title', [...$promises, F::url('url', 'Link', nullable: true)], ['icon' => 'sparkles', 'title' => 'New card', 'text' => 'One short sentence']),
                $columns([2, 3, 4, 6], 4),
                F::select('style', 'Style', ['card' => 'Cards', 'plain' => 'Without a border'], tab: 'style'),
            ],
            'blank' => ['settings' => ['title' => 'Why Students Choose Us', 'items' => [
                ['id' => 'item-1', 'icon' => 'book-open-check', 'title' => 'Right edition', 'text' => 'Always the latest syllabus'],
                ['id' => 'item-2', 'icon' => 'truck', 'title' => 'Quick dispatch', 'text' => 'Packed with care'],
                ['id' => 'item-3', 'icon' => 'tablet', 'title' => 'E-books at once', 'text' => 'Download after payment'],
                ['id' => 'item-4', 'icon' => 'headset', 'title' => 'Real people', 'text' => 'Help by phone and e-mail'],
            ]]],
        ],
        'stats' => [
            'label' => 'Numbers', 'description' => 'Two to six large numbers, for example orders delivered.', 'icon' => 'chart-no-axes-column', 'group' => 'Content', 'repeatable' => true,
            'fields' => [
                ...$heading(),
                F::list('items', 'Numbers', 6, 'label', [F::text('value', 'Number', max: 12, required: true, help: 'For example: 29,000+'), F::text('label', 'What it counts', max: 40, required: true), F::icon('icon', 'Icon', nullable: true)], ['value' => '100+', 'label' => 'What it counts'], help: 'Use only numbers that are true.'),
                F::toggle('count_up', 'Numbers count up', default: true, tab: 'behaviour'),
            ],
            'blank' => ['settings' => ['items' => [
                ['id' => 'item-1', 'value' => '29,000+', 'label' => 'PIN codes we deliver to', 'icon' => 'map-pin'],
                ['id' => 'item-2', 'value' => '8', 'label' => 'Main categories', 'icon' => 'layers'],
                ['id' => 'item-3', 'value' => '7 days', 'label' => 'Easy returns', 'icon' => 'refresh-cw'],
            ]]] + $soft,
        ],
        'countdown' => [
            'label' => 'Countdown', 'description' => 'Counts down to the end of a sale or to an event.', 'icon' => 'timer', 'group' => 'Marketing', 'repeatable' => true,
            'no_style' => ['columns'],
            'fields' => [...$heading(), F::datetime('ends_at', 'Counts down to', required: true), F::button('cta', 'Button'), F::toggle('hide_when_over', 'Hide it when the time is over', default: true, tab: 'behaviour')],
            'blank' => ['settings' => ['title' => 'Exam Season Sale', 'subtitle' => 'Extra savings on guides and practice sets', 'icon' => 'alarm-clock', 'ends_at' => $inDays(7), 'cta' => $btn('Shop the Sale', '/offers')], 'style' => ['background' => $gradient('#38268a', '#9450e6', 100), 'heading_color' => '#ffffff', 'text_color' => '#ffffff', 'align' => 'center']],
        ],
        'video' => [
            'label' => 'Video', 'description' => 'A YouTube or Vimeo video that loads only when somebody plays it.', 'icon' => 'circle-play', 'group' => 'Content', 'repeatable' => true,
            'no_style' => ['columns'],
            'fields' => [...$heading(), F::url('url', 'Address of the video', required: true, pattern: $videoSite, help: 'Copy it from YouTube or Vimeo, for example https://www.youtube.com/watch?v=…'), F::image('poster', 'Picture before it plays', nullable: true, help: 'Empty: the picture from YouTube.')],
            'blank' => ['settings' => ['title' => 'See How It Works', 'poster' => '/images/hero/desk.webp']],
        ],
        'gallery' => [
            'label' => 'Picture gallery', 'description' => 'Several pictures in a grid, for example of your shop or an event.', 'icon' => 'images', 'group' => 'Content', 'repeatable' => true,
            'fields' => [
                ...$heading(),
                F::list('images', 'Pictures', 24, 'alt', [F::image('image', 'Picture', required: true), F::text('alt', 'What it shows', max: 160), F::url('url', 'Link', nullable: true)], ['image' => '/images/hero/desk.webp']),
                $columns([2, 3, 4, 5], 4),
                F::select('ratio', 'Shape', ['square' => 'Square', 'landscape' => 'Wide', 'portrait' => 'Upright'], tab: 'style'),
            ],
            'blank' => ['settings' => ['title' => 'A Look Inside', 'images' => array_map(static fn (string $file, string $alt, int $i): array => ['id' => "image-$i", 'image' => "/images/categories/$file.webp", 'alt' => $alt], ['books', 'stationery', 'stem', 'art'], ['Books', 'Stationery', 'STEM kits', 'Art supplies'], range(1, 4))]],
        ],
        'testimonials' => [
            'label' => 'Quotes', 'description' => 'What teachers, schools or students said about you, typed by you.', 'icon' => 'message-square-quote', 'group' => 'Marketing', 'repeatable' => true,
            'fields' => [
                ...$heading(),
                F::list('items', 'Quotes', 12, 'name', [
                    F::text('name', 'Name', max: 60, required: true),
                    F::text('role', 'Who it is', max: 80, nullable: true, help: 'For example: Principal, Delhi'),
                    F::textarea('text', 'Quote', max: 500, required: true),
                    F::range('rating', 'Stars', 0, 5, default: 5, help: '0 shows no stars.'),
                    F::image('image', 'Photo', nullable: true),
                ], ['name' => 'Name', 'text' => 'The words of your customer'], help: 'Publish only real quotes, with permission.'),
            ],
            'blank' => ['settings' => ['title' => 'Trusted by Teachers and Students', 'items' => [
                ['id' => 'item-1', 'name' => 'Name of the customer', 'role' => 'School, city', 'text' => 'Replace this with the words of a real customer.'],
            ]]],
        ],
        'faq' => [
            'label' => 'Questions and answers', 'description' => 'Questions that open when they are clicked. Google can show them too.', 'icon' => 'circle-help', 'group' => 'Content', 'repeatable' => true,
            'no_style' => ['columns'],
            'fields' => [...$heading(), F::list('items', 'Questions', 30, 'question', [F::text('question', 'Question', max: 200, required: true), F::textarea('answer', 'Answer', max: 2000, required: true)], ['question' => 'New question?', 'answer' => 'The answer.'])],
            'blank' => ['settings' => ['title' => 'Questions and Answers', 'items' => [
                ['id' => 'item-1', 'question' => 'How long does delivery take?', 'answer' => 'Most orders arrive in 3 to 7 days. Enter your PIN code on a product page to see the date for your place.'],
                ['id' => 'item-2', 'question' => 'How do I get my e-books?', 'answer' => 'They are in your account under "My e-books" as soon as the payment is complete.'],
                ['id' => 'item-3', 'question' => 'Can I return a book?', 'answer' => 'Yes. Ask for a return in your account; the returns policy explains the few exceptions.'],
            ]]],
        ],
        'newsletter' => [
            'label' => 'Newsletter', 'description' => 'A field for the e-mail address of people who want your news.', 'icon' => 'mail', 'group' => 'Marketing', 'repeatable' => true,
            'no_style' => ['columns'],
            'fields' => [...$heading(), F::text('button', 'Name of the button', max: 24, required: true, default: 'Subscribe'), F::text('success_text', 'Text after signing up', max: 160, default: 'Thank you! You will hear from us soon.')],
            'blank' => ['settings' => ['title' => 'Get Exam Updates and Offers', 'subtitle' => 'One useful e-mail now and then. You can stop it with one click.', 'icon' => 'mail'], 'style' => ['background' => ['type' => 'color', 'color' => null], 'align' => 'center']],
        ],
        'marquee' => [
            'label' => 'Moving text', 'description' => 'One line of short messages that moves slowly across the page.', 'icon' => 'move-horizontal', 'group' => 'Marketing', 'repeatable' => true,
            'no_style' => ['heading_color', 'align', 'heading_scale', 'width', 'columns'],
            'fields' => [
                F::list('items', 'Messages', 16, 'text', [F::icon('icon', 'Icon', nullable: true), F::text('text', 'Text', max: 80, required: true), F::url('url', 'Link', nullable: true)], ['icon' => 'sparkles', 'text' => 'New message']),
                F::range('seconds', 'Time for one round', 10, 90, default: 30, unit: 's', tab: 'behaviour'),
            ],
            'blank' => ['settings' => ['items' => [
                ['id' => 'item-1', 'icon' => 'truck', 'text' => 'Free delivery on orders above {free_shipping_above}', 'url' => '/policies/shipping'],
                ['id' => 'item-2', 'icon' => 'tablet', 'text' => 'E-books: download right after payment', 'url' => '/ebooks'],
                ['id' => 'item-3', 'icon' => 'landmark', 'text' => 'Special prices for schools and colleges', 'url' => '/bulk-order'],
            ]], 'style' => ['background' => ['type' => 'color', 'color' => null], 'width' => 'full']],
        ],
        'blog_posts' => [
            'label' => 'Blog articles', 'description' => 'Your newest articles.', 'icon' => 'newspaper', 'group' => 'Content', 'repeatable' => true,
            'fields' => [...$heading(), $limit('Number of articles', 9, 3), $viewAll],
            'blank' => ['settings' => ['title' => 'Study Tips from Our Blog', 'subtitle' => 'Plans, book lists and exam news', 'icon' => 'newspaper', 'view_all' => $btn('All Articles', '/blog')]],
        ],
        'buttons' => [
            'label' => 'Buttons', 'description' => 'One or more buttons next to each other.', 'icon' => 'mouse-pointer-click', 'group' => 'Layout', 'repeatable' => true,
            'no_style' => ['heading_color', 'text_color', 'heading_scale', 'columns'],
            'fields' => [F::list('buttons', 'Buttons', 6, 'label', [F::text('label', 'Name', max: 40, required: true), F::url('url', 'Link', required: true), F::select('style', 'Style', ['primary' => 'Main button', 'secondary' => 'Highlight colour', 'outline' => 'Outline'])], $btn('New button', '/shop'))],
            'blank' => ['settings' => ['buttons' => [['id' => 'button-1', 'label' => 'Shop All Products', 'url' => '/shop', 'style' => 'primary'], ['id' => 'button-2', 'label' => 'See Offers', 'url' => '/offers', 'style' => 'outline']]], 'style' => ['align' => 'center']],
        ],
        'spacer' => [
            'label' => 'Space', 'description' => 'Empty space between two sections, with a thin line if you like.', 'icon' => 'separator-horizontal', 'group' => 'Layout', 'repeatable' => true,
            'no_style' => ['heading_color', 'text_color', 'align', 'heading_scale', 'columns'],
            'fields' => [F::range('height', 'Height', 8, 240, step: 4, default: 48, unit: 'px'), F::toggle('line', 'Show a thin line')],
            'blank' => [],
        ],
    ],

    'popup' => [
        'fields' => [
            F::text('name', 'Name in your list', max: 60, required: true, help: 'Only you see it.'),
            F::text('eyebrow', 'Small line above the title', max: 40, nullable: true),
            F::text('title', 'Title', max: 90, required: true),
            F::textarea('text', 'Text', max: 400, nullable: true),
            F::image('image', 'Picture', nullable: true),
            F::coupon('coupon_code', 'Coupon code', help: 'Shown with a copy button. The coupon must exist under Offers, Coupons. While it is switched off, over or used up, the popup stays away.'),
            F::select('form', 'Sign-up form', ['none' => 'No form', 'email' => 'E-mail address', 'email_name' => 'Name and e-mail address'], help: 'New addresses go to your newsletter subscribers.'),
            F::text('form_button', 'Name of the form button', max: 30, required: true, default: 'Subscribe', when: $when('form', 'email', 'email_name')),
            F::text('success_text', 'Text after signing up', max: 200, default: 'Thank you! Please check your inbox.', when: $when('form', 'email', 'email_name')),
            F::button('cta', 'Button'),
            F::datetime('countdown_to', 'Countdown to', nullable: true, help: 'The popup disappears when the time is over. Empty: no countdown.'),
            ...F::on(
                'style',
                F::select('layout', 'Shape', ['modal' => 'Window in the middle', 'slide-in' => 'Small card in a corner', 'bar' => 'Bar across the page', 'fullscreen' => 'Whole screen']),
                F::select('position', 'Place', ['center' => 'Middle', 'bottom-left' => 'Bottom left', 'bottom-right' => 'Bottom right', 'top' => 'Top', 'bottom' => 'Bottom'], help: 'Corners are for the small card, top and bottom for the bar.'),
                F::select('image_side', 'Place of the picture', ['left' => 'Left', 'right' => 'Right', 'top' => 'Above the text', 'background' => 'Behind the text']),
                F::background('background', 'Background', ['type' => 'color', 'color' => '#ffffff']),
                F::color('text_color', 'Text colour', default: '#10112e'),
                F::color('accent', 'Colour of button and coupon', default: '#6d28d9'),
                F::select('entrance', 'How it appears', $entrances, default: 'zoom'),
            ),
            ...F::on(
                'behaviour',
                F::toggle('active', 'Switched on', default: true),
                F::group('trigger', 'When it opens', [
                    F::select('type', 'It opens', ['delay' => 'After some seconds', 'scroll' => 'After scrolling down', 'exit' => 'When the visitor wants to leave', 'click' => 'When a link or button is clicked']),
                    F::range('seconds', 'Seconds', 0, 120, default: 5, unit: 's', when: $when('type', 'delay')),
                    F::range('percent', 'Part of the page', 5, 100, step: 5, default: 50, unit: '%', when: $when('type', 'scroll')),
                    F::anchor('selector', 'Its link', required: true, help: 'For example #my-offer. Use the same link on any button or menu entry, and a click opens this popup.', when: $when('type', 'click')),
                ]),
                F::strings('show_on', 'Only on these pages', 20, pattern: $path, help: $onlyOn),
                F::strings('hide_on', 'Never on these pages', 20, pattern: $path, help: 'Cart, checkout and account pages are always left alone.'),
                F::select('audience', 'Who sees it', $audiences),
                F::select('devices', 'Show on', $devices),
                F::number('every_days', 'Show again after', 0, 365, default: 7, unit: 'days', help: 'After somebody closed it. 0: at every visit. Who signed up never sees it again.'),
            ),
            ...$schedule,
        ],
        'templates' => [
            'welcome-coupon' => ['label' => 'Welcome coupon', 'popup' => [
                'name' => 'Welcome coupon', 'image' => '/images/trio/back-to-school.webp', 'image_side' => 'right', 'eyebrow' => 'New here?', 'title' => 'Take 10% Off Your First Order', 'text' => 'Use this code in your cart on a first order of ₹299 or more.', 'coupon_code' => 'WELCOME10',
                'cta' => $btn('Start Shopping', '/shop'), 'background' => $gradient('#fff7d6', '#ffe9a3'), 'text_color' => '#1f1a3d', 'accent' => '#5b14d6', 'entrance' => 'zoom', 'trigger' => ['type' => 'delay', 'seconds' => 8], 'audience' => 'new', 'hide_on' => $quiet, 'every_days' => 30,
            ]],
            'exit-offer' => ['label' => 'Offer before leaving', 'popup' => [
                'name' => 'Offer before leaving', 'image' => '/images/hero/student.webp', 'image_side' => 'left', 'eyebrow' => 'Before you go', 'title' => '₹50 Off for Students', 'text' => 'Your books are waiting. Use this code on orders of ₹599 or more.', 'coupon_code' => 'STUDENT50',
                'cta' => $btn('Back to My Books', '/shop'), 'background' => $gradient('#3b2389', '#7666e6'), 'text_color' => '#ffffff', 'accent' => '#ffda45', 'entrance' => 'rise', 'trigger' => ['type' => 'exit'], 'hide_on' => $quiet, 'every_days' => 14,
            ]],
            'newsletter' => ['label' => 'Newsletter sign-up', 'popup' => [
                'name' => 'Newsletter sign-up', 'layout' => 'slide-in', 'position' => 'bottom-right', 'image' => '/images/promo/ebook-tablet.webp', 'image_side' => 'top', 'title' => 'Exam Dates, Book Lists, Offers', 'text' => 'One useful e-mail now and then. You can stop it with one click.',
                'form' => 'email', 'form_button' => 'Keep me posted', 'success_text' => 'Welcome! Please check your inbox.', 'background' => $plain('#ffffff'), 'text_color' => '#10112e', 'accent' => '#6d28d9', 'entrance' => 'slide-left', 'trigger' => ['type' => 'scroll', 'percent' => 45], 'audience' => 'guest', 'hide_on' => $quiet, 'every_days' => 30,
            ]],
            'exam-season' => ['label' => 'Exam season', 'popup' => [
                'name' => 'Exam season', 'image' => '/images/exam/student-thumbs-up.webp', 'image_side' => 'right', 'eyebrow' => 'Exam season', 'title' => '15% Off Competitive Exam Books', 'text' => 'UPSC, SSC, Banking, Railway and more, on exam books worth ₹499 or more.', 'coupon_code' => 'EXAM15',
                'cta' => $btn('Shop Exam Books', '/exams'), 'countdown_to' => $inDays(10), 'background' => $gradient('#38268a', '#9450e6'), 'text_color' => '#ffffff', 'accent' => '#ffda45', 'entrance' => 'zoom', 'trigger' => ['type' => 'delay', 'seconds' => 6], 'show_on' => ['/', '/exams', '/exam/', '/category/books-textbooks'], 'every_days' => 5, 'ends_at' => $inDays(10),
            ]],
            'back-to-school' => ['label' => 'Back to school', 'popup' => [
                'name' => 'Back to school', 'image' => '/images/promo/back-to-school.webp', 'image_side' => 'top', 'eyebrow' => 'New session', 'title' => 'The Whole School List in One Order', 'text' => 'Books, notebooks, bags and bottles, delivered to your door.',
                'cta' => $btn('Shop Back to School', '/collection/back-to-school'), 'background' => $gradient('#e4f5c9', '#b9e6b0'), 'text_color' => '#12301a', 'accent' => '#14733a', 'entrance' => 'rise', 'trigger' => ['type' => 'delay', 'seconds' => 5], 'show_on' => ['/', '/category/', '/class/'], 'every_days' => 7,
            ]],
            'sale-bar' => ['label' => 'Sale bar with countdown', 'popup' => [
                'name' => 'Sale bar', 'layout' => 'bar', 'position' => 'top', 'title' => 'Weekend sale: extra savings on books and kits', 'cta' => $btn('See Offers', '/offers'), 'countdown_to' => $inDays(3),
                'background' => $gradient('#b3123d', '#e11d48', 90), 'text_color' => '#ffffff', 'accent' => '#ffda45', 'entrance' => 'fade', 'trigger' => ['type' => 'delay', 'seconds' => 1], 'hide_on' => $quiet, 'every_days' => 1, 'ends_at' => $inDays(3),
            ]],
            'whatsapp' => ['label' => 'WhatsApp invitation', 'popup' => [
                'name' => 'WhatsApp invitation', 'layout' => 'slide-in', 'position' => 'bottom-left', 'title' => 'Not Sure Which Book You Need?', 'text' => 'Send us your class or exam on WhatsApp. Our team suggests the right set. We answer {support_hours}.',
                'cta' => $btn('Chat on WhatsApp', '{whatsapp_url}'), 'background' => $plain('#ecfdf3'), 'text_color' => '#0f2f1d', 'accent' => '#0f7a43', 'entrance' => 'slide-right', 'trigger' => ['type' => 'delay', 'seconds' => 25], 'hide_on' => $quiet, 'every_days' => 14,
            ]],
            'app' => ['label' => 'App invitation', 'popup' => [
                'name' => 'App invitation', 'layout' => 'bar', 'position' => 'bottom', 'title' => 'Your e-books and orders in one app', 'cta' => $btn('Get the App', '{app_url}'),
                'background' => $plain('#2e1a8c'), 'text_color' => '#ffffff', 'accent' => '#ffda45', 'entrance' => 'rise', 'trigger' => ['type' => 'scroll', 'percent' => 30], 'devices' => 'phone', 'hide_on' => $quiet, 'every_days' => 30,
            ]],
            'bulk-orders' => ['label' => 'Bulk orders for schools', 'popup' => [
                'name' => 'Bulk orders', 'image' => '/images/promo/institution.webp', 'image_side' => 'top', 'eyebrow' => 'For schools and colleges', 'title' => 'Buying for a Class or a Library?', 'text' => 'Get special prices, book sets made for you and one invoice for everything.',
                'cta' => $btn('Request a Quote', '/bulk-order'), 'background' => $gradient('#eef2ff', '#dbe4ff'), 'text_color' => '#1a1666', 'accent' => '#3730a3', 'entrance' => 'zoom', 'trigger' => ['type' => 'delay', 'seconds' => 15], 'show_on' => ['/category/office-institutional-supplies', '/category/stem-educational-kits', '/partnership', '/class/'], 'every_days' => 30,
            ]],
            'free-ebook-sample' => ['label' => 'E-books: read a sample', 'popup' => [
                'name' => 'E-book samples', 'image' => '/images/trio/ebooks.webp', 'image_side' => 'left', 'eyebrow' => 'Digital library', 'title' => 'Read a Few Pages First', 'text' => 'Many e-books have free sample pages. Buy one and download it at once, without delivery charges.',
                'cta' => $btn('Browse E-books', '/ebooks'), 'background' => $gradient('#efe6ff', '#d9cafd'), 'text_color' => '#2c0a66', 'accent' => '#5b14d6', 'entrance' => 'fade', 'trigger' => ['type' => 'scroll', 'percent' => 60], 'show_on' => ['/', '/category/books-textbooks', '/blog'], 'every_days' => 14,
            ]],
        ],
    ],

    'floating_templates' => [
        'items' => [
            'whatsapp' => ['label' => 'WhatsApp chat', 'icon' => 'message-circle', 'item' => ['name' => 'WhatsApp chat', 'kind' => 'whatsapp', 'label' => 'Chat with us', 'message' => 'Hello {store_name}, I need help with', 'shape' => 'pill']],
            'call' => ['label' => 'Call button', 'icon' => 'phone', 'item' => ['name' => 'Call button', 'kind' => 'call', 'label' => 'Call us', 'shape' => 'round', 'show_label' => 'hover', 'rules' => ['devices' => 'tablet_phone', 'hours' => ['days' => [1, 2, 3, 4, 5, 6], 'from' => '09:00', 'to' => '19:00']]]],
            'help' => ['label' => 'Help with several ways', 'icon' => 'headset', 'item' => ['name' => 'Help', 'kind' => 'group', 'label' => 'Need help?', 'icon' => 'headset', 'shape' => 'pill', 'items' => [
                ['id' => 'help-1', 'icon' => 'message-circle', 'label' => 'WhatsApp', 'url' => '{whatsapp_url}', 'color' => '#128c4a'],
                ['id' => 'help-2', 'icon' => 'phone', 'label' => 'Call us', 'url' => 'tel:{support_phone}'],
                ['id' => 'help-3', 'icon' => 'mail', 'label' => 'E-mail', 'url' => 'mailto:{support_email}'],
                ['id' => 'help-4', 'icon' => 'circle-help', 'label' => 'Help center', 'url' => '/help'],
            ]]],
            'back-to-top' => ['label' => 'Back to top', 'icon' => 'arrow-up', 'item' => ['name' => 'Back to top', 'kind' => 'back_to_top', 'label' => 'Back to top', 'show_label' => 'never', 'size' => 'small']],
            'cart' => ['label' => 'Cart button', 'icon' => 'shopping-cart', 'item' => ['name' => 'Cart button', 'kind' => 'cart', 'label' => 'Cart', 'show_label' => 'never', 'rules' => ['devices' => 'desktop']]],
            'social' => ['label' => 'Social media', 'icon' => 'share-2', 'item' => ['name' => 'Social media', 'kind' => 'social', 'label' => 'Follow us', 'show_label' => 'never', 'size' => 'small', 'shape' => 'rounded', 'rules' => ['devices' => 'desktop'], 'place' => array_fill_keys(['desktop', 'tablet', 'phone'], ['corner' => 'middle-left', 'x' => 0, 'y' => 0])]],
            'offers' => ['label' => 'Link to your offers', 'icon' => 'badge-percent', 'item' => ['name' => 'Offers', 'kind' => 'link', 'label' => "Today's offers", 'url' => '/offers', 'icon' => 'badge-percent', 'shape' => 'pill', 'background' => '#e11d48', 'color' => '#ffffff', 'effect' => 'pulse', 'rules' => ['hide_on' => ['/offers'], 'after_percent' => 25]]],
        ],
        'bars' => [
            'news' => ['label' => 'News that take turns', 'icon' => 'megaphone', 'bar' => ['name' => 'News', 'texts' => [
                ['id' => 'text-1', 'icon' => 'truck', 'text' => 'Free delivery on orders above {free_shipping_above}', 'url' => '/policies/shipping'],
                ['id' => 'text-2', 'icon' => 'tablet', 'text' => 'E-books: download right after payment', 'url' => '/ebooks'],
                ['id' => 'text-3', 'icon' => 'landmark', 'text' => 'Special prices for schools and colleges', 'url' => '/bulk-order'],
            ]]],
            'sale' => ['label' => 'Sale with countdown', 'icon' => 'timer', 'bar' => ['name' => 'Sale', 'texts' => [['id' => 'text-1', 'icon' => 'flame', 'text' => 'Weekend sale: extra savings on books and kits', 'url' => '/offers']], 'cta' => $btn('See Offers', '/offers'), 'countdown_to' => $inDays(3), 'background' => $gradient('#b3123d', '#d11a42', 90), 'sticky' => true, 'every_days' => 1, 'rules' => ['ends_at' => $inDays(3)]]],
            'coupon' => ['label' => 'Coupon for new customers', 'icon' => 'ticket-percent', 'bar' => ['name' => 'Welcome coupon', 'texts' => [['id' => 'text-1', 'icon' => 'gift', 'text' => 'New here? Take 10% off your first order']], 'coupon_code' => 'WELCOME10', 'rules' => ['audience' => 'new']]],
            'ticker' => ['label' => 'Running text at the bottom', 'icon' => 'move-horizontal', 'bar' => ['name' => 'Running text', 'position' => 'bottom', 'sticky' => true, 'change' => 'run', 'seconds' => 8, 'background' => $plain('#2e1a8c'), 'rules' => ['devices' => 'desktop'], 'texts' => [
                ['id' => 'text-1', 'icon' => 'sparkles', 'text' => 'New: books for the coming session', 'url' => '/collection/new-arrivals'],
                ['id' => 'text-2', 'icon' => 'headset', 'text' => 'Questions? Call {support_phone}', 'url' => '/contact'],
            ]]],
        ],
    ],

    // Ready "Add to cart" buttons: theme.cart, and the place of the button on product cards (theme.card.button).
    'cart_presets' => [
        'original' => ['label' => 'As designed', 'description' => 'Small icon beside the price', 'card' => 'icon', 'cart' => []],
        'wide' => ['label' => 'Wide', 'description' => 'Full button on every card', 'card' => 'full', 'cart' => []],
        'counter' => ['label' => 'Quick counter', 'description' => 'Becomes − 1 + after a click', 'card' => 'full', 'cart' => ['style' => 'sweep', 'shape' => 'soft', 'icon' => 'plus', 'after' => 'stepper']],
        'pill' => ['label' => 'Round', 'description' => 'Fully round ends, shows a tick', 'card' => 'full', 'cart' => ['style' => 'gradient', 'shape' => 'pill', 'after' => 'tick']],
        'outline' => ['label' => 'Fine outline', 'description' => 'Calm, only a thin border', 'card' => 'full', 'cart' => ['style' => 'outline', 'shape' => 'soft']],
        'sweep' => ['label' => 'Fills up', 'description' => 'Colour runs in under the mouse', 'card' => 'full', 'cart' => ['style' => 'sweep', 'shape' => 'pill', 'icon' => 'bag', 'after' => 'tick']],
        'soft' => ['label' => 'Pale', 'description' => 'Light tint, quiet on full pages', 'card' => 'full', 'cart' => ['style' => 'soft', 'shape' => 'soft', 'icon' => 'plus']],
        'raised' => ['label' => 'Raised key', 'description' => 'Goes down when pressed', 'card' => 'full', 'cart' => ['style' => 'raised', 'shape' => 'soft', 'after' => 'tick']],
        'split' => ['label' => 'Icon box', 'description' => 'The icon has its own ground', 'card' => 'full', 'cart' => ['style' => 'split', 'shape' => 'soft']],
        'glow' => ['label' => 'Glowing', 'description' => 'Coloured shadow, light runs over it', 'card' => 'full', 'cart' => ['style' => 'glow', 'shape' => 'pill', 'attention' => 'shine', 'after' => 'tick']],
        'black' => ['label' => 'Black bag', 'description' => 'Like a fashion shop, opens the cart', 'card' => 'full', 'cart' => ['style' => 'solid', 'from' => '#111827', 'shape' => 'square', 'icon' => 'bag', 'after' => 'drawer']],
        'green' => ['label' => 'Go green', 'description' => 'Strong green with a basket', 'card' => 'full', 'cart' => ['style' => 'raised', 'from' => '#15803d', 'shape' => 'soft', 'icon' => 'basket', 'attention' => 'wiggle', 'after' => 'tick']],
        'picture' => ['label' => 'Over the picture', 'description' => 'Appears when pointing at a card', 'card' => 'hover', 'cart' => ['style' => 'solid', 'shape' => 'pill', 'after' => 'drawer']],
        'words' => ['label' => 'Only words', 'description' => 'As light as a link', 'card' => 'full', 'cart' => ['style' => 'text', 'icon' => 'plus']],
    ],

    'layout_presets' => [
        'original' => ['label' => 'As designed', 'description' => 'The original: wide pages, filters at the left, details behind tabs.', 'layout' => []],
        'compact' => ['label' => 'Compact', 'description' => 'More products on one screen, less empty space.', 'layout' => ['width' => 1640, 'gutter' => ['desktop' => 20, 'tablet' => 16, 'phone' => 12], 'spacing' => ['desktop' => 70, 'tablet' => 70, 'phone' => 70], 'heading' => ['desktop' => 95, 'tablet' => 95, 'phone' => 95], 'listing' => ['columns' => ['desktop' => 6, 'tablet' => 4, 'phone' => 2]], 'product' => ['gallery' => 'left']]],
        'airy' => ['label' => 'Airy', 'description' => 'Calm pages with large distances and fewer, larger products.', 'layout' => ['width' => 1360, 'gutter' => ['desktop' => 40, 'tablet' => 32, 'phone' => 20], 'spacing' => ['desktop' => 145, 'tablet' => 135, 'phone' => 125], 'heading' => ['desktop' => 110, 'tablet' => 105, 'phone' => 100], 'listing' => ['columns' => ['desktop' => 4, 'tablet' => 3, 'phone' => 2], 'filters' => 'drawer'], 'product' => ['details' => 'open']]],
        'magazine' => ['label' => 'Magazine', 'description' => 'Logo above a centred menu, large titles, details that open one by one.', 'layout' => ['width' => 1280, 'spacing' => ['desktop' => 125, 'tablet' => 120, 'phone' => 110], 'heading' => ['desktop' => 115, 'tablet' => 110, 'phone' => 105], 'listing' => ['columns' => ['desktop' => 4, 'tablet' => 3, 'phone' => 2], 'filters' => 'right'], 'product' => ['gallery' => 'left', 'details' => 'accordion'], 'header' => 'stacked']],
        'catalogue' => ['label' => 'Catalogue', 'description' => 'Products as rows with more text, good for long book lists.', 'layout' => ['width' => 1440, 'spacing' => ['desktop' => 90, 'tablet' => 90, 'phone' => 90], 'listing' => ['card' => 'list'], 'product' => ['details' => 'open'], 'header' => 'compact']],
        'mobile-first' => ['label' => 'Large on phones', 'description' => 'One product in a row and larger text on phones, the original on computers.', 'layout' => ['heading' => ['desktop' => 100, 'tablet' => 105, 'phone' => 110], 'body' => ['desktop' => 100, 'tablet' => 105, 'phone' => 110], 'spacing' => ['desktop' => 100, 'tablet' => 100, 'phone' => 115], 'listing' => ['columns' => ['desktop' => 5, 'tablet' => 3, 'phone' => 1]]]],
    ],

    // Every colour is readable where it stands: at least 4.5 : 1, see the test "every ready look".
    'theme_presets' => [
        'original' => ['label' => 'Original violet', 'group' => 'classic', 'theme' => $theme(['#6d28d9', '#ffda45', '#10112e', '#4a4b68', '#e11d48', '#0b8a4b', '#f5a623', '#f7f4fe', '#e9e7f3'], ['from' => '#4a10bf', 'to' => '#6a12e8'], ['heading' => 'noto-sans', 'body' => 'noto-sans'], [], ['entrance' => 'none', 'button_hover' => 'none'])],
        // The colours of the sister site gimtjobs.com.
        'gimt-jobs' => ['label' => 'GIMT Jobs', 'group' => 'classic', 'theme' => $theme(['#006282', '#ffb900', '#00384d', '#41606d', '#d6370a', '#0b7d47', '#f79b33', '#f0f8fb', '#d8e8ee'], ['from' => '#fdb022', 'to' => '#f58200', 'text' => '#00384d', 'radius' => 12], ['heading' => 'plus-jakarta-sans', 'body' => 'inter', 'heading_weight' => 800, 'heading_spacing' => -2], ['radius' => 14, 'shadow' => 'soft'])],
        'ocean' => ['label' => 'Ocean blue', 'group' => 'classic', 'theme' => $theme(['#1d4ed8', '#ffd166', '#0b1b3a', '#44526b', '#dc2626', '#0b7a4b', '#f5a623', '#f1f6ff', '#dfe7f5'], ['from' => '#1e40af', 'to' => '#2563eb'], ['heading' => 'plus-jakarta-sans', 'body' => 'inter', 'heading_weight' => 800, 'heading_spacing' => -2], ['radius' => 14, 'shadow' => 'soft'])],
        'sky' => ['label' => 'Clear sky', 'group' => 'classic', 'theme' => $theme(['#0369a1', '#ffd54a', '#082f49', '#41566a', '#d3203f', '#0c7d53', '#f2a51f', '#effaff', '#d8eaf4'], ['from' => '#075985', 'to' => '#0375b4', 'radius' => 16], ['heading' => 'figtree', 'body' => 'figtree', 'heading_weight' => 800, 'heading_spacing' => -1], ['radius' => 18, 'shadow' => 'soft', 'border' => false], ['entrance' => 'fade'])],
        'slate' => ['label' => 'Modern slate', 'group' => 'classic', 'theme' => $theme(['#334155', '#a3e635', '#0f172a', '#475569', '#d61f45', '#15803d', '#e59e12', '#f5f7fa', '#e2e8f0'], ['style' => 'solid', 'from' => '#1e293b', 'to' => '#334155', 'radius' => 8], ['heading' => 'sora', 'body' => 'inter', 'heading_weight' => 600, 'heading_spacing' => -2], ['radius' => 8], ['entrance' => 'fade', 'card_hover' => 'glow'])],
        'campus' => ['label' => 'Campus green', 'group' => 'calm', 'theme' => $theme(['#15803d', '#ffcf5c', '#0d2818', '#44574b', '#c8102e', '#15803d', '#e39a12', '#f1f8f2', '#dfeae1'], ['style' => 'solid', 'from' => '#166534', 'to' => '#15803d', 'radius' => 24], ['heading' => 'lora', 'body' => 'source-sans-3'], ['radius' => 10])],
        'library' => ['label' => 'Classic library', 'group' => 'calm', 'theme' => $theme(['#8a1c2b', '#e9c46a', '#2a1215', '#5a4a48', '#b42318', '#2f7a4f', '#d9931e', '#fbf6ef', '#ebe1d5'], ['style' => 'solid', 'from' => '#7a1826', 'to' => '#8a1c2b', 'radius' => 4], ['heading' => 'playfair-display', 'body' => 'source-sans-3'], ['radius' => 4, 'shadow' => 'soft'], ['entrance' => 'fade', 'card_hover' => 'zoom'])],
        'focus' => ['label' => 'Teal focus', 'group' => 'calm', 'theme' => $theme(['#0f766e', '#ffc857', '#08292a', '#41585a', '#d92d20', '#0f766e', '#eaa221', '#eefaf8', '#d9ebe8'], ['from' => '#115e59', 'to' => '#0f766e', 'radius' => 8], ['heading' => 'manrope', 'body' => 'manrope', 'heading_weight' => 800, 'heading_spacing' => -1], ['radius' => 8])],
        'paper' => ['label' => 'Warm paper', 'group' => 'calm', 'theme' => $theme(['#7c4a1e', '#f0b84a', '#2b1d10', '#5b4a3a', '#b3261e', '#3c7a3a', '#d58f14', '#f8f1e4', '#e8dcc8'], ['style' => 'solid', 'from' => '#6b3d16', 'to' => '#7c4a1e', 'radius' => 6], ['heading' => 'merriweather', 'body' => 'source-sans-3'], ['radius' => 6], ['entrance' => 'fade', 'card_hover' => 'none', 'button_hover' => 'none'], ground: ['#fffdf8', '#ffffff'])],
        'berry' => ['label' => 'Berry and cream', 'group' => 'calm', 'theme' => $theme(['#9d174d', '#fbcfe8', '#2d0a1c', '#5d4553', '#c01048', '#1d7a50', '#dd9716', '#fdf5f8', '#f0dfe6'], ['from' => '#831843', 'to' => '#a81a55', 'radius' => 22], ['heading' => 'dm-sans', 'body' => 'dm-sans', 'heading_weight' => 700, 'heading_spacing' => -1], ['radius' => 16, 'shadow' => 'soft', 'border' => false], ['entrance' => 'fade'])],
        'sunrise' => ['label' => 'Sunrise orange', 'group' => 'bold', 'theme' => $theme(['#c2410c', '#ffd24a', '#2b1408', '#5c4a41', '#be123c', '#157347', '#f0a020', '#fff6ee', '#f3e4d8'], ['from' => '#b93a0a', 'to' => '#c94a0f', 'radius' => 14], ['heading' => 'poppins', 'body' => 'poppins', 'heading_weight' => 600], ['radius' => 16, 'shadow' => 'soft'])],
        'playful' => ['label' => 'Playful school', 'group' => 'bold', 'theme' => $theme(['#c21d7a', '#ffe14d', '#2a0f33', '#574963', '#d3103f', '#0b7f58', '#f7a41d', '#fdf2f8', '#f2dfec'], ['from' => '#b0176e', 'to' => '#7a2fd0', 'radius' => 28], ['heading' => 'baloo-2', 'body' => 'nunito'], ['radius' => 20, 'shadow' => 'soft', 'button' => 'full'], ['level' => 'lively', 'entrance' => 'zoom', 'card_hover' => 'glow', 'button_hover' => 'pulse'])],
        'midnight' => ['label' => 'Midnight and gold', 'group' => 'bold', 'theme' => $theme(['#1f2a5a', '#f2b632', '#0c1024', '#474d63', '#c81e3a', '#13795b', '#e8a317', '#f4f5fa', '#e2e4ee'], ['style' => 'solid', 'from' => '#151d45', 'to' => '#1f2a5a', 'radius' => 6], ['heading' => 'montserrat', 'body' => 'work-sans', 'heading_weight' => 800, 'heading_spacing' => -1], ['radius' => 6, 'shadow' => 'strong', 'border' => false], ['entrance' => 'fade', 'button_hover' => 'shine'])],
        'ink' => ['label' => 'Black and white', 'group' => 'bold', 'theme' => $theme(['#1c1c1f', '#ffe500', '#0b0b0d', '#4b4b52', '#d0112b', '#167a45', '#e79c12', '#f5f5f6', '#e3e3e6'], ['style' => 'solid', 'from' => '#0b0b0d', 'to' => '#1c1c1f', 'radius' => 0], ['heading' => 'outfit', 'body' => 'inter', 'heading_weight' => 800, 'heading_spacing' => -2], ['radius' => 0], ['entrance' => 'none', 'card_hover' => 'zoom', 'button_hover' => 'none'])],
        'coral' => ['label' => 'Indigo and coral', 'group' => 'bold', 'theme' => $theme(['#4338ca', '#ff9b85', '#15123d', '#4b4a68', '#d6293e', '#0b7f5c', '#f3a21c', '#f4f4ff', '#e2e2f4'], ['from' => '#4338ca', 'to' => '#c2334d', 'radius' => 18], ['heading' => 'urbanist', 'body' => 'work-sans', 'heading_weight' => 800], ['radius' => 20, 'shadow' => 'strong', 'border' => false], ['level' => 'lively', 'card_hover' => 'glow', 'button_hover' => 'shine'])],
        'diwali' => ['label' => 'Festival of lights', 'group' => 'season', 'theme' => $theme(['#a11d33', '#ffc53d', '#33100f', '#604640', '#c81e1e', '#27784a', '#f0a113', '#fff7ea', '#f3e2c8'], ['from' => '#8c1230', 'to' => '#bf3a12', 'radius' => 20], ['heading' => 'baloo-2', 'body' => 'mukta'], ['radius' => 16, 'shadow' => 'soft'], ['level' => 'lively', 'entrance' => 'zoom', 'card_hover' => 'glow', 'button_hover' => 'shine'], ground: ['#fffdf9', '#ffffff'])],
        'holi' => ['label' => 'Holi colours', 'group' => 'season', 'theme' => $theme(['#a21caf', '#ffe14d', '#2c0d3a', '#594a66', '#db1f5a', '#0b7f5c', '#f7a41d', '#fdf4ff', '#f1def6'], ['from' => '#a21caf', 'to' => '#d11a63', 'radius' => 28], ['heading' => 'fredoka', 'body' => 'nunito', 'heading_weight' => 600], ['radius' => 22, 'shadow' => 'soft'], ['level' => 'lively', 'entrance' => 'zoom', 'card_hover' => 'glow', 'button_hover' => 'pulse'])],
        'tricolour' => ['label' => 'Tricolour days', 'group' => 'season', 'theme' => $theme(['#1e3a8a', '#ffad42', '#0b1a40', '#465069', '#c2410c', '#137a3f', '#ee9a1c', '#f6faf4', '#dfe8df'], ['from' => '#b8470b', 'to' => '#c2410c', 'radius' => 10], ['heading' => 'montserrat', 'body' => 'mukta', 'heading_weight' => 800, 'heading_spacing' => -1], ['radius' => 10, 'shadow' => 'soft'], ['entrance' => 'rise'])],
        'back-to-school' => ['label' => 'Back to school', 'group' => 'season', 'theme' => $theme(['#1d4fb8', '#ffd21f', '#0d1f45', '#46546f', '#d62839', '#157a4c', '#f5a51b', '#fffbea', '#eee6c9'], ['style' => 'solid', 'from' => '#1a45a3', 'to' => '#1d4fb8', 'radius' => 24], ['heading' => 'baloo-2', 'body' => 'lexend'], ['radius' => 18, 'shadow' => 'soft', 'button' => 'full'], ['level' => 'lively', 'entrance' => 'rise', 'button_hover' => 'pulse'])],
        'exam-time' => ['label' => 'Exam time', 'group' => 'season', 'theme' => $theme(['#0e5a8a', '#ffcb47', '#0a2236', '#43566a', '#cf2a27', '#157a55', '#e9a01f', '#f2f7fb', '#dce7ef'], ['style' => 'solid', 'from' => '#0c4e78', 'to' => '#0e5a8a', 'radius' => 8], ['heading' => 'lexend', 'body' => 'source-sans-3', 'heading_weight' => 600], ['radius' => 8], ['entrance' => 'none', 'card_hover' => 'none', 'button_hover' => 'none'])],
        'monsoon' => ['label' => 'Monsoon green', 'group' => 'season', 'theme' => $theme(['#0f6b5c', '#ffd166', '#07302b', '#40574f', '#cb2f3c', '#0f7a4d', '#e8a01e', '#eff9f4', '#d8eae1'], ['from' => '#0b5548', 'to' => '#12776a', 'radius' => 26], ['heading' => 'poppins', 'body' => 'hind', 'heading_weight' => 600], ['radius' => 20, 'shadow' => 'soft', 'border' => false], ['entrance' => 'fade'])],
        'winter' => ['label' => 'Winter reading', 'group' => 'season', 'theme' => $theme(['#1f5f8b', '#ffc9a3', '#10283a', '#465a68', '#b8263f', '#1a7a5e', '#e3a02a', '#f2f8fb', '#d9e6ee'], ['from' => '#1a4f75', 'to' => '#25709f', 'radius' => 14], ['heading' => 'lora', 'body' => 'figtree', 'heading_weight' => 700], ['radius' => 14, 'shadow' => 'soft'], ['entrance' => 'fade', 'card_hover' => 'zoom'])],
    ],
];
