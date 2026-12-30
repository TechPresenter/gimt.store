<?php
declare(strict_types=1);

require_once __DIR__ . '/seo_fixtures.php';

use Gimt\Core\Config;
use Gimt\Seo\Backlinks\LinkFinder;
use Gimt\Seo\Backlinks\Web;
use Gimt\Seo\Backlinks\WebException;

const OPEN_IP = '93.184.216.34'; // never connected to: the test dials its own server instead

$file = Config::storage('web.json');
$port = startStub(static fn (int $port): array => [__DIR__ . '/seo_web_stub.php', (string) $port, $file]);
$pages = static fn (array $pages): int|false => file_put_contents($file, json_encode($pages));
$dialled = [];
$dial = static function (string $ip, int $to, string $host, bool $isSecure) use ($port, &$dialled) {
    $dialled[] = [$ip, $to, $host, $isSecure];
    return stream_socket_client("tcp://127.0.0.1:$port", $code, $error, 5);
};
$names = ['blog.example' => [OPEN_IP], 'inside.example' => ['192.168.1.10'], 'both.example' => [OPEN_IP, '127.0.0.1'], 'six.example' => ['2606:4700::1111', OPEN_IP], 'mapped.example' => ['::ffff:127.0.0.1']];
$web = static fn (float $seconds = 5.0): Web => new Web(static fn (string $host): array => $names[$host] ?? [], $dial, $seconds);
$refused = static function (callable $body): string {
    try {
        $body();
    } catch (WebException $e) {
        return $e->getMessage();
    }
    throw new RuntimeException('It was not refused.');
};

test('only addresses of the open internet are public', static function (): void {
    foreach ([
        '0.0.0.0', '10.0.0.1', '10.255.255.255', '100.64.0.1', '100.127.255.254', '127.0.0.1', '127.9.9.9', '169.254.169.254', '172.16.0.1', '172.31.255.255', '192.0.0.8', '192.0.2.1', '192.88.99.1', '192.168.0.1',
        '198.18.0.1', '198.19.255.255', '198.51.100.7', '203.0.113.9', '224.0.0.1', '239.255.255.255', '240.0.0.1', '255.255.255.255',
        '::', '::1', '::ffff:127.0.0.1', '::ffff:8.8.8.8', '::127.0.0.1', '64:ff9b::7f00:1', '64:ff9b:1::1', '100::1', '2001::1', '2001:10::1', '2001:db8::1', '2002:7f00:1::', '2002:c0a8:101::1', '3fff::1', 'fc00::1', 'fd12:3456::1', 'fe80::1', 'fec0::1', 'ff02::1', '5f00::1',
        '', 'localhost', '127.1', '0x7f.0.0.1', '2130706433', '1.2.3', 'fe80::1%eth0',
    ] as $closed) {
        same(false, Web::isPublic($closed), $closed);
    }
    foreach (['8.8.8.8', '93.184.216.34', '100.63.255.255', '100.128.0.1', '172.15.0.1', '172.32.0.1', '192.0.1.1', '198.17.0.1', '198.20.0.1', '223.255.255.255', '2606:4700::1111', '2a00:1450:4001::200e', '2001:4860:4860::8888'] as $open) {
        same(true, Web::isPublic($open), $open);
    }
});

test('addresses that are no ordinary web page are refused before any request', static function () use ($web, $refused, &$dialled): void {
    foreach ([
        'file:///etc/passwd', 'ftp://blog.example/', 'gopher://blog.example/', 'php://filter/resource=x', 'data:text/html,x', 'javascript:alert(1)', '//blog.example/', 'blog.example', '',
        'http://127.0.0.1/', 'http://[::1]/', 'http://[::ffff:127.0.0.1]/', 'http://2130706433/', 'http://0x7f000001/', 'http://0177.0.0.1/', 'http://127.1/', 'http://localhost/', 'http://intranet/', 'http://192.168.0.1.',
        'http://user:secret@blog.example/', 'http://blog.example@inside.example/', 'http://blog.example:8080/', 'http://blog.example:22/', 'http://blog.example:0/', "http://blog.example/\r\nX: 1", 'http://blog.example\\@inside.example/', "http://blog.example/a b", "http://blog.example\t/", 'http://bl%6fg.example/', 'http://-x.example/',
    ] as $url) {
        check($refused(static fn () => $web()->get($url)) !== '', $url);
    }
    same([], $dialled);
    same('http://blog.example/a%C3%A9?q=%22x%22', Web::parse('HTTP://Blog.Example.:80/aé?q="x"#part')['url'], 'one way of writing');
    same(['https://blog.example/', 443], [($p = Web::parse('https://blog.example'))['url'], $p['port']]);
});

test('a name must lead to public addresses only, and the connection goes to the address that was checked', static function () use ($web, $refused, $pages, $dial, &$dialled): void {
    $pages(['blog.example/' => ['status' => 200, 'body' => 'Hello'], 'six.example/' => ['status' => 200, 'body' => 'Six']]);
    foreach (['inside.example', 'both.example', 'mapped.example'] as $host) {
        check(str_contains($refused(static fn () => $web()->get("http://$host/")), 'public'), $host);
    }
    check(str_contains($refused(static fn () => $web()->get('http://unknown.example/')), 'No website'), 'unknown name');
    same([], $dialled);
    same('Hello', $web()->get('http://blog.example/')['body']);
    same('Six', $web()->get('https://six.example/')['body']);
    same([[OPEN_IP, 80, 'blog.example', false], ['2606:4700::1111', 443, 'six.example', true]], $dialled);

    // A name server that gives a public address first and a private one afterwards.
    $asked = 0;
    $rebinding = new Web(static function () use (&$asked): array {
        return $asked++ === 0 ? [OPEN_IP] : ['127.0.0.1'];
    }, $dial);
    same(['Hello', 1], [$rebinding->get('http://blog.example/')['body'], $asked], 'the name is asked for once');
});

test('every redirect is checked like the first address, and there are at most three', static function () use ($web, $refused, $pages, $file): void {
    $to = static fn (string $location, int $status = 302): array => ['status' => $status, 'headers' => ['Location' => $location]];
    $pages([
        'blog.example/a/1' => $to('/b?x=1', 301), 'blog.example/b?x=1' => $to('c'), 'blog.example/c' => $to('//six.example/end', 308), 'six.example/end' => ['status' => 200, 'body' => 'Arrived'],
        'blog.example/loop' => $to('/loop'), 'blog.example/four' => $to('/a/1'),
        'blog.example/inside' => $to('http://inside.example/admin'), 'blog.example/number' => $to('http://169.254.169.254/latest/meta-data/'), 'blog.example/port' => $to('http://blog.example:3306/'), 'blog.example/file' => $to('file:///etc/passwd'), 'blog.example/user' => $to('http://a:b@six.example/'),
    ]);
    $answer = $web()->get('http://blog.example/a/1');
    same([200, 'Arrived', 'http://six.example/end'], [$answer['status'], $answer['body'], $answer['url']]);
    foreach (['loop', 'four'] as $path) {
        check(str_contains($refused(static fn () => $web()->get("http://blog.example/$path")), 'does not arrive'), $path);
    }
    @unlink("$file.log");
    foreach (['inside', 'number', 'port', 'file', 'user'] as $path) {
        check($refused(static fn () => $web()->get("http://blog.example/$path")) !== '', $path);
    }
    same(5, count(file("$file.log")), 'nothing but the five redirects was asked for');
});

test('the request says who asks and carries no cookie or sign-in', static function () use ($web, $pages, $file): void {
    $pages(['blog.example/one' => ['status' => 302, 'headers' => ['Location' => '/two', 'Set-Cookie' => 'secret=1']], 'blog.example/two' => ['status' => 200, 'body' => 'ok']]);
    @unlink("$file.log");
    $web()->get('http://blog.example/one');
    $heads = array_map(static fn (string $line): string => json_decode($line, true)['head'], file("$file.log"));
    same(2, count($heads));
    check(str_contains($heads[1], "\r\nUser-Agent: GimtLinkCheck/1.0 (+http"), $heads[1]);
    check(preg_match('/^(?:cookie|authorization|referer):/mi', $heads[1]) === 0, $heads[1]);
});

test('size, time and strange answers have limits', static function () use ($web, $pages, $refused): void {
    $words = '<a href="https://x.example/">Chunk by chunk</a>';
    $page = static fn (string $how): array => ['status' => 200, 'body' => $words, 'how' => $how];
    $pages(array_combine(array_map(static fn (string $how): string => "blog.example/$how", $hows = ['chunked', 'gzip', 'open', 'big', 'bomb', 'slow', 'endless', 'noise']), array_map($page, $hows))
        + ['blog.example/pdf' => ['status' => 200, 'headers' => ['Content-Type' => 'application/pdf'], 'body' => 'x'], 'blog.example/br' => ['status' => 200, 'headers' => ['Content-Encoding' => 'br'], 'body' => 'x']]);
    foreach (['chunked', 'gzip', 'open'] as $how) {
        $started = microtime(true);
        $answer = $web()->get("http://blog.example/$how");
        same([$words, false], [$answer['body'], $answer['is_cut']], $how);
        check(microtime(true) - $started < 2, "$how does not wait for a connection that stays open");
    }
    foreach (['big', 'bomb'] as $how) {
        $memory = memory_get_peak_usage();
        $answer = $web()->get("http://blog.example/$how");
        check($answer['is_cut'] && strlen($answer['body']) <= Web::MAX_BYTES, $how);
        check(memory_get_peak_usage() - $memory < 20_000_000, "$how stays small");
    }
    $started = microtime(true);
    check(str_contains($refused(static fn () => $web(1.0)->get('http://blog.example/slow')), 'too long'), 'slow');
    check(microtime(true) - $started < 2, 'time counts for the whole page, not for each piece');
    check(str_contains($refused(static fn () => $web()->get('http://blog.example/endless')), 'proper answer'), 'endless header');
    check(str_contains($refused(static fn () => $web()->get('http://blog.example/noise')), 'proper answer'), 'no web server');
    check(str_contains($refused(static fn () => $web()->get('http://blog.example/br')), 'packed'), 'unknown compression');
    same('', $web()->get('http://blog.example/pdf')['body']);
});

test('a secure connection needs a certificate that is valid for the name', static function (): void {
    $options = ['private_key_bits' => 2048, 'digest_alg' => 'sha256'] + (PHP_OS_FAMILY === 'Windows' ? ['config' => dirname(PHP_BINARY) . '/extras/ssl/openssl.cnf'] : []);
    $key = openssl_pkey_new($options);
    $certificate = openssl_csr_sign(openssl_csr_new(['commonName' => 'secure.example'], $key, $options), null, $key, 2, $options);
    openssl_x509_export($certificate, $public);
    openssl_pkey_export($key, $private, null, $options);
    file_put_contents($pem = Config::storage('server.pem'), $public . $private);
    file_put_contents($trusted = Config::storage('trusted.pem'), $public);
    $port = startStub(static fn (int $port): array => [__DIR__ . '/seo_web_stub.php', (string) $port, Config::storage('web.json'), $pem]);
    $code = 'require $argv[1]; $s = (new ReflectionMethod(Gimt\Seo\Backlinks\Web::class, "dial"))->invoke(null, "127.0.0.1", (int) $argv[2], $argv[3], true, 5.0); echo is_resource($s) ? "open" : "refused";';
    $open = static function (string $host, array $options) use ($code, $port): string {
        $process = proc_open([PHP_BINARY, ...$options, '-r', $code, Config::root('src/bootstrap.php'), (string) $port, $host], [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
        $text = stream_get_contents($pipes[1]) . stream_get_contents($pipes[2]);
        proc_close($process);
        return $text;
    };
    same('refused', $open('secure.example', []), 'signed by itself');
    same('open', $open('secure.example', ['-d', "openssl.cafile=$trusted"]), 'signed by somebody who is trusted');
    same('refused', $open('other.example', ['-d', "openssl.cafile=$trusted"]), 'made for another name');

    file_put_contents(Config::storage('web.json'), json_encode(['secure.example/' => ['status' => 200, 'body' => str_repeat('Encrypted. ', 50_000)]]));
    $dial = static fn (string $ip, int $to, string $host) => stream_socket_client("tls://127.0.0.1:$port", $code, $error, 5, STREAM_CLIENT_CONNECT, stream_context_create(['ssl' => ['cafile' => $trusted, 'peer_name' => $host]]));
    same(550_000, strlen((new Web(static fn (): array => [OPEN_IP], $dial))->get('https://secure.example/')['body']));
});

test('links to the shop are found with their words and kind', static function (): void {
    setEnvironment(['APP_URL' => 'https://www.gimt.example']);
    $html = '<html><head><title>x</title></head><body>
        <a href="https://www.gimt.example/shop?utm=1#a">  All
        books </a> <a rel="nofollow" href="https://gimt.example/exam/upsc/">UPSC</a> <a href="HTTPS://WWW.GIMT.EXAMPLE/exam/upsc">UPSC again</a>
        <a rel="noopener sponsored nofollow" href="//gimt.example/offers"><img src="x" alt="Offer of the week"></a> <a rel="ugc" href="http://gimt.example">Home</a>
        <a href="/shop/own">Own page</a> <a href="https://gimt.example.evil.example/shop">Other shop</a> <a href="https://evil.example/?u=https://www.gimt.example/x">Detour</a> <a href="mailto:a@gimt.example">Mail</a> <a>No address</a>
        <p>https://www.gimt.example/text-only</p></body></html>';
    same([
        '/shop' => ['target' => '/shop', 'anchor' => 'All books', 'kind' => 'follow'],
        '/exam/upsc' => ['target' => '/exam/upsc', 'anchor' => 'UPSC again', 'kind' => 'follow'],
        '/offers' => ['target' => '/offers', 'anchor' => 'Offer of the week', 'kind' => 'sponsored'],
        '/' => ['target' => '/', 'anchor' => 'Home', 'kind' => 'ugc'],
    ], LinkFinder::find($html));
    same('nofollow', LinkFinder::find('<meta name="robots" content="index, nofollow"><a href="https://gimt.example/shop">x</a>')['/shop']['kind']);
    same('nofollow', LinkFinder::find('<a href="https://gimt.example/shop">x</a>', 'none')['/shop']['kind']);
    same([], LinkFinder::find('') + LinkFinder::find('no html') + LinkFinder::find("\xff\xfe<a href=\"https://"));
});

test('a page made to keep the server busy is read quickly', static function (): void {
    $attributes = implode(' ', array_map(static fn (int $i): string => "a$i", range(1, 250_000)));
    foreach (["<a $attributes>x</a>", "<a x\"=\"><b $attributes\">", "<my-tag $attributes", '<!--' . str_repeat('- ', 900_000) . '-->', '<script>' . str_repeat('a<b ', 450_000) . '</script>'] as $harm) {
        $started = microtime(true);
        same(['/shop'], array_keys(LinkFinder::find('<a href="https://gimt.example/shop">Books</a>' . $harm)));
        check(microtime(true) - $started < 5, substr($harm, 0, 20) . ' took too long');
    }
    same(['/a', '/b', '/c', '/e'], array_keys(LinkFinder::find(<<<'HTML'
        <a title="a > b" class=x href = 'https://gimt.example/a'>A</a> <a title=it's href=https://gimt.example/b?x=1&amp;y=2>B</a> <A HREF="https://gimt.example/c"/>C</A>
        <!-- <a href="https://gimt.example/d">D</a> --> <script>"<a href='https://gimt.example/d'>D</a>"</script> <my-card><a href="https://gimt.example/e">E</a></my-card>
        HTML)), 'ordinary and careless ways of writing');
});

test('an empty kind of content and a connection that closes at once are answers of the website, not errors', static function () use ($web, $pages, $refused): void {
    $pages(['blog.example/' => ['status' => 200, 'headers' => ['Content-Type' => ''], 'body' => 'x'], 'blog.example/2' => ['status' => 200, 'headers' => ['Content-Type' => ';'], 'body' => 'x']]);
    same(['x', 'x'], [$web()->get('http://blog.example/')['body'], $web()->get('http://blog.example/2')['body']]);
    $closed = static function () {
        $pair = stream_socket_pair(PHP_OS_FAMILY === 'Windows' ? STREAM_PF_INET : STREAM_PF_UNIX, STREAM_SOCK_STREAM, 0);
        stream_socket_shutdown($pair[0], STREAM_SHUT_WR);
        return $pair[0];
    };
    check($refused(static fn () => (new Web(static fn (): array => [OPEN_IP], $closed, 2))->get('http://blog.example/')) !== '', 'a message for staff');
});
