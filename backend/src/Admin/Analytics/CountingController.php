<?php
declare(strict_types=1);

namespace Gimt\Admin\Analytics;

use Gimt\Admin\Common\ContentChange;
use Gimt\Admin\Integrations\SuperAdmin;
use Gimt\Analytics\Archive;
use Gimt\Analytics\Counting;
use Gimt\Analytics\LocationFile;
use Gimt\Analytics\Network;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Audit;
use Gimt\Support\Format;
use Gimt\Support\Settings;
use Gimt\Support\Uploads;

/** /admin/analytics/settings: what is counted, the file with places, and deleting everything. */
final class CountingController
{
    private const ONLY = 'Only a Super Admin can ';

    /** AnalyticsSettings */
    public function show(Request $request): Response
    {
        return Response::json(Settings::get('counting') + [
            'location' => LocationFile::describe(),
            'stored' => [
                'visits' => Db::value('SELECT COUNT(*) FROM visit_sessions'),
                'views' => Db::value('SELECT COUNT(*) FROM visit_views'),
                'since' => Format::iso(Counting::since()),
            ],
        ]);
    }

    /** PUT accepts any part of the switches. */
    public function update(Request $request): Response
    {
        $current = Settings::get('counting');
        $input = array_intersect_key($request->body(), $current);
        $addresses = array_key_exists('skip_addresses', $input) ? $input['skip_addresses'] : $current['skip_addresses']; // null empties the list, too
        if ($addresses !== $current['skip_addresses']) {
            SuperAdmin::required($request, self::ONLY . 'change the addresses that are not counted.');
            $input['skip_addresses'] = self::addresses($addresses);
        }
        $changed = Db::tx(static function () use ($request, $input): array {
            $changed = Settings::update(['counting' => $input]);
            if ($changed !== []) {
                Audit::log($request, 'analytics.settings', 'settings', null, 'Changed what the visitor statistics count');
            }
            return $changed;
        });
        if ($changed !== []) {
            ContentChange::published();
        }
        return $this->show($request);
    }

    /** POST /location: a file as .mmdb or .mmdb.gz */
    public function upload(Request $request): Response
    {
        SuperAdmin::required($request, self::ONLY . 'install the file with places.');
        $file = $request->file('file') ?? throw ApiException::validation(['file' => 'Choose a file.']);
        set_time_limit(600);
        LocationFile::install(Uploads::checked($file, LocationFile::maxUpload()));
        return $this->installed($request);
    }

    /** POST /location/fetch: the server gets the free file itself; that can take some minutes */
    public function fetch(Request $request): Response
    {
        SuperAdmin::required($request, self::ONLY . 'install the file with places.');
        LocationFile::fetch();
        return $this->installed($request);
    }

    public function deleteLocation(Request $request): Response
    {
        SuperAdmin::required($request, self::ONLY . 'delete the file with places.');
        LocationFile::delete();
        Audit::log($request, 'analytics.location', 'settings', null, 'Deleted the file with places');
        return $this->show($request);
    }

    /** DELETE /visits: every visit that was ever counted */
    public function clear(Request $request): Response
    {
        SuperAdmin::required($request, self::ONLY . 'delete the statistics.');
        Archive::clear();
        Audit::log($request, 'analytics.clear', 'settings', null, 'Deleted all visitor statistics');
        return $this->show($request);
    }

    private function installed(Request $request): Response
    {
        Audit::log($request, 'analytics.location', 'settings', null, 'Installed the file with places ' . LocationFile::describe()['name']);
        return $this->show($request);
    }

    /** @return list<string> */
    private static function addresses(mixed $list): array
    {
        $clean = [];
        foreach (is_array($list) ? array_values($list) : [$list] as $i => $address) {
            $address = is_string($address) ? trim($address) : '';
            if ($address !== '' && !Network::isValid($address)) {
                throw ApiException::validation(["skip_addresses.$i" => 'Write an internet address such as 203.0.113.7, or a network such as 203.0.113.0/24.']);
            }
            $clean[] = $address;
        }
        return array_values(array_unique(array_filter($clean, 'strlen')));
    }
}
