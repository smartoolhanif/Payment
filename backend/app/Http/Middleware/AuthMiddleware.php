<?php
declare(strict_types=1);

namespace App\Http\Middleware;

use App\Core\Db;
use App\Core\Env;
use App\Core\Jwt;
use App\Core\Request;
use App\Core\Response;

final class AuthMiddleware
{
    public const ACCESS_COOKIE = 'paynest_access';
    public const REFRESH_COOKIE = 'paynest_refresh';

    /** @return callable(Request, callable):mixed */
    public static function user(): callable
    {
        return static function (Request $req, callable $next): mixed {
            $user = self::resolveUser($req);
            if ($user === null) {
                Response::error('UNAUTHENTICATED', 'Authentication required.', 401);
                return null;
            }
            if (($user['status'] ?? '') !== 'active') {
                Response::error('ACCOUNT_DISABLED', 'Your account is suspended or disabled.', 403);
                return null;
            }
            $req->attributes['user'] = $user;
            return $next($req);
        };
    }

    /** @return callable(Request, callable):mixed */
    public static function admin(?string $permission = null): callable
    {
        return static function (Request $req, callable $next) use ($permission): mixed {
            $user = self::resolveUser($req);
            if ($user === null) {
                Response::error('UNAUTHENTICATED', 'Admin authentication required.', 401);
                return null;
            }
            if (($user['status'] ?? '') !== 'active') {
                Response::error('ACCOUNT_DISABLED', 'Account is disabled.', 403);
                return null;
            }
            if (!in_array((string) $user['role'], ['admin', 'super_admin'], true)) {
                Response::error('FORBIDDEN', 'Admin access required.', 403);
                return null;
            }
            $perms = self::loadPermissions($user);
            $user['permissions'] = $perms;
            if ($permission !== null && $user['role'] !== 'super_admin' && !in_array($permission, $perms, true)) {
                Response::error('FORBIDDEN', 'Insufficient permission: ' . $permission, 403);
                return null;
            }
            $req->attributes['user'] = $user;
            return $next($req);
        };
    }

    /** @return array<string, mixed>|null */
    public static function resolveUser(Request $req): ?array
    {
        $token = $req->cookie(self::ACCESS_COOKIE);
        if ($token === '') {
            $token = $req->bearerToken() ?? '';
        }
        if ($token === '') {
            return null;
        }
        $secret = Env::get('JWT_SECRET', '');
        if ($secret === '') {
            return null;
        }
        $claims = Jwt::decode($token, $secret);
        if ($claims === null || empty($claims['sub'])) {
            return null;
        }
        $user = Db::fetchOne(
            'SELECT u.id, u.name, u.email, u.phone, u.role, u.role_id, u.status, u.email_verified_at,
                    u.plan_id, u.plan_expires_at, u.wallet_balance, u.two_factor_enabled,
                    u.notify_email, u.notify_telegram, u.telegram_chat_id, u.default_timeout_minutes,
                    u.limits_override_json, u.api_ip_allow_list_json, u.created_at,
                    p.name_en AS plan_name_en, p.name_bn AS plan_name_bn
             FROM users u
             LEFT JOIN plans p ON p.id = u.plan_id
             WHERE u.id = ? AND u.deleted_at IS NULL',
            [(string) $claims['sub']]
        );
        return $user;
    }

    /**
     * @param array<string, mixed> $user
     * @return array<int, string>
     */
    public static function loadPermissions(array $user): array
    {
        if (($user['role'] ?? '') === 'super_admin') {
            $rows = Db::fetchAll('SELECT perm_key FROM permissions');
            return array_values(array_map(static fn (array $r): string => (string) $r['perm_key'], $rows));
        }
        if (empty($user['role_id'])) {
            return [];
        }
        $rows = Db::fetchAll(
            'SELECT perm_key FROM role_permissions WHERE role_id = ?',
            [(string) $user['role_id']]
        );
        return array_values(array_map(static fn (array $r): string => (string) $r['perm_key'], $rows));
    }
}
