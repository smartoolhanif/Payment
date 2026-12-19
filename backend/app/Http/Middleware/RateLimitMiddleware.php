<?php
declare(strict_types=1);

namespace App\Http\Middleware;

use App\Core\RateLimiter;
use App\Core\Request;
use App\Core\Response;

final class RateLimitMiddleware
{
    /** @return callable(Request, callable):mixed */
    public static function limit(string $scope, int $maxHits, int $windowSeconds): callable
    {
        return static function (Request $req, callable $next) use ($scope, $maxHits, $windowSeconds): mixed {
            $key = 'rl:' . $scope . ':' . $req->ip();
            $res = RateLimiter::check($key, $maxHits, $windowSeconds);
            if (!$res['allowed']) {
                header('Retry-After: ' . $res['retry_after']);
                Response::error('RATE_LIMITED', 'Too many requests. Please slow down.', 429, [
                    'retry_after' => $res['retry_after'],
                ]);
                return null;
            }
            return $next($req);
        };
    }
}
