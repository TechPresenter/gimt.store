<?php
declare(strict_types=1);

namespace Gimt\Admin\Seo;

use Gimt\Admin\Common\ContentChange;
use Gimt\Admin\Common\MediaPath;
use Gimt\Core\ApiException;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Seo\Audit\JsonLdCheck;
use Gimt\Seo\Llms;
use Gimt\Seo\Robots;
use Gimt\Seo\SeoSettings;
use Gimt\Seo\StructuredData;
use Gimt\Store\Seo\Sitemap;
use Gimt\Support\Audit;

/** /admin/seo: structured data, robots.txt, llms.txt and the sitemap. */
final class FileController
{
    private const RETURN_FEES = ['FreeReturn', 'ReturnFeesCustomerResponsibility'];
    private const RETURN_METHODS = ['ByMail', 'InStore', 'AtKiosk'];
    private const URLS_PER_FILE = 5000;

    /** SeoStructured */
    public function structured(Request $request): Response
    {
        return Response::json(self::describe(SeoSettings::get('structured')));
    }

    public function saveStructured(Request $request): Response
    {
        $settings = self::readStructured($request);
        self::save($request, 'structured', $settings, 'Changed the structured data of the shop');
        return Response::json(self::describe($settings));
    }

    /** POST /structured/preview: the same answer, nothing saved */
    public function previewStructured(Request $request): Response
    {
        return Response::json(self::describe(self::readStructured($request)));
    }

    /** SeoRobots */
    public function robots(Request $request): Response
    {
        $settings = SeoSettings::get('robots');
        return Response::json([
            'settings' => $settings,
            'text' => Robots::text($settings),
            'fixed' => Robots::FIXED,
            'bots' => array_map(static fn (string $name, array $bot): array => ['name' => $name, 'company' => $bot[0], 'purpose' => $bot[1], 'brings_visitors' => $bot[2]], array_keys(Robots::AI_BOTS), Robots::AI_BOTS),
        ]);
    }

    public function saveRobots(Request $request): Response
    {
        $settings = self::readRobots($request);
        self::save($request, 'robots', $settings, 'Changed robots.txt');
        return $this->robots($request);
    }

    /** POST /robots/test {…settings, agent, path}: the file and what a robot may do, before anything is saved */
    public function testRobots(Request $request): Response
    {
        $input = $request->validate(['agent' => 'string|default:Googlebot|max:60', 'path' => 'string|default:/|max:400']);
        $text = Robots::text(self::readRobots($request));
        $path = '/' . ltrim($input['path'], '/');
        return Response::json(['text' => $text, 'agent' => $input['agent'], 'path' => $path, 'allowed' => Robots::allowed($text, $input['agent'], $path)]);
    }

    /** SeoLlms */
    public function llms(Request $request): Response
    {
        $settings = SeoSettings::get('llms');
        return Response::json(['settings' => $settings, 'text' => Llms::text(['is_active' => true] + $settings)]);
    }

    public function saveLlms(Request $request): Response
    {
        $settings = $request->validate(['is_active' => 'bool', 'intro' => 'string|max:500', 'notes' => 'text|max:3000']);
        self::save($request, 'llms', ['intro' => (string) $settings['intro'], 'notes' => (string) $settings['notes']] + $settings, 'Changed llms.txt');
        return $this->llms($request);
    }

    /** SeoSitemap: the files of the storefront's /sitemap.xml by kind of page */
    public function sitemap(Request $request): Response
    {
        $groups = [];
        foreach (Sitemap::data() as $name => $pages) {
            $changed = array_filter(array_column($pages, 'updated_at'));
            $groups[] = [
                'name' => $name,
                'pages' => count($pages),
                'files' => array_map(static fn (int $n): string => "/sitemaps/$name-$n.xml", $pages === [] ? [] : range(1, (int) ceil(count($pages) / self::URLS_PER_FILE))),
                'with_image' => count(array_filter(array_column($pages, 'image'))),
                'changed_at' => $changed === [] ? null : max($changed),
            ];
        }
        return Response::json(['total' => array_sum(array_column($groups, 'pages')), 'groups' => $groups]);
    }

    private static function describe(array $settings): array
    {
        $data = StructuredData::all($settings);
        $nodes = array_values(array_filter([$data['organization'], $data['website'], $data['policies'], $data['local_business']]));
        $encode = static fn (array $node): string => json_encode($node, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        return [
            'settings' => $settings,
            'nodes' => array_map(static fn (array $node, string $name): array => ['name' => $name, 'json' => $node, 'findings' => JsonLdCheck::page([$encode($node)])['findings']], $nodes, array_keys(array_filter([
                'Organisation' => $data['organization'], 'Website' => $data['website'], 'Delivery and returns' => $data['policies'], 'Physical shop' => $data['local_business'],
            ]))),
            'local_types' => array_map(static fn (string $value, string $label): array => ['value' => $value, 'label' => $label], array_keys(StructuredData::LOCAL_TYPES), StructuredData::LOCAL_TYPES),
            'days' => StructuredData::DAYS,
        ];
    }

    private static function readStructured(Request $request): array
    {
        $input = $request->validate([
            'organization.legal_name' => 'string|max:150', 'organization.alternate_name' => 'string|max:100', 'organization.founding_date' => 'date', 'organization.logo' => 'string',
            'organization.links' => 'array|max:15', 'organization.links.*' => 'url', 'organization.show_gstin' => 'bool',
            'local.is_active' => 'bool', 'local.type' => 'in:' . implode(',', array_keys(StructuredData::LOCAL_TYPES)) . '|default:BookStore', 'local.name' => 'string|max:100', 'local.price_range' => 'string|max:20',
            'local.latitude' => 'numeric|min:-90|max:90', 'local.longitude' => 'numeric|min:-180|max:180',
            'local.hours' => 'array|max:14', 'local.hours.*.days' => 'required|array|min:1|max:7', 'local.hours.*.days.*' => 'in:' . implode(',', StructuredData::DAYS), 'local.hours.*.opens' => 'required|string', 'local.hours.*.closes' => 'required|string',
            'search_box' => 'bool',
            'shipping.is_active' => 'bool', 'shipping.handling_min' => 'required|int|min:0|max:30', 'shipping.handling_max' => 'required|int|min:0|max:30',
            'returns.is_active' => 'bool', 'returns.method' => 'in:' . implode(',', self::RETURN_METHODS) . '|default:ByMail', 'returns.fees' => 'in:' . implode(',', self::RETURN_FEES),
            'default_brand' => 'string|max:80',
        ]);
        foreach (['organization', 'shipping', 'returns'] as $group) {
            $input[$group] ?? throw ApiException::validation(message: 'The request is not complete. Please refresh the page and try again.');
        }
        $input['local'] ??= SeoSettings::get('structured')['local'];
        MediaPath::check(['organization.logo' => $input['organization']['logo']]);
        $errors = [];
        // A row that was added and not filled in yet is null here.
        foreach (array_filter($input['organization']['links']) as $i => $link) {
            if (!str_starts_with($link, 'https://')) {
                $errors["organization.links.$i"] = 'Enter a full address that starts with https://.';
            }
        }
        foreach ($input['local']['hours'] as $i => $row) {
            foreach (['opens', 'closes'] as $field) {
                if (!preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $row[$field])) {
                    $errors["local.hours.$i.$field"] = 'Enter a time such as 09:30.';
                }
            }
        }
        if (($input['local']['latitude'] === null) !== ($input['local']['longitude'] === null)) {
            $errors['local.latitude'] = 'Enter both numbers, or none.';
        }
        if ($input['shipping']['handling_max'] < $input['shipping']['handling_min']) {
            $errors['shipping.handling_max'] = 'This cannot be less than the shortest time.';
        }
        if ($errors !== []) {
            throw ApiException::validation($errors);
        }
        $input['organization']['links'] = array_values(array_filter($input['organization']['links']));
        // Text fields without a value are stored as '', like the defaults.
        foreach (['organization' => ['legal_name', 'alternate_name'], 'local' => ['name', 'price_range'], 'returns' => ['fees']] as $group => $fields) {
            foreach ($fields as $field) {
                $input[$group][$field] = (string) $input[$group][$field];
            }
        }
        return ['default_brand' => (string) $input['default_brand']] + $input;
    }

    private static function readRobots(Request $request): array
    {
        $input = $request->validate([
            'rules' => 'array|max:50', 'rules.*.agent' => 'required|string|max:60', 'rules.*.type' => 'required|in:allow,disallow', 'rules.*.path' => 'required|string|max:200',
            'blocked_bots' => 'array|max:20', 'blocked_bots.*' => 'in:' . implode(',', array_keys(Robots::AI_BOTS)),
        ]);
        $settings = ['rules' => $input['rules'], 'blocked_bots' => array_values(array_unique($input['blocked_bots']))];
        Robots::check($settings);
        return $settings;
    }

    private static function save(Request $request, string $name, array $settings, string $summary): void
    {
        SeoSettings::save($name, $settings);
        Audit::log($request, 'seo_settings.update', 'seo_settings', $name, $summary, $settings);
        ContentChange::published();
    }
}
