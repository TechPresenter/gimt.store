<?php

declare(strict_types=1);

/**
 * The designed shop as one document (DesignDoc in frontend/src/types/design.ts). Fields that are left out get the
 * defaults of config/design.php. Words in {braces} are filled in by the storefront, see DesignToken in design.ts.
 */

$link = static fn (string $label, string $url): array => ['label' => $label, 'url' => $url];
$section = static fn (string $id, string $type, array $settings, array $base = []): array => $base + ['id' => $id, 'type' => $type, 'settings' => $settings];
$source = static fn (string $type, ?string $slug): array => ['type' => $type, 'slug' => $slug, 'limit' => 12];
$withIds = static fn (string $prefix, array $rows): array => array_map(static fn (array $row, int $i): array => ['id' => "$prefix-" . ($i + 1)] + $row, $rows, array_keys($rows));

/** "null" colours follow the theme: the soft tint of the page here. */
$band = ['style' => ['background' => ['type' => 'color', 'color' => null]]];

$chips = static fn (string $slide, array $rows): array => array_map(
    static fn (array $row, int $i): array => ['id' => "$slide-chip-" . ($i + 1)] + array_combine(['label', 'text', 'url', 'icon', 'tint'], $row),
    $rows,
    array_keys($rows),
);

$slides = [
    [
        'id' => 'slide-welcome', 'look' => 'student', 'eyebrow' => 'Welcome to GIMT.Store', 'title' => 'Books, E-books & Learning Essentials for Every Student', 'highlight' => 'Every Student',
        'subtitle' => 'School • College • Competitive Exams • Skill Learning',
        'bullets' => ['Fast Delivery Across India', '100% Genuine Products', 'Easy Returns', 'Dedicated Support'],
        'cta' => $link('Shop Now', '/shop'),
        'chips' => $chips('welcome', [
            ['Books', 'All Subjects', '/category/books-textbooks', 'book-open', 'pink'],
            ['E-books', 'PDF & Digital', '/ebooks', 'tablet', 'lilac'],
            ['Stationery', 'School & College', '/category/school-college-stationery', 'pencil', 'mint'],
            ['Exam Prep', 'UPSC, SSC, Banking...', '/exams', 'graduation-cap', 'blue'],
            ['STEM Kits', 'Robotics & Science', '/category/stem-educational-kits', 'bot', 'peach'],
            ['Student Gear', 'Bags, Bottles & More', '/category/student-essentials', 'backpack', 'violet'],
        ]),
    ],
    [
        'id' => 'slide-ebooks', 'look' => 'ebooks', 'eyebrow' => 'Digital Library', 'title' => 'Study Anytime, Anywhere with E-books & Notes', 'highlight' => 'Anytime, Anywhere',
        'subtitle' => 'PDF E-books • Study Notes • Practice Papers • Recorded Courses',
        'bullets' => ['Download after payment', 'Free sample pages', 'Saved in your library', 'No delivery charge'],
        'cta' => $link('Browse E-books', '/ebooks'),
        'chips' => $chips('ebooks', [
            ['PDF E-books', 'Read on Any Device', '/category/ebooks-digital-learning/pdf-ebooks', 'tablet', 'lilac'],
            ['Notes & Guides', 'Quick Revision', '/category/ebooks-digital-learning/digital-notes-guides', 'notebook-pen', 'mint'],
            ['Practice Papers', 'Solve & Check', '/category/ebooks-digital-learning/practice-papers', 'clipboard-check', 'pink'],
            ['Exam E-books', 'UPSC, SSC, Banking...', '/category/ebooks-digital-learning/competitive-exam-ebooks', 'trophy', 'blue'],
            ['Recorded Courses', 'Learn at Your Pace', '/category/ebooks-digital-learning/recorded-courses', 'monitor-play', 'peach'],
            ['Premium Resources', 'For Serious Study', '/category/ebooks-digital-learning/premium-study-resources', 'sparkles', 'violet'],
        ]),
    ],
    [
        'id' => 'slide-exams', 'look' => 'exam', 'eyebrow' => 'Exam Preparation Zone', 'title' => 'Prepare for Your Dream Exam with the Right Books', 'highlight' => 'Dream Exam',
        'subtitle' => 'UPSC • SSC • Banking • Railway • Teaching • Defence',
        'bullets' => ['Complete guides', 'Practice sets', 'Mock tests', 'Notes and e-books'],
        'cta' => $link('Shop Exam Books', '/exams'),
        'chips' => $chips('exams', [
            ['UPSC', 'Civil Services', '/exam/upsc', 'trophy', 'blue'],
            ['SSC', 'CGL, CHSL, MTS', '/exam/ssc', 'layers', 'pink'],
            ['Banking', 'PO, Clerk, RBI', '/exam/banking', 'landmark', 'lilac'],
            ['Railway', 'NTPC & Group D', '/exam/railway', 'train-front', 'peach'],
            ['Teaching', 'CTET, TET, KVS', '/exam/teaching', 'graduation-cap', 'mint'],
            ['Defence', 'NDA, CDS, Agniveer', '/exam/defence', 'shield', 'violet'],
        ]),
    ],
    [
        'id' => 'slide-school', 'look' => 'school', 'eyebrow' => 'Back to School', 'title' => 'Everything on the School List, in One Order', 'highlight' => 'One Order',
        'subtitle' => 'Textbooks • Notebooks • Bags • Bottles • Geometry Boxes',
        'bullets' => ['Class-wise books', 'Value packs', 'Student kits', 'Easy Returns'],
        'cta' => $link('Shop the Collection', '/collection/back-to-school'),
        'chips' => $chips('school', [
            ['School Bags', 'Backpacks & More', '/category/student-essentials/school-bags-backpacks', 'backpack', 'blue'],
            ['Notebooks', 'Registers & Pads', '/category/school-college-stationery/notebooks-registers', 'notebook', 'pink'],
            ['Geometry Boxes', 'Compass & Scales', '/category/school-college-stationery/geometry-boxes', 'compass', 'mint'],
            ['Water Bottles', 'Steel & BPA-free', '/category/student-essentials/water-bottles', 'glass-water', 'lilac'],
            ['Lunch Boxes', 'Leak-proof Sets', '/category/student-essentials/lunch-boxes', 'utensils-crossed', 'peach'],
            ['Pencil Pouches', 'Neat & Handy', '/category/student-essentials/pencil-pouches', 'pencil-ruler', 'violet'],
        ]),
    ],
];

$promos = [
    ['id' => 'promo-exams', 'look' => 'exam', 'title' => 'Exam Preparation Zone', 'subtitle' => 'UPSC | SSC | Banking | Railway State Exams & More', 'icon' => '/images/icons/trophy.webp', 'cta' => $link('Explore Books', '/exams')],
    ['id' => 'promo-ebooks', 'look' => 'ebooks', 'title' => 'E-books Collection', 'subtitle' => 'Study Anytime, Anywhere Download & Start Learning', 'icon' => '/images/icons/ebook.webp', 'cta' => $link('Browse E-books', '/ebooks')],
    ['id' => 'promo-school', 'look' => 'school', 'title' => 'Back to School', 'subtitle' => 'Books, Stationery & More at Special Prices', 'icon' => '/images/icons/backpack.webp', 'cta' => $link('Shop Now', '/collection/back-to-school')],
    ['id' => 'promo-bulk', 'look' => 'institution', 'title' => 'Bulk Order for Schools & Colleges', 'subtitle' => 'Special Pricing | Customized Kits Institutional Support', 'icon' => '/images/icons/bank.webp', 'cta' => $link('Request Quote', '/bulk-order')],
];

$trio = [
    ['id' => 'trio-ebooks', 'look' => 'ebooks', 'title' => 'E-books Collection', 'subtitle' => 'Study Anytime, Anywhere', 'bullets' => ['PDF E-books', 'Study Notes', 'Practice Papers'], 'cta' => $link('Explore E-books', '/ebooks')],
    ['id' => 'trio-school', 'look' => 'school', 'title' => 'Back to School', 'subtitle' => 'All Learning Essentials for a New Academic Year', 'badge' => 'Up to 40% OFF', 'cta' => $link('Shop Now', '/collection/back-to-school')],
    ['id' => 'trio-stem', 'look' => 'stem', 'title' => 'STEM & Innovation Kits', 'bullets' => ['Robotics Kits', 'Science Experiment Kits', 'Coding & DIY Kits'], 'cta' => $link('Explore Kits', '/category/stem-educational-kits')],
];

$tiles = array_map(static fn (array $t): array => ['id' => "tile-$t[0]", 'label' => $t[1], 'text' => $t[2], 'image' => "/images/strip/$t[0].webp", 'tint' => $t[3], 'url' => $t[4]], [
    ['school-books', 'School Books', '(Class 1–12)', '#eff2fc', '/category/books-textbooks/school-books'],
    ['college-books', 'College Books', 'UG & PG', '#eeeffb', '/category/books-textbooks/college-university-books'],
    ['competitive', 'Competitive', 'Exams', '#f6e8fb', '/category/books-textbooks/competitive-exam-books'],
    ['ebooks', 'E-books', 'Digital Reading', '#f7eefc', '/ebooks'],
    ['stationery', 'Stationery', 'Daily Essentials', '#fbf2ef', '/category/school-college-stationery'],
    ['art-craft', 'Art & Craft', 'Creative Supplies', '#e9f5fc', '/category/art-craft-supplies'],
    ['student-essentials', 'Student', 'Essentials', '#f1ecfc', '/category/student-essentials'],
    ['stem', 'STEM & Kits', 'Learn by Doing', '#fef4ec', '/category/stem-educational-kits'],
    ['electronics', 'Electronics', 'Learning Tools', '#e8f4fd', '/category/educational-electronics'],
    ['office', 'Office Supplies', 'Institutional', '#eef2f5', '/category/office-institutional-supplies'],
]);

$menu = array_map(
    static fn (array $m): array => ['id' => "menu-$m[0]", 'label' => $m[1], 'url' => "/category/$m[2]", 'kind' => 'category', 'slug' => $m[2]],
    [
        ['books', 'Books', 'books-textbooks'],
        ['ebooks', 'E-books', 'ebooks-digital-learning'],
        ['stationery', 'Stationery', 'school-college-stationery'],
        ['essentials', 'Student Essentials', 'student-essentials'],
        ['stem', 'STEM & Kits', 'stem-educational-kits'],
        ['electronics', 'Electronics', 'educational-electronics'],
        ['office', 'Office Supplies', 'office-institutional-supplies'],
    ],
);
array_splice($menu, 3, 0, [['id' => 'menu-exams', 'label' => 'Exam Prep', 'url' => '/exams', 'kind' => 'exams']]);
$menu[] = ['id' => 'menu-offers', 'label' => 'Offers', 'url' => '/offers', 'icon' => 'tag', 'highlight' => true];

$links = static fn (string $prefix, array $rows): array => $withIds($prefix, array_map(static fn (array $row): array => array_combine(['label', 'url', 'icon'], $row), $rows));
$promises = static fn (string $prefix, array $rows): array => $withIds($prefix, array_map(static fn (array $row): array => array_combine(['icon', 'title', 'text'], $row), $rows));

$rail = static fn (string $id, string $name, array $source, string $title, string $subtitle, string $icon, string $viewAll, array $base = []): array => $section($id, 'products', [
    'title' => $title, 'subtitle' => $subtitle, 'icon' => "/images/icons/$icon.webp", 'source' => $source, 'view_all' => $link('View All', $viewAll),
], ['name' => $name] + $base);

return [
    'schema' => 2,
    'theme' => [
        'colors' => ['brand' => '#6d28d9', 'accent' => '#ffda45', 'heading' => '#10112e', 'text' => '#4a4b68', 'sale' => '#e11d48', 'success' => '#0b8a4b', 'star' => '#f5a623', 'soft' => '#f7f4fe', 'line' => '#e9e7f3', 'page' => '#ffffff', 'surface' => '#ffffff'],
        'button' => ['style' => 'gradient', 'from' => '#4a10bf', 'to' => '#6a12e8', 'text' => '#ffffff', 'radius' => 10],
        'fonts' => ['heading' => 'noto-sans', 'body' => 'noto-sans', 'heading_weight' => 700, 'heading_scale' => 100, 'body_scale' => 100, 'heading_spacing' => 0],
        'card' => ['radius' => 12, 'shadow' => 'none', 'border' => true, 'show_author' => true, 'show_rating' => true, 'show_discount' => true, 'show_wishlist' => true, 'button' => 'icon'],
        'motion' => ['level' => 'subtle', 'entrance' => 'none', 'duration' => 500, 'card_hover' => 'lift', 'button_hover' => 'none'],
    ],
    'header' => [
        'logo' => '/images/brand/logo.svg',
        'logo_height' => 47,
        'topbar' => [
            'show' => true,
            'items' => [
                ['id' => 'top-shipping', 'icon' => 'truck', 'text' => 'Free Shipping on Orders Above {free_shipping_above}', 'url' => '/policies/shipping'],
                ['id' => 'top-app', 'icon' => 'smartphone', 'text' => 'Download GIMT.Store App', 'url' => '{app_url}'],
                ['id' => 'top-bulk', 'icon' => 'clipboard-list', 'text' => 'Bulk Order for Schools & Colleges', 'url' => '/bulk-order'],
                ['id' => 'top-support', 'icon' => 'phone', 'text' => 'Support: {support_phone}', 'url' => 'tel:{support_phone}'],
            ],
            'background' => ['type' => 'color', 'color' => null],
            'text' => '#ffffff',
            'show_language' => true,
            'show_currency' => true,
        ],
        'search' => ['placeholder' => 'Search for Books, E-books, Stationery, Exams, Courses...', 'popular' => []],
        'links' => ['track' => true, 'wishlist' => true, 'cart' => true, 'account' => true],
        'background' => '#ffffff',
        'text' => '#0b0b2b',
        'menu' => [
            'background' => ['type' => 'color', 'color' => '#ffffff'],
            'text' => '#0b0b2b',
            'show_all_categories' => true,
            'items' => $menu,
            'button' => ['label' => 'Schools & Bulk Order', 'url' => '/bulk-order', 'icon' => 'landmark'],
        ],
    ],
    'footer' => [
        'background' => ['type' => 'color', 'color' => null],
        'text' => '#ffffff',
        'accent' => null,
        'trust' => [
            'show' => true,
            'background' => ['type' => 'gradient', 'from' => null, 'to' => null, 'angle' => 90],
            'items' => $promises('promise', [
                ['truck', 'Free Shipping', 'On Orders Above {free_shipping_above}'],
                ['shield-check', '100% Genuine Products', 'Original & Trusted Titles'],
                ['refresh-cw', 'Easy Returns', 'Hassle-free Returns'],
                ['headphones', 'Dedicated Support', '{support_hours}'],
                ['landmark', 'Bulk Orders', 'For Schools & Colleges'],
                ['badge-percent', 'Exciting Offers', 'Deals & Discounts Daily'],
            ]),
        ],
        'columns' => [
            [
                'id' => 'footer-about', 'type' => 'about', 'title' => '', 'logo' => '/images/brand/logo-light.svg', 'image' => '/images/footer/books-cap.webp',
                'text' => 'A trusted online destination for Books, E-books, Stationery, Exam Preparation, STEM Kits and all learning essentials for Students, Teachers and Educational Institutions.',
                'points' => ['Wide Range of Educational Products', 'Best Prices & Exclusive Offers', 'Secure & Easy Shopping', 'PAN India Delivery'],
            ],
            ['id' => 'footer-categories', 'type' => 'categories', 'title' => 'Shop by Category'],
            ['id' => 'footer-exams', 'type' => 'exams', 'title' => 'Popular Exams'],
            ['id' => 'footer-links', 'type' => 'links', 'title' => 'Quick Links', 'links' => $links('quick', [
                ['About Us', '/about', 'user'],
                ['Blog & Study Tips', '/blog', 'newspaper'],
                ['Help Center / FAQs', '/help', 'headphones'],
                ['Track Your Order', '/track-order', 'truck'],
                ['Returns & Refunds', '/policies/returns', 'refresh-cw'],
                ['Terms & Conditions', '/policies/terms', 'shield-check'],
                ['Privacy Policy', '/policies/privacy', 'lock'],
                ['Shipping Policy', '/policies/shipping', 'scroll-text'],
            ])],
            ['id' => 'footer-institutions', 'type' => 'links', 'title' => 'For Institutions', 'links' => $links('institution', [
                ['Bulk Order / Institutional Buy', '/bulk-order?kind=bulk_order', 'landmark'],
                ['School & College Partnership', '/partnership', 'users'],
                ['Customized Book Sets', '/bulk-order?kind=custom_book_sets', 'book-copy'],
                ['Lab & STEM Kits for Schools', '/bulk-order?kind=lab_stem_kits', 'flask-conical'],
                ['Request a Quote', '/bulk-order', 'message-square-quote'],
                ['Become a Vendor / Supplier', '/become-a-vendor', 'handshake'],
            ])],
            ['id' => 'footer-newsletter', 'type' => 'newsletter', 'title' => 'Stay Updated', 'text' => 'Subscribe to get new arrivals, exam updates, exclusive offers and learning resources.', 'button' => 'Subscribe', 'show_social' => true],
        ],
        'contact' => ['show' => true],
        'apps' => ['show' => true, 'title' => 'Download GIMT.Store App'],
        'secure' => ['show' => true, 'items' => $promises('secure', [
            ['shield-check', 'PCI DSS', 'Compliant'],
            ['shield-check', 'SSL', 'Secured'],
            ['award', '100%', 'Secure Checkout'],
        ])],
        'payments' => ['show' => true, 'title' => 'Secure Payments', 'images' => array_map(
            static fn (string $file, string $label): array => ['id' => "pay-$file", 'image' => "/images/payments/$file.webp", 'label' => $label],
            ['upi', 'cashfree', 'visa', 'mastercard', 'rupay'],
            ['UPI', 'Cashfree Payments', 'Visa', 'Mastercard', 'RuPay'],
        )],
        'copyright' => '© {year} {store_name}',
        'legal' => '{legal_line}. All Rights Reserved.',
    ],
    'floating' => [
        'items' => [
            ['id' => 'back-to-top', 'name' => 'Back to top', 'active' => false, 'kind' => 'back_to_top', 'label' => 'Back to top', 'show_label' => 'never', 'size' => 'small'],
            ['id' => 'whatsapp', 'name' => 'WhatsApp chat', 'active' => false, 'kind' => 'whatsapp', 'label' => 'Chat with us', 'message' => 'Hello {store_name}, I need help with', 'shape' => 'pill'],
        ],
        'bars' => [
            ['id' => 'notice', 'name' => 'Sale bar', 'active' => false, 'texts' => [['id' => 'notice-text', 'text' => 'Exam season sale: extra savings on books and kits', 'url' => '/offers']], 'every_days' => 365],
        ],
    ],
    'home' => ['sections' => [
        $section('hero', 'hero', ['slides' => $slides, 'autoplay_seconds' => 6.5, 'transition' => 'slide', 'height' => 'designed', 'show_arrows' => true, 'show_dots' => true, 'float_chips' => false]),
        $section('category-strip', 'category_strip', ['tiles' => $tiles, 'shape' => 'card']),
        $section('promo-cards', 'promo_cards', ['banners' => $promos, 'columns' => 4]),
        $section('books-by-exam', 'books_by_exam', ['title' => 'Books by Exam', 'icon' => '/images/icons/target.webp', 'view_all' => $link('View All Exams', '/exams'), 'limit' => 10]),
        $section('bestsellers', 'bestsellers', [
            'title' => 'Bestselling Books', 'icon' => '/images/icons/fire.webp', 'view_all' => $link('View All', '/collection/best-sellers'), 'show_deal' => true,
            'tabs' => array_map(static fn (array $t): array => ['id' => "tab-$t[0]", 'label' => $t[1], 'source' => $source('category', $t[2])], [
                ['all', 'All', 'books-textbooks'],
                ['exams', 'Competitive Exams', 'competitive-exam-books'],
                ['school', 'School Books', 'school-books'],
                ['college', 'College Books', 'college-university-books'],
                ['reference', 'Reference', 'reference-subject-books'],
            ]),
        ]),
        $section('shop-by-category', 'shop_by_category', [
            'title' => 'Shop by Category', 'subtitle' => 'Explore a wide range of educational products for every learner', 'icon' => 'book-open', 'source' => 'catalog', 'tiles' => [],
        ], ['style' => ['background' => ['type' => 'gradient', 'from' => null, 'to' => '#ffffff', 'angle' => 180]]]),
        $section('shop-by-goal', 'shop_by_goal', ['title' => 'Shop by Class, Course or Exam', 'subtitle' => 'Go straight to the books and supplies you need', 'show_classes' => true, 'show_courses' => true, 'show_exams' => true]),
        $section('exam-banner', 'exam_banner', ['banner' => [
            'id' => 'exam-banner-1', 'look' => 'exam', 'title' => 'Prepare for Your Dream Exam', 'highlight' => 'Dream Exam', 'subtitle' => 'UPSC | SSC | Banking | Railway | Teaching | Defense & More',
            'bullets' => ['Best Exam Books', 'Expert Recommended', 'Practice Sets & Mock Tests', 'Updated Edition'], 'cta' => $link('Shop Exam Books', '/collection/exam-preparation'),
        ]]),
        $rail('exam-prep', 'Exam preparation', $source('collection', 'exam-preparation'), 'Competitive Exam Preparation', 'Guides, practice sets and e-books for your next exam', 'trophy', '/collection/exam-preparation', $band),
        $section('trio-banners', 'trio_banners', ['banners' => $trio, 'columns' => 3]),
        $rail('stationery', 'Stationery', $source('category', 'school-college-stationery'), 'Stationery Essentials', 'Notebooks, pens and everything for the desk', 'backpack', '/category/school-college-stationery'),
        $rail('ebooks', 'E-books', $source('category', 'ebooks-digital-learning'), 'Digital E-books Collection', 'Download after payment and start studying today', 'ebook', '/ebooks', $band),
        $rail('trending', 'Trending products', $source('collection', 'trending-products'), 'Trending Educational Products', 'What students are choosing right now', 'fire', '/collection/trending-products'),
        $rail('combos', 'Combo kits', $source('collection', 'combo-packs'), 'Student Combo Kits', 'Ready bundles that cost less than the parts', 'backpack', '/collection/combo-packs', $band),
        $section('brands', 'brands', ['title' => 'Top Brands & Publishers', 'limit' => 12, 'style' => 'card']),
        $section('offers', 'offers', ['title' => 'Special Offers', 'subtitle' => 'Copy a code and use it in the cart', 'icon' => '/images/icons/bolt.webp', 'limit' => 6, 'view_all' => $link('View All', '/offers')]),
        $section('recently-viewed', 'recently_viewed', ['title' => 'Recently Viewed Products']),
        $section('reviews', 'reviews', ['title' => 'What Our Customers Say', 'limit' => 6, 'layout' => 'rail']),
        $section('trust-bar', 'trust_bar', ['items' => $promises('trust', [
            ['truck', 'PAN India Delivery', 'To 29,000+ Pin Codes'],
            ['shield-check', '100% Genuine Products', 'Original & Latest Editions'],
            ['refresh-cw', 'Easy Returns', 'Hassle-free & Quick'],
            ['headset', 'Dedicated Support', 'Get Help When You Need It'],
        ])]),
    ]],
    'offers' => [
        'title' => 'Offers and deals',
        'subtitle' => 'Copy a coupon and use it in your cart, or catch a deal before its time runs out.',
        'banners' => [
            ['id' => 'offer-discount-store', 'look' => 'school', 'title' => 'Save 30% or More on Study Essentials', 'highlight' => '30% or More', 'subtitle' => 'Books, e-books, kits and student gear at their lowest prices', 'icon' => '/images/icons/backpack.webp', 'cta' => $link('Shop the Discount Store', '/collection/discount-store')],
            ['id' => 'offer-combo-packs', 'look' => 'exam', 'title' => 'Buy the Set, Pay Less than the Parts', 'highlight' => 'Pay Less', 'subtitle' => 'Exam combos, stationery kits, art bundles and hostel packs', 'icon' => '/images/icons/trophy.webp', 'cta' => $link('See All Combos', '/collection/combo-packs')],
        ],
    ],
    'pages' => [],
    'popups' => [],
    'hi' => [
        // Header and menu
        'Free Shipping on Orders Above {free_shipping_above}' => '{free_shipping_above} से ऊपर के ऑर्डर पर मुफ़्त डिलीवरी',
        'Download GIMT.Store App' => 'GIMT.Store ऐप डाउनलोड करें',
        'Bulk Order for Schools & Colleges' => 'स्कूल और कॉलेज के लिए थोक ऑर्डर',
        'Support: {support_phone}' => 'सहायता: {support_phone}',
        'Search for Books, E-books, Stationery, Exams, Courses...' => 'किताबें, ई-बुक, स्टेशनरी, परीक्षा, कोर्स खोजें...',
        'Books' => 'किताबें',
        'E-books' => 'ई-बुक',
        'Stationery' => 'स्टेशनरी',
        'Exam Prep' => 'परीक्षा तैयारी',
        'Student Essentials' => 'छात्र सामग्री',
        'STEM & Kits' => 'STEM किट',
        'Electronics' => 'इलेक्ट्रॉनिक्स',
        'Office Supplies' => 'ऑफ़िस सामग्री',
        'Offers' => 'ऑफ़र',
        'Schools & Bulk Order' => 'स्कूल और थोक ऑर्डर',
        // Home page
        'School Books' => 'स्कूल की किताबें',
        'College Books' => 'कॉलेज की किताबें',
        'Competitive' => 'प्रतियोगी परीक्षा',
        'Art & Craft' => 'कला और क्राफ़्ट',
        'Student' => 'छात्र',
        'Books by Exam' => 'परीक्षा के अनुसार किताबें',
        'Bestselling Books' => 'सबसे ज़्यादा बिकने वाली किताबें',
        'Shop by Category' => 'श्रेणी के अनुसार खरीदें',
        'Shop by Class, Course or Exam' => 'कक्षा, कोर्स या परीक्षा के अनुसार खरीदें',
        'Competitive Exam Preparation' => 'प्रतियोगी परीक्षा की तैयारी',
        'Stationery Essentials' => 'ज़रूरी स्टेशनरी',
        'Digital E-books Collection' => 'डिजिटल ई-बुक कलेक्शन',
        'Trending Educational Products' => 'ट्रेंडिंग शैक्षणिक उत्पाद',
        'Student Combo Kits' => 'स्टूडेंट कॉम्बो किट',
        'Top Brands & Publishers' => 'प्रमुख ब्रांड और प्रकाशक',
        'Special Offers' => 'विशेष ऑफ़र',
        'Recently Viewed Products' => 'हाल में देखे गए उत्पाद',
        'What Our Customers Say' => 'ग्राहकों की राय',
        'View All' => 'सभी देखें',
        // Promises
        'Free Shipping' => 'मुफ़्त डिलीवरी',
        'On Orders Above {free_shipping_above}' => '{free_shipping_above} से ऊपर के ऑर्डर पर',
        '100% Genuine Products' => '100% असली उत्पाद',
        'Original & Trusted Titles' => 'मूल और भरोसेमंद किताबें',
        'Easy Returns' => 'आसान वापसी',
        'Hassle-free Returns' => 'बिना झंझट वापसी',
        'Dedicated Support' => 'समर्पित सहायता',
        'Bulk Orders' => 'थोक ऑर्डर',
        'For Schools & Colleges' => 'स्कूल और कॉलेज के लिए',
        'Exciting Offers' => 'शानदार ऑफ़र',
        'Deals & Discounts Daily' => 'हर दिन डील और छूट',
        // Footer
        'A trusted online destination for Books, E-books, Stationery, Exam Preparation, STEM Kits and all learning essentials for Students, Teachers and Educational Institutions.' => 'किताबें, ई-बुक, स्टेशनरी, परीक्षा तैयारी, STEM किट और पढ़ाई का हर ज़रूरी सामान: छात्रों, शिक्षकों और शैक्षणिक संस्थानों के लिए एक भरोसेमंद ऑनलाइन स्टोर।',
        'Wide Range of Educational Products' => 'शैक्षणिक उत्पादों की बड़ी रेंज',
        'Best Prices & Exclusive Offers' => 'अच्छी कीमतें और ख़ास ऑफ़र',
        'Secure & Easy Shopping' => 'सुरक्षित और आसान खरीदारी',
        'PAN India Delivery' => 'पूरे भारत में डिलीवरी',
        'Popular Exams' => 'लोकप्रिय परीक्षाएँ',
        'Quick Links' => 'ज़रूरी लिंक',
        'For Institutions' => 'संस्थानों के लिए',
        'Stay Updated' => 'अपडेट पाएँ',
        'Subscribe to get new arrivals, exam updates, exclusive offers and learning resources.' => 'नए उत्पाद, परीक्षा अपडेट, ख़ास ऑफ़र और पढ़ाई की सामग्री की जानकारी पाने के लिए सब्सक्राइब करें।',
        'Subscribe' => 'सब्सक्राइब',
        'About Us' => 'हमारे बारे में',
        'Blog & Study Tips' => 'ब्लॉग और पढ़ाई के टिप्स',
        'Help Center / FAQs' => 'सहायता केंद्र / सवाल-जवाब',
        'Track Your Order' => 'अपना ऑर्डर ट्रैक करें',
        'Returns & Refunds' => 'वापसी और रिफ़ंड',
        'Terms & Conditions' => 'नियम और शर्तें',
        'Privacy Policy' => 'गोपनीयता नीति',
        'Shipping Policy' => 'डिलीवरी नीति',
        'Bulk Order / Institutional Buy' => 'थोक / संस्थागत खरीद',
        'School & College Partnership' => 'स्कूल और कॉलेज साझेदारी',
        'Customized Book Sets' => 'अपनी पसंद के बुक सेट',
        'Lab & STEM Kits for Schools' => 'स्कूलों के लिए लैब और STEM किट',
        'Request a Quote' => 'कोटेशन माँगें',
        'Become a Vendor / Supplier' => 'विक्रेता / सप्लायर बनें',
        'Secure Payments' => 'सुरक्षित भुगतान',
        '{legal_line}. All Rights Reserved.' => '{legal_line}. सर्वाधिकार सुरक्षित।',
    ],
];
