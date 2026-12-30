<?php
declare(strict_types=1);

namespace Gimt\Email;

use Gimt\Core\Db;
use Gimt\Email\Flows\FlowDoc;
use Gimt\Email\Flows\Flows;

/** Ready-made flows and campaign designs (Presets/*.php). */
final class Presets
{
    private const MARKER = 'flow_presets';

    /** @return array<string, array{0: string, 1: string, 2: string, 3: array}> key => name, description, icon, FlowDoc */
    public static function flows(): array
    {
        static $flows = null;
        return $flows ??= require __DIR__ . '/Presets/flows.php';
    }

    /** @return array<string, array{0: string, 1: string, 2: string, 3: array}> key => name, description, icon, MailDesign */
    public static function campaigns(): array
    {
        return require __DIR__ . '/Presets/campaigns.php';
    }

    /** Adds every ready-made flow once, switched off. What the owner deletes later stays away. */
    public static function install(): void
    {
        if (Db::value('SELECT 1 FROM email_settings WHERE name = ?', [self::MARKER]) !== null) {
            return;
        }
        Db::tx(static function (): void {
            // The row is also the lock: of two requests at the same moment only one gets past this line.
            if (Db::exec('INSERT IGNORE INTO email_settings (name, value) VALUES (?, ?)', [self::MARKER, array_keys(self::flows())]) === 0) {
                return;
            }
            foreach (self::flows() as $key => [$name, , , $doc]) {
                Flows::create($name, FlowDoc::clean($doc, true)['doc'], null, $key);
            }
        });
    }
}
