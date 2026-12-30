<?php
declare(strict_types=1);

namespace Gimt\Analytics;

/** Device, browser and system from what a browser says about itself. The text itself is not kept. */
final class Agent
{
    /** The first that fits wins: nearly all of them also call themselves Chrome or Safari. */
    private const BROWSERS = [
        'Instagram' => '~\bInstagram\b~',
        'Facebook' => '~\bFB(?:AN|AV|_IAB|IOS)\b~',
        'WhatsApp' => '~\bWhatsApp/~',
        'Samsung Internet' => '~SamsungBrowser/~',
        'UC Browser' => '~UC ?Browser|UCWEB/~',
        'Opera' => '~\bOP(?:R|T|X|iOS)/|Opera~',
        'Edge' => '~\bEdg(?:e|A|iOS)?/~',
        'Firefox' => '~Firefox/|FxiOS/~',
        'Yandex Browser' => '~YaBrowser/~',
        'Mi Browser' => '~MiuiBrowser/~',
        'Vivo Browser' => '~VivoBrowser/~',
        'Oppo Browser' => '~HeyTapBrowser/~',
        'DuckDuckGo' => '~DuckDuckGo/|\bDdg/~',
        'Google app' => '~\bGSA/~',
        'Other app' => '~; wv\)|iP(?:hone|ad|od)(?!.*(?:Safari|CriOS)/)~',
        'Chrome' => '~Chrome/|CriOS/~',
        'Safari' => '~Safari/~',
    ];
    private const SYSTEMS = [
        'KaiOS' => '~KAIOS/~i',
        'Windows' => '~Windows~',
        'Android' => '~Android|\bAdr \d~',
        'iOS' => '~iPhone|iPad|iPod~',
        'ChromeOS' => '~\bCrOS\b~',
        'macOS' => '~Macintosh~',
        'Linux' => '~Linux|X11~',
    ];
    /** Widths of screens in CSS pixels: a phone is narrower than the first, a tablet than the second. */
    private const PHONE = 600;
    private const TABLET = 1100;

    /** Programs are not visitors. Every browser starts with one of three names, for historical reasons. */
    public static function isRobot(string $agent): bool
    {
        return preg_match('~^(?:Mozilla|Opera|UCWEB)/~', $agent) !== 1 || preg_match('~' . Lists::get('robots') . '~i', $agent) === 1;
    }

    /** @return array{device: 'phone'|'tablet'|'computer', browser: string, os: string} */
    public static function read(string $agent, int $screen = 0): array
    {
        $os = self::first(self::SYSTEMS, $agent);
        $browser = self::first(self::BROWSERS, $agent);
        $device = match (true) {
            preg_match('~\bTV\b|SmartTV|\bAFT[A-Z]|BRAVIA|CrKey|Web0S~i', $agent) === 1 => 'computer',
            preg_match('~iPad|Tablet|\bSilk/(?!.*Mobi)~', $agent) === 1 => 'tablet',
            preg_match('~Mobi|iPhone|iPod|KAIOS|Opera Mini|UCWEB~i', $agent) === 1 => 'phone',
            $os === 'Android' => 'tablet',
            default => 'computer',
        };
        // An iPad says it is a Mac, and so does an iPhone, or an Android phone that it is a computer with Linux, when the
        // visitor asked for the desktop version. The width of the screen gives them away.
        $isDisguised = $device === 'computer' && $screen > 0 && $screen < match (true) {
            $os === 'macOS', $browser === 'Samsung Internet' => self::TABLET,
            $os === 'Linux' => self::PHONE,
            default => 0,
        };
        if ($isDisguised) {
            [$device, $os] = [$screen < self::PHONE ? 'phone' : 'tablet', $os === 'macOS' ? 'iOS' : 'Android'];
        }
        return ['device' => $device, 'browser' => $browser, 'os' => $os];
    }

    private static function first(array $patterns, string $agent): string
    {
        foreach ($patterns as $name => $pattern) {
            if (preg_match($pattern, $agent) === 1) {
                return $name;
            }
        }
        return 'Other';
    }
}
