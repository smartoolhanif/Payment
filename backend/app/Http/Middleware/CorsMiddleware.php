<?php
declare(strict_types=1);

namespace App\Http\Middleware;

use App\Core\Env;
use App\Core\Request;
use App\Core\Response;

final class CorsMiddleware
{
    public static function handle(Request $req): bool
    {
        $origin = $req->header('origin');
        $cfg = Env::config('app');
        $allowed = $cfg['cors_origins'] ?? [];
        if (is_array($allowed) && $origin !== '' && in_array($origin, $allowed, true)) {
            header('Access-Control-Allow-Origin: ' . $origin);
            header('Access-Control-Allow-Credentials: true');
            header('Vary: Origin');
            header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
            header('Access-Control-Allow-Headers: Content-Type, X-CSRF-Token, X-Brand-Key, X-Device-Key, X-Timestamp, X-Nonce, X-Signature, X-Cron-Token, Authorization');
        }

        if ($req->method === 'OPTIONS') {
            Response::noContent();
            return false;
        }
        return true;
    }
}
