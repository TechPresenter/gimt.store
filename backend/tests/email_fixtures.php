<?php
declare(strict_types=1);

require_once __DIR__ . '/admin_ops_fixtures.php';
require_once __DIR__ . '/commerce_support.php';

use Gimt\Core\App;
use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Email\Brand;
use Gimt\Email\Design;
use Gimt\Email\Engine;
use Gimt\Email\Flows\FlowDoc;
use Gimt\Email\Flows\Flows;
use Gimt\Support\Hooks;

/** Shared by the email_*_test.php files. */

/** Empty studio without quiet hours, so that the result does not depend on the time of day. */
function studio(array $rules = []): void
{
    App::boot();
    foreach (['email_orders', 'email_sends', 'email_campaigns', 'email_segments', 'email_flows', 'email_signals', 'email_coupons', 'email_people', 'email_tags', 'email_link_clicks', 'email_links', 'email_settings', 'email_templates', 'email_template_versions',
        'email_outbox', 'whatsapp_outbox', 'notifications', 'coupons', 'newsletter_subscribers', 'rate_limits', 'cart_items', 'carts'] as $table) {
        Db::exec("DELETE FROM $table");
    }
    FileCache::flush();
    Brand::flush();
    Brand::save('rules', $rules + ['quiet' => false, 'weekly_cap' => 20], null);
}

/** A customer who has agreed to offers and confirmed the address; returns the users row. */
function customer(array $values = []): array
{
    static $n = 0;
    $n++;
    $id = Db::insert('users', $values + ['name' => "Asha $n", 'email' => "asha$n@mail.test", 'phone' => '98' . sprintf('%08d', $n), 'password_hash' => '!', 'marketing_opt_in' => 1, 'email_verified_at' => date('Y-m-d H:i:s')]);
    return Db::one('SELECT * FROM users WHERE id = ?', [$id]);
}

function letter(string $subject = 'Hello {{first_name|there}}', string $html = '<p>Look at <a href="/offers">our offers</a>.</p>'): array
{
    return Design::compose($subject, 'Preview', [['text', ['html' => $html]]]);
}

function step(string $type, array $settings = [], array $yes = [], array $no = []): array
{
    return FlowDoc::make($type, $settings, $yes, $no);
}

function mailStep(string $subject = 'Hello {{first_name|there}}', string $purpose = 'marketing'): array
{
    return step('email', ['purpose' => $purpose, 'design' => letter($subject)]);
}

function rules(string $rule, string $op = 'yes', mixed $value = null): array
{
    return ['match' => 'all', 'rules' => [['rule' => $rule, 'op' => $op, 'value' => $value]]];
}

/** A flow that is switched on; returns its id. $more: settings, entry, goal. */
function flow(string $trigger, array $steps, array $more = []): int
{
    $doc = FlowDoc::clean(['trigger' => ['type' => $trigger, 'settings' => $more['settings'] ?? []], 'entry' => ($more['entry'] ?? []) + ['limit' => 'every'], 'goal' => $more['goal'] ?? 'none', 'steps' => $steps], false)['doc'];
    $id = Flows::create($more['name'] ?? "Test $trigger", $doc, null);
    Flows::activate($id);
    // What happened a moment ago counts as "after the start".
    Db::exec('UPDATE email_flows SET activated_at = NOW() - INTERVAL 400 DAY WHERE id = ?', [$id]);
    return $id;
}

/** An order of this customer, as the checkout reports it. */
function bought(array $user, int $productId, array $values = []): array
{
    $order = Db::one('SELECT * FROM orders WHERE id = ?', [makeOrder($user['id'], [[$productId, '800.00', 1, '0', null, null, '0']], $values + ['contact_email' => $user['email']])]);
    Hooks::fire('order.placed', $order);
    return $order;
}

/** Lets the time of everybody who waits pass, then does what cron does. */
function later(): array
{
    Db::exec("UPDATE email_flow_runs SET due_at = NOW() WHERE status = 'active'");
    return Engine::run();
}

/** Who has come in; those the door turned away are remembered as "refused". */
function runs(int $flowId): array
{
    return Db::all("SELECT * FROM email_flow_runs WHERE flow_id = ? AND status <> 'refused' ORDER BY id", [$flowId]);
}

/** @return list<string> "wait:waited", "email:sent" … of one person, in order */
function trace(int $runId, array $steps): array
{
    $types = array_map(static fn (array $entry): string => $entry['step']['type'], FlowDoc::index($steps));
    return array_map(static fn (array $row): string => ($types[$row['step_id']] ?? '?') . ":{$row['outcome']}", Db::all('SELECT step_id, outcome FROM email_flow_log WHERE run_id = ? ORDER BY id', [$runId]));
}

/** @return list<string> */
function subjects(): array
{
    return Db::column('SELECT subject FROM email_outbox ORDER BY id');
}

/**
 * Starts the calls at the same moment, each in its own process with its own connection.
 *
 * @param list<array{0: string, 1?: list<mixed>}> $calls callable and arguments
 */
function atOnce(array $calls): array
{
    $at = microtime(true) + 1.5;
    $running = array_map(static function (array $call) use ($at): array {
        $process = proc_open([PHP_BINARY, __DIR__ . '/commerce_worker.php', base64_encode(json_encode(['at' => $at, 'call' => $call[0], 'arguments' => $call[1] ?? []]))], [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
        return [$process, $pipes];
    }, $calls);
    return array_map(static function (array $job): array {
        [$process, $pipes] = $job;
        $output = stream_get_contents($pipes[1]) . stream_get_contents($pipes[2]);
        proc_close($process);
        return json_decode($output, true) ?? throw new RuntimeException("worker said: $output");
    }, $running);
}
