<?php
declare(strict_types=1);

/**
 * Everything that can be switched on and off under Appearance → Website features. "On" always means that visitors can use it.
 * Support\Features enforces the switches in the API; the storefront reads them from SiteBootstrap.features.
 *
 * when_off   what visitors no longer see or can do, in the words of the shop owner
 * devices    true: the switch can also be limited to computers, tablets or phones
 * critical   asks before it is switched off
 * requires   works only while these are on, too
 * affects    [SQL that counts, words for one, words for several]: what is at stake right now
 * managed    the value is kept elsewhere: [label, address of that page]; see Features::managed()
 * super      only a Super Admin may switch it
 */

$orders = static fn (string $where): string => "SELECT COUNT(*) FROM orders WHERE $where";
$open = "status IN ('pending_payment', 'placed', 'processing', 'packed', 'shipped', 'out_for_delivery')";
$recent = 'created_at > NOW() - INTERVAL 30 DAY';
$visible = static fn (string $table): string => "SELECT COUNT(*) FROM $table WHERE is_active = 1";

return [
    'groups' => [
        'shop' => ['Whole shop', 'store', [
            'shop_open' => ['Shop is open', 'store', 'Visitors only see a notice that the shop will be back soon. You and your team can still look at it.', 'critical' => true, 'super' => true, 'affects' => [$orders($open), 'open order', 'open orders']],
            'buying' => ['Buying in the shop', 'shopping-cart', 'The shop becomes a catalogue: no cart and no checkout, products show “Enquire now”. Orders already placed go on as usual.', 'critical' => true, 'affects' => ['SELECT COUNT(DISTINCT cart_id) FROM cart_items', 'cart with products in it', 'carts with products in them']],
        ]],
        'checkout' => ['Cart, checkout and orders', 'credit-card', [
            'mini_cart' => ['Cart that slides in', 'panel-left', 'The cart button opens the cart page at once.', 'devices' => true, 'requires' => ['buying']],
            'buy_now' => ['“Buy now” button', 'zap', 'Products only have “Add to cart”.', 'devices' => true, 'requires' => ['buying']],
            'free_delivery_bar' => ['“Only ₹… to free delivery”', 'truck', 'The cart no longer says how much is missing for free delivery. Free delivery itself stays.', 'devices' => true, 'requires' => ['buying']],
            'cart_suggestions' => ['Suggestions in the cart', 'sparkles', 'The cart no longer suggests more products.', 'devices' => true, 'requires' => ['buying']],
            'coupons' => ['Coupon codes', 'ticket-percent', 'Nobody can use a coupon, and coupons disappear from the whole shop. Orders already placed keep their discount.', 'critical' => true, 'requires' => ['buying'], 'affects' => [
                'SELECT COUNT(*) FROM coupons WHERE is_active = 1 AND (starts_at IS NULL OR starts_at <= NOW()) AND (ends_at IS NULL OR ends_at > NOW())', 'coupon is running', 'coupons are running',
            ]],
            'online_payment' => ['Online payment', 'wallet-cards', 'Customers cannot pay by UPI, card or net banking, also not for orders that still wait for their payment. Refunds for earlier payments still work.', 'critical' => true, 'managed' => ['Online payment', '/admin/settings/payments'], 'affects' => [
                $orders("payment_method = 'cashfree' AND $recent"), 'order was paid online in the last 30 days', 'orders were paid online in the last 30 days',
            ]],
            'cod' => ['Cash on delivery', 'banknote', 'Customers have to pay online. Orders on their way are still collected in cash.', 'critical' => true, 'managed' => ['Online payment', '/admin/settings/payments'], 'affects' => [
                $orders("payment_method = 'cod' AND $recent"), 'order used it in the last 30 days', 'orders used it in the last 30 days',
            ]],
            'order_tracking' => ['Track an order without signing in', 'map-pinned', 'The page “Track order” is gone. Customers still follow their orders in their account.'],
            'order_cancel' => ['Customers cancel orders themselves', 'undo-2', 'Customers have to ask you to cancel an order.', 'critical' => true, 'affects' => [$orders("status IN ('pending_payment', 'placed', 'processing')"), 'order could still be cancelled', 'orders could still be cancelled']],
            'returns' => ['Return requests', 'package-open', 'Customers cannot start a return in their account. Returns already asked for go on.', 'critical' => true, 'affects' => ["SELECT COUNT(*) FROM return_requests WHERE status IN ('requested', 'approved', 'received')", 'return is in progress', 'returns are in progress']],
            'reorder' => ['“Order again” button', 'repeat', 'Customers cannot put an earlier order into the cart with one click.', 'requires' => ['buying']],
        ]],
        'product' => ['Product page', 'package', [
            'reviews' => ['Reviews and stars', 'star', 'Stars and reviews disappear from products, lists and the homepage. Nothing is deleted.', 'critical' => true, 'affects' => ["SELECT COUNT(*) FROM reviews WHERE status = 'approved'", 'published review', 'published reviews']],
            'review_writing' => ['Customers write reviews', 'message-square-quote', 'The present reviews stay, new ones cannot be written.', 'requires' => ['reviews'], 'affects' => ["SELECT COUNT(*) FROM reviews WHERE status = 'pending'", 'review waits for your approval', 'reviews wait for your approval']],
            'product_coupons' => ['Coupons on the product page', 'ticket', 'Product pages no longer show coupon codes.', 'devices' => true, 'requires' => ['coupons']],
            'deal_timer' => ['Countdown of deals', 'timer', 'The deal price stays, the clock below it disappears.', 'devices' => true, 'affects' => ['SELECT COUNT(*) FROM deals WHERE is_active = 1 AND ends_at > NOW()', 'deal is running or planned', 'deals are running or planned']],
            'pincode_check' => ['Delivery check by PIN code', 'map-pin', 'Visitors see delivery days and charges only at the checkout.', 'devices' => true],
            'stock_notice' => ['“Only 3 left”', 'hourglass', 'Products no longer say that few pieces are left. “Out of stock” stays.', 'affects' => [
                "SELECT COUNT(*) FROM products WHERE status = 'active' AND type = 'physical' AND stock_qty BETWEEN 1 AND low_stock_threshold", 'product is running low', 'products are running low',
            ]],
            'samples' => ['Free previews of e-books', 'book-open-check', 'The button “Read a sample” disappears.', 'requires' => ['ebooks'], 'affects' => ['SELECT COUNT(DISTINCT product_id) FROM digital_files WHERE is_sample = 1 AND is_active = 1', 'e-book has a preview', 'e-books have a preview']],
            'image_zoom' => ['Zoom of product pictures', 'search', 'Pictures no longer grow when they are clicked or pointed at.', 'devices' => true],
            'share_button' => ['Share button', 'share-2', 'Visitors cannot share a product with one click.', 'devices' => true],
            'bought_together' => ['Often bought together', 'puzzle', 'Product pages no longer suggest a set of products.', 'devices' => true, 'requires' => ['buying']],
            'related_products' => ['Similar products', 'layers', 'The row with similar products disappears.', 'devices' => true],
            'recently_viewed' => ['Recently viewed products', 'history', 'Visitors no longer see what they looked at before.', 'devices' => true],
        ]],
        'finding' => ['Finding products', 'search', [
            'search' => ['Search', 'search', 'The search box and the page of results disappear.', 'critical' => true, 'affects' => ['SELECT COUNT(*) FROM search_queries WHERE last_searched_at > NOW() - INTERVAL 30 DAY', 'different search in the last 30 days', 'different searches in the last 30 days']],
            'search_suggestions' => ['Suggestions while typing', 'wand-sparkles', 'The search box shows results only after Enter.', 'devices' => true, 'requires' => ['search']],
            'filters' => ['Filters in lists', 'list-checks', 'Visitors cannot narrow a list by price, class, author and so on.', 'devices' => true],
            'quick_filters' => ['Quick filters above lists', 'tags', 'The row of buttons above the products disappears.', 'devices' => true],
            'sorting' => ['Sorting of lists', 'trending-up', 'Lists keep the order “Popular first”.', 'devices' => true],
            'list_view' => ['Choice of grid or list', 'layout-grid', 'Products always stand in a grid.', 'devices' => true],
            'offers' => ['Offers page', 'badge-percent', 'The page “Offers” is gone. Deal prices and coupons keep working.'],
            'ebooks' => ['E-books and courses to download', 'monitor-play', 'Digital products disappear from the shop. Customers keep everything they have bought.', 'critical' => true, 'affects' => ["SELECT COUNT(*) FROM products WHERE type = 'digital' AND status = 'active'", 'digital product', 'digital products']],
            'exams' => ['Shopping by exam', 'trophy', 'The pages and filters for exams disappear. The books stay in their categories.', 'affects' => [$visible('terms') . " AND type = 'exam'", 'exam page', 'exam pages']],
            'classes' => ['Shopping by class', 'school', 'The pages and filters for classes disappear.', 'affects' => [$visible('terms') . " AND type = 'class'", 'class page', 'class pages']],
            'courses' => ['Shopping by course', 'graduation-cap', 'The pages and filters for college courses disappear.', 'affects' => [$visible('terms') . " AND type = 'course'", 'course page', 'course pages']],
            'brands' => ['Brand and publisher pages', 'award', 'The pages of brands disappear. Products still name their brand.', 'affects' => [$visible('brands'), 'brand page', 'brand pages']],
            'authors' => ['Author pages', 'pen-tool', 'The pages of authors disappear. Books still name their author.', 'affects' => [$visible('authors'), 'author page', 'author pages']],
            'collections' => ['Collections', 'boxes', 'Pages such as “Best sellers” and “Under ₹99” disappear.', 'affects' => [$visible('collections'), 'collection', 'collections']],
        ]],
        'account' => ['Customer accounts', 'user-round', [
            'sign_in' => ['Customer sign-in', 'key-round', 'Nobody can sign in to the shop or open an account, so new visitors cannot order. Whoever is signed in stays signed in.', 'critical' => true, 'super' => true, 'affects' => [
                "SELECT COUNT(DISTINCT s.user_id) FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.scope = 'store' AND s.expires_at > NOW() AND u.status = 'active'", 'customer is signed in now', 'customers are signed in now',
            ]],
            'registration' => ['New accounts', 'user-check', 'Nobody can open a new account, so only customers you already have can order.', 'critical' => true, 'requires' => ['sign_in'], 'affects' => ["SELECT COUNT(*) FROM users WHERE role = 'customer' AND $recent", 'new customer in the last 30 days', 'new customers in the last 30 days']],
            'wishlist' => ['Wishlist', 'heart', 'The hearts and the page “Wishlist” disappear. Saved products are kept.', 'critical' => true, 'affects' => ['SELECT COUNT(DISTINCT user_id) FROM wishlists', 'customer uses it', 'customers use it']],
            'whatsapp_updates' => ['Order updates on WhatsApp', 'message-circle', 'Customers get their order updates by e-mail only.', 'managed' => ['WhatsApp', '/admin/whatsapp']],
        ]],
        'content' => ['Content and forms', 'file-text', [
            'blog' => ['Blog', 'newspaper', 'The blog and all its articles are gone, also on the homepage.', 'critical' => true, 'affects' => ["SELECT COUNT(*) FROM blog_posts WHERE status = 'published' AND published_at <= NOW()", 'published article', 'published articles']],
            'help' => ['Help center', 'life-buoy', 'The page with questions and answers disappears.', 'affects' => [$visible('faqs'), 'answer', 'answers']],
            'contact_form' => ['Contact form', 'mail', 'The contact page shows your phone number and address, but no form.'],
            'newsletter' => ['Newsletter sign-up', 'mail-open', 'Nobody can subscribe. Those who already did still get your e-mails and can still leave.', 'affects' => ["SELECT COUNT(*) FROM newsletter_subscribers WHERE status = 'subscribed'", 'subscriber', 'subscribers']],
            'bulk_orders' => ['Bulk orders and quotes', 'building-2', 'Schools and offices cannot ask for a quote. Quotes already sent can still be accepted.', 'critical' => true, 'affects' => ["SELECT COUNT(*) FROM bulk_quotes WHERE status IN ('new', 'reviewing', 'quoted')", 'open quote', 'open quotes']],
            'vendor_applications' => ['Become a vendor', 'handshake', 'Suppliers cannot apply on the website.'],
        ]],
        'marketing' => ['Marketing', 'megaphone', [
            'announcement_bars' => ['Announcement bars', 'megaphone', 'All bars with news are hidden. They stay saved under Floating settings.'],
            'popups' => ['Pop-ups', 'message-square', 'No pop-up opens anywhere. They stay saved under Floating settings.'],
            'floating_buttons' => ['Floating buttons', 'message-circle', 'WhatsApp, call, back to top and all other floating buttons are hidden.', 'devices' => true],
            'analytics' => ['Google, Meta and Clarity statistics', 'chart-line', 'Google Analytics, Tag Manager, Meta Pixel and Clarity stop counting. The own count under Analytics and your order reports are not affected.'],
            'google_feed' => ['Product list for Google', 'shopping-bag', 'Google Shopping can no longer read your products and stops showing them after a few days.', 'critical' => true, 'requires' => ['buying']],
        ]],
        'navigation' => ['Menus and small helpers', 'menu', [
            'mega_menu' => ['Large category menu', 'panels-top-left', 'The button “Shop by category” leads to the page with all categories.'],
            'breadcrumbs' => ['Path above the page title', 'chevron-right', 'Pages no longer show “Home › Books › …”.', 'devices' => true],
            'language_menu' => ['Choice of language', 'languages', 'The shop is always in English.', 'devices' => true],
            'social_links' => ['Social media icons', 'share-2', 'The links to your social media pages disappear.', 'devices' => true],
            'app_links' => ['App download buttons', 'smartphone', 'The buttons of Google Play and the App Store disappear.', 'devices' => true],
        ]],
    ],

    /** Address of the shop (and everything below it) => its switch. Mirrored by frontend/src/lib/design/features.ts. */
    'paths' => [
        '/cart' => 'buying', '/checkout' => 'buying', '/search' => 'search', '/offers' => 'offers', '/ebooks' => 'ebooks', '/exams' => 'exams', '/exam' => 'exams', '/class' => 'classes',
        '/course' => 'courses', '/brands' => 'brands', '/brand' => 'brands', '/author' => 'authors', '/collections' => 'collections', '/collection' => 'collections', '/blog' => 'blog', '/help' => 'help',
        '/bulk-order' => 'bulk_orders', '/become-a-vendor' => 'vendor_applications', '/track-order' => 'order_tracking', '/register' => 'registration', '/wishlist' => 'wishlist',
        '/account/reviews' => 'reviews',
    ],

    /** Ready-made sets. Switches that a set does not name stay as they are; "*" stands for all but those that only a Super Admin may switch. */
    'presets' => [
        'all' => ['Everything on', 'Every function of the shop works. This is how the shop was built.', ['*' => true]],
        'catalogue' => ['Catalogue only', 'Show your products without selling online: visitors ask for a price instead of paying.', [
            '*' => true, 'buying' => false, 'coupons' => false, 'offers' => false,
        ]],
        'simple' => ['Simple shop', 'The essentials only: fewer things to look at, faster on slow phones.', [
            '*' => true, 'mini_cart' => false, 'cart_suggestions' => false, 'deal_timer' => false, 'bought_together' => false, 'recently_viewed' => false, 'quick_filters' => false, 'list_view' => false,
            'popups' => false, 'floating_buttons' => false, 'vendor_applications' => false, 'app_links' => false,
        ]],
        'sale' => ['Sale days', 'Everything that helps a sale is on, everything that leads away from the products is off.', [
            '*' => true, 'share_button' => false, 'vendor_applications' => false, 'app_links' => false, 'social_links' => false,
        ]],
    ],
];
