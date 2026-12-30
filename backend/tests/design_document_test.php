<?php
declare(strict_types=1);

use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Support\Design\Css;
use Gimt\Support\Design\Document;
use Gimt\Support\Design\Field;
use Gimt\Support\Design\Schema;
use Gimt\Support\Design\Upgrade;
use Gimt\Support\Design\Versions;

function original(): array
{
    static $doc;
    return $doc ??= Versions::standard();
}

/** The errors of a document that must be refused. */
function refused(array $doc): array
{
    return throws('validation_failed', static fn () => Document::check($doc))->fields;
}

/** The original design with these sections on the homepage. */
function designWith(array ...$sections): array
{
    return ['home' => ['sections' => $sections]] + original();
}

function newSection(string $type, array $settings, array $base = []): array
{
    return $base + ['id' => 'new', 'type' => $type, 'settings' => $settings];
}

test('the original design is complete, stays the same when it is checked, and is what the storefront was given', static function (): void {
    ['doc' => $doc, 'problems' => $problems] = Document::check(json_decode(Document::encode(original()), true));
    same([], $problems);
    same(original(), $doc);
    same(19, count($doc['home']['sections']));
    $exported = json_decode(file_get_contents(dirname(__DIR__, 2) . '/frontend/src/lib/design/default-doc.json'), true);
    same(json_decode(Document::encode($doc), true), $exported, 'run "console.php design:export" after changing seeds/content/design.php');
});

test('everything the editor offers can be saved and published as it is', static function (): void {
    $schema = Schema::forEditor();
    same(30, count($schema['sections']));
    foreach ($schema['sections'] as $i => $section) {
        $answer = Document::check(designWith(['id' => "new-$i"] + $section['blank']));
        same($section['type'] === 'video' ? ['home.sections.0.settings.url'] : [], array_keys($answer['problems']), $section['type']);
        same($section['blank'], array_diff_key($answer['doc']['home']['sections'][0], ['id' => 1]), $section['type']);
        check(count(array_filter([$section['label'], $section['description'], $section['icon'], $section['group']])) === 4, "{$section['type']} is described");
    }
    Db::insertMany('coupons', array_map(static fn (string $code): array => ['code' => $code, 'title' => 'x', 'type' => 'fixed', 'value' => '50.00'], ['WELCOME10', 'STUDENT50', 'EXAM15']));
    check(count($schema['popup']['templates']) >= 8 && count($schema['theme_presets']) >= 6, 'enough templates and presets');
    foreach ($schema['popup']['templates'] as $i => ['key' => $key, 'popup' => $popup]) {
        $answer = Document::check(['popups' => [['id' => "popup-$i"] + $popup]] + original());
        same([[], $popup], [$answer['problems'], array_diff_key($answer['doc']['popups'][0], ['id' => 1])], $key);
    }
    foreach ($schema['theme_presets'] as ['key' => $key, 'theme' => $theme]) {
        same($theme, Document::check(['theme' => $theme] + original())['doc']['theme'], $key);
    }
    foreach (['items' => 'item', 'bars' => 'bar'] as $list => $name) {
        foreach ($schema['floating_templates'][$list] as ['key' => $key, $name => $part]) {
            $answer = Document::check(['floating' => [$list => [['id' => 'new'] + $part]]] + original());
            same([[], $part], [$answer['problems'], array_diff_key($answer['doc']['floating'][$list][0], ['id' => 1])], $key);
        }
    }
    foreach ($schema['layout_presets'] as $i => ['key' => $key, 'layout' => $layout]) {
        same($layout, Document::check(['theme' => ['layout' => $layout] + original()['theme']] + original())['doc']['theme']['layout'], $key);
        same($i === 0, $layout === original()['theme']['layout'], 'only the first layout is the original one');
    }
    same(original()['theme'], $schema['theme_presets'][0]['theme'], 'the first preset is the original look');
    foreach ($schema['footer_columns'] as $type => ['blank' => $blank]) {
        $doc = original();
        $doc['footer']['columns'] = [['id' => 'new'] + $blank];
        same([], Document::check($doc)['problems'], $type);
    }
});

test('every form field has a name, and rows start with valid values', static function (): void {
    $walk = static function (array $fields, string $path) use (&$walk): void {
        foreach ($fields as $field) {
            $at = "$path.{$field['key']}";
            check(trim($field['label']) !== '', "$at has no label");
            check(array_intersect_key($field, ['default' => 1, 'pattern' => 1, 'internal' => 1]) === [], "$at shows server settings");
            check(!isset($field['when']) || in_array($field['when']['key'], array_column($fields, 'key'), true), "$at depends on a field that is not there");
            if ($field['type'] === 'list' && isset($field['fields'])) {
                same([], array_diff(array_column($field['fields'], 'key'), array_keys($field['new_item'])), $at);
                check(in_array($field['title_key'], array_column($field['fields'], 'key'), true), "$at has no title");
            }
            $walk($field['fields'] ?? [], $at);
        }
    };
    $schema = Schema::forEditor();
    foreach (['theme', 'header', 'footer', 'floating', 'offers', 'page', 'section_base', 'section_style'] as $part) {
        $walk($schema[$part], $part);
    }
    foreach ([...$schema['sections'], ...array_values($schema['footer_columns']), $schema['popup']] as $part) {
        $walk($part['fields'], $part['type'] ?? $part['label'] ?? 'popup');
    }
    $style = array_column($schema['section_style'], null, 'key');
    $known = [...array_keys($style), ...array_column($style['phone']['fields'], 'key')];
    foreach ($schema['sections'] as $section) {
        same([], array_values(array_diff($section['no_style'] ?? [], $known)), "{$section['type']}.no_style");
        foreach ($section['fields'] as $field) {
            if ($field['type'] === 'list') {
                $settings = [$field['key'] => [['id' => 'row'] + $field['new_item']]];
                same([], array_keys(Document::check(designWith(newSection($section['type'], $settings)))['problems']), "{$section['type']}.{$field['key']}");
            }
        }
    }
});

test('no text can carry markup or scripts', static function (): void {
    $evil = '<script>alert(1)</script><img src=x onerror=alert(1)>"><svg/onload=alert(1)>Hi <b>there</b><scr<script>ipt>';
    $poison = static function (mixed $value) use (&$poison, $evil): mixed {
        return match (true) {
            is_array($value) => array_map($poison, $value),
            is_string($value) && preg_match('/^[A-Z][a-z]+ /', $value) === 1 => $value . $evil,
            default => $value,
        };
    };
    $doc = $poison(original());
    $doc['hi'] = ["Books $evil" => "किताबें $evil", '<script>x</script>' => 'y'];
    // Texts have a length limit, so give up those errors: only what gets through matters.
    $json = Document::encode(Document::complete($doc));
    check(preg_match('~<\s*/?\s*(script|img|svg|b)\b~i', str_replace('< ', '&lt; ', $json)) === 0, 'a tag got through');
    $texts = Document::check(designWith(newSection('faq', ['title' => 'Hi <b>there</b>', 'items' => [
        ['id' => 'a', 'question' => "Is 5 < 10?\x07\nYes", 'answer' => "I <3 books\r\n<iframe src='//evil'></iframe>and marks <below 50"],
        ['id' => 'b', 'question' => 'Unclosed <img src=x onerror=alert(1)', 'answer' => "tab\tkept"],
    ]])))['doc']['home']['sections'][0]['settings'];
    same('Hi there', $texts['title']);
    same(['Is 5 < 10? Yes', "I <3 books\nand marks < below 50", 'Unclosed < img src=x onerror=alert(1)', "tab\tkept"], [
        $texts['items'][0]['question'], $texts['items'][0]['answer'], $texts['items'][1]['question'], $texts['items'][1]['answer'],
    ]);
    $html = Document::check(designWith(newSection('rich_text', ['html' => '<h2 onclick="x()">Hi</h2><script>alert(1)</script><a href="javascript:x">y</a><style>*{}</style>'])));
    same('<h2>Hi</h2>y', $html['doc']['home']['sections'][0]['settings']['html']);
});

test('links, pictures and colours of other kinds are refused by path', static function (): void {
    $url = static fn (string $url): array => designWith(newSection('buttons', ['buttons' => [['id' => 'a', 'label' => 'Go', 'url' => $url, 'style' => 'primary']]]));
    foreach (['javascript:alert(1)', ' JaVaScRiPt:alert(1)', "java\nscript:alert(1)", 'data:text/html,x', '//evil.example', '/\\evil.example', 'http://plain.example', 'https://good.example@evil.example/', 'https://nodot', 'vbscript:x', 'shop', '/a"onclick="x', 'tel:javascript', 'mailto:a@b.in,c@d.in"', '{unknown}'] as $bad) {
        same(['home.sections.0.settings.buttons.0.url'], array_keys(refused($url($bad))), $bad);
    }
    foreach (['/', '/category/books?sort=newest#top', '#my-offer', 'https://www.youtube.com/watch?v=abc', 'https://xn--p1ai.example/path', 'mailto:help@gimt.store?subject=Hi', 'tel:+91 98765-43210', 'tel:{support_phone}', 'mailto:{support_email}', '{whatsapp_url}', '{app_url}'] as $good) {
        same([], Document::check($url($good))['problems'], $good);
    }
    $image = static fn (string $image): array => designWith(newSection('image_banner', ['image' => $image]));
    foreach (['https://evil.example/a.webp', '/media/../../etc/passwd', '/media/a.php', '/uploads/a.webp', '/media/a.webp?x', '/media/a b.webp', 'media/a.webp', 'data:image/png;base64,x', '/images/x.svg"onload="y'] as $bad) {
        same(['home.sections.0.settings.image'], array_keys(refused($image($bad))), $bad);
    }
    $missing = Document::check($image('/media/banners/Sale-2026_1.webp'));
    same([['home.sections.0.settings.image' => 'This picture was deleted. Choose another one.'], '/media/banners/Sale-2026_1.webp'], [$missing['problems'], $missing['doc']['home']['sections'][0]['settings']['image']]);
    $doc = original();
    $doc['theme']['colors'] = ['brand' => 'red', 'accent' => '#fff', 'heading' => '#12345G', 'text' => 'url(//evil)', 'sale' => '#AABBCC', 'success' => '#aabbcc80'] + $doc['theme']['colors'];
    $doc['theme']['fonts']['heading'] = "Arial;}</style><script>";
    same(['theme.colors.brand', 'theme.colors.accent', 'theme.colors.heading', 'theme.colors.text', 'theme.fonts.heading'], array_keys(refused($doc)));
    $video = static fn (string $url): array => designWith(newSection('video', ['title' => 'x', 'url' => $url]));
    same(['home.sections.0.settings.url'], array_keys(refused($video('https://evil.example/watch?v=1'))));
    same([], Document::check($video('https://youtu.be/abc'))['problems']);
});

test('wrong types, sizes and unknown parts', static function (): void {
    same(['theme'], array_keys(refused(['theme' => 'purple'] + original())));
    same(['schema'], array_keys(refused(['schema' => 3] + original())));
    $doc = original();
    $doc['header']['logo_height'] = '47';
    $doc['theme']['card']['border'] = 1;
    $doc['theme']['layout']['gutter'] = ['desktop' => 24, 'tablet' => 900, 'phone' => '16'];
    $doc['header']['topbar']['items'] = ['a' => 1];
    $doc['header']['menu']['items'][0]['label'] = ['x'];
    $doc['footer']['columns'][0]['type'] = 'script';
    $doc['floating']['items'][0]['place'] = ['phone' => ['corner' => 'center', 'x' => 201, 'y' => 0], 'tablet' => 'left'] + $doc['floating']['items'][0]['place'];
    $doc['floating']['items'][1]['rules']['hours'] = ['days' => [1, 8], 'from' => '9:00', 'to' => '24:00'];
    $doc['floating']['bars'][0]['rules']['ends_at'] = '2026-02-30T10:00';
    $doc['floating']['sticky']['header']['phone'] = 'sometimes';
    $doc['css'] = ['all' => 5, 'phone' => '.a{background:url(https://evil.example/x.png)}'];
    $doc['home']['sections'][0]['settings']['autoplay_seconds'] = 99;
    $doc['home']['sections'][1]['type'] = 'raw_html';
    $doc['offers']['banners'] = 'none';
    $doc['popups'] = [null];
    $doc['hi'] = ['Books' => ['x']];
    $errors = refused($doc);
    foreach (['theme.card.border', 'theme.layout.gutter.tablet', 'theme.layout.gutter.phone', 'header.logo_height', 'header.topbar.items', 'header.menu.items.0.label', 'footer.columns.0.type',
        'floating.items.0.place.phone.corner', 'floating.items.0.place.phone.x', 'floating.items.0.place.tablet', 'floating.items.1.rules.hours.days', 'floating.items.1.rules.hours.from', 'floating.items.1.rules.hours.to',
        'floating.bars.0.rules.ends_at', 'floating.sticky.header.phone', 'css.all', 'css.phone',
        'home.sections.0.settings.autoplay_seconds', 'home.sections.1.type', 'offers.banners', 'popups.0', 'hi.Books'] as $path) {
        check(isset($errors[$path]), "$path is refused");
    }
    foreach ([null, 'x', 5, [1, 2]] as $value) {
        throws('validation_failed', static fn () => Document::check($value));
    }

    $doc = original();
    $doc['js'] = 'alert(1)';
    $doc['theme']['custom_css'] = '*{display:none}';
    // The dark look was taken out again after some documents had been saved with it.
    $doc['theme']['mode'] = ['start' => 'dark', 'switch' => true, 'dark' => ['page' => '#100f20']];
    $doc['header']['logo_dark'] = '/images/brand/logo-light.svg';
    $doc['home']['sections'][0]['onclick'] = 'x()';
    $doc['home']['sections'][0]['settings']['slides'][0]['html'] = '<b>x</b>';
    same(original(), Document::check($doc)['doc'], 'unknown keys are dropped');
    same(original(), Document::complete($doc), 'from stored documents too');
});

test('lists, pages and texts have a limit', static function (): void {
    $spacer = static fn (int $i): array => newSection('spacer', ['height' => 20], ['id' => "space-$i"]);
    $sections = array_map($spacer, range(1, 60));
    same([], Document::check(designWith(...$sections))['problems']);
    same(['home.sections'], array_keys(refused(designWith(...$sections, ...[$spacer(61)]))));
    $tile = static fn (int $i): array => ['id' => "t-$i", 'label' => 'A', 'url' => '/shop'];
    $started = microtime(true);
    same(['home.sections.0.settings.tiles'], array_keys(refused(designWith(newSection('category_strip', ['tiles' => array_map($tile, range(1, 100_000))])))));
    check(microtime(true) - $started < 2, 'a huge list is cut before it is read');
    same(['home.sections.0.settings.source.ids'], array_keys(refused(designWith(newSection('products', ['source' => ['type' => 'manual', 'ids' => range(1, 25)]])))));
    same(['home.sections.0.settings.title'], array_keys(refused(designWith(newSection('brands', ['title' => str_repeat('अ', 91)])))));
    same([], Document::check(designWith(newSection('brands', ['title' => str_repeat('अ', 90)])))['problems']);
    same(100, count(refused(designWith(...array_map(static fn (int $i): array => newSection('faq', ['title' => 5, 'items' => 'x', 'subtitle' => []], ['id' => "f-$i"]), range(1, 60))))), 'no endless list of errors');
});

test('a text that cleaning makes too long is refused, and a stored one is not lost', static function (): void {
    $title = str_pad('Books with 5 stars <best price ', 90, 'x');
    $html = str_repeat('<p><a href="https://ncert.nic.in/a">link</a></p>', 1200);
    foreach ([['brands', 'title', $title], ['rich_text', 'html', $html]] as [$type, $key, $text]) {
        $doc = designWith(newSection($type, [$key => $text]));
        same(["home.sections.0.settings.$key"], array_keys(refused($doc)), $type);
        check(strlen(Document::complete($doc)['home']['sections'][0]['settings'][$key]) > strlen($text), "$type is still there");
    }
    $long = str_repeat('क', 2001);
    same(['hi.Long'], array_keys(refused(['hi' => ['Long' => $long]] + original())));
    same($long, Document::complete(['hi' => ['Long' => $long]] + original())['hi']['Long']);
});

test('a banner takes as many points as it shows', static function (): void {
    $banner = static fn (int $points): array => ['id' => 'b', 'look' => 'exam', 'title' => 'x', 'bullets' => array_map(strval(...), range(1, $points))];
    foreach ([['hero', 'slides', 4], ['trio_banners', 'banners', 3]] as [$type, $list, $max]) {
        same([], Document::check(designWith(newSection($type, [$list => [$banner($max)]])))['problems']);
        same(["home.sections.0.settings.$list.0.bullets"], array_keys(refused(designWith(newSection($type, [$list => [$banner($max + 1)]])))));
        same($max, count(Document::complete(designWith(newSection($type, [$list => [$banner(6)]])))['home']['sections'][0]['settings'][$list][0]['bullets']), 'older documents keep what was shown');
    }
    same(['home.sections.0.settings.banner.bullets'], array_keys(refused(designWith(newSection('exam_banner', ['banner' => $banner(5)])))));
});

test('ids are needed and unique', static function (): void {
    $doc = designWith(newSection('spacer', []), newSection('spacer', []));
    $doc['pages'] = [['id' => 'one', 'slug' => 'one', 'title' => 'One', 'sections' => [newSection('spacer', [])]]];
    same(['home.sections.1.id', 'pages.0.sections.0.id'], array_keys(refused($doc)), 'section ids are unique in the whole document');
    foreach (['', 'With Space', 'a"b', str_repeat('a', 65), 5, null] as $id) {
        same(['home.sections.0.id'], array_keys(refused(designWith(newSection('spacer', [], ['id' => $id])))));
    }
    $ids = array_column(Document::complete($doc)['home']['sections'], 'id');
    same(2, count(array_unique($ids)), 'a stored document gets new ids instead');
    same(['home.sections.1'], array_keys(refused(designWith(newSection('hero', [], ['id' => 'a']), newSection('hero', [], ['id' => 'b'])))), 'one hero per page');
});

test('unfinished parts are saved, reported, and forgiven where nobody sees them', static function (): void {
    $empty = newSection('buttons', ['buttons' => [['id' => 'a', 'label' => '', 'url' => '', 'style' => 'primary']]]);
    $problems = static fn (array ...$sections): array => array_keys(Document::check(designWith(...$sections))['problems']);
    same(['home.sections.0.settings.buttons.0.label', 'home.sections.0.settings.buttons.0.url'], $problems($empty));
    same([], $problems(['hidden' => true] + $empty, newSection('spacer', [], ['id' => 'gap'])));
    same([['home.sections'], ['home.sections']], [$problems(), $problems(['hidden' => true] + $empty)], 'a homepage without anything to see');
    $picture = static fn (string $src): array => $problems(newSection('rich_text', ['html' => "<p>x <img src=\"$src\"></p>"]));
    same([['home.sections.0.settings.html'], []], [$picture('https://example.org/a.webp'), $picture('/images/a.webp')], 'the shop shows only its own pictures');
    same(['home.sections.0.settings.source.slug'], $problems(newSection('products', ['source' => ['type' => 'category', 'slug' => null]])));
    same(['home.sections.0.settings.source.ids'], $problems(newSection('products', ['source' => ['type' => 'manual', 'ids' => []]])));
    same(['home.sections.0.ends_at'], $problems(newSection('spacer', [], ['starts_at' => '2027-01-02T10:00', 'ends_at' => '2027-01-02T10:00'])));

    $page = static fn (string $id, bool $active): array => ['id' => $id, 'slug' => 'sale', 'title' => 'Sale', 'active' => $active, 'sections' => []];
    $check = static fn (array ...$pages): array => array_keys(Document::check(['pages' => $pages] + original())['problems']);
    same([], $check($page('a', true), $page('b', false)));
    same(['pages.2.slug'], $check($page('a', true), $page('b', false), $page('c', true)));
    $popup = ['id' => 'p', 'name' => 'Offer', 'title' => 'Hi', 'trigger' => ['type' => 'click', 'selector' => null]];
    same(['popups.0.trigger.selector'], array_keys(Document::check(['popups' => [$popup]] + original())['problems']));
    same([], array_keys(Document::check(['popups' => [['active' => false] + $popup]] + original())['problems']));
    same('#my-offer', Document::check(['popups' => [['trigger' => ['type' => 'click', 'selector' => 'my-offer']] + $popup]] + original())['doc']['popups'][0]['trigger']['selector']);
});

test('a document saved by an older version gets the fields that are new', static function (): void {
    $doc = original();
    unset($doc['floating'], $doc['theme']['motion'], $doc['home']['sections'][0]['settings']['transition'], $doc['footer']['columns'][1]['title']);
    $complete = Document::complete($doc);
    same([Field::defaults(Schema::fields('floating')), 'slide', ''], [$complete['floating'], $complete['home']['sections'][0]['settings']['transition'], $complete['footer']['columns'][1]['title']]);
    same('subtle', $complete['theme']['motion']['level']);
});

/** The original design as version 1 of the document stored it. */
function firstVersion(): array
{
    return json_decode(file_get_contents(__DIR__ . '/fixtures/design-schema-1.json'), true);
}

test('documents of version 1 look the same afterwards, and upgrading twice changes nothing', static function (): void {
    same(original(), Document::complete(firstVersion()), 'the old original became the new one');
    $doc = firstVersion();
    $doc['theme']['colors']['brand'] = '#be185d';
    $doc['theme']['button']['radius'] = 28;
    $doc['theme']['card']['radius'] = 24;
    $doc['header']['sticky'] = false;
    $doc['widgets'] = [
        'whatsapp' => ['show' => true, 'message' => 'Hi', 'position' => 'left', 'label' => ''],
        'back_to_top' => true,
        'notice' => ['show' => true, 'text' => 'Sale', 'url' => null, 'text_color' => '#ffeeaa', 'ends_at' => '2027-01-31T20:00', 'show_countdown' => true, 'closable' => false] + $doc['widgets']['notice'],
    ];
    $doc['home']['sections'][1]['devices'] = 'mobile';
    $doc['home']['sections'][2]['devices'] = 'desktop';
    $doc['pages'] = [['id' => 'sale', 'slug' => 'sale', 'title' => 'Sale', 'sections' => [['id' => 'gap', 'type' => 'spacer', 'settings' => [], 'devices' => 'mobile']]]];
    $doc['popups'] = [['id' => 'offer', 'name' => 'Offer', 'title' => 'Hi', 'devices' => 'desktop']];
    ['doc' => $new, 'problems' => $problems] = Document::check($doc);
    same([[], $new], [$problems, Document::complete($doc)], 'reading and saving agree');
    same([$new, $new], [Document::complete($new), Document::check(json_decode(Document::encode($new), true))['doc']]);
    same(Upgrade::document($doc), Upgrade::document(Upgrade::document($doc)));

    same(['#be185d', 28, 24, 20, 12], [$new['theme']['colors']['brand'], $new['theme']['button']['radius'], $new['theme']['card']['radius'], $new['theme']['elements']['field']['radius'], $new['theme']['elements']['badge']['radius']]);
    same(['desktop' => 'no', 'tablet' => 'no', 'phone' => 'no'], $new['floating']['sticky']['header']);
    [$top, $chat] = $new['floating']['items'];
    same([true, true, 'Hi', 'WhatsApp', 'never', 'bottom-left', 'bottom-left'], [$top['active'], $chat['active'], $chat['message'], $chat['label'], $chat['show_label'], $chat['place']['desktop']['corner'], $top['place']['phone']['corner']]);
    $bar = $new['floating']['bars'][0];
    same([true, 'Sale', '2027-01-31T20:00', '2027-01-31T20:00', false, '#ffeeaa'], [$bar['active'], $bar['texts'][0]['text'], $bar['countdown_to'], $bar['rules']['ends_at'], $bar['closable'], $bar['text_color']]);
    same(['all', 'phone', 'desktop_tablet', 'phone', 'desktop_tablet'], [...array_slice(array_column($new['home']['sections'], 'devices'), 0, 3), $new['pages'][0]['sections'][0]['devices'], $new['popups'][0]['devices']]);
    same(original()['home']['sections'][0], $new['home']['sections'][0], 'everything else stays');
    foreach ([[], ['theme' => 5, 'widgets' => 'x', 'header' => null, 'home' => 3, 'pages' => 'y', 'popups' => [null]]] as $broken) {
        same(Upgrade::SCHEMA, Document::complete($broken)['schema'], 'a broken document is still read');
    }
});

test('floating elements need what they are made for', static function (): void {
    $problems = static fn (array $floating): array => array_keys(Document::check(['floating' => $floating] + original())['problems']);
    $item = ['id' => 'a', 'name' => 'Mine', 'label' => 'Go'];
    same(['floating.items.0.url'], $problems(['items' => [$item + ['kind' => 'link']]]));
    same(['floating.items.0.items'], $problems(['items' => [$item + ['kind' => 'group']]]));
    same([], $problems(['items' => [$item + ['kind' => 'link', 'active' => false], ['id' => 'b'] + $item + ['kind' => 'call']]]), 'calls use the number from the settings');
    same(['floating.bars.0.texts', 'floating.bars.0.coupon_code'], $problems(['bars' => [['id' => 'b', 'name' => 'Bar', 'texts' => [], 'coupon_code' => 'NOSUCH']]]));
});

test('custom CSS cannot leave its place, load from elsewhere or run code', static function (): void {
    foreach ([
        '.a{color:red}</style><script>alert(1)</script>', '@import "x.css";', '@IMPORT url(/media/a.css);', '.a{background:url(//evil.example/a.png)}', '.a{background:url( "https://evil.example/a.png" )}',
        ".a{background:url('/media/../x')}", '.a{background:u\\72l(//evil.example)}', '.a{background:image-set("https://evil.example/a.png" 1x)}', '.a{content:"\\2f\\2f evil.example"}', '.a{width:expression(alert(1))}',
        '.a{background:url(javascript:alert(1))}', '.a{behavior:url(/media/x.htc)}', '.a{-moz-binding:url(/media/x.xml#y)}', '@charset "x";', '.a{background:url(data:text/html,x)}', '.a{x:url(/media/a.png" onload)}', "/* ' */ @import '//x';",
        '.a{background:image-set("https:/evil.example/a.png" 1x)}', ".a{background:image-set(\"https:\\\n//evil.example/a.png\" 1x)}", ".a{content:\"https:\\\n//evil.example\"}",
        '.a{background:-webkit-image-set(url(/media/a.png) 1x, "a.png" type("image/png") 1x, "https:evil.example" 2x)}',
    ] as $bad) {
        check(Css::check($bad)['error'] !== null, $bad);
    }
    foreach ([
        '', '.a{color:red}', '/* @import "https://x" </b> */ .a::after{content:"} url("}', '.a{background:url(/media/banners/a-1.webp) no-repeat, url("data:image/svg+xml;utf8,<svg/>")}', '.sm\\:flex{display:flex}',
        '@media (max-width: 600px){.a{color:var(--color-brand-600)}}', '@layer a, b; .a[href*="book"]{margin:0}', '.curl{color:red} .behaviour-x{color:red}', "@font-face{font-family:x;src:url(/fonts/x.woff2)}",
        '.a{background-image:image-set("/media/a.avif" type("image/avif") 1x, url(/media/a.png) 2x)}.b::after{content:"New: 5"}',
    ] as $good) {
        same(['error' => null, 'problem' => null], Css::check($good), $good);
    }
    same('Line 3: This { is never closed.', Css::check(".a{color:red}\n\n.b{color:red")['problem']);
    same(['Line 1: There is no { for this }', 'Line 2: This text has no end. Close it with "'], [Css::check('.a}')['problem'], Css::check("/*x*/\n.a{content:\"x}\n}")['problem']]);
    same('Line 2: ', substr(Css::check("a{}\n@import 'x';")['error'], 0, 8));

    $check = static fn (array $css): array => Document::check(['css' => $css] + original());
    same([['css.tablet' => 'Line 1: This { is never closed.'], ".a{\n}"], [$check(['tablet' => '.a{'])['problems'], $check(['all' => "\r\n.a{\r\n}\n"])['doc']['css']['all']]);
    same(['css'], array_keys(refused(['css' => ['all' => str_repeat('.a{} ', 6000), 'phone' => str_repeat('.a{} ', 6000)]] + original())));
    same('', Document::complete(['css' => ['all' => '@import "x";']] + original())['css']['all'], 'a stored document never shows it either');
});
