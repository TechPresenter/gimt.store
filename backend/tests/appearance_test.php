<?php
declare(strict_types=1);

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Support\AdminLook;
use Gimt\Support\Color;

require_once __DIR__ . '/admin_ops_fixtures.php';

$super = signIn('super_admin');
$script = static fn (array $change = []): array => $change + ['name' => 'Chat', 'active' => true, 'kind' => 'inline', 'code' => "window.chat = 'on';", 'place' => 'body', 'consent' => 'marketing', 'show_on' => [], 'hide_on' => [], 'hosts' => ['https://embed.example.com']];

// ── Custom scripts ──────────────────────────────────────────

test('scripts belong to super admins alone', static function () use ($super, $script): void {
    same(401, (new Browser())->send('GET', '/admin/scripts')['status']);
    foreach (['manager', 'catalog'] as $role) {
        $staff = signIn($role);
        same([403, 403], [$staff->send('GET', '/admin/scripts')['status'], $staff->send('POST', '/admin/scripts', $script())['status']], $role);
    }
    same([200, []], [$super->send('GET', '/admin/scripts')['status'], $super->send('GET', '/admin/scripts')['data']]);
    same([200, []], [(new Browser())->send('GET', '/scripts')['status'], (new Browser())->send('GET', '/scripts')['data']]);
});

test('an active script reaches the shop with its hosts, never on private pages', static function () use ($super, $script): void {
    $shop = static fn (): array => (new Browser())->send('GET', '/scripts')['data'];
    $file = $super->send('POST', '/admin/scripts', $script(['name' => 'Widget', 'kind' => 'file', 'code' => 'https://cdn.example.com/w.js?id=7', 'hide_on' => ['/cart'], 'hosts' => ['https://*.example.com/path', 'wss://live.example.com']]));
    same(201, $file['status'], json_encode($file['error'] ?? null));
    same(['https://*.example.com', 'wss://live.example.com'], $file['data']['hosts'], 'the host alone is kept');
    $off = $super->send('POST', '/admin/scripts', $script(['active' => false]))['data'];
    $seen = $shop();
    same([$file['data']['id']], array_column($seen, 'id'), 'the one that is off stays away');
    same(['id', 'kind', 'code', 'place', 'consent', 'show_on', 'hide_on', 'hosts'], array_keys($seen[0]), 'no names of staff');
    check(array_diff(['/checkout', '/login', '/account', '/admin', '/cart'], $seen[0]['hide_on']) === [], 'private pages and the chosen one');
    check(in_array('https://cdn.example.com', $seen[0]['hosts'], true), 'the host of the file itself');

    same(200, $super->send('PUT', "/admin/scripts/{$off['id']}", $script())['status']);
    same(2, count($shop()), 'at once');
    same(200, $super->send('DELETE', "/admin/scripts/{$file['data']['id']}")['status']);
    same([$off['id']], array_column($shop(), 'id'));
    same(['script.create', 'script.create', 'script.update', 'script.delete'], Db::column("SELECT action FROM audit_logs WHERE action LIKE 'script%' ORDER BY id"));
    same(1, Db::value('SELECT COUNT(*) FROM custom_script_versions WHERE script_id = ?', [$file['data']['id']]), 'what ran stays traceable');
});

test('dangerous or broken scripts are refused with the field that is wrong', static function () use ($super, $script): void {
    $wrong = static fn (array $change): array => array_keys($super->send('POST', '/admin/scripts', $script($change))['error']['fields'] ?? []);
    foreach (['<script>alert(1)</script>', 'a();</SCRIPT x>', '<!-- x -->', ''] as $code) {
        same(['code'], $wrong(['code' => $code]), $code);
    }
    foreach (['http://cdn.example.com/a.js', '//cdn.example.com/a.js', 'https://user@example.com/a.js', 'https://localhost/a.js', 'https://127.0.0.1/a.js', 'https://example.com:8443/a.js', "https://example.com/a.js' x", 'javascript:alert(1)'] as $address) {
        same(['code'], $wrong(['kind' => 'file', 'code' => $address]), $address);
    }
    foreach (["https://a.example.com; script-src *", '*', 'https:', "'unsafe-eval'", 'http://example.com', 'https://*', '*.com x', 'data:'] as $host) {
        same(['hosts'], $wrong(['hosts' => [$host]]), $host);
    }
    foreach (['/checkout', '/checkout/address', '/account/orders', '/login'] as $path) {
        same(['show_on'], $wrong(['show_on' => [$path]]), $path);
    }
    same(['show_on', 'hide_on'], $wrong(['show_on' => ['product'], 'hide_on' => ['/a b']]));
    same(['consent'], $wrong(['consent' => 'none']));
});

test('an earlier version of a script comes back switched off', static function () use ($super, $script): void {
    $id = $super->send('POST', '/admin/scripts', $script(['code' => 'first();']))['data']['id'];
    $super->send('PUT', "/admin/scripts/$id", $script(['code' => 'second();']));
    $super->send('PUT', "/admin/scripts/$id", $script(['code' => 'second();']));
    $versions = $super->send('GET', "/admin/scripts/$id/versions")['data'];
    same(['second();', 'first();'], array_map(static fn (array $version): string => $version['script']['code'], $versions), 'saving the same again is no version');
    $back = $super->send('POST', "/admin/scripts/$id/versions/{$versions[1]['id']}/restore");
    same([200, 'first();', false], [$back['status'], $back['data']['code'], $back['data']['active']]);
    same(404, $super->send('POST', "/admin/scripts/$id/versions/999999/restore")['status']);
});

// ── Look of the panel ───────────────────────────────────────

test('the standard look is the one the panel is drawn with, and every ready look can be saved', static function (): void {
    $file = json_decode(file_get_contents(Config::root('../frontend/src/lib/admin/look/standard.json')), true);
    check($file == AdminLook::standard(), 'standard.json and config/admin_look.php say the same');
    foreach (AdminLook::presets() as ['key' => $key, 'look' => $look]) {
        check($look == AdminLook::check($look), $key);
        check($look['sidebar']['style'] === 'light' || Color::contrast($look['sidebar']['text'], $look['sidebar']['from']) >= 4.5, "$key: words on the menu");
    }
});

test('a super admin sets the look for everybody and can go back', static function () use ($super): void {
    $first = $super->send('GET', '/admin/look')['data'];
    same([true, [], 12], [$first['can_edit'], $first['history'], count($first['presets'])]);
    $look = ['brand' => '#0369A1'] + $first['look'];
    $look['login']['title'] = 'Our shop';
    $look['dashboard'] = [['key' => 'orders', 'show' => false, 'width' => 'full'], ['key' => 'unknown', 'show' => true, 'width' => 'full'], ['key' => 'orders', 'show' => true, 'width' => 'third']];
    $saved = $super->send('PUT', '/admin/look', ['look' => $look]);
    same([200, '#0369a1', 1], [$saved['status'], $saved['data']['look']['brand'], count($saved['data']['history'])]);
    same(['todo', 'numbers', 'sales', 'categories', 'actions', 'orders', 'best_sellers', 'traffic', 'seo', 'inventory'], array_column($saved['data']['look']['dashboard'], 'key'), 'every card once, new ones behind their neighbour in the design');
    same(1, count($super->send('PUT', '/admin/look', ['look' => $saved['data']['look']])['data']['history']), 'saving the same again is no change');

    $public = (new Browser())->send('GET', '/admin-look');
    same([200, ['look'], 'Our shop'], [$public['status'], array_keys($public['data']), $public['data']['look']['login']['title']]);

    $super->send('PUT', '/admin/look', ['look' => $first['standard']]);
    $back = $super->send('POST', "/admin/look/history/{$saved['data']['history'][0]['id']}/restore")['data'];
    same(['#0369a1', 3], [$back['look']['brand'], count($back['history'])]);
    same(404, $super->send('POST', '/admin/look/history/999999/restore')['status']);
});

test('a look that nobody could read or that is not known is corrected or refused', static function () use ($super): void {
    $standard = AdminLook::standard();
    $save = static fn (array $change): array => $super->send('PUT', '/admin/look', ['look' => array_replace_recursive($standard, $change)]);
    same('#ffffff', $save(['sidebar' => ['text' => '#24074c']])['data']['look']['sidebar']['text'], 'dark words on a dark menu become white');
    same('#0b0b2b', $save(['sidebar' => ['from' => '#ffe680', 'to' => '#fff2c0']])['data']['look']['sidebar']['text']);
    foreach ([
        'look.sidebar.to' => ['sidebar' => ['from' => '#ffffff', 'to' => '#000000']],
        'look.card.radius' => ['card' => ['radius' => 29]],
        'look.fonts.scale' => ['fonts' => ['scale' => 200]],
        'look.brand' => ['brand' => 'red;}body{'],
        'look.logo' => ['logo' => 'https://elsewhere.example/logo.png'],
        'look.login.title' => ['login' => ['title' => str_repeat('x', 61)]],
        'look.sidebar.image' => ['sidebar' => ['style' => 'image']],
    ] as $path => $change) {
        $answer = $save($change);
        same([422, [$path]], [$answer['status'], array_keys($answer['error']['fields'] ?? [])], $path);
    }
    same(422, $super->send('PUT', '/admin/look', ['look' => ['charts' => ['#111111']] + $standard])['status']);
    same(422, $super->send('PUT', '/admin/look', [])['status']);
});

test('everybody in the panel has a choice of their own, and only a super admin the one for all', static function (): void {
    $support = signIn('support');
    $look = AdminLook::standard();
    same([403, 403], [$support->send('PUT', '/admin/look', ['look' => $look])['status'], $support->send('POST', '/admin/look/history/1/restore')['status']]);
    same(403, signIn('manager')->send('PUT', '/admin/look', ['look' => $look])['status']);
    $mine = ['density' => 'compact', 'sidebar_collapsed' => true];
    same([200, $mine], [$support->send('PUT', '/admin/look/mine', $mine)['status'], $support->send('PUT', '/admin/look/mine', $mine)['data']]);
    $state = $support->send('GET', '/admin/look')['data'];
    same([$mine, false, [], []], [$state['mine'], $state['can_edit'], $state['history'], $state['presets']]);
    same(null, signIn('manager')->send('GET', '/admin/look')['data']['mine']['density'], 'nobody else is touched');
    same(422, $support->send('PUT', '/admin/look/mine', ['density' => 'purple'])['status']);
    same(401, (new Browser())->send('GET', '/admin/look')['status']);
});

test('the answers have the shapes of appearance.ts', static function () use ($super, $script): void {
    $theme = $super->send('GET', '/admin/design')['data']['doc']['theme'];
    $id = $super->send('POST', '/admin/scripts', $script(['show_on' => ['/product/'], 'hide_on' => ['/cart']]))['data']['id'];
    $super->send('POST', '/admin/design/themes', ['name' => 'Ours', 'theme' => $theme]);
    same(200, $super->send('PUT', '/admin/features', ['changes' => ['blog' => ['on' => false]], 'confirm' => ['blog'], 'maintenance' => ['title' => 'Back soon', 'text' => 'We are counting books.', 'until' => null]])['status']);
    $code = '';
    foreach ([
        ['/admin/scripts', 'A.CustomScript[]'],
        ["/admin/scripts/$id/versions", '{ id: number; saved_at: string; saved_by: string | null; script: Omit<A.CustomScript, "id" | "updated_at" | "updated_by"> }[]'],
        ['/scripts', 'Omit<A.CustomScript, "name" | "active" | "updated_at" | "updated_by">[]'],
        ['/admin/look', 'A.AdminLookState'],
        ['/admin-look', '{ look: A.AdminLook }'],
        ['/admin/features', 'A.FeatureCenter'],
        ['/admin/features/history', 'A.FeatureChange[]'],
        ['/admin/design/themes', 'D.SavedTheme<D.ThemeDesign>[]'],
        ['/admin/design/export', '{ format: string; exported_at: string; design: D.DesignDoc }'],
    ] as $i => [$path, $type]) {
        $answer = $super->send('GET', $path);
        check($answer['status'] === 200 && $answer['data'] !== [], "$path has something to compare");
        $code .= "// $path\nexport const r$i: { data: $type; meta: Record<string, never> } = {$answer['response']->content()};\n";
    }
    $frontend = strtr(dirname(__DIR__, 2), '\\', '/') . '/frontend';
    $file = Config::storage('appearance-contract.ts');
    file_put_contents($file, "import type * as A from '$frontend/src/types/appearance';\nimport type * as D from '$frontend/src/types/design';\n$code");
    exec('node ' . escapeshellarg("$frontend/node_modules/typescript/bin/tsc") . ' --noEmit --strict --skipLibCheck --types "" --module esnext --moduleResolution bundler ' . escapeshellarg($file) . ' 2>&1', $output, $exit);
    check($exit === 0, "tsc:\n" . implode("\n", array_slice($output, 0, 30)));
});
