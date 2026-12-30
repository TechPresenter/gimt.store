<?php
declare(strict_types=1);

namespace Gimt\Core;

use Gimt\Security\AddressRules;
use Gimt\Store\Seo\SeoController;
use Gimt\Support\Audit;
use Gimt\Support\Features;
use Gimt\Support\ImageResizer;
use Throwable;

final class App
{
    public const API = '/api/v1';

    private static ?Router $router = null;

    public static function run(): void
    {
        $request = Request::fromGlobals();
        self::handle($request)->send($request->method !== 'HEAD');
        Later::run();
    }

    /** Turns any request into a response; exceptions become JSON errors. */
    public static function handle(Request $request): Response
    {
        try {
            $response = self::boot()->dispatch($request);
        } catch (Throwable $e) {
            $response = ErrorHandler::toResponse($e);
        }
        // An API with an address of its own: search engines shall find everything at the shop, and nothing twice.
        $isDirect = Config::str('app.proxy_secret') !== '' && !$request->isFromFrontend();
        return $isDirect ? $response->header('X-Robots-Tag', 'noindex') : $response;
    }

    /** Loads the routes files, which also register the listeners of Hooks. Console commands need those too. */
    public static function boot(): Router
    {
        if (self::$router !== null) {
            return self::$router;
        }
        $router = new Router();
        // Addresses outside the API: the web server and the storefront hand them over as they are.
        $router->get('/', static fn (): Response => Response::redirect(Config::url('/')));
        $router->get('/media/w{width:int}/{path:any}', [ImageResizer::class, 'serve']);
        $router->get('/feeds/google.xml', [SeoController::class, 'googleFeed'], [Features::need('google_feed')]);
        $router->group(self::API, [Csrf::check(...), AddressRules::guard(...), Audit::watch(...)], static function (Router $router): void {
            foreach (glob(Config::root('routes/*.php')) as $file) {
                (require $file)($router);
            }
        });
        return self::$router = $router;
    }
}
