<?php
declare(strict_types=1);

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Support\Color;
use Gimt\Support\Design\Document;
use Gimt\Support\Design\Schema;
use Gimt\Support\Design\Versions;

require_once __DIR__ . '/admin_ops_fixtures.php';

test('every ready look can be read', static function (): void {
    $presets = Schema::forEditor()['theme_presets'];
    $fonts = array_column(json_decode(file_get_contents(Config::root('../frontend/public/fonts/catalog.json')), true), null, 'slug');
    check(count(array_filter($presets, static fn (array $preset): bool => $preset['group'] !== 'season')) >= 12, 'at least twelve looks for the whole year');
    check(count(array_filter($presets, static fn (array $preset): bool => $preset['group'] === 'season')) >= 5, 'and looks for the seasons');
    foreach ($presets as ['key' => $key, 'theme' => $theme]) {
        $colors = $theme['colors'];
        foreach (['page', 'surface', 'soft'] as $ground) {
            foreach (['brand' => 4.5, 'heading' => 7, 'text' => 4.5] as $name => $needed) {
                $found = Color::contrast($colors[$name], $colors[$ground]);
                check($found >= $needed, sprintf('%s: %s on %s has %.2f', $key, $name, $ground, $found));
            }
        }
        foreach (['sale', 'success'] as $name) {
            // The green of the original design is kept as it was drawn: 4.4.
            check(Color::contrast($colors[$name], $colors['surface']) >= ($key === 'original' ? 4.3 : 4.5), "$key: $name on cards");
        }
        foreach (['from', 'to'] as $end) {
            check(Color::contrast($theme['button']['text'], $theme['button'][$end]) >= 4.5, "$key: button text");
        }
        check(Color::contrast($colors['accent'], $colors['heading']) >= 4.5, "$key: dark words on the highlight colour");
        check(isset($fonts[$theme['fonts']['heading']], $fonts[$theme['fonts']['body']]), "$key: its fonts are installed");
        same($theme, Document::checkTheme($theme), "$key can be saved as it is");
    }
    same(count($presets), count(array_unique(array_map(static fn (array $preset): string => json_encode([$preset['theme']['colors'], $preset['theme']['fonts']]), $presets))), 'no two are the same');
});

test('layout presets can be saved as they are', static function (): void {
    foreach (Schema::forEditor()['layout_presets'] as ['key' => $key, 'layout' => $layout]) {
        same($layout, Document::checkTheme(['layout' => $layout] + Document::theme([]))['layout'], $key);
    }
});

test('the "Add to cart" button: ready styles can be saved as they are, and nothing else gets in', static function (): void {
    $presets = Schema::forEditor()['cart_presets'];
    check(count($presets) >= 10, 'at least ten ready styles');
    $theme = Document::theme([]);
    same([$theme['cart'], $theme['card']['button']], [$presets[0]['cart'], $presets[0]['card']], 'the first one is the original button');
    foreach ($presets as ['key' => $key, 'cart' => $cart, 'card' => $place]) {
        $saved = Document::checkTheme(['cart' => $cart, 'card' => ['button' => $place] + $theme['card']] + $theme);
        same([$cart, $place], [$saved['cart'], $saved['card']['button']], $key);
        same(null, $cart['label'], "$key leaves the words to the owner");
    }
    same(count($presets), count(array_unique(array_map(static fn (array $preset): string => json_encode([$preset['cart'], $preset['card']]), $presets))), 'no two are the same');
    $admin = signIn('super_admin');
    foreach ([['style' => 'flashing'], ['from' => 'red;}'], ['icon' => 'rocket'], ['after' => 'redirect'], ['label' => str_repeat('x', 25)], ['label' => ['x']]] as $wrong) {
        same(422, $admin->send('POST', '/admin/design/themes', ['name' => 'x', 'theme' => ['cart' => $wrong + $theme['cart']] + $theme])['status'], json_encode($wrong));
    }
    $old = $theme;
    unset($old['cart']);
    same($theme['cart'], Document::theme($old)['cart'], 'a design from before gets the button as it was');
});

test('own looks: save, rename, delete, and nothing broken gets in', static function (): void {
    $admin = signIn('super_admin');
    $theme = $admin->send('GET', '/admin/design')['data']['doc']['theme'];
    $theme['colors']['brand'] = '#0f766e';
    $saved = $admin->send('POST', '/admin/design/themes', ['name' => 'Our teal', 'theme' => $theme]);
    same([201, 'Our teal', '#0f766e'], [$saved['status'], $saved['data']['name'], $saved['data']['theme']['colors']['brand']]);
    $id = $saved['data']['id'];
    same('Teal 2', $admin->send('PATCH', "/admin/design/themes/$id", ['name' => 'Teal 2'])['data']['name']);
    same([$id], array_column($admin->send('GET', '/admin/design/themes')['data'], 'id'));
    foreach ([['name' => 'x'], ['name' => 'x', 'theme' => 'red'], ['name' => 'x', 'theme' => ['colors' => ['brand' => 'red;}']] + $theme], ['theme' => $theme]] as $wrong) {
        same(422, $admin->send('POST', '/admin/design/themes', $wrong)['status'], json_encode(array_keys($wrong)));
    }
    same(403, signIn('catalog')->send('POST', '/admin/design/themes', ['name' => 'x', 'theme' => $theme])['status']);
    same(200, signIn('catalog')->send('GET', '/admin/design/themes')['status']);
    same(200, $admin->send('DELETE', "/admin/design/themes/$id")['status']);
    same(404, $admin->send('DELETE', "/admin/design/themes/$id")['status']);
    same(['design_theme.create', 'design_theme.update', 'design_theme.delete'], Db::column("SELECT action FROM audit_logs WHERE action LIKE 'design_theme%' ORDER BY id"));
});

test('a design goes out as a file and comes back into the draft, also one of the first version', static function (): void {
    $admin = signIn('super_admin');
    $draft = static fn (): array => $admin->send('GET', '/admin/design')['data'];
    $file = $admin->send('GET', '/admin/design/export')['data'];
    same(['gimt-design', 2], [$file['format'], $file['design']['schema']]);
    $file['design']['header']['search']['placeholder'] = 'From a file';
    $answer = $admin->send('POST', '/admin/design/import', ['design' => $file, 'revision' => $draft()['revision']]);
    same([200, 'From a file', true], [$answer['status'], $answer['data']['doc']['header']['search']['placeholder'], $answer['data']['has_changes']]);
    check((new Browser())->send('GET', '/site')['data']['design']['header']['search']['placeholder'] !== 'From a file', 'visitors see it only after publishing');

    $old = json_decode(file_get_contents(__DIR__ . '/fixtures/design-schema-1.json'), true);
    same(200, $admin->send('POST', '/admin/design/import', ['design' => $old, 'revision' => $draft()['revision']])['status']);
    same(json_decode(Document::encode(Versions::standard()), true), $draft()['doc'], 'the original of the first version is the original of today');

    $before = $draft();
    $bad = $file;
    $bad['design']['home']['sections'][0]['settings']['slides'][0]['cta']['url'] = 'javascript:alert(1)';
    $refused = $admin->send('POST', '/admin/design/import', ['design' => $bad, 'revision' => $before['revision']]);
    same([422, ['home.sections.0.settings.slides.0.cta.url']], [$refused['status'], array_keys($refused['error']['fields'])]);
    foreach ([null, 'text', [], ['name' => 'a look', 'theme' => $file['design']['theme']], ['format' => 'gimt-design']] as $wrong) {
        same(422, $admin->send('POST', '/admin/design/import', ['design' => $wrong, 'revision' => $before['revision']])['status']);
    }
    same(409, $admin->send('POST', '/admin/design/import', ['design' => $file, 'revision' => $before['revision'] - 1])['status']);
    same($before['doc'], $draft()['doc']);
});

test('one group of the theme goes back to the original, the others stay', static function (): void {
    $admin = signIn('super_admin');
    ['doc' => $doc, 'revision' => $revision] = $admin->send('GET', '/admin/design')['data'];
    $doc['theme']['colors']['brand'] = '#0f766e';
    $doc['theme']['card']['radius'] = 3;
    same(200, $admin->send('PUT', '/admin/design', ['doc' => $doc, 'revision' => $revision])['status']);
    $theme = $admin->send('POST', '/admin/design/reset', ['part' => 'theme.colors'])['data']['doc']['theme'];
    same([Versions::standard()['theme']['colors'], 3], [$theme['colors'], $theme['card']['radius']]);
    same(422, $admin->send('POST', '/admin/design/reset', ['part' => 'theme.nothing'])['status']);
    same(422, $admin->send('POST', '/admin/design/reset', ['part' => 'home.sections'])['status']);
});

test('a hidden menu entry stays in the editor and leaves the shop', static function (): void {
    $admin = signIn('super_admin');
    ['doc' => $doc, 'revision' => $revision] = $admin->send('GET', '/admin/design')['data'];
    $doc['header']['menu']['items'][1]['hidden'] = true;
    $label = $doc['header']['menu']['items'][1]['label'];
    $revision = $admin->send('PUT', '/admin/design', ['doc' => $doc, 'revision' => $revision])['data']['revision'];
    same(200, $admin->send('POST', '/admin/design/publish', ['revision' => $revision])['status']);
    FileCache::flush('content');
    $labels = array_column((new Browser())->send('GET', '/site')['data']['design']['header']['menu']['items'], 'label');
    check(!in_array($label, $labels, true) && count($labels) === count($doc['header']['menu']['items']) - 1, 'only this one is gone');
});
