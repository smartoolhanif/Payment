<?php
declare(strict_types=1);

namespace App\Core;

final class Router
{
    /** @var array<int, array{method:string, pattern:string, keys:array<int,string>, handler:callable, middleware:array<int,callable>}> */
    private array $routes = [];

    /** @param array<int, callable> $middleware */
    public function add(string $method, string $path, callable $handler, array $middleware = []): void
    {
        $keys = [];
        $normalized = '/' . trim($path, '/');
        if ($normalized === '/') {
            $regex = '#^/$#';
        } else {
            $regexBody = preg_replace_callback('/\{([a-zA-Z_][a-zA-Z0-9_]*)\}/', static function (array $m) use (&$keys): string {
                $keys[] = $m[1];
                return '([^/]+)';
            }, $normalized);
            $regex = '#^' . $regexBody . '/?$#';
        }

        $this->routes[] = [
            'method' => strtoupper($method),
            'pattern' => $regex,
            'keys' => $keys,
            'handler' => $handler,
            'middleware' => $middleware,
        ];
    }

    /** @param array<int, callable> $middleware */
    public function get(string $path, callable $handler, array $middleware = []): void
    {
        $this->add('GET', $path, $handler, $middleware);
    }

    /** @param array<int, callable> $middleware */
    public function post(string $path, callable $handler, array $middleware = []): void
    {
        $this->add('POST', $path, $handler, $middleware);
    }

    /** @param array<int, callable> $middleware */
    public function put(string $path, callable $handler, array $middleware = []): void
    {
        $this->add('PUT', $path, $handler, $middleware);
    }

    /** @param array<int, callable> $middleware */
    public function patch(string $path, callable $handler, array $middleware = []): void
    {
        $this->add('PATCH', $path, $handler, $middleware);
    }

    /** @param array<int, callable> $middleware */
    public function delete(string $path, callable $handler, array $middleware = []): void
    {
        $this->add('DELETE', $path, $handler, $middleware);
    }

    public function dispatch(Request $req): void
    {
        $pathMatched = false;
        foreach ($this->routes as $route) {
            if (!preg_match($route['pattern'], $req->path, $matches)) {
                continue;
            }
            $pathMatched = true;
            if ($route['method'] !== $req->method) {
                continue;
            }
            $params = [];
            foreach ($route['keys'] as $i => $key) {
                $params[$key] = rawurldecode($matches[$i + 1]);
            }
            $req->params = $params;

            $pipeline = $route['handler'];
            foreach (array_reverse($route['middleware']) as $mw) {
                $next = $pipeline;
                $pipeline = static function (Request $r) use ($mw, $next): mixed {
                    return $mw($r, $next);
                };
            }
            $pipeline($req);
            return;
        }

        if ($pathMatched) {
            Response::error('METHOD_NOT_ALLOWED', 'HTTP method not allowed for this endpoint.', 405);
            return;
        }
        Response::error('NOT_FOUND', 'API endpoint not found.', 404);
    }
}
