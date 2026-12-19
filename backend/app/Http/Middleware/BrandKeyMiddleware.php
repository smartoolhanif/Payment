<?php
declare(strict_types=1);

namespace App\Http\Middleware;

use App\Core\Crypto;
use App\Core\Db;
use App\Core\Request;
use App\Core\Response;

final class BrandKeyMiddleware
{
    /** @return callable(Request, callable):mixed */
    public static function handle(): callable
    {
        return static function (Request $req, callable $next): mixed {
            $apiKey = trim($req->header('x-brand-key'));
            if ($apiKey === '') {
                $apiKey = trim($req->bearerToken() ?? '');
            }
            if ($apiKey === '') {
                Response::error('BRAND_KEY_REQUIRED', 'Missing X-Brand-Key header.', 401);
                return null;
            }
            $hash = Crypto::sha256($apiKey);
            $brand = Db::fetchOne(
                'SELECT b.*, u.status AS owner_status, u.plan_id, u.plan_expires_at, u.api_ip_allow_list_json
                 FROM brands b
                 JOIN users u ON u.id = b.user_id
                 WHERE b.brand_key_hash = ? AND b.active = 1 AND u.deleted_at IS NULL',
                [$hash]
            );
            if ($brand === null) {
                Response::error('BRAND_KEY_INVALID', 'Invalid or inactive Brand API key.', 401);
                return null;
            }
            if (($brand['owner_status'] ?? '') !== 'active') {
                Response::error('ACCOUNT_DISABLED', 'Merchant account is disabled.', 403);
                return null;
            }
            $allowList = Db::decodeJson((string) ($brand['api_ip_allow_list_json'] ?? '[]'));
            if ($allowList !== [] && !in_array($req->ip(), $allowList, true)) {
                Response::error('IP_NOT_ALLOWED', 'Caller IP is not in merchant allowlist.', 403);
                return null;
            }
            $req->attributes['brand'] = $brand;
            return $next($req);
        };
    }
}
