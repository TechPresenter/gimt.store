<?php

declare(strict_types=1);

return [
    'coupons' => [
        ['code' => 'WELCOME10', 'title' => '10% off your first order', 'description' => 'New to GIMT.Store? Take 10% off, up to ₹100, on a first order of ₹299 or more.', 'type' => 'percent', 'value' => '10', 'max_discount' => '100', 'min_subtotal' => '299', 'first_order_only' => true, 'per_user_limit' => 1],
        ['code' => 'STUDENT50', 'title' => '₹50 off for students', 'description' => 'Flat ₹50 off on orders of ₹599 or more. Can be used three times per account.', 'type' => 'fixed', 'value' => '50', 'max_discount' => null, 'min_subtotal' => '599', 'per_user_limit' => 3],
        ['code' => 'FREESHIP', 'title' => 'Free standard delivery', 'description' => 'Free standard delivery on orders of ₹299 or more.', 'type' => 'free_shipping', 'value' => '0', 'max_discount' => null, 'min_subtotal' => '299', 'per_user_limit' => 5],
        ['code' => 'EXAM15', 'title' => '15% off competitive exam books', 'description' => '15% off, up to ₹150, on competitive exam books worth ₹499 or more.', 'type' => 'percent', 'value' => '15', 'max_discount' => '150', 'min_subtotal' => '499', 'category' => 'competitive-exam-books', 'per_user_limit' => 2, 'usage_limit' => 1000],
        ['code' => 'BULK5', 'title' => '5% off large orders', 'description' => '5% off, up to ₹500, on orders of ₹4,999 or more. For larger requirements, ask for a bulk quotation.', 'type' => 'percent', 'value' => '5', 'max_discount' => '500', 'min_subtotal' => '4999', 'per_user_limit' => 10],
    ],

    // [sku, title, deal_price, started days ago, ends in days]; the Deal of the Day renews every midnight
    'deal_of_day' => ['GS-BK-0007', 'Deal of the Day', '999.00', 20, 90],
    'deals' => [
        ['GS-EL-0006', 'Writing pad deal', '199.00', 6, 9],
        ['GS-SE-0001', 'Campus backpack offer', '999.00', 9, 21],
        ['GS-SK-0005', 'Science at home', '849.00', 4, 12],
        ['GS-EB-0004', 'Learn Python offer', '149.00', 12, 18],
        ['GS-EB-0045', 'Prelims kit offer', '999.00', 5, 25],
        ['GS-ST-0019', 'Class 9-10 kit offer', '599.00', 8, 30],
        ['GS-SE-0015', 'Study lamp deal', '699.00', 3, 14],
        ['GS-AR-0023', 'Art combo offer', '899.00', 7, 16],
    ],

    'shipping_methods' => [
        ['code' => 'standard', 'name' => 'Standard Delivery', 'description' => 'Delivered in 3 to 7 days. Free on orders above ₹499.', 'base_charge' => '49', 'base_weight_grams' => 1000, 'per_500g_charge' => '15', 'free_above' => '499', 'eta_min_days' => 3, 'eta_max_days' => 7, 'sort_order' => 1],
        ['code' => 'express', 'name' => 'Express Delivery', 'description' => 'Priority dispatch, delivered in 1 to 3 days.', 'base_charge' => '99', 'base_weight_grams' => 1000, 'per_500g_charge' => '30', 'free_above' => null, 'eta_min_days' => 1, 'eta_max_days' => 3, 'sort_order' => 2],
    ],

    // [prefix, label, serviceable, cod, extra charge, extra days]
    'pincode_rules' => [
        ['744', 'Andaman and Nicobar Islands', true, false, '80', 6],
        ['194', 'Ladakh', true, false, '80', 6],
        ['682555', 'Lakshadweep (Kavaratti)', true, false, '80', 8],
        ['737', 'Sikkim', true, false, '40', 3],
        ['79', 'North-East states', true, false, '40', 3],
        ['19', 'Kashmir Valley', true, true, '40', 3],
        ['9', 'Army and field post offices', false, false, '0', 0],
    ],
];
