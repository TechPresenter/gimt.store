<?php
declare(strict_types=1);

namespace Gimt\Email;

use Gimt\Core\Db;
use Gimt\Core\Logger;
use Gimt\Email\Render\Renderer;
use Gimt\Support\Format;
use Throwable;

/** Designs of the mails the shop sends by itself: the owner's, or the built-in one. */
final class Templates
{
    /** @return array{subject: string, html: string, text: string} for Mailer::queue() */
    public static function render(string $key, Context $context): array
    {
        $stored = Db::value('SELECT design FROM email_templates WHERE template_key = ?', [$key]);
        if ($stored !== null) {
            try {
                return Renderer::render(Format::json($stored), $context);
            } catch (Throwable $e) {
                // An order confirmation in the standard look is better than none.
                Logger::exception($e, ['mail_template' => $key]);
            }
        }
        return Renderer::render(self::builtIn($key), $context);
    }

    public static function builtIn(string $key): array
    {
        static $presets = null;
        $presets ??= require __DIR__ . '/Presets/templates.php';
        return Design::compose(...$presets[$key]);
    }
}
