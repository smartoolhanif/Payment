<?php
declare(strict_types=1);

namespace App\Http\Middleware;

use App\Core\Csrf;
use App\Core\Env;
use App\Core\Request;
use App\Core\Response;

final class CsrfMiddleware
{
    /** @return callable(Request, callable):mixed */
    public static function verify(): callable
    {
        return static function (Request $req, callable $next): mixed {
            if (in_array($req->method, ['GET', 'HEAD', 'OPTIONS'], true)) {
                return $next($req);
            }

            // Skip CSRF check when caller authenticated with non-cookie API key/Bearer token
            if ($req->cookie(AuthMiddleware::ACCESS_COOKIE) === '' && $req->bearerToken() !== null) {
                return $next($req);
            }

            // Origin check when browser supplies Origin header
            $origin = $req->header('origin');
            if ($origin !== '') {
                $allowed = Env::config('app')['cors_origins'] ?? [];
                $appUrl = rtrim(Env::get('APP_URL', 'https://payment.hanifyt.shop'), '/');
                $okOrigins = is_array($allowed) ? array_merge($allowed, [$appUrl]) : [$appUrl];
                if (!in_array(rtrim($origin, '/'), array_map(static fn (string $u): string => rtrim($u, '/'), $okOrigins), true)) {
                    Response::error('CSRF_ORIGIN_MISMATCH', 'Request origin is not allowed.', 403);
                    return null;
                }
            }

            if (!Csrf::verify($req)) {
                Response::error('CSRF_INVALID', 'Invalid or missing CSRF token.', 403);
                return null;
            }
            return $next($req);
        };
    }
}
