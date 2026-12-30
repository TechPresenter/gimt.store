<?php
declare(strict_types=1);

/** A small shop with every mistake the site check looks for, for "php -S". */
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
file_put_contents(getenv('STUB_LOG'), "{$_SERVER['REQUEST_METHOD']} {$_SERVER['REQUEST_URI']} {$_SERVER['HTTP_USER_AGENT']}\n", FILE_APPEND);
$home = 'http://localhost:3100';
$page = static function (string $title, string $body, array $options = []) use ($home, $path): void {
    $canonical = $options['canonical'] ?? $home . ($path === '/' ? '/' : $path);
    echo '<!doctype html><html lang="en-IN"><head><meta name="viewport" content="width=device-width"><title>', $title, '</title>',
        '<meta name="description" content="', $options['description'] ?? "What the page $path offers to students of every class, with delivery across India.", '">',
        "<link rel=\"canonical\" href=\"$canonical\"><meta property=\"og:title\" content=\"x\"><meta property=\"og:image\" content=\"$home/og.jpg\">", $options['head'] ?? '',
        '</head><body><nav><a href="/">Home</a><a href="/category">Category</a></nav><main>', $body, '<p>', str_repeat('Books for students of all classes. ', 30), '</p></main></body></html>';
};
header('Content-Type: text/html; charset=utf-8');
match (true) {
    $path === '/robots.txt' => print("User-agent: *\nDisallow: /private\nSitemap: $home/sitemap.xml\n"),
    $path === '/sitemap.xml' => print('<urlset>' . implode('', array_map(static fn (string $p): string => "<url><loc>$home$p</loc></url>", ['/', '/category', '/good', '/gone', '/orphan', '/hidden', '/private/x', '/moved'])) . '</urlset>'),
    $path === '/' => $page('A shop with good books for students', '<h1>Shop</h1><a href="/category">C</a><a href="/good">G</a><a href="/old">Old</a><a href="/missing">M</a><a href="/loop-a">L</a><a href="/calendar/1">Cal</a><a href="https://elsewhere.example/">Out</a><a href="/file.zip">Z</a><a href="/crash">Crash</a><a href="/flaky">Flaky</a><a href="/book/sample">Sample</a><img src="/pic.jpg">'),
    $path === '/category' => $page('The same title for two pages here', '<h1>Category</h1><h3>Skipped</h3><a href="/hidden">H</a><a href="/category?sort=price">S</a><a href="/category?page=2">2</a>'),
    $path === '/good' => $page('The same title for two pages here', '<h1>Good</h1><img src="/pic.jpg" alt="A book" width="10" height="10">', ['head' => '<script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"Book"}</script>']),
    $path === '/orphan' => $page('An orphan that nobody links to at all', '<h1>One</h1><h1>Two</h1>'),
    $path === '/hidden' => $page('Hidden', '', ['head' => '<meta name="robots" content="noindex">']),
    $path === '/old' => header('Location: /old-2', true, 301),
    $path === '/old-2', $path === '/moved' => header('Location: /good', true, 301),
    $path === '/loop-a' => header('Location: /loop-b', true, 302),
    $path === '/loop-b' => header('Location: /loop-a', true, 302),
    str_starts_with($path, '/calendar/') => $page('Calendar page number ' . ($n = (int) basename($path)), '<h1>Day</h1><a href="/calendar/' . ($n + 1) . '">next</a>'),
    $path === '/crash' => http_response_code(500),
    $path === '/flaky' => substr_count(file_get_contents(getenv('STUB_LOG')), 'GET /flaky ') === 1 ? http_response_code(500) : $page('A page that works at the second try', '<h1>Flaky</h1>'),
    $path === '/book/sample' => header('Content-Type: application/pdf'),
    $path === '/pic.jpg' => header('Content-Length: 400000'),
    default => http_response_code(404),
};
