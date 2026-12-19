<?php
declare(strict_types=1);

namespace App\Http\Controllers;

use App\Core\Crypto;
use App\Core\Csrf;
use App\Core\Db;
use App\Core\Env;
use App\Core\Jwt;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;
use App\Http\Middleware\AuthMiddleware;
use App\Services\AuditService;

final class AdminCoreController
{
    public static function dashboard(Request $req): void
    {
        $todayStart = gmdate('Y-m-d 00:00:00');
        $monthStart = gmdate('Y-m-01 00:00:00');

        $kpis = [
            'total_users' => (int) (Db::fetchValue('SELECT COUNT(*) FROM users WHERE deleted_at IS NULL AND role = ?', ['user']) ?? 0),
            'active_subscriptions' => (int) (Db::fetchValue('SELECT COUNT(*) FROM subscriptions WHERE status IN (?, ?)', ['active', 'trial']) ?? 0),
            'mrr_bdt' => (float) (Db::fetchValue('SELECT COALESCE(SUM(total_bdt), 0) FROM platform_invoices WHERE status = ? AND paid_at >= ?', ['paid', $monthStart]) ?? 0),
            'today_revenue_bdt' => (float) (Db::fetchValue('SELECT COALESCE(SUM(total_bdt), 0) FROM platform_invoices WHERE status = ? AND paid_at >= ?', ['paid', $todayStart]) ?? 0),
            'today_merchant_volume' => (float) (Db::fetchValue('SELECT COALESCE(SUM(amount), 0) FROM invoices WHERE status = ? AND completed_at >= ?', ['completed', $todayStart]) ?? 0),
            'pending_orders' => (int) (Db::fetchValue('SELECT COUNT(*) FROM plan_orders WHERE status IN (?, ?)', ['pending', 'awaiting_verification']) ?? 0),
            'online_devices' => (int) (Db::fetchValue('SELECT COUNT(*) FROM devices WHERE active = 1 AND online = 1') ?? 0),
            'total_devices' => (int) (Db::fetchValue('SELECT COUNT(*) FROM devices') ?? 0),
            'open_tickets' => (int) (Db::fetchValue('SELECT COUNT(*) FROM tickets WHERE status IN (?, ?)', ['open', 'pending']) ?? 0),
            'open_flags' => (int) (Db::fetchValue('SELECT COUNT(*) FROM flags WHERE status = ?', ['open']) ?? 0),
        ];

        $recentOrders = Db::fetchAll(
            'SELECT o.id, o.amount_bdt, o.method, o.status, o.trx_id, o.created_at, u.name AS user_name, u.email, p.name_en AS plan_name
             FROM plan_orders o
             JOIN users u ON u.id = o.user_id
             JOIN plans p ON p.id = o.plan_id
             ORDER BY o.created_at DESC LIMIT 8'
        );
        foreach ($recentOrders as &$o) {
            $o['amount_bdt'] = (float) $o['amount_bdt'];
            $o['created_at'] = Db::toIso($o['created_at']);
        }

        $recentAudit = Db::fetchAll('SELECT id, actor, action, target, created_at FROM audit_logs ORDER BY created_at DESC LIMIT 10');
        foreach ($recentAudit as &$a) {
            $a['created_at'] = Db::toIso($a['created_at']);
        }

        Response::json([
            'kpis' => $kpis,
            'recent_orders' => $recentOrders,
            'recent_audit' => $recentAudit,
        ]);
    }

    public static function analytics(Request $req): void
    {
        $days = max(7, min(90, (int) $req->queryParam('days', 30)));
        $since = gmdate('Y-m-d 00:00:00', time() - ($days * 86400));

        $revenueSeries = Db::fetchAll(
            'SELECT DATE(paid_at) AS day, SUM(total_bdt) AS total, COUNT(*) AS count
             FROM platform_invoices WHERE status = ? AND paid_at >= ?
             GROUP BY DATE(paid_at) ORDER BY day ASC',
            ['paid', $since]
        );
        $volumeSeries = Db::fetchAll(
            'SELECT DATE(completed_at) AS day, SUM(amount) AS total, COUNT(*) AS count
             FROM invoices WHERE status = ? AND completed_at >= ?
             GROUP BY DATE(completed_at) ORDER BY day ASC',
            ['completed', $since]
        );
        $methodSplit = Db::fetchAll(
            'SELECT method, COUNT(*) AS count, SUM(amount) AS total
             FROM invoices WHERE status = ? AND completed_at >= ? AND method IS NOT NULL
             GROUP BY method ORDER BY total DESC',
            ['completed', $since]
        );
        $planMix = Db::fetchAll(
            'SELECT p.name_en, COUNT(u.id) AS users
             FROM plans p LEFT JOIN users u ON u.plan_id = p.id AND u.deleted_at IS NULL AND u.role = ?
             GROUP BY p.id, p.name_en ORDER BY users DESC',
            ['user']
        );

        Response::json([
            'days' => $days,
            'revenue_series' => $revenueSeries,
            'volume_series' => $volumeSeries,
            'method_split' => $methodSplit,
            'plan_mix' => $planMix,
        ]);
    }

    public static function search(Request $req): void
    {
        $q = trim((string) $req->queryParam('q', ''));
        if (mb_strlen($q) < 2) {
            Response::json(['users' => [], 'invoices' => [], 'orders' => []]);
            return;
        }
        $like = '%' . $q . '%';
        Response::json([
            'users' => Db::fetchAll('SELECT id, name, email, status, role FROM users WHERE deleted_at IS NULL AND (name LIKE ? OR email LIKE ? OR phone LIKE ?) LIMIT 10', [$like, $like, $like]),
            'invoices' => Db::fetchAll('SELECT id, public_id, amount, status, trx_id FROM invoices WHERE public_id LIKE ? OR trx_id LIKE ? OR order_id LIKE ? LIMIT 10', [$like, $like, $like]),
            'orders' => Db::fetchAll('SELECT id, amount_bdt, status, trx_id FROM plan_orders WHERE id LIKE ? OR trx_id LIKE ? LIMIT 10', [$like, $like]),
        ]);
    }

    public static function users(Request $req): void
    {
        $q = trim((string) $req->queryParam('q', ''));
        $status = trim((string) $req->queryParam('status', ''));
        $planId = trim((string) $req->queryParam('plan_id', ''));
        $where = ['u.deleted_at IS NULL', 'u.role = ?'];
        $params = ['user'];

        if ($q !== '') {
            $where[] = '(u.name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?)';
            $like = '%' . $q . '%';
            array_push($params, $like, $like, $like);
        }
        if ($status !== '' && in_array($status, ['active', 'suspended', 'banned'], true)) {
            $where[] = 'u.status = ?';
            $params[] = $status;
        }
        if ($planId !== '') {
            $where[] = 'u.plan_id = ?';
            $params[] = $planId;
        }

        $rows = Db::fetchAll(
            'SELECT u.id, u.name, u.email, u.phone, u.status, u.plan_id, u.plan_expires_at, u.wallet_balance,
                    u.tags_json, u.limits_override_json, u.internal_notes, u.last_login_at, u.created_at,
                    p.name_en AS plan_name,
                    (SELECT COUNT(*) FROM brands b WHERE b.user_id = u.id AND b.is_system = 0) AS brand_count,
                    (SELECT COUNT(*) FROM devices d WHERE d.user_id = u.id) AS device_count
             FROM users u
             LEFT JOIN plans p ON p.id = u.plan_id
             WHERE ' . implode(' AND ', $where) . '
             ORDER BY u.created_at DESC LIMIT 200',
            $params
        );
        foreach ($rows as &$r) {
            $r['wallet_balance'] = (float) $r['wallet_balance'];
            $r['tags'] = Db::decodeJson((string) ($r['tags_json'] ?? '[]'));
            $r['limits_override'] = Db::decodeJson((string) ($r['limits_override_json'] ?? '{}'));
            unset($r['tags_json'], $r['limits_override_json']);
            $r['plan_expires_at'] = Db::toIso($r['plan_expires_at']);
            $r['last_login_at'] = Db::toIso($r['last_login_at']);
            $r['created_at'] = Db::toIso($r['created_at']);
        }
        Response::json(['users' => $rows]);
    }

    public static function userDetail(Request $req): void
    {
        $id = $req->param('id');
        $user = Db::fetchOne(
            'SELECT u.id, u.name, u.email, u.phone, u.role, u.status, u.plan_id, u.plan_expires_at, u.wallet_balance,
                    u.tags_json, u.limits_override_json, u.internal_notes, u.last_login_at, u.created_at,
                    p.name_en AS plan_name
             FROM users u LEFT JOIN plans p ON p.id = u.plan_id
             WHERE u.id = ? AND u.deleted_at IS NULL',
            [$id]
        );
        if ($user === null) {
            Response::error('NOT_FOUND', 'User not found.', 404);
            return;
        }
        $user['wallet_balance'] = (float) $user['wallet_balance'];
        $user['tags'] = Db::decodeJson((string) ($user['tags_json'] ?? '[]'));
        $user['limits_override'] = Db::decodeJson((string) ($user['limits_override_json'] ?? '{}'));
        unset($user['tags_json'], $user['limits_override_json']);
        Response::json([
            'user' => $user,
            'subscriptions' => Db::fetchAll('SELECT * FROM subscriptions WHERE user_id = ? ORDER BY created_at DESC LIMIT 20', [$id]),
            'plan_history' => Db::fetchAll('SELECT * FROM plan_history WHERE user_id = ? ORDER BY created_at DESC LIMIT 30', [$id]),
            'credits_ledger' => Db::fetchAll('SELECT * FROM credits_ledger WHERE user_id = ? ORDER BY created_at DESC LIMIT 30', [$id]),
            'devices' => Db::fetchAll('SELECT id, name, active, online, last_seen_at, sms_count FROM devices WHERE user_id = ?', [$id]),
            'brands' => Db::fetchAll('SELECT id, name, active, website_url FROM brands WHERE user_id = ? AND is_system = 0', [$id]),
        ]);
    }

    public static function updateUser(Request $req): void
    {
        $admin = $req->attributes['user'];
        $id = $req->param('id');
        $row = Db::fetchOne('SELECT * FROM users WHERE id = ? AND deleted_at IS NULL', [$id]);
        if ($row === null) {
            Response::error('NOT_FOUND', 'User not found.', 404);
            return;
        }
        $name = Validator::string($req->input('name', $row['name']), 2, 120) ?? (string) $row['name'];
        $phone = Validator::phone($req->input('phone', $row['phone'])) ?? (string) $row['phone'];
        $status = Validator::enum($req->input('status', $row['status']), ['active', 'suspended', 'banned']) ?? (string) $row['status'];
        $notes = (string) $req->input('internal_notes', (string) ($row['internal_notes'] ?? ''));
        $tags = is_array($req->input('tags')) ? Db::encodeJson($req->input('tags')) : (string) $row['tags_json'];
        $overrides = is_array($req->input('limits_override')) ? Db::encodeJson($req->input('limits_override')) : (string) $row['limits_override_json'];

        Db::execute(
            'UPDATE users SET name = ?, phone = ?, status = ?, internal_notes = ?, tags_json = ?, limits_override_json = ? WHERE id = ?',
            [$name, $phone, $status, $notes, $tags, $overrides, $id]
        );
        AuditService::log((string) $admin['email'], (string) $admin['id'], (string) $admin['role'], 'user.updated', $id, ['status' => $row['status']], ['status' => $status], $req);
        Response::json(['ok' => true]);
    }

    public static function deleteUser(Request $req): void
    {
        $admin = $req->attributes['user'];
        $id = $req->param('id');
        Db::execute('UPDATE users SET deleted_at = ?, status = ? WHERE id = ? AND role = ?', [Db::nowUtc(), 'banned', $id, 'user']);
        Db::execute('UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL', [Db::nowUtc(), $id]);
        AuditService::log((string) $admin['email'], (string) $admin['id'], (string) $admin['role'], 'user.deleted', $id, null, null, $req);
        Response::json(['ok' => true]);
    }

    public static function adjustCredits(Request $req): void
    {
        $admin = $req->attributes['user'];
        $id = $req->param('id');
        $amount = (float) $req->input('amount', 0);
        $reason = Validator::string($req->input('reason', 'Admin adjustment'), 2, 255) ?? 'Admin adjustment';
        if (abs($amount) < 0.01) {
            Response::error('VALIDATION_ERROR', 'Non-zero amount is required.', 422);
            return;
        }
        $bal = Db::transaction(static function () use ($id, $amount, $reason, $admin): ?float {
            $u = Db::fetchOne('SELECT wallet_balance FROM users WHERE id = ? FOR UPDATE', [$id]);
            if ($u === null) {
                return null;
            }
            $next = max(0.0, round((float) $u['wallet_balance'] + $amount, 2));
            Db::execute('UPDATE users SET wallet_balance = ? WHERE id = ?', [$next, $id]);
            Db::execute(
                'INSERT INTO credits_ledger (id, user_id, amount, balance_after, type, reason, actor, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                [Crypto::id('crd'), $id, $amount, $next, $amount >= 0 ? 'credit' : 'debit', $reason, (string) $admin['email'], Db::nowUtc()]
            );
            return $next;
        });
        if ($bal === null) {
            Response::error('NOT_FOUND', 'User not found.', 404);
            return;
        }
        AuditService::log((string) $admin['email'], (string) $admin['id'], (string) $admin['role'], 'user.credit_adjusted', $id, null, ['amount' => $amount, 'balance_after' => $bal], $req);
        Response::json(['ok' => true, 'wallet_balance' => $bal]);
    }

    public static function assignSubscription(Request $req): void
    {
        $admin = $req->attributes['user'];
        $userId = $req->param('id');
        $planId = trim((string) $req->input('plan_id', ''));
        $days = (int) $req->input('days', 0);
        $reason = trim((string) $req->input('reason', 'Admin assignment')) ?: 'Admin assignment';
        $action = Validator::enum($req->input('action', 'assigned'), ['assigned', 'extended', 'revoked']) ?? 'assigned';

        $user = Db::fetchOne('SELECT * FROM users WHERE id = ? AND deleted_at IS NULL', [$userId]);
        if ($user === null) {
            Response::error('NOT_FOUND', 'User not found.', 404);
            return;
        }
        $now = Db::nowUtc();

        if ($action === 'revoked') {
            Db::execute('UPDATE subscriptions SET status = ?, cancelled_at = ? WHERE user_id = ? AND status IN (?, ?)', ['cancelled', $now, $userId, 'active', 'trial']);
            Db::execute('UPDATE users SET plan_expires_at = ? WHERE id = ?', [$now, $userId]);
            Db::execute(
                'INSERT INTO plan_history (id, user_id, action, from_plan_id, reason, actor, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
                [Crypto::id('plh'), $userId, 'revoked', $user['plan_id'], $reason, (string) $admin['email'], $now]
            );
            Response::json(['ok' => true]);
            return;
        }

        $plan = Db::fetchOne('SELECT * FROM plans WHERE id = ?', [$planId !== '' ? $planId : (string) $user['plan_id']]);
        if ($plan === null) {
            Response::error('PLAN_NOT_FOUND', 'Plan not found.', 404);
            return;
        }
        $delta = $days > 0 ? $days : max(1, (int) $plan['duration_days']);
        $baseTs = time();
        if ($action === 'extended' && !empty($user['plan_expires_at'])) {
            $curTs = strtotime((string) $user['plan_expires_at'] . ' UTC');
            if ($curTs > $baseTs) {
                $baseTs = $curTs;
            }
        }
        $expiresAt = gmdate('Y-m-d H:i:s', $baseTs + ($delta * 86400));

        Db::execute('UPDATE subscriptions SET status = ? WHERE user_id = ? AND status IN (?, ?)', ['expired', $userId, 'active', 'trial']);
        Db::execute(
            'INSERT INTO subscriptions (id, user_id, plan_id, starts_at, expires_at, amount_paid, source, reason, status, created_at)
             VALUES (?, ?, ?, ?, ?, 0.00, ?, ?, ?, ?)',
            [Crypto::id('sub'), $userId, (string) $plan['id'], $now, $expiresAt, 'admin_assigned', $reason, 'active', $now]
        );
        Db::execute('UPDATE users SET plan_id = ?, plan_expires_at = ? WHERE id = ?', [(string) $plan['id'], $expiresAt, $userId]);
        Db::execute(
            'INSERT INTO plan_history (id, user_id, action, from_plan_id, to_plan_id, days_delta, reason, actor, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [Crypto::id('plh'), $userId, $action, $user['plan_id'], (string) $plan['id'], $delta, $reason, (string) $admin['email'], $now]
        );
        AuditService::log((string) $admin['email'], (string) $admin['id'], (string) $admin['role'], 'subscription.' . $action, $userId, ['plan_id' => $user['plan_id']], ['plan_id' => $plan['id'], 'expires_at' => $expiresAt], $req);
        Response::json(['ok' => true, 'plan_id' => $plan['id'], 'plan_expires_at' => Db::toIso($expiresAt)]);
    }

    public static function subscriptions(Request $req): void
    {
        $rows = Db::fetchAll(
            'SELECT s.*, u.name AS user_name, u.email, p.name_en AS plan_name
             FROM subscriptions s
             JOIN users u ON u.id = s.user_id
             JOIN plans p ON p.id = s.plan_id
             ORDER BY s.created_at DESC LIMIT 200'
        );
        Response::json(['subscriptions' => $rows]);
    }

    public static function impersonate(Request $req): void
    {
        $admin = $req->attributes['user'];
        $targetId = $req->param('id');
        $target = AuthController::publicUser($targetId);
        if ($target === null || ($target['role'] ?? '') !== 'user') {
            Response::error('NOT_FOUND', 'Merchant account not found.', 404);
            return;
        }
        $cfg = Env::config('app');
        $secure = $req->isHttps() || ($cfg['env'] ?? 'production') === 'production';
        $domain = (string) ($cfg['cookie_domain'] ?? '');
        $jwt = Jwt::encode([
            'sub' => (string) $target['id'],
            'role' => 'user',
            'email' => (string) $target['email'],
            'impersonated_by' => (string) $admin['id'],
        ], Env::get('JWT_SECRET', ''), 1800);
        Response::setCookie(AuthMiddleware::ACCESS_COOKIE, $jwt, time() + 1800, true, $secure, 'Lax', $domain);
        $csrf = Csrf::issue($secure, $domain);
        AuditService::log((string) $admin['email'], (string) $admin['id'], (string) $admin['role'], 'user.impersonate', $targetId, null, null, $req);
        Response::json(['user' => $target, 'csrf_token' => $csrf]);
    }
}
