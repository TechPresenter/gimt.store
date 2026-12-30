<?php
declare(strict_types=1);

namespace Gimt\Core;

use Closure;

/**
 * Patterns: {name} one segment, {id:int} digits passed as int, {path:any} the rest including slashes.
 * Handlers are [Controller::class, 'method'] or closures and receive (Request, ...params).
 * Middleware is fn (Request, callable $next): Response. Literal paths win over patterns.
 */
final class Router
{
    private const TYPES = ['' => '([^/]+)', 'int' => '(\d{1,9})', 'any' => '(.+)'];

    /** @var array<string, array<string, array>> path => method => route */
    private array $literal = [];
    /** @var array<string, array{types: list<string>, methods: array<string, array>}> regex => route */
    private array $patterns = [];
    private string $prefix = '';
    /** @var list<Closure> */
    private array $middleware = [];

    public function get(string $path, array|Closure $handler, array $middleware = []): void
    {
        $this->add('GET', $path, $handler, $middleware);
    }

    public function post(string $path, array|Closure $handler, array $middleware = []): void
    {
        $this->add('POST', $path, $handler, $middleware);
    }

    public function put(string $path, array|Closure $handler, array $middleware = []): void
    {
        $this->add('PUT', $path, $handler, $middleware);
    }

    public function patch(string $path, array|Closure $handler, array $middleware = []): void
    {
        $this->add('PATCH', $path, $handler, $middleware);
    }

    public function delete(string $path, array|Closure $handler, array $middleware = []): void
    {
        $this->add('DELETE', $path, $handler, $middleware);
    }

    /** Everything registered inside $define gets the prefix and the middleware (outermost first). */
    public function group(string $prefix, array $middleware, callable $define): void
    {
        $outer = [$this->prefix, $this->middleware];
        $this->prefix .= $prefix;
        array_push($this->middleware, ...$middleware);
        $define($this);
        [$this->prefix, $this->middleware] = $outer;
    }

    public function dispatch(Request $request): Response
    {
        $method = $request->method === 'HEAD' ? 'GET' : $request->method;
        $path = $request->path === '/' ? '/' : rtrim($request->path, '/');

        $routes = $this->literal[$path] ?? [];
        $allowed = array_keys($routes);
        if (isset($routes[$method])) {
            return $this->call($routes[$method], $request, []);
        }
        foreach ($this->patterns as $regex => $pattern) {
            if (!preg_match($regex, $path, $captured)) {
                continue;
            }
            if (isset($pattern['methods'][$method])) {
                return $this->call($pattern['methods'][$method], $request, self::params($pattern['types'], array_slice($captured, 1)));
            }
            array_push($allowed, ...array_keys($pattern['methods']));
        }
        throw $allowed === [] ? ApiException::notFound('This address does not exist.') : ApiException::methodNotAllowed(array_values(array_unique($allowed)));
    }

    private function add(string $method, string $path, array|Closure $handler, array $middleware): void
    {
        $path = rtrim($this->prefix . $path, '/') ?: '/';
        $route = ['handler' => $handler, 'middleware' => [...$this->middleware, ...$middleware]];
        if (!str_contains($path, '{')) {
            $this->literal[$path][$method] = $route;
            return;
        }
        $types = [];
        $regex = '';
        foreach (preg_split('/(\{\w+(?::\w+)?\})/', $path, -1, PREG_SPLIT_DELIM_CAPTURE) as $part) {
            if (str_starts_with($part, '{')) {
                $types[] = $type = explode(':', trim($part, '{}'))[1] ?? '';
                $regex .= self::TYPES[$type];
            } else {
                $regex .= preg_quote($part, '#');
            }
        }
        $this->patterns["#^$regex$#D"]['types'] = $types;
        $this->patterns["#^$regex$#D"]['methods'][$method] = $route;
    }

    private function call(array $route, Request $request, array $params): Response
    {
        $handler = $route['handler'];
        $next = static function (Request $request) use ($handler, $params): Response {
            if (is_array($handler)) {
                $handler = [new $handler[0](), $handler[1]];
            }
            return $handler($request, ...$params);
        };
        foreach (array_reverse($route['middleware']) as $middleware) {
            $next = static fn (Request $request): Response => $middleware($request, $next);
        }
        return $next($request);
    }

    private static function params(array $types, array $values): array
    {
        return array_map(static function (string $type, string $value): int|string {
            if ($type === 'int') {
                return (int) $value;
            }
            $value = rawurldecode($value);
            return preg_match('/^[^\x00-\x1F\x7F]+$/u', $value) ? $value : throw ApiException::notFound();
        }, $types, $values);
    }
}
