<?php
declare(strict_types=1);

namespace Gimt\Email;

use Gimt\Core\ApiException;
use Gimt\Core\Config;
use Gimt\Core\RateLimiter;
use Gimt\Core\Request;
use Gimt\Core\Response;

/** What the links in marketing mails lead to. */
final class PublicController
{
    /** Programs that open links to check them; their visits are no clicks of the reader. */
    private const ROBOTS = '/bot\b|crawl|spider|scan|preview|monitor|curl|wget|python|headless/i';

    /** GET /email/c/{token}: counts the click and goes on. A changed address leads to the start page, never to another website. */
    public function click(Request $request, string $token): Response
    {
        $isReader = $request->method === 'GET' && $request->userAgent() !== '' && !preg_match(self::ROBOTS, $request->userAgent());
        return Response::redirect(Tracking::target($token, $isReader) ?? Config::url('/'));
    }

    /** GET /email/o/{token}.gif: a picture of one transparent pixel. */
    public function open(Request $request, string $file): Response
    {
        if ($request->method === 'GET') {
            Tracking::opened(basename($file, '.gif'));
        }
        return Response::file($request, __DIR__ . '/pixel.gif', 'pixel.gif', 'image/gif', inline: true);
    }

    /** GET /email/unsubscribe?token= */
    public function show(Request $request): Response
    {
        RateLimiter::hit('unsubscribe', $request->ip(), 60, 3600);
        return Response::json(self::shape(self::subscriber($request->query('token') ?? '')));
    }

    /** POST /email/unsubscribe {token} */
    public function unsubscribe(Request $request): Response
    {
        $subscriber = self::read($request);
        if ($subscriber !== null) {
            Tracking::unsubscribe($subscriber);
        }
        return Response::json(self::shape($subscriber));
    }

    /** POST /email/resubscribe {token}: for people who tapped by mistake. */
    public function resubscribe(Request $request): Response
    {
        $subscriber = self::read($request);
        if ($subscriber !== null) {
            People::resubscribe($subscriber['email']);
        }
        return Response::json(self::shape($subscriber));
    }

    /**
     * POST /webhooks/unsubscribe/{token}: the button of the mail program itself (RFC 8058). It sends no header and no cookie
     * of ours. Not limited per address: thousands of readers share the servers of Gmail.
     */
    public function oneClick(Request $request, string $token): Response
    {
        $subscriber = self::subscriber($token);
        if ($subscriber !== null) {
            Tracking::unsubscribe($subscriber);
        }
        return Response::json(['ok' => true]);
    }

    /** GET /webhooks/unsubscribe/{token}: some programs open the address instead; then the page asks first. */
    public function openPage(Request $request, string $token): Response
    {
        return Response::redirect(Config::url('/unsubscribe?token=' . rawurlencode($token)));
    }

    private static function read(Request $request): ?array
    {
        RateLimiter::hit('unsubscribe', $request->ip(), 60, 3600);
        return self::subscriber($request->validate(['token' => 'required|string|max:80'])['token']);
    }

    /** @return ?array{email: string, send_id: ?int} null for the link of a test mail */
    private static function subscriber(string $token): ?array
    {
        return $token === Preview::TEST_TOKEN ? null : Tracking::subscriber($token)
            ?? throw ApiException::validation(['token' => 'This unsubscribe link is not valid. Please use the link in our latest e-mail.']);
    }

    /** UnsubscribeState: anybody with the link sees this, so the address is shown in part only. */
    private static function shape(?array $subscriber): array
    {
        return $subscriber === null
            ? ['email' => null, 'is_test' => true, 'is_subscribed' => false]
            : ['email' => People::masked($subscriber['email']), 'is_test' => false, 'is_subscribed' => People::hasConsent($subscriber['email'])];
    }
}
