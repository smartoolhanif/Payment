<?php
declare(strict_types=1);

namespace App\Http\Middleware;

use App\Core\Db;
use App\Core\Request;
use App\Core\Response;

final class EntitlementMiddleware
{
    /**
     * Check whether the merchant account has an active (or in-grace-period) subscription.
     * @return array{ok:bool, code?:string, message?:string, plan?:array<string,mixed>, overrides?:array<string,mixed>}
     */
    public static function evaluatePlan(string $userId): array
    {
        $user = Db::fetchOne(
            'SELECT u.id, u.role, u.plan_id, u.plan_expires_at, u.limits_override_json,
                    p.*
             FROM users u
             LEFT JOIN plans p ON p.id = u.plan_id
             WHERE u.id = ? AND u.deleted_at IS NULL',
            [$userId]
        );
        if ($user === null) {
            return ['ok' => false, 'code' => 'NOT_FOUND', 'message' => 'User not found.'];
        }
        // Admins/super admins bypass merchant plan limits.
        if (in_array((string) $user['role'], ['admin', 'super_admin'], true)) {
            return ['ok' => true, 'plan' => $user, 'overrides' => []];
        }
        if (empty($user['plan_id'])) {
            return ['ok' => false, 'code' => 'PLAN_EXPIRED', 'message' => 'No active subscription plan. Please subscribe to continue.'];
        }
        $graceDays = max(0, (int) ($user['grace_period_days'] ?? 0));
        if (!empty($user['plan_expires_at'])) {
            $expTs = strtotime((string) $user['plan_expires_at'] . ' UTC');
            $graceEndTs = $expTs + ($graceDays * 86400);
            if ($graceEndTs < time()) {
                return ['ok' => false, 'code' => 'PLAN_EXPIRED', 'message' => 'Your subscription plan has expired. Please renew to continue.'];
            }
        }
        $overrides = Db::decodeJson((string) ($user['limits_override_json'] ?? '{}'));
        return ['ok' => true, 'plan' => $user, 'overrides' => $overrides];
    }

    /**
     * Middleware enforcing an active plan and resource quota (brands, devices, wallets, links, monthly_payments).
     * @return callable(Request, callable):mixed
     */
    public static function requireQuota(string $resource): callable
    {
        return static function (Request $req, callable $next) use ($resource): mixed {
            $userId = null;
            if (isset($req->attributes['user']['id'])) {
                $userId = (string) $req->attributes['user']['id'];
                // Editing existing brand/wallet (PUT with {id}) should not be blocked by creation quota.
                if ($req->method === 'PUT' && $req->param('id', '') !== '') {
                    return $next($req);
                }
            } elseif (isset($req->attributes['brand']['user_id'])) {
                $userId = (string) $req->attributes['brand']['user_id'];
            }
            if ($userId === null) {
                return $next($req);
            }

            $eval = self::evaluatePlan($userId);
            if (!$eval['ok']) {
                Response::error((string) $eval['code'], (string) $eval['message'], 402);
                return null;
            }
            $plan = $eval['plan'] ?? [];
            if (in_array((string) ($plan['role'] ?? ''), ['admin', 'super_admin'], true)) {
                return $next($req);
            }
            $overrides = $eval['overrides'] ?? [];

            $usage = self::currentUsage($userId, $resource);
            $limit = self::limitFor($plan, $overrides, $resource);

            if ($limit >= 0 && $usage >= $limit) {
                Response::error(
                    'PLAN_LIMIT_REACHED',
                    sprintf('Plan limit reached for %s (%d/%d). Please upgrade your plan.', $resource, $usage, $limit),
                    402,
                    ['resource' => $resource, 'used' => $usage, 'limit' => $limit]
                );
                return null;
            }
            return $next($req);
        };
    }

    /**
     * Pure helper for quota comparison (unit-testable without DB).
     * @param array<string, mixed> $plan
     * @param array<string, mixed> $overrides
     */
    public static function limitFor(array $plan, array $overrides, string $resource): int
    {
        $map = [
            'brands' => 'max_brands',
            'devices' => 'max_devices',
            'wallets' => 'max_wallets',
            'links' => 'max_payment_links',
            'monthly_payments' => 'max_monthly_payments',
        ];
        $col = $map[$resource] ?? $resource;
        if (array_key_exists($col, $overrides) && is_numeric($overrides[$col])) {
            return (int) $overrides[$col];
        }
        return isset($plan[$col]) ? (int) $plan[$col] : 0;
    }

    private static function currentUsage(string $userId, string $resource): int
    {
        return match ($resource) {
            'brands' => (int) (Db::fetchValue('SELECT COUNT(*) FROM brands WHERE user_id = ? AND is_system = 0', [$userId]) ?? 0),
            'devices' => (int) (Db::fetchValue('SELECT COUNT(*) FROM devices WHERE user_id = ?', [$userId]) ?? 0),
            'wallets' => (int) (Db::fetchValue('SELECT COUNT(*) FROM wallets WHERE user_id = ?', [$userId]) ?? 0),
            'links' => (int) (Db::fetchValue('SELECT COUNT(*) FROM payment_links WHERE user_id = ?', [$userId]) ?? 0),
            'monthly_payments' => (int) (Db::fetchValue(
                'SELECT COUNT(*) FROM invoices WHERE user_id = ? AND created_at >= ?',
                [$userId, gmdate('Y-m-01 00:00:00')]
            ) ?? 0),
            default => 0,
        };
    }
}
