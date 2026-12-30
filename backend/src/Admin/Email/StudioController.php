<?php
declare(strict_types=1);

namespace Gimt\Admin\Email;

use Gimt\Admin\Common\Write;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\RateLimiter;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Email\Brand;
use Gimt\Email\Flows\Clock;
use Gimt\Email\Preview;
use Gimt\Email\Schema;
use Gimt\Email\Stats;
use Gimt\Support\Audit;
use Gimt\Support\Format;
use Gimt\Support\Integrations;
use Gimt\Support\Mailer;
use Throwable;

/** /admin/email: forms, look, limits, previews and test mails */
final class StudioController
{
    /** GET /schema: EmailSchema. Everything the editors build their forms from. */
    public function schema(): Response
    {
        $variables = [];
        foreach (Schema::get('variables') as $group => $names) {
            foreach ($names as $name => $definition) {
                $variables[] = ['name' => $name, 'group' => $group, 'label' => $definition[0], 'example' => $definition[1], 'is_link' => $definition[2] ?? false];
            }
        }
        $keyed = static fn (string $part): array => array_map(static fn (string $key, array $item): array => ['key' => $key] + $item, array_keys(Schema::get($part)), Schema::get($part));
        $templates = array_map(static fn (string $key, array $item): array => ['key' => $key, 'label' => $item[0], 'description' => $item[1], 'group' => $item[2], 'groups' => $item[3]], array_keys(Schema::get('templates')), Schema::get('templates'));
        return Response::json([
            'brand' => Schema::get('brand'),
            'brand_presets' => array_map(static fn (array $preset): array => ['brand' => (object) $preset['brand']] + $preset, Schema::get('brand_presets')),
            'rules' => Schema::get('rules'),
            'variables' => $variables,
            'blocks' => array_map(static fn (array $block): array => $block + ['needs' => [], 'nested' => false, 'locked' => false], $keyed('blocks')),
            'block_style' => Schema::get('block_style'),
            'templates' => $templates,
            'triggers' => $keyed('triggers'),
            'steps' => $keyed('steps'),
            'goals' => Schema::get('goals'),
            'entry_limits' => Schema::get('entry_limits'),
            'conditions' => Schema::get('conditions'),
        ]);
    }

    /** GET /overview: EmailOverview */
    public function overview(): Response
    {
        $server = Integrations::mailer();
        return Response::json(Stats::overview() + [
            'active_flows' => Db::value("SELECT COUNT(*) FROM email_flows WHERE status = 'active'"),
            'running_campaigns' => array_map(
                static fn (array $row): array => ['scheduled_at' => Format::iso($row['scheduled_at'])] + $row,
                Db::all("SELECT id, name, status, scheduled_at FROM email_campaigns WHERE status IN ('scheduled', 'sending', 'paused') ORDER BY id DESC LIMIT 5"),
            ),
            // With "log" the mails are only written into files, which is right on a developer's computer and nowhere else.
            'is_delivering' => $server['driver'] !== 'log',
            'sender' => ['name' => $server['from_name'], 'email' => $server['from']],
            'quiet_until' => Clock::quietUntil()?->format(DATE_ATOM),
        ]);
    }

    /** GET /brand */
    public function brand(): Response
    {
        return Response::json(Brand::look());
    }

    /** PUT /brand {look} */
    public function saveBrand(Request $request): Response
    {
        $look = Input::json($request, 'look');
        return Response::json(Write::run($request, 'email_brand.update', 0, 'Changed the look of all e-mails', static fn (): array => Brand::save('brand', $look, $request->admin['id'])));
    }

    /** GET /rules */
    public function rules(): Response
    {
        return Response::json(Brand::rules());
    }

    /** PUT /rules {rules} */
    public function saveRules(Request $request): Response
    {
        $rules = Input::json($request, 'rules');
        return Response::json(Write::run($request, 'email_rules.update', 0, 'Changed quiet hours and limits of marketing mails', static fn (): array => Brand::save('rules', $rules, $request->admin['id'])));
    }

    /** POST /preview {design, use, look?, email?, marks?}: MailPreview */
    public function preview(Request $request): Response
    {
        $use = Input::mailUse($request);
        $look = $request->body()['look'] ?? null;
        return Response::json(Preview::make(Input::design($request, $use), $use, is_array($look) ? Brand::check('brand', $look) : null, Input::person($request), $request->validate(['marks' => 'bool'])['marks'] ?? false));
    }

    /** POST /test {design, use, to, look?, email?}: sends the preview to one address, at once. */
    public function test(Request $request): Response
    {
        $to = $request->validate(['to' => 'required|email'])['to'];
        $use = Input::mailUse($request);
        $look = $request->body()['look'] ?? null;
        $mail = Preview::make(Input::design($request, $use), $use, is_array($look) ? Brand::check('brand', $look) : null, Input::person($request));
        RateLimiter::hit('email-test', (string) $request->admin['id'], 30, 3600);
        try {
            Mailer::sendNow($to, null, ['subject' => "[Test] {$mail['subject']}"] + $mail);
        } catch (Throwable $e) {
            throw ApiException::conflict("The test mail could not be sent: {$e->getMessage()}");
        }
        Audit::log($request, 'email.test', 'email', null, "Sent a test mail to $to");
        $isLogged = Integrations::mailer()['driver'] === 'log';
        return Response::json(['message' => $isLogged ? 'No mail server is connected, so the mail was only written into the log folder.' : "Sent to $to. Please also look into the spam folder."]);
    }

    /** GET /tags: names in use, with the number of people */
    public function tags(): Response
    {
        return Response::json(Db::all('SELECT tag, COUNT(*) AS people FROM email_tags GROUP BY tag ORDER BY tag LIMIT 500'));
    }
}
