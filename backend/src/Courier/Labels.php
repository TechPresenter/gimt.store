<?php
declare(strict_types=1);

namespace Gimt\Courier;

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\Http;
use Gimt\Core\Logger;
use RuntimeException;

/** Labels as PDF in storage/labels, outside the web root: they show the name, address and phone number of a customer. */
final class Labels
{
    private const SECONDS = 20;
    private const MAX_BYTES = 10_000_000;
    private const KEEP_DAYS = 60;

    /** Path of the stored label. A file that is gone, for example after a move to another server, is fetched again. */
    public static function path(array $booking): ?string
    {
        $file = $booking['label_file'] === null ? null : self::folder() . "/{$booking['label_file']}";
        if ($file !== null && !is_file($file)) {
            $file = self::fetch($booking) ? self::folder() . '/' . Db::value('SELECT label_file FROM courier_bookings WHERE id = ?', [$booking['id']]) : null;
        }
        return $file;
    }

    /** Gets the label from the partner. Without it the parcel is booked all the same, so a failure is only logged. */
    public static function fetch(array $booking): bool
    {
        try {
            $partner = Partners::get($booking['partner']);
            $url = $partner->labelUrl($booking);
            if ($url === null) {
                return false;
            }
            $label = self::download($partner, $url);
            $name = "{$booking['id']}-" . bin2hex(random_bytes(12)) . '.pdf';
            if (file_put_contents(self::folder() . "/$name", $label) !== strlen($label)) {
                throw new RuntimeException('The label cannot be written into storage/labels.');
            }
        } catch (RuntimeException $e) { // also CourierException
            Logger::warning('No label for a parcel', ['booking' => $booking['id'], 'partner' => $booking['partner'], 'error' => $e->getMessage()]);
            return false;
        }
        Db::update('courier_bookings', ['label_file' => $name], ['id' => $booking['id']]);
        return true;
    }

    /** Deletes the labels of parcels that came to their end long ago. */
    public static function cleanup(): int
    {
        $old = Db::pairs('SELECT id, label_file FROM courier_bookings WHERE label_file IS NOT NULL AND closed_at < NOW() - INTERVAL ' . self::KEEP_DAYS . ' DAY LIMIT 1000');
        foreach ($old as $file) {
            @unlink(self::folder() . "/$file");
        }
        return $old === [] ? 0 : Db::update('courier_bookings', ['label_file' => null, 'label_url' => null], ['id' => array_keys($old)]);
    }

    /** The partner names the address, so only its own hosts are asked: an answer must not lead the server anywhere else. */
    private static function download(Partner $partner, string $url): string
    {
        ['scheme' => $scheme, 'host' => $host] = (parse_url($url) ?: []) + ['scheme' => '', 'host' => ''];
        if (!($scheme === 'https' || ($scheme === 'http' && Config::isLocal())) || !$partner->isLabelHost($host)) {
            throw new RuntimeException("The address of the label is not one of the partner: $host");
        }
        ['status' => $status, 'body' => $body] = Http::request('GET', $url, null, ['Accept' => 'application/pdf'], self::SECONDS);
        if ($status !== 200 || !str_starts_with($body, '%PDF-') || strlen($body) > self::MAX_BYTES) {
            throw new RuntimeException("No PDF came from $host (HTTP $status)");
        }
        return $body;
    }

    private static function folder(): string
    {
        $folder = Config::storage('labels');
        if (!is_dir($folder)) {
            mkdir($folder, 0700, true);
        }
        if (!is_file("$folder/.htaccess")) {
            file_put_contents("$folder/.htaccess", "Require all denied\n");
        }
        return $folder;
    }
}
