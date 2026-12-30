<?php
declare(strict_types=1);

/**
 * Every setting the backend reads from the environment, as flat "section.name" keys.
 * $env(KEY, default) looks at the process environment first, then backend/.env.
 *
 * @param Closure(string, string=): string $env
 */
return static function (Closure $env): array {
    $list = static fn (string $csv): array => array_values(array_filter(array_map('trim', explode(',', $csv)), 'strlen'));

    return [
        'app.env' => $env('APP_ENV', 'production'),
        // Encrypts the keys and passwords entered in the admin panel; 64 hex characters from "console key:generate".
        'app.key' => $env('APP_KEY'),
        'app.url' => rtrim($env('APP_URL', 'http://localhost:3100'), '/'),
        'app.origins' => array_map(static fn (string $o): string => rtrim($o, '/'), $list($env('ALLOWED_ORIGINS'))),
        'app.trusted_proxies' => $list($env('TRUSTED_PROXIES', '127.0.0.1,::1')),
        // The frontend sends the same text as X-Gimt-Proxy. For servers whose frontend has no fixed address of its own.
        'app.proxy_secret' => $env('PROXY_SECRET'),
        // Where payment and WhatsApp services send their messages, when that is not APP_URL.
        'app.webhook_url' => rtrim($env('WEBHOOK_URL'), '/'),
        'app.shared_hosting' => $env('SHARED_HOSTING', '0'),

        // Failed logins per 15 minutes from one address, and for one account from one address; failed logins
        // per hour for one account from anywhere; new accounts per hour from one address. A school or a mobile
        // network can put many customers behind one address, so do not set the first and the last too low.
        'limits.login_per_ip' => '30',
        'limits.login_per_account_and_ip' => '8',
        'limits.login_per_account' => '100',
        'limits.register_per_ip' => '60',

        'db.host' => $env('DB_HOST', '127.0.0.1'),
        'db.port' => $env('DB_PORT', '3306'),
        'db.name' => $env('DB_NAME', 'gimtstore'),
        'db.user' => $env('DB_USER'),
        'db.pass' => $env('DB_PASS'),

        'paths.storage' => $env('STORAGE_DIR', dirname(__DIR__) . '/storage'),
        // The web root: index.php, .htaccess and media.
        'paths.public' => $env('PUBLIC_DIR', dirname(__DIR__) . '/public'),
        'paths.media' => $env('MEDIA_DIR', $env('PUBLIC_DIR', dirname(__DIR__) . '/public') . '/media'),

        'mail.driver' => $env('MAIL_DRIVER', 'log'),
        'mail.from' => $env('MAIL_FROM', 'support@gimt.store'),
        'mail.from_name' => $env('MAIL_FROM_NAME', 'GIMT.Store'),
        'smtp.host' => $env('SMTP_HOST'),
        'smtp.port' => $env('SMTP_PORT', '587'),
        'smtp.encryption' => $env('SMTP_ENCRYPTION', 'tls'),
        'smtp.user' => $env('SMTP_USER'),
        'smtp.pass' => $env('SMTP_PASS'),

        'cashfree.app_id' => $env('CASHFREE_APP_ID'),
        'cashfree.secret_key' => $env('CASHFREE_SECRET_KEY'),
        'cashfree.mode' => $env('CASHFREE_MODE', 'sandbox'),
        'cashfree.api_version' => $env('CASHFREE_API_VERSION', '2026-01-01'),
        // Another address than Cashfree's own: for tests with a stand-in server.
        'cashfree.api' => rtrim($env('CASHFREE_API'), '/'),
        'snapkio.api' => rtrim($env('SNAPKIO_API', 'https://snapkio.com/api/v1'), '/'),
        'shiprocket.api' => rtrim($env('SHIPROCKET_API', 'https://apiv2.shiprocket.in/v1/external'), '/'),
        'shipway.api' => rtrim($env('SHIPWAY_API', 'https://app.shipway.com/api'), '/'),
        // Empty: the address of the mode chosen in the admin panel, test or live.
        'shadowfax.api' => rtrim($env('SHADOWFAX_API'), '/'),
        'google.api' => rtrim($env('GOOGLE_API'), '/'),
        'bing.api' => rtrim($env('BING_API', 'https://ssl.bing.com/webmaster/api.svc/json'), '/'),
        'clarity.api' => rtrim($env('CLARITY_API', 'https://www.clarity.ms/export-data/api/v1'), '/'),
        // The free file with states and cities for the visitor statistics; %s = year and month.
        'location.url' => $env('LOCATION_URL', 'https://download.db-ip.com/free/dbip-city-lite-%s.mmdb.gz'),

        // Where the SEO check reaches the storefront when APP_URL does not work from the server itself, e.g. http://127.0.0.1:3000
        'seo.crawl_origin' => rtrim($env('SEO_CRAWL_ORIGIN'), '/'),

        'search.driver' => $env('SEARCH_DRIVER', 'mysql'),
        'meili.host' => rtrim($env('MEILI_HOST', 'http://127.0.0.1:7700'), '/'),
        'meili.key' => $env('MEILI_KEY'),
        'meili.index' => $env('MEILI_INDEX', 'gimt_products'),

        // ClamAV looks into uploaded files when this names its service: tcp://127.0.0.1:3310 or unix:///run/clamav/clamd.ctl
        'clamav.address' => $env('CLAMAV'),

        'uploads.image_max_mb' => $env('IMAGE_MAX_MB', '8'),
        'uploads.ebook_max_mb' => $env('EBOOK_MAX_MB', '100'),
    ];
};
