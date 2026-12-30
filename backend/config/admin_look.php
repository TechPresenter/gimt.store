<?php
declare(strict_types=1);

/**
 * The look of the admin panel (AdminLook in frontend/src/types/appearance.ts). The defaults are the original design; the same
 * values stand in frontend/src/lib/admin/look/standard.json for the first paint without an answer, and a test compares them.
 */

use Gimt\Support\Design\Field as F;

$color = static fn (string $key, string $label, string $default): array => F::color($key, $label, default: $default, pattern: ['/^#[0-9a-f]{6}$/', 'Choose a colour without transparency.']);

return [
    'fields' => [
        $color('brand', 'Main colour', '#6d28d9'),
        $color('accent', 'Second colour', '#9021f7'),
        $color('page', 'Background', '#f6f4fe'),
        F::group('sidebar', 'Menu', [
            F::select('style', 'Style', ['gradient' => 'Two colours', 'solid' => 'One colour', 'light' => 'Light', 'image' => 'Picture']),
            $color('from', 'Colour', '#24074c'),
            $color('to', 'Second colour', '#1e0d5b'),
            $color('text', 'Words', '#ffffff'),
            F::image('image', 'Picture', nullable: true, required: true, when: ['key' => 'style', 'in' => ['image']]),
            F::select('width', 'Width', ['narrow' => 'Narrow', 'designed' => 'As designed', 'wide' => 'Wide'], default: 'designed'),
            F::toggle('show_card', 'Session and log out at the bottom', default: true),
        ]),
        F::select('topbar', 'Bar at the top', ['white' => 'White', 'brand' => 'In the main colour', 'glass' => 'Glass']),
        F::group('card', 'Cards', [
            F::range('radius', 'Corners', 0, 28, default: 16),
            F::select('shadow', 'Shadow', ['none' => 'None', 'soft' => 'Soft', 'strong' => 'Strong'], default: 'soft'),
            F::toggle('border', 'Border', default: true),
        ]),
        F::group('button', 'Buttons', [
            F::select('style', 'Style', ['gradient' => 'Two colours', 'solid' => 'One colour']),
            F::range('radius', 'Corners', 0, 28, default: 10),
        ]),
        F::group('fonts', 'Fonts', [
            F::font('heading', 'Headings', default: 'noto-sans'),
            F::font('body', 'Text', default: 'noto-sans'),
            F::range('scale', 'Size of letters', 90, 115, default: 100),
        ]),
        F::select('density', 'Space', ['compact' => 'Compact', 'designed' => 'As designed', 'roomy' => 'Roomy'], default: 'designed'),
        F::strings('charts', 'Colours of charts', 8, pattern: ['/^#[0-9a-f]{6}$/i', 'Choose a colour.'], default: ['#8b1df0', '#1b86f8', '#14b84e', '#ffa412', '#d45cf6', '#14c5d6', '#f2596f', '#c9cee3']),
        F::toggle('motion', 'Movement', default: true),
        F::image('logo', 'Logo', nullable: true),
        F::group('login', 'Sign-in page', [
            F::text('title', 'Heading', max: 60, required: true, default: 'GIMT.Store'),
            F::text('text', 'Text', max: 200, default: 'Orders, stock, books, offers and reports of the store in one place.'),
            F::image('image', 'Picture', nullable: true),
            F::background('background', 'Background', ['type' => 'gradient', 'angle' => 160]),
        ]),
    ],

    /** Cards of the dashboard in the order of the design => width. */
    'dashboard' => ['todo' => 'full', 'numbers' => 'full', 'sales' => 'third', 'categories' => 'third', 'actions' => 'third', 'orders' => 'two_thirds', 'best_sellers' => 'third', 'traffic' => 'two_thirds', 'seo' => 'third', 'inventory' => 'third'],
    /** Cards that somebody has to switch on first. */
    'dashboard_hidden' => ['traffic', 'seo', 'inventory'],

    /** key => [label, what differs from the original] */
    'presets' => [
        'navy' => ['Navy and blue', ['brand' => '#0b5cc4', 'accent' => '#1a8cf0', 'page' => '#f6f7fc', 'sidebar' => ['from' => '#0a1838', 'to' => '#123b86'], 'fonts' => ['heading' => 'inter', 'body' => 'inter'], 'charts' => ['#1a8cf0', '#6d28c9', '#12935a', '#d97706', '#d6337f', '#0ea5b7', '#ef5b5b', '#c6cfe0'], 'login' => ['text' => '']]],
        'clean' => ['Simple and clean', ['brand' => '#5b45e0', 'accent' => '#5b45e0', 'page' => '#ffffff', 'sidebar' => ['style' => 'light'], 'card' => ['radius' => 12, 'shadow' => 'none'], 'button' => ['style' => 'solid', 'radius' => 8], 'fonts' => ['heading' => 'inter', 'body' => 'inter'], 'charts' => ['#5b45e0', '#0ea5b7', '#e8770c', '#1b86f8', '#16a34a', '#d6337f', '#7c5cff', '#cbd2e1']]],
        'original' => ['GIMT original', []],
        'premium' => ['Premium', ['brand' => '#6527d9', 'accent' => '#7a35e6', 'page' => '#f6f7fc', 'sidebar' => ['from' => '#16143b', 'to' => '#2f1f7c'], 'card' => ['radius' => 14], 'fonts' => ['heading' => 'inter', 'body' => 'inter'], 'charts' => ['#6d28d9', '#0ea5b7', '#e8770c', '#1b86f8', '#16a34a', '#d6337f', '#4f46e5', '#cbd2e1']]],
        'gimt-jobs' => ['GIMT Jobs', ['brand' => '#006282', 'accent' => '#209db7', 'page' => '#f1f8fa', 'sidebar' => ['from' => '#00384d', 'to' => '#0a566d'], 'charts' => ['#209db7', '#f58200', '#0b7d47', '#ffb900', '#006282', '#8bcbe3', '#d9482b', '#c4d3da']]],
        'ocean' => ['Ocean blue', ['brand' => '#1d4ed8', 'accent' => '#2563eb', 'page' => '#f2f6fd', 'sidebar' => ['from' => '#0b1f4d', 'to' => '#12357f'], 'charts' => ['#2563eb', '#06b6d4', '#16a34a', '#f59e0b', '#8b5cf6', '#0ea5e9', '#ef4444', '#c6cfdf']]],
        'forest' => ['Fresh green', ['brand' => '#047857', 'accent' => '#059669', 'page' => '#f1f8f4', 'sidebar' => ['from' => '#04372a', 'to' => '#0a5b45'], 'charts' => ['#059669', '#2563eb', '#84cc16', '#f59e0b', '#a855f7', '#14b8a6', '#ef4444', '#c7d3cc']]],
        'sunset' => ['Warm sunset', ['brand' => '#c2410c', 'accent' => '#ea580c', 'page' => '#fdf6f0', 'sidebar' => ['from' => '#431407', 'to' => '#7c2d12'], 'topbar' => 'brand', 'card' => ['radius' => 18], 'button' => ['radius' => 14], 'charts' => ['#ea580c', '#e11d48', '#16a34a', '#eab308', '#a855f7', '#0891b2', '#be123c', '#dccfc6']]],
        'rose' => ['Rose garden', ['brand' => '#be185d', 'accent' => '#db2777', 'page' => '#fdf3f8', 'sidebar' => ['from' => '#4a0626', 'to' => '#831843'], 'topbar' => 'glass', 'card' => ['radius' => 22, 'shadow' => 'strong'], 'button' => ['radius' => 20], 'fonts' => ['heading' => 'poppins'], 'charts' => ['#db2777', '#7c3aed', '#0d9488', '#f59e0b', '#f472b6', '#0ea5e9', '#ef4444', '#dccbd4']]],
        'paper' => ['Light and airy', ['brand' => '#4338ca', 'accent' => '#4f46e5', 'page' => '#f7f7fb', 'sidebar' => ['style' => 'light'], 'card' => ['radius' => 14, 'shadow' => 'none'], 'button' => ['style' => 'solid'], 'charts' => ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#a78bfa', '#22d3ee', '#f43f5e', '#ccd0dd']]],
        'graphite' => ['Graphite', ['brand' => '#0369a1', 'accent' => '#0284c7', 'page' => '#f4f5f7', 'sidebar' => ['style' => 'solid', 'from' => '#18181b', 'to' => '#27272a'], 'card' => ['radius' => 8], 'button' => ['style' => 'solid', 'radius' => 6], 'fonts' => ['heading' => 'inter', 'body' => 'inter'], 'charts' => ['#0284c7', '#64748b', '#16a34a', '#f59e0b', '#7c3aed', '#14b8a6', '#dc2626', '#cbd0d8']]],
        'busy' => ['Busy counter', ['sidebar' => ['width' => 'narrow'], 'card' => ['radius' => 10, 'shadow' => 'none'], 'button' => ['style' => 'solid', 'radius' => 8], 'density' => 'compact', 'motion' => false]],
    ],
];
