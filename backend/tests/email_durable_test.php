<?php
declare(strict_types=1);

require_once __DIR__ . '/email_fixtures.php';

use Gimt\Core\Db;
use Gimt\Email\Engine;
use Gimt\Email\Flows\FlowDoc;
use Gimt\Email\Flows\Flows;
use Gimt\Email\Flows\Runner;
use Gimt\Email\Flows\Trial;
use Gimt\Email\People;
use Gimt\Email\Stats;
use Gimt\Email\Tracking;
use Gimt\Support\Hooks;

shop();
$book = makeProduct(['price' => '800.00', 'mrp' => '1000.00', 'stock_qty' => 500]);

test('a crash between or inside steps repeats nothing and loses nothing', static function (): void {
    studio();
    $flow = flow('account_created', [step('coupon', ['prefix' => 'ONE']), mailStep('Mail {{coupon_code}}'), step('tag', ['tag' => 'end'])]);
    Hooks::fire('user.registered', customer(), null);
    $run = runs($flow)[0];
    // Everything a step does belongs to one transaction, so a process that dies inside it leaves the database as it was.
    try {
        Db::tx(static function () use ($run): void {
            Runner::step($run['id']);
            throw new RuntimeException('power cut');
        });
    } catch (RuntimeException) {
    }
    same([0, 0, $run['step_id']], [Db::value('SELECT COUNT(*) FROM coupons'), Db::value('SELECT COUNT(*) FROM email_flow_log'), runs($flow)[0]['step_id']]);
    Runner::step($run['id']);
    // The process dies here, after one step; the next cron run goes on with the second.
    Engine::run();
    Engine::run();
    same([1, 1, 3, 'done'], [Db::value('SELECT COUNT(*) FROM coupons'), count(subjects()), Db::value('SELECT COUNT(*) FROM email_flow_log'), runs($flow)[0]['status']]);
});

test('a step that fails is tried again later, then given up with a notice', static function () use ($book): void {
    studio();
    $flow = flow('order_placed', [mailStep('One'), mailStep('Two')]);
    $order = bought(customer(), $book);
    // A plan from before the coupon type was renamed, for example.
    $doc = Flows::latest($flow)['doc'];
    $broken = $doc;
    $broken['steps'][0]['type'] = 'gone';
    $store = static fn (array $doc) => Db::update('email_flow_versions', ['doc' => $doc], ['flow_id' => $flow]);
    $store($broken);
    Engine::run();
    $run = runs($flow)[0];
    same(['active', 1, 0], [$run['status'], $run['attempts'], count(subjects())]);
    check(strtotime($run['due_at']) > time() + 30, 'not at once again');
    $store($doc);
    later();
    same(['done', ['One', 'Two']], [runs($flow)[0]['status'], subjects()]);

    $store($broken);
    bought(customer(), $book);
    for ($i = 0; $i < 6; $i++) {
        later();
    }
    same(['failed', 1], [runs($flow)[1]['status'], Db::value("SELECT COUNT(*) FROM notifications WHERE link LIKE '/admin/email/flows/%'")]);
    check($order !== [], 'the shop itself never notices');
});

test('two cron runs at the same moment do everything once', static function () use ($book): void {
    studio();
    $flow = flow('order_placed', [step('coupon'), mailStep('Mail {{coupon_code}}'), step('tag', ['tag' => 'x'])]);
    flow('cart_abandoned', [mailStep('Cart')]);
    for ($i = 0; $i < 25; $i++) {
        bought(customer(), $book);
        $late = customer();
        $cart = Db::insert('carts', ['user_id' => $late['id'], 'updated_at' => date('Y-m-d H:i:s', time() - 7200)]);
        Db::insert('cart_items', ['cart_id' => $cart, 'product_id' => $book, 'qty' => 1, 'created_at' => date('Y-m-d H:i:s', time() - 7200)]);
    }
    foreach (atOnce(array_fill(0, 3, [Engine::class . '::run'])) as $result) {
        check(!isset($result['error']), json_encode($result));
    }
    Engine::run();
    same([25, 50, 25, 75], array_map(Db::value(...), ['SELECT COUNT(*) FROM coupons', 'SELECT COUNT(*) FROM email_outbox', "SELECT COUNT(*) FROM email_flow_runs WHERE flow_id <> $flow", "SELECT COUNT(*) FROM email_flow_log WHERE run_id IN (SELECT id FROM email_flow_runs WHERE flow_id = $flow)"]));
    same(50, Db::value('SELECT COUNT(DISTINCT to_email) FROM email_outbox'));
});

test('two steps at the same moment cannot break the weekly cap', static function () use ($book): void {
    studio(['weekly_cap' => 1]);
    foreach (['A', 'B', 'C'] as $name) {
        flow('order_placed', [mailStep($name)]);
    }
    bought(customer(), $book);
    atOnce(array_map(static fn (int $id): array => [Runner::class . '::step', [$id]], Db::column('SELECT id FROM email_flow_runs')));
    same(1, Db::value('SELECT COUNT(*) FROM email_outbox WHERE is_marketing = 1'));
});

test('the plan can change while people are inside', static function () use ($book): void {
    studio();
    $flow = flow('order_placed', $steps = [mailStep('One'), step('wait', ['amount' => 3, 'unit' => 'days']), mailStep('Old second'), mailStep('Third')]);
    $user = customer();
    bought($user, $book);
    Engine::run();
    // The step the person waits in is removed, the next one gets a new text, a step is added at the end.
    $doc = Flows::latest($flow)['doc'];
    $second = $steps[2];
    $second['settings']['design'] = letter('New second');
    $doc['steps'] = [$steps[0], $second, $steps[3], mailStep('Fourth')];
    Flows::save($flow, 'Changed', $doc, 1, null);
    later();
    same([['One', 'New second', 'Third', 'Fourth'], 'done', 2], [subjects(), runs($flow)[0]['status'], Flows::latest($flow)['version']]);
    throws('conflict', static fn () => Flows::save($flow, 'Late', $doc, 1, null));
    // Paused: nobody goes on, nobody comes in; switched on again, people inside go on.
    $doc['steps'] = [step('wait'), mailStep('After the break')];
    Flows::save($flow, 'Changed', $doc, 2, null);
    bought($user, $book);
    Engine::run();
    Flows::pause($flow);
    later();
    bought($user, $book);
    same([2, 4], [count(runs($flow)), count(subjects())]);
    Flows::activate($flow);
    later();
    same('After the break', array_last(subjects()));
});

test('one run of the engine is bounded, and an endless plan cannot be built', static function () use ($book): void {
    studio();
    $long = array_map(static fn (int $i): array => step('tag', ['tag' => "t$i"]), range(1, 60));
    $flow = flow('order_placed', $long);
    bought(customer(), $book);
    Engine::run();
    Engine::run();
    same(['done', 60], [runs($flow)[0]['status'], Db::value('SELECT COUNT(*) FROM email_flow_log')]);
    throws('validation_failed', static fn () => FlowDoc::clean(['trigger' => ['type' => 'order_placed'], 'steps' => [...$long, step('stop')]], true));
    $deep = [step('stop')];
    for ($i = 0; $i < 7; $i++) {
        $deep = [step('condition', ['rules' => rules('newsletter')], $deep)];
    }
    throws('validation_failed', static fn () => FlowDoc::clean(['trigger' => ['type' => 'order_placed'], 'steps' => $deep], true));
    throws('validation_failed', static fn () => FlowDoc::clean(['trigger' => ['type' => 'account_created'], 'steps' => [mailStep('Receipt', 'service')]], true));
    throws('validation_failed', static fn () => FlowDoc::clean(['trigger' => ['type' => 'account_created'], 'steps' => [mailStep('{{order_number}}')]], true));
});

test('people who come back after a week without cron are not written to', static function () use ($book): void {
    studio();
    $flow = flow('order_placed', [step('wait'), mailStep()]);
    bought(customer(), $book);
    Engine::run();
    Db::exec('UPDATE email_flow_runs SET due_at = NOW() - INTERVAL 8 DAY');
    Engine::run();
    same(['stopped', []], [runs($flow)[0]['status'], subjects()]);
});

test('conditions see what the person did in this flow', static function () use ($book): void {
    studio();
    $flow = flow('order_placed', [
        mailStep('Look'), step('wait'),
        step('condition', ['rules' => rules('clicked_last')], [mailStep('Clicked')], [step('condition', ['rules' => rules('opened_last')], [mailStep('Opened')], [mailStep('Silent')])]),
        step('condition', ['rules' => rules('ordered_since')], [mailStep('Bought again')], []),
    ]);
    $people = [customer(), customer(), customer()];
    foreach ($people as $user) {
        bought($user, $book);
    }
    Engine::run();
    [$clicker, $opener] = Db::column('SELECT id FROM email_sends ORDER BY id');
    Tracking::target(basename(Tracking::link($clicker, 'http://localhost:3100/offers')), true);
    Tracking::opened(basename(Tracking::pixel($opener), '.gif'));
    makeOrder($people[2]['id'], [[$book, '800.00', 1, '0', null, null, '0']], ['placed_at' => date('Y-m-d H:i:s', time() + 1)]);
    later();
    same(['Clicked', 'Opened', 'Silent', 'Bought again'], array_slice(subjects(), 3));
    $stats = Stats::flow($flow, 30);
    same([3, 0], [$stats['people']['done'], $stats['people']['failed']]);
    same([7, 1, 2], [$stats['mails']['queued'] ?? null, $stats['mails']['clicked'] ?? null, $stats['mails']['opened'] ?? null], json_encode($stats['mails']));
});

test('a trial walks through the plan and changes nothing', static function (): void {
    studio();
    $doc = FlowDoc::clean(['trigger' => ['type' => 'account_created'], 'steps' => [
        step('wait', ['amount' => 2, 'unit' => 'days']), step('coupon'),
        step('condition', ['rules' => rules('orders', 'at_least', 1)], [mailStep('Again')], [mailStep('First {{coupon_code}}')]),
    ]], false)['doc'];
    $user = customer();
    $walk = Trial::walk($doc, People::find($user['email'], $user['id']), []);
    check(str_contains(json_encode($walk), 'First ') && !str_contains(json_encode($walk), 'Again'), json_encode($walk));
    same([0, 0, 0], array_map(Db::value(...), ['SELECT COUNT(*) FROM email_outbox', 'SELECT COUNT(*) FROM coupons', 'SELECT COUNT(*) FROM email_flow_runs']));
});
