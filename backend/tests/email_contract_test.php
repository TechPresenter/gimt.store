<?php
declare(strict_types=1);

require_once __DIR__ . '/email_fixtures.php';

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Email\Engine;
use Gimt\Email\Presets;
use Gimt\Email\Rules;
use Gimt\Email\Tracking;

shop();
$book = makeProduct(['price' => '800.00', 'mrp' => '1000.00', 'stock_qty' => 100]);

/** tsc compares real answers with frontend/src/types/email.ts: missing, extra and wrongly typed fields are errors. */
test('answers have exactly the fields of types/email.ts', static function () use ($book): void {
    studio();
    Db::exec('UPDATE users SET marketing_opt_in = 0');
    $owner = signIn('manager');
    $user = customer(['name' => 'Asha Verma']);
    $doc = ['trigger' => ['type' => 'order_placed'], 'entry' => ['limit' => 'every'], 'steps' => [
        step('coupon'), step('condition', ['rules' => rules('orders', 'at_least', 1)], [mailStep(), step('tag', ['tag' => 'a'])], [mailStep()]), step('notify'), step('wait'), step('whatsapp', ['template' => 'x']), step('stop'),
    ]];
    $flow = $owner->send('POST', '/admin/email/flows', ['name' => 'All steps', 'trigger' => 'order_placed'])['data'];
    $saved = $owner->send('PUT', "/admin/email/flows/{$flow['id']}", ['name' => 'All steps', 'doc' => $doc, 'revision' => 1]);
    $owner->send('POST', "/admin/email/flows/{$flow['id']}/activate", []);
    bought($user, $book);
    $campaign = $owner->send('POST', '/admin/email/campaigns', ['name' => 'C', 'starter' => 'new_arrivals'])['data'];
    $draft = $owner->send('GET', "/admin/email/campaigns/{$campaign['id']}");
    $owner->send('POST', "/admin/email/campaigns/{$campaign['id']}/schedule", ['at' => date('Y-m-d\TH:i', time() + 7200)]);
    Engine::run();
    $overview = $owner->send('GET', '/admin/email/overview');
    Db::exec('UPDATE email_campaigns SET scheduled_at = NOW()');
    Engine::run();
    Db::exec("INSERT INTO email_campaign_recipients (campaign_id, email, status, reason) VALUES (?, 'x@mail.test', 'skipped', 'Why')", [$campaign['id']]);
    foreach (Db::column('SELECT id FROM email_sends') as $id) {
        Tracking::target(basename(Tracking::link($id, 'http://localhost:3100/offers')), true);
    }
    $owner->send('POST', '/admin/email/segments', ['name' => 'S', 'rules' => rules('spent', 'at_least', 10)]);
    $owner->send('PUT', '/admin/email/templates/welcome', ['design' => $owner->send('GET', '/admin/email/templates/welcome')['data']['design'], 'revision' => 0]);
    $person = $owner->send('GET', "/admin/email/flows/{$flow['id']}/people")['data'][0]['id'];
    $get = static fn (string $path): array => $owner->send('GET', "/admin/email/$path");
    $use = ['type' => 'flow', 'key' => 'order_placed', 'is_service' => false];

    $answers = [
        ['EmailSchema', $get('schema')], ['BrandLook', $get('brand')], ['EmailRules', $get('rules')], ['EmailOverview', $overview], ['MailTag[]', $get('tags')],
        ['MailTemplateSummary[]', $get('templates')], ['MailTemplate', $get('templates/welcome')], ['MailTemplateVersion[]', $get('templates/welcome/versions')],
        ['MailPreview', $owner->send('POST', '/admin/email/preview', ['design' => letter(), 'use' => $use])], ['{ message: string }', $owner->send('POST', '/admin/email/test', ['design' => letter(), 'use' => $use, 'to' => 'me@mail.test'])],
        ['Segment[]', $get('segments')], ['AudienceCount', $owner->send('POST', '/admin/email/audience', ['rules' => Rules::EVERYBODY])],
        ['FlowPreset[]', $get('flow-presets')], ['FlowSummary[]', $get('flows')], ['Flow', $get("flows/{$flow['id']}")], ['Flow', $saved], ['FlowStats', $get("flows/{$flow['id']}/stats?days=7")],
        ['FlowPerson[]', $get("flows/{$flow['id']}/people")], ['FlowJourney', $get("flows/{$flow['id']}/people/$person")], ['FlowTrial', $owner->send('POST', '/admin/email/trial', ['doc' => $doc, 'email' => $user['email']])],
        ['CampaignStarter[]', $get('campaign-starters')], ['CampaignSummary[]', $get('campaigns')], ['Campaign', $draft], ['CampaignStats', $get("campaigns/{$campaign['id']}/stats")], ['CampaignRecipient[]', $get("campaigns/{$campaign['id']}/recipients")],
        ['LoggedMail[]', $get('log')], ['LoggedMailDetail', $get('log/' . $get('log')['data'][0]['id'])],
        ['UnsubscribeState', (new Browser())->send('GET', '/email/unsubscribe?token=test')],
    ];
    foreach (Presets::flows() as $key => $_) {
        $answers[] = ['Flow', $owner->send('POST', '/admin/email/flows', ['preset' => $key])];
    }
    $frontend = strtr(dirname(__DIR__, 2), '\\', '/') . '/frontend';
    $code = "import type { PageMeta } from '$frontend/src/types/api';\nimport type * as E from '$frontend/src/types/email';\n";
    foreach ($answers as $n => [$type, $answer]) {
        check($answer['status'] < 300, "$type: {$answer['status']} " . json_encode($answer['error']));
        check(!str_ends_with($type, '[]') || $answer['data'] !== [], "$type has no rows to compare");
        $meta = isset($answer['meta']['per_page']) ? 'PageMeta' : 'Record<string, never>';
        $code .= "export const r$n: { data: " . ($type[0] === '{' ? $type : "E.$type") . "; meta: $meta } = {$answer['response']->content()};\n";
    }
    $file = Config::storage('email-contract.ts');
    file_put_contents($file, $code);
    exec('node ' . escapeshellarg("$frontend/node_modules/typescript/bin/tsc") . ' --noEmit --strict --skipLibCheck --types "" --module esnext --moduleResolution bundler ' . escapeshellarg($file) . ' 2>&1', $output, $exit);
    check($exit === 0, "tsc:\n" . implode("\n", array_slice($output, 0, 40)));
});
