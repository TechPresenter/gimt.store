<?php
declare(strict_types=1);

/** Role => label and resource => 'view' | 'edit'. Mirrors "Role permissions" in docs/API.md. */
$resources = [
    'dashboard', 'orders', 'products', 'categories', 'books', 'inventory', 'customers', 'marketing', 'offers', 'bulk_orders',
    'reports', 'analytics', 'payments', 'shipping', 'cms', 'appearance', 'features', 'vendors', 'reviews', 'seo', 'settings', 'staff',
];
$grant = static fn (array $edit, array $view = []): array => array_fill_keys($view, 'view') + array_fill_keys($edit, 'edit');

return [
    'super_admin' => ['label' => 'Super Admin', 'permissions' => $grant($resources)],
    'manager' => ['label' => 'Manager', 'permissions' => $grant(array_values(array_diff($resources, ['settings', 'staff'])), ['settings'])],
    'catalog' => ['label' => 'Catalogue', 'permissions' => $grant(
        ['products', 'categories', 'books', 'inventory', 'reviews', 'seo'],
        ['dashboard', 'offers', 'cms', 'appearance', 'vendors', 'analytics'],
    )],
    'orders' => ['label' => 'Orders', 'permissions' => $grant(
        ['orders', 'shipping', 'bulk_orders'],
        ['dashboard', 'products', 'inventory', 'customers', 'payments'],
    )],
    'accounts' => ['label' => 'Accounts', 'permissions' => $grant(
        ['payments', 'reports', 'vendors'],
        ['dashboard', 'orders', 'customers', 'inventory', 'analytics'],
    )],
    'support' => ['label' => 'Support', 'permissions' => $grant(
        ['customers', 'reviews'],
        ['dashboard', 'orders', 'products', 'bulk_orders'],
    )],
];
