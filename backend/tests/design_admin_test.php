<?php
declare(strict_types=1);

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Support\Design\Document;
use Gimt\Support\Design\Versions;

require_once __DIR__ . '/admin_ops_fixtures.php';

$admin = signIn('super_admin');
$state = static fn (): array => $admin->send('GET', '/admin/design')['data'];
$save = static fn (array $doc, int $revision): array => $admin->send('PUT', '/admin/design', ['doc' => $doc, 'revision' => $revision]);
$publish = static fn (int $revision, ?string $note = null): array => $admin->send('POST', '/admin/design/publish', ['revision' => $revision, 'note' => $note]);
/** Saves the draft after $change has worked on it. */
$edit = static function (callable $change) use ($state, $save): array {
    ['doc' => $doc, 'revision' => $revision] = $state();
    $change($doc);
    $answer = $save($doc, $revision);
    same(200, $answer['status'], json_encode($answer['error']));
    return $answer['data'];
};
$actions = static fn (): array => Db::column("SELECT action FROM audit_logs WHERE action LIKE 'design%' ORDER BY id");

test('a new shop starts with the original design, published', static function () use ($admin, $state): void {
    $first = $state();
    same([1, false, null], [$first['revision'], $first['has_changes'], $first['saved_by']]);
    check($first['published_at'] !== null, 'it is live');
    same(json_decode(Document::encode(Versions::standard()), true), $first['doc']);
    same(['draft', 'published'], Db::column('SELECT status FROM design_versions ORDER BY status + 0'));
    $versions = $admin->send('GET', '/admin/design/versions')['data'];
    same([true, null], [$versions[0]['is_live'], $versions[0]['note']]);
    same('{}', json_encode(json_decode($admin->send('GET', '/admin/design/popup-stats')['response']->content())->data), 'an object, not a list');
});

test('a save on an old revision is refused and changes nothing', static function () use ($state, $save): void {
    ['doc' => $doc, 'revision' => $revision] = $state();
    $doc['header']['search']['placeholder'] = 'Search here';
    $answer = $save($doc, $revision);
    same([200, $revision + 1, true, []], [$answer['status'], $answer['data']['revision'], $answer['data']['has_changes'], $answer['data']['problems']]);
    same('Super_admin 1', $answer['data']['saved_by']);
    check(!isset($answer['data']['doc']), 'the document is not sent back');
    $doc['header']['search']['placeholder'] = 'From an old window';
    $late = $save($doc, $revision);
    same([409, 'conflict'], [$late['status'], $late['error']['code']]);
    same('Search here', $state()['doc']['header']['search']['placeholder']);
    $doc['header']['search']['placeholder'] = 'Search here';
    same($revision + 1, $save($doc, $revision + 1)['data']['revision'], 'saving the same again is no change');
});

test('a document that cannot be saved says where', static function () use ($admin, $state, $save): void {
    ['doc' => $doc, 'revision' => $revision] = $state();
    $doc['home']['sections'][0]['settings']['slides'][1]['cta']['url'] = 'javascript:alert(1)';
    $doc['footer']['columns'][3]['links'][0]['label'] = str_repeat('x', 200);
    $answer = $save($doc, $revision);
    same([422, ['footer.columns.3.links.0.label', 'home.sections.0.settings.slides.1.cta.url']], [$answer['status'], array_keys($answer['error']['fields'])]);
    same($revision, $state()['revision']);
    same(422, $admin->send('PUT', '/admin/design', ['doc' => Versions::standard()])['status'], 'the revision is needed');
    same(422, $admin->send('PUT', '/admin/design', ['revision' => $revision])['status']);
    $doc = Versions::standard();
    $doc['hi'] = array_combine(array_map(static fn (int $i): string => "Text $i", range(1, 1100)), array_fill(0, 1100, str_repeat('अ', 700)));
    same(['doc'], array_keys($save($doc, $revision)['error']['fields']), 'larger than 2 MB');
});

test('publishing needs finished content, keeps the old version and writes who did it', static function () use ($admin, $state, $edit, $publish, $actions): void {
    $visitor = new Browser();
    same('Search for Books, E-books, Stationery, Exams, Courses...', $visitor->send('GET', '/site')['data']['design']['header']['search']['placeholder'], 'a draft is not live');
    $revision = $edit(static function (array &$doc): void {
        $doc['home']['sections'][0]['settings']['slides'][0]['title'] = '';
    })['revision'];
    $answer = $publish($revision);
    same([422, ['home.sections.0.settings.slides.0.title']], [$answer['status'], array_keys($answer['error']['fields'])]);
    $revision = $edit(static function (array &$doc): void {
        $doc['home']['sections'][0]['settings']['slides'][0]['title'] = 'Hello';
    })['revision'];
    same(409, $publish($revision - 1)['status']);
    $answer = $publish($revision, 'New greeting');
    same([200, false], [$answer['status'], $answer['data']['has_changes']]);
    same(['Search here', 'Hello'], [$visitor->send('GET', '/site')['data']['design']['header']['search']['placeholder'], $visitor->send('GET', '/home')['data']['sections'][0]['settings']['slides'][0]['title']]);
    $versions = $admin->send('GET', '/admin/design/versions')['data'];
    same([['New greeting', true], [null, false]], array_map(static fn (array $v): array => [$v['note'], $v['is_live']], $versions));
    same(200, $publish($revision)['status']);
    same(2, count($admin->send('GET', '/admin/design/versions')['data']), 'publishing without changes adds no version');
    same(['design.publish'], $actions());
    same('Published the design: New greeting', Db::value("SELECT summary FROM audit_logs WHERE action = 'design.publish'"));
});

test('versions can be looked at and taken back, the draft can be discarded', static function () use ($admin, $state, $edit, $publish, $actions): void {
    [$live, $first] = array_column($admin->send('GET', '/admin/design/versions')['data'], 'id');
    $old = $admin->send('GET', "/admin/design/versions/$first")['data'];
    same([$first, false, json_decode(Document::encode(Versions::standard()), true)], [$old['id'], $old['is_live'], $old['doc']]);
    $draft = Db::value("SELECT id FROM design_versions WHERE status = 'draft'");
    same([404, 404, 404], [$admin->send('GET', "/admin/design/versions/$draft")['status'], $admin->send('POST', "/admin/design/versions/$draft/restore")['status'], $admin->send('POST', '/admin/design/versions/99999/restore')['status']]);

    $before = $state()['revision'];
    $restored = $admin->send('POST', "/admin/design/versions/$first/restore")['data'];
    same([$before + 1, true, $old['doc']], [$restored['revision'], $restored['has_changes'], $restored['doc']]);
    same('Hello', (new Browser())->send('GET', '/home')['data']['sections'][0]['settings']['slides'][0]['title'], 'the shop stays as it is until it is published');
    $discarded = $admin->send('POST', '/admin/design/discard')['data'];
    same([false, 'Hello'], [$discarded['has_changes'], $discarded['doc']['home']['sections'][0]['settings']['slides'][0]['title']]);
    same(['design.publish', 'design.restore', 'design.discard'], $actions());
});

test('going back does not throw away what somebody else has saved in the meantime', static function () use ($admin, $state, $edit): void {
    $ben = $state()['revision'];
    $anna = $edit(static fn (array &$doc): string => $doc['offers']['title'] = 'Offers by Anna')['revision'];
    $first = array_last($admin->send('GET', '/admin/design/versions')['data'])['id'];
    foreach (['/admin/design/discard' => [], '/admin/design/reset' => ['part' => 'all'], "/admin/design/versions/$first/restore" => []] as $path => $body) {
        same([409, 'conflict'], [($answer = $admin->send('POST', $path, ['revision' => $ben] + $body))['status'], $answer['error']['code']], $path);
        same('Offers by Anna', $state()['doc']['offers']['title'], $path);
    }
    same(200, $admin->send('POST', '/admin/design/discard', ['revision' => $anna])['status']);
});

test('one part or everything goes back to the original', static function () use ($admin, $edit): void {
    $edit(static function (array &$doc): void {
        $doc['theme']['colors']['brand'] = '#112233';
        $doc['footer']['copyright'] = 'Mine';
        $doc['floating']['items'][0]['active'] = true;
        $doc['pages'] = [['id' => 'sale', 'slug' => 'sale', 'title' => 'Sale', 'sections' => [['id' => 'hero', 'type' => 'spacer', 'settings' => []]]]];
        $doc['home']['sections'] = [['id' => 'mine', 'type' => 'spacer', 'settings' => []]];
    });
    $reset = static fn (string $part): array => $admin->send('POST', '/admin/design/reset', ['part' => $part]);
    same(['#6d28d9', 'Mine'], [($doc = $reset('theme')['data']['doc'])['theme']['colors']['brand'], $doc['footer']['copyright']]);
    $doc = $reset('home')['data']['doc'];
    same([19, 'hero', 'Mine'], [count($doc['home']['sections']), $doc['home']['sections'][0]['id'], $doc['footer']['copyright']]);
    check($doc['pages'][0]['sections'][0]['id'] !== 'hero', 'ids stay unique');
    $doc = $reset('all')['data']['doc'];
    same(['© {year} {store_name}', false, 1], [$doc['footer']['copyright'], $doc['floating']['items'][0]['active'], count($doc['pages'])]);
    same(422, $reset('popups')['status']);
    $edit(static function (array &$doc): void {
        $doc['floating']['bars'] = [];
        $doc['css']['all'] = '.a{}';
        $doc['offers']['title'] = 'Mine';
    });
    same([1, '.a{}'], [count(($doc = $reset('floating')['data']['doc'])['floating']['bars']), $doc['css']['all']]);
    same(['', 'Mine'], [($doc = $reset('css')['data']['doc'])['css']['all'], $doc['offers']['title']]);
    check($reset('offers')['data']['doc']['offers']['title'] !== 'Mine', 'the offers page too');
    $admin->send('POST', '/admin/design/discard');
});

test('fifty earlier versions are kept', static function () use ($admin, $edit, $publish): void {
    $doc = Document::encode(Versions::published());
    Db::insertMany('design_versions', array_map(static fn (int $i): array => ['status' => 'archived', 'doc' => $doc, 'note' => "Old $i", 'published_at' => '2026-01-01 10:00:00'], range(1, 60)));
    $publish($edit(static function (array &$doc): void {
        $doc['floating']['items'][0]['active'] = true;
    })['revision']);
    $versions = $admin->send('GET', '/admin/design/versions')['data'];
    same([51, true, 'Old 60'], [count($versions), $versions[0]['is_live'], $versions[1]['note'] ?? $versions[2]['note']]);
});

test('the preview gets data for hidden, scheduled and unfinished sections', static function () use ($admin): void {
    $product = makeProduct(['name' => 'Atlas', 'is_bestseller' => 1]);
    $resolve = static fn (mixed $sections): array => $admin->send('POST', '/admin/design/resolve', ['sections' => $sections]);
    $rail = ['id' => 'rail', 'type' => 'products', 'hidden' => true, 'starts_at' => '2999-01-01T00:00', 'settings' => ['title' => ['typing'], 'source' => ['type' => 'manual', 'ids' => [$product]]]];
    $tabs = ['id' => 'tabs', 'type' => 'bestsellers', 'settings' => ['tabs' => [['id' => 'a', 'label' => '', 'source' => ['type' => 'bestsellers']]]]];
    $data = $resolve([$rail, $tabs, ['id' => 'gap', 'type' => 'spacer', 'settings' => []]])['data'];
    same([['Atlas'], ['Atlas'], []], [array_column($data['rail']['products'], 'name'), array_column($data['tabs']['tabs']['a'], 'name'), $data['gap']]);
    same([200, '{"data":{},"meta":{}}'], [$resolve([])['status'], $resolve('x')['response']->content()]);
    $empty = $resolve([['settings' => ['tabs' => []]] + $tabs])['response']->content();
    check(str_contains($empty, '"tabs":{}'), "tabs is an object: $empty");
});

test('sections and popups can be kept as blocks', static function () use ($admin): void {
    $blocks = '/admin/design/blocks';
    $section = ['type' => 'faq', 'settings' => ['title' => 'Questions', 'items' => [['id' => 'a', 'question' => 'Q?', 'answer' => 'A']]]];
    $saved = $admin->send('POST', $blocks, ['name' => 'My questions', 'kind' => 'section', 'data' => $section]);
    same([201, 'faq', 'Questions', 'contained'], [$saved['status'], $saved['data']['data']['type'], $saved['data']['data']['settings']['title'], $saved['data']['data']['style']['width']]);
    check(!isset($saved['data']['data']['id']), 'a block has no id');
    $popup = $admin->send('POST', $blocks, ['name' => 'Offer', 'kind' => 'popup', 'data' => ['name' => 'Offer', 'title' => 'Hi']])['data'];
    same(['popup', 'zoom'], [$popup['kind'], $popup['data']['entrance']]);
    same(['Offer', 'My questions'], array_reverse(array_column($admin->send('GET', $blocks)['data'], 'name')));
    $bad = $admin->send('POST', $blocks, ['name' => 'Bad', 'kind' => 'section', 'data' => ['settings' => ['title' => 5]] + $section]);
    same([422, ['data.settings.title']], [$bad['status'], array_keys($bad['error']['fields'])]);
    same([422, 422, 422], array_map(static fn (array $body): int => $admin->send('POST', $blocks, $body)['status'], [['name' => 'x', 'kind' => 'page'], ['name' => 'x', 'kind' => 'section'], ['kind' => 'section', 'data' => $section]]));
    $renamed = $admin->send('PUT', "$blocks/{$saved['data']['id']}", ['name' => 'Help'])['data'];
    same(['Help', 'Questions'], [$renamed['name'], $renamed['data']['settings']['title']]);
    same([200, 404], [$admin->send('DELETE', "$blocks/{$popup['id']}")['status'], $admin->send('DELETE', "$blocks/{$popup['id']}")['status']]);
});

test('what an earlier version has stored or an old editor window sends is brought up to date', static function () use ($admin, $state): void {
    $blocks = '/admin/design/blocks';
    $gap = ['type' => 'spacer', 'settings' => ['height' => 20]];
    $devices = static fn (array $body): string => $admin->send('POST', $blocks, ['name' => 'Gap', 'kind' => 'section'] + $body)['data']['data']['devices'];
    same(['phone', 'desktop', 'desktop_tablet'], [$devices(['data' => ['devices' => 'mobile'] + $gap]), $devices(['data' => ['devices' => 'desktop'] + $gap, 'schema' => 2]), $devices(['data' => ['devices' => 'desktop'] + $gap])]);
    $old = Db::insert('design_blocks', ['name' => 'Old', 'kind' => 'section', 'doc' => ['devices' => 'desktop'] + $gap]);
    same('desktop_tablet', array_find($admin->send('GET', $blocks)['data'], static fn (array $block): bool => $block['id'] === $old)['data']['devices']);
    same('desktop_tablet', $admin->send('PUT', "$blocks/$old", ['name' => 'Older'])['data']['data']['devices'], 'a new name does not change it');
    Db::exec("DELETE FROM design_blocks WHERE name IN ('Gap', 'Older')");

    $doc = json_decode(file_get_contents(__DIR__ . '/fixtures/design-schema-1.json'), true);
    $doc['widgets']['back_to_top'] = true;
    $saved = $admin->send('PUT', '/admin/design', ['doc' => $doc, 'revision' => $state()['revision']]);
    same([200, 2, true], [$saved['status'], ($now = $state()['doc'])['schema'], $now['floating']['items'][0]['active']]);
    Db::exec("UPDATE design_versions SET doc = ? WHERE status = 'draft'", [json_encode($doc)]);
    same($now, $state()['doc'], 'a stored one is read the same way');
    $admin->send('POST', '/admin/design/discard');
});

test('the design follows new addresses, and what it shows cannot be deleted', static function () use ($admin, $state, $edit, $publish): void {
    $category = $admin->send('POST', '/admin/categories', ['name' => 'Maps', 'slug' => 'maps', 'is_active' => true])['data'];
    $picks = $admin->send('POST', '/admin/collections', ['name' => 'Picks', 'slug' => 'picks', 'mode' => 'manual', 'product_ids' => [], 'is_active' => true])['data'];
    $file = 'banners/used.webp';
    is_dir(Config::media('banners')) || mkdir(Config::media('banners'), recursive: true);
    file_put_contents(Config::media($file), 'picture');
    $media = Db::insert('media', ['path' => $file, 'original_name' => 'used.webp', 'width' => 1, 'height' => 1, 'size_bytes' => 1]);
    $inText = Db::insert('media', ['path' => 'pages/text.webp', 'original_name' => 'text.webp', 'width' => 1, 'height' => 1, 'size_bytes' => 1]);
    $revision = $edit(static function (array &$doc) use ($file): void {
        $doc['header']['menu']['items'][] = ['id' => 'maps', 'label' => 'Maps', 'url' => '/category/maps', 'kind' => 'category', 'slug' => 'maps'];
        $doc['home']['sections'] = [
            ['id' => 'rail', 'type' => 'products', 'settings' => ['title' => 'Picks', 'source' => ['type' => 'collection', 'slug' => 'picks'], 'view_all' => ['label' => 'All', 'url' => '/collection/picks?sort=newest#top']]],
            ['id' => 'sub', 'type' => 'buttons', 'settings' => ['buttons' => [['id' => 'b', 'label' => 'World', 'url' => '/category/maps/world', 'style' => 'primary'], ['id' => 'c', 'label' => 'Not this', 'url' => '/blog/maps', 'style' => 'primary']]]],
            ['id' => 'pic', 'type' => 'image_banner', 'settings' => ['image' => "/media/$file"]],
            ['id' => 'text', 'type' => 'rich_text', 'settings' => ['html' => '<p><img src="/media/pages/text.webp" alt="x"></p>']],
        ];
    })['revision'];
    $admin->send('POST', '/admin/design/blocks', ['name' => 'Rail', 'kind' => 'section', 'data' => ['type' => 'products', 'settings' => ['source' => ['type' => 'category', 'slug' => 'maps']]]]);
    same(200, $publish($revision)['status']);

    same([409, 409, 409, 409], [
        $admin->send('DELETE', "/admin/categories/{$category['id']}")['status'], $admin->send('DELETE', "/admin/collections/{$picks['id']}")['status'],
        $admin->send('DELETE', "/admin/media/$media")['status'], $admin->send('DELETE', "/admin/media/$inText")['status'],
    ]);
    same('The design of your shop shows this image. Choose another image there first.', $admin->send('DELETE', "/admin/media/$media")['error']['message']);

    $admin->send('PUT', "/admin/categories/{$category['id']}", ['slug' => 'atlases'] + $category);
    $admin->send('PUT', "/admin/collections/{$picks['id']}", ['slug' => 'favourites'] + $picks);
    foreach ([$state()['doc'], (new Browser())->send('GET', '/site')['data']['design'] + ['home' => (new Browser())->send('GET', '/home')['data']]] as $doc) {
        $entry = array_last($doc['header']['menu']['items']);
        $sections = array_column($doc['home']['sections'], 'settings', 'id');
        same(['atlases', '/category/atlases', 'favourites', '/collection/favourites?sort=newest#top', '/category/atlases/world', '/blog/maps'], [
            $entry['slug'], $entry['url'], $sections['rail']['source']['slug'], $sections['rail']['view_all']['url'], $sections['sub']['buttons'][0]['url'], $sections['sub']['buttons'][1]['url'],
        ]);
    }
    same(['atlases', $revision + 2, false], [array_last($admin->send('GET', '/admin/design/blocks')['data'])['data']['settings']['source']['slug'], $state()['revision'], $state()['has_changes']]);
    same(409, $admin->send('PUT', '/admin/design', ['doc' => $state()['doc'], 'revision' => $revision])['status'], 'an open editor has to load the new links');

    $publish($edit(static fn (array &$doc): array => $doc['home']['sections'] = [['id' => 'gap', 'type' => 'spacer', 'settings' => []]])['revision']);
    same(200, $admin->send('DELETE', "/admin/media/$media")['status'], 'an earlier version does not keep a picture');
    $earlier = $admin->send('GET', '/admin/design/versions')['data'][1]['id'];
    $restored = $admin->send('POST', "/admin/design/versions/$earlier/restore")['data'];
    same(['home.sections.2.settings.image' => 'This picture was deleted. Choose another one.'], $publish($restored['revision'])['error']['fields']);
});

test('nothing the shop links to is hidden or deleted, and page rules of popups follow a new address', static function () use ($admin, $state, $edit, $publish): void {
    $admin->send('POST', '/admin/design/discard');
    $add = static function (string $path, array $row) use ($admin): array {
        $answer = $admin->send('POST', "/admin/$path", $row + ['is_active' => true]);
        same(201, $answer['status'], "{$row['slug']} " . json_encode($answer['error']));
        return $answer['data'];
    };
    [$menu, $tile, $inText, $rule] = array_map(static fn (string $slug): array => $add('categories', ['name' => ucfirst($slug), 'slug' => $slug]), ['in-menu', 'on-tile', 'in-text', 'old-books']);
    $picks = $add('collections', ['name' => 'Linked', 'slug' => 'linked', 'mode' => 'manual', 'product_ids' => []]);
    $brand = $add('brands', ['kind' => 'brand', 'name' => 'Camlin', 'slug' => 'camlin']);
    $rail = static fn (string $url): array => ['id' => 'to-' . basename(strtok($url, '?')), 'type' => 'buttons', 'settings' => ['buttons' => [['id' => 'b', 'label' => 'Go', 'url' => $url, 'style' => 'primary']]]];
    $change = static function (array &$doc) use ($rail): void {
        $doc['header']['menu']['items'][] = ['id' => 'in-menu', 'label' => 'x', 'url' => '/shop', 'kind' => 'category', 'slug' => 'in-menu'];
        $doc['home']['sections'] = [$rail('/category/on-tile?sort=newest'), $rail('/collection/linked'), $rail('/brand/camlin'), ['id' => 'text', 'type' => 'rich_text', 'settings' => ['html' => '<p><a href="/category/in-text">x</a></p>']]];
        $doc['popups'] = [['id' => 'rules', 'name' => 'x', 'title' => 'x', 'show_on' => ['/category/old-books', '/blog/old-books', '/'], 'hide_on' => ['/category/old-books/']]];
    };
    same(200, $publish($edit($change)['revision'])['status']);
    foreach (['categories' => [$menu, $tile, $inText], 'collections' => [$picks], 'brands' => [$brand]] as $path => $rows) {
        foreach ($rows as $row) {
            $hidden = $admin->send('PUT', "/admin/$path/{$row['id']}", ['is_active' => false] + $row);
            same([409, 409], [$hidden['status'], $admin->send('DELETE', "/admin/$path/{$row['id']}")['status']], $row['slug']);
            check(str_contains($hidden['error']['message'], 'visual editor'), $hidden['error']['message']);
            same(200, $admin->send('PUT', "/admin/$path/{$row['id']}", ['name' => "{$row['name']} 2"] + $row)['status'], 'other changes are free');
        }
    }
    same(200, $admin->send('PUT', "/admin/categories/{$rule['id']}", ['slug' => 'new-books'] + $rule)['status']);
    same([['/category/new-books', '/blog/old-books', '/'], ['/category/new-books/']], [($popup = $state()['doc']['popups'][0])['show_on'], $popup['hide_on']]);
    same(200, $admin->send('PUT', "/admin/categories/{$rule['id']}", ['slug' => 'new-books', 'is_active' => false] + $rule)['status'], 'a page rule leads nowhere');
});

test('a version that brings back links to deleted or hidden entries says so', static function () use ($admin, $state, $edit, $publish): void {
    $add = static fn (string $path, string $slug): array => $admin->send('POST', "/admin/$path", ['name' => ucfirst($slug), 'slug' => $slug, 'is_active' => true] + ($path === 'collections' ? ['mode' => 'manual', 'product_ids' => []] : []))['data'];
    [$globes, $flags, $hidden, $gifts] = [$add('categories', 'globes'), $add('categories', 'flags'), $add('categories', 'pennants'), $add('collections', 'gifts')];
    $publish($edit(static function (array &$doc): void {
        $doc['header']['menu']['items'] = [['id' => 'globes', 'label' => 'Globes', 'url' => '/category/globes', 'kind' => 'category', 'slug' => 'globes'], ['id' => 'pennants', 'label' => 'x', 'url' => '/category/pennants', 'kind' => 'link', 'slug' => null, 'hidden' => true]];
        $doc['offers']['banners'] = [];
        $doc['home']['sections'] = [
            ['id' => 'rail', 'type' => 'products', 'settings' => ['title' => 'x', 'source' => ['type' => 'collection', 'slug' => 'gifts']]],
            ['id' => 'text', 'type' => 'rich_text', 'settings' => ['html' => '<p><a href="/category/flags?sort=newest">x</a> <a href="/shop">y</a></p>']],
        ];
    })['revision']);
    $publish($edit(static function (array &$doc): void {
        $doc['header']['menu']['items'] = [];
        $doc['home']['sections'] = [['id' => 'gap', 'type' => 'spacer', 'settings' => []]];
    })['revision']);
    $earlier = $admin->send('GET', '/admin/design/versions')['data'][1]['id'];
    $gone = static fn (): array => $admin->send('POST', "/admin/design/versions/$earlier/restore")['data']['gone'];
    same([], $gone(), 'everything is still there');
    $admin->send('POST', '/admin/design/discard');
    foreach (["categories/{$globes['id']}", "categories/{$hidden['id']}", "collections/{$gifts['id']}"] as $path) {
        same(200, $admin->send('DELETE', "/admin/$path")['status'], $path);
    }
    same(200, $admin->send('PUT', "/admin/categories/{$flags['id']}", ['is_active' => false] + $flags)['status']);
    $expected = ['header.menu.items.0.url' => 'The category “globes” was deleted or is hidden.', 'home.sections.0.settings.source' => 'The collection “gifts” was deleted or is hidden.', 'home.sections.1.settings.html' => 'The category “flags” was deleted or is hidden.'];
    $found = $gone();
    ksort($found);
    same($expected, $found);
    same('{}', json_encode(json_decode($admin->send('POST', '/admin/design/discard')['response']->content())->data->gone), 'an object, not a list');
});

test('a popup keeps to coupons that exist', static function () use ($admin, $state, $edit, $publish): void {
    $offer = static fn (string $code): callable => static function (array &$doc) use ($code): void {
        $doc['popups'] = [['id' => 'offer', 'name' => 'x', 'title' => 'x', 'coupon_code' => $code]];
    };
    $draft = $edit($offer('NOSUCHCODE'));
    same(['popups.0.coupon_code'], array_keys($draft['problems']));
    same([422, ['popups.0.coupon_code']], [($answer = $publish($draft['revision']))['status'], array_keys($answer['error']['fields'])]);
    $coupon = $admin->send('POST', '/admin/coupons', ['code' => 'LIVE10', 'title' => 'x', 'type' => 'percent', 'value' => 10, 'is_active' => true])['data'];
    same(200, $publish($edit($offer('LIVE10'))['revision'])['status']);
    $live = static fn (): array => array_column((new Browser())->send('GET', '/site')['data']['design']['popups'], 'coupon_code');
    same([['LIVE10'], 409], [$live(), $admin->send('DELETE', "/admin/coupons/{$coupon['id']}")['status']]);
    $change = static fn (array $values): int => $admin->send('PUT', "/admin/coupons/{$coupon['id']}", $values + $coupon)['status'];
    same([200, 'LIVE20', ['LIVE20']], [$change(['code' => 'LIVE20']), $state()['doc']['popups'][0]['coupon_code'], $live()], 'a new code reaches the popup');
    foreach ([['is_active' => false], ['ends_at' => date('Y-m-d H:i:s', time() - 60), 'starts_at' => null], ['starts_at' => date('Y-m-d H:i:s', time() + 3600)]] as $off) {
        same([200, []], [$change(['code' => 'LIVE20'] + $off), $live()], 'nobody is offered a code that does not work: ' . json_encode($off));
    }
    $publish($edit(static fn (array &$doc): array => $doc['popups'] = [])['revision']);
    same(200, $admin->send('DELETE', "/admin/coupons/{$coupon['id']}")['status']);
});

test('only staff who look after content can change the design', static function (): void {
    $calls = [
        ['GET', '/admin/design'], ['GET', '/admin/design/versions'], ['GET', '/admin/design/versions/1'], ['GET', '/admin/design/popup-stats'], ['GET', '/admin/design/blocks'], ['POST', '/admin/design/resolve'],
        ['PUT', '/admin/design'], ['POST', '/admin/design/publish'], ['POST', '/admin/design/discard'], ['POST', '/admin/design/reset'], ['POST', '/admin/design/versions/1/restore'],
        ['POST', '/admin/design/blocks'], ['PUT', '/admin/design/blocks/1'], ['DELETE', '/admin/design/blocks/1'],
    ];
    $statuses = static fn (Browser $browser): array => array_unique(array_map(static fn (array $call): int => $browser->send($call[0], $call[1], $call[0] === 'GET' ? null : ['x' => 1])['status'], $calls));
    same([401], $statuses(new Browser()));
    same([401], $statuses(signIn('customer', Gimt\Support\Auth::STORE)));
    foreach (require Config::root('config/permissions.php') as $role => $rights) {
        $level = $rights['permissions']['cms'] ?? null;
        $browser = signIn($role);
        foreach ($calls as $i => [$method, $path]) {
            $status = $browser->send($method, $path, $method === 'GET' ? null : ['x' => 1])['status'];
            same($level === 'edit' || ($level === 'view' && $i < 6), $status !== 403, "$role: $method $path → $status");
        }
    }
    same(403, signIn('super_admin')->send('POST', '/admin/design/discard', [], ['x-gimt-client' => ''])['status'], 'writes need the client header');
});
