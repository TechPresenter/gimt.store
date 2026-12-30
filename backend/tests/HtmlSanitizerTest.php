<?php
declare(strict_types=1);

use Gimt\Support\HtmlSanitizer;

test('keeps the allowed markup', static function (): void {
    $html = '<h2>Guide</h2><p>हिन्दी &amp; <strong>English</strong> <em>x</em><br>line</p><ul><li>One</li></ul><blockquote><p>q</p></blockquote><hr>'
        . '<table><thead><tr><th colspan="2">H</th></tr></thead><tbody><tr><td>a</td><td></td></tr></tbody></table>'
        . '<p><a href="/offers">o</a> <a href="mailto:a@b.in">m</a> <a href="tel:+919876543210">t</a> <a href="https://ncert.nic.in/?a=1&amp;b=2" rel="noopener">n</a></p>'
        . '<img src="/media/pages/a.webp" alt="A" width="300" loading="lazy">';
    same($html, HtmlSanitizer::clean($html));
});

test('renames, unwraps and drops the rest', static function (): void {
    same('<h2>T</h2><p><strong>b</strong> <em>i</em> plain</p>', HtmlSanitizer::clean('<h1 class="x" style="color:red">T</h1><div onclick="x()"><b>b</b> <i>i</i> <span>plain</span></div><p> </p>'));
    same('<p>before after</p>', HtmlSanitizer::clean('<p>before <script>alert(1)</script><style>p{}</style>after</p><iframe src="https://x.example"></iframe><!-- c -->'));
    same(null, HtmlSanitizer::clean('<script>1</script>'));
    same(null, HtmlSanitizer::clean('  '));
});

test('refuses script in every disguise', static function (): void {
    foreach ([
        '<a href="javascript:alert(1)">x</a>', '<a href="JaVaScRiPt:alert(1)">x</a>', '<a href="java&#10;script:alert(1)">x</a>', '<a href="&#106;avascript:alert(1)">x</a>',
        '<a href=" &#1;javascript:alert(1)">x</a>', '<a href="data:text/html;base64,PHNjcmlwdD4=">x</a>', '<a href="vbscript:x">x</a>', '<a href="tel:javascript:alert(1)">x</a>', '<a href="//evil.example">x</a>', '<a href="/\\evil.example">x</a>',
        '<img src="javascript:alert(1)">', '<img src=x onerror=alert(1)>', '<img src="http://x.example/a.png">', '<img src="data:image/svg+xml,<svg onload=alert(1)>">', '<img src="/media/../../etc/passwd">',
        '<svg onload=alert(1)><a href="javascript:alert(1)">x</a></svg>', '<math><mtext><img src=x onerror=alert(1)></mtext></math>', '<p onmouseover="alert(1)">x</p>',
        '<noscript><p title="</noscript><img src=x onerror=alert(1)>">', '<textarea><img src=x onerror=alert(1)></textarea>', '<form action="//evil.example"><input name=a><button>b</button></form>',
        '<scr<script>ipt>alert(1)</scr</script>ipt>', '<base href="https://evil.example">', '<meta http-equiv="refresh" content="0;url=//evil.example">',
    ] as $attack) {
        $clean = (string) HtmlSanitizer::clean($attack);
        check(!preg_match('/<[^>]*(script|\son\w+\s*=|data:|vbscript|evil|srcset|style|\.\.)/i', $clean), "$attack became $clean");
        check(!preg_match('/<(?!\/?(p|a|img|h2|h3|h4|ul|ol|li|strong|em|br|hr)\b)/i', $clean), "$attack became $clean");
    }
});

test('is stable and escapes text', static function (): void {
    $once = HtmlSanitizer::clean('<p>1 < 2 & "q" &lt;script&gt;</p><img src="products/a.webp" alt=\'"><script>\'>');
    same($once, HtmlSanitizer::clean($once));
    check(str_contains($once, '&lt;script&gt;') && !str_contains($once, '<script'), $once);
    check(str_contains($once, 'src="/media/products/a.webp"'), $once);
});
