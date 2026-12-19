<?php
declare(strict_types=1);

namespace App\Http\Controllers;

use App\Core\Crypto;
use App\Core\Db;
use App\Core\Mailer;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;
use App\Services\AuditService;

final class AdminBillingController
{
    // ---- Plans ----
    public static function plans(Request $req): void
    {
        $rows = Db::fetchAll('SELECT * FROM plans ORDER BY sort_order ASC, created_at ASC');
        foreach ($rows as &$p) {
            $p['price_bdt'] = (float) $p['price_bdt'];
            $p['price_usd'] = (float) $p['price_usd'];
            $p['features'] = Db::decodeJson((string) ($p['features_json'] ?? '[]'));
            unset($p['features_json']);
        }
        Response::json(['plans' => $rows]);
    }

    public static function savePlan(Request $req): void
    {
        $admin = $req->attributes['user'];
        $id = $req->param('id', '');
        $nameEn = Validator::string($req->input('name_en'), 2, 120);
        $nameBn = Validator::string($req->input('name_bn', $nameEn), 1, 120) ?? ($nameEn ?? '');
        $cycle = Validator::enum($req->input('billing_cycle', 'monthly'), ['trial', 'daily', 'weekly', 'monthly', 'quarterly', 'half_yearly', 'yearly', 'lifetime', 'custom']);
        if ($nameEn === null || $cycle === null) {
            Response::error('VALIDATION_ERROR', 'Valid name_en and billing_cycle are required.', 422);
            return;
        }
        $slug = Validator::slug((string) $req->input('slug', $nameEn));
        $features = Db::encodeJson(is_array($req->input('features')) ? $req->input('features') : []);
        $data = [
            $slug, $nameBn, $nameEn, (string) $req->input('description', ''),
            max(0, (float) $req->input('price_bdt', 0)), max(0, (float) $req->input('price_usd', 0)),
            $cycle, max(1, (int) $req->input('duration_days', 30)), max(0, (int) $req->input('trial_days', 0)),
            max(0, (int) $req->input('grace_period_days', 3)), (int) $req->input('max_brands', 1),
            (int) $req->input('max_devices', 1), (int) $req->input('max_wallets', 2),
            (int) $req->input('max_monthly_payments', 100), (int) $req->input('max_payment_links', 5),
            (int) $req->input('api_rpm', 60), (int) $req->input('webhook_retries', 5),
            (int) $req->input('sms_retention_days', 90), (int) ((bool) $req->input('remove_branding', false)),
            (int) ((bool) $req->input('custom_logo', false)), (int) ((bool) $req->input('priority_support', false)),
            (int) ((bool) $req->input('binance_tab', false)), (int) ((bool) $req->input('popular', false)),
            (int) ((bool) $req->input('active', true)), (int) ((bool) $req->input('archived', false)),
            $features, (int) $req->input('sort_order', 0),
        ];

        if ($id !== '') {
            Db::execute(
                'UPDATE plans SET slug=?, name_bn=?, name_en=?, description=?, price_bdt=?, price_usd=?, billing_cycle=?,
                                  duration_days=?, trial_days=?, grace_period_days=?, max_brands=?, max_devices=?, max_wallets=?,
                                  max_monthly_payments=?, max_payment_links=?, api_rpm=?, webhook_retries=?, sms_retention_days=?,
                                  remove_branding=?, custom_logo=?, priority_support=?, binance_tab=?, popular=?, active=?, archived=?,
                                  features_json=?, sort_order=? WHERE id=?',
                array_merge($data, [$id])
            );
            AuditService::log((string) $admin['email'], (string) $admin['id'], (string) $admin['role'], 'plan.updated', $id, null, null, $req);
            Response::json(['plan' => Db::fetchOne('SELECT * FROM plans WHERE id = ?', [$id])]);
            return;
        }
        $planId = Crypto::id('plan');
        Db::execute(
            'INSERT INTO plans (id, slug, name_bn, name_en, description, price_bdt, price_usd, billing_cycle,
                                duration_days, trial_days, grace_period_days, max_brands, max_devices, max_wallets,
                                max_monthly_payments, max_payment_links, api_rpm, webhook_retries, sms_retention_days,
                                remove_branding, custom_logo, priority_support, binance_tab, popular, active, archived,
                                features_json, sort_order, created_at)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
            array_merge([$planId], $data, [Db::nowUtc()])
        );
        AuditService::log((string) $admin['email'], (string) $admin['id'], (string) $admin['role'], 'plan.created', $planId, null, null, $req);
        Response::json(['plan' => Db::fetchOne('SELECT * FROM plans WHERE id = ?', [$planId])], 201);
    }

    // ---- Plan Orders & Platform Invoices ----
    public static function orders(Request $req): void
    {
        $status = trim((string) $req->queryParam('status', ''));
        $where = $status !== '' ? 'WHERE o.status = ?' : '';
        $params = $status !== '' ? [$status] : [];
        $rows = Db::fetchAll(
            "SELECT o.*, u.name AS user_name, u.email, p.name_en AS plan_name
             FROM plan_orders o JOIN users u ON u.id = o.user_id JOIN plans p ON p.id = o.plan_id
             {$where} ORDER BY o.created_at DESC LIMIT 200",
            $params
        );
        Response::json(['orders' => $rows]);
    }

    public static function reviewOrder(Request $req): void
    {
        $admin = $req->attributes['user'];
        $id = $req->param('id');
        $action = Validator::enum($req->input('action'), ['approve', 'reject', 'refund']);
        $note = trim((string) $req->input('note', ''));
        if ($action === null) {
            Response::error('VALIDATION_ERROR', 'Action must be approve, reject, or refund.', 422);
            return;
        }
        $order = Db::fetchOne('SELECT * FROM plan_orders WHERE id = ?', [$id]);
        if ($order === null) {
            Response::error('NOT_FOUND', 'Order not found.', 404);
            return;
        }
        $now = Db::nowUtc();

        if ($action === 'approve') {
            $plan = Db::fetchOne('SELECT * FROM plans WHERE id = ?', [(string) $order['plan_id']]);
            if ($plan === null) {
                Response::error('PLAN_NOT_FOUND', 'Plan not found.', 404);
                return;
            }
            $days = max(1, (int) $plan['duration_days']);
            $expiresAt = gmdate('Y-m-d H:i:s', time() + ($days * 86400));
            Db::transaction(static function () use ($order, $plan, $id, $now, $expiresAt, $admin): void {
                Db::execute('UPDATE plan_orders SET status = ? WHERE id = ?', ['approved', $id]);
                Db::execute('UPDATE platform_invoices SET status = ?, paid_at = ? WHERE order_id = ?', ['paid', $now, $id]);
                Db::execute('UPDATE subscriptions SET status = ? WHERE user_id = ? AND status IN (?, ?)', ['expired', (string) $order['user_id'], 'active', 'trial']);
                Db::execute(
                    'INSERT INTO subscriptions (id, user_id, plan_id, starts_at, expires_at, amount_paid, source, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
                    [Crypto::id('sub'), (string) $order['user_id'], (string) $order['plan_id'], $now, $expiresAt, (float) $order['amount_bdt'], 'self_purchase', 'active', $now]
                );
                Db::execute('UPDATE users SET plan_id = ?, plan_expires_at = ? WHERE id = ?', [(string) $order['plan_id'], $expiresAt, (string) $order['user_id']]);
                Db::execute(
                    'INSERT INTO plan_history (id, user_id, action, to_plan_id, days_delta, reason, actor, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                    [Crypto::id('plh'), (string) $order['user_id'], 'renewed', (string) $plan['id'], $days, 'Order approved: ' . $id, (string) $admin['email'], $now]
                );
            });
            $u = Db::fetchOne('SELECT name, email FROM users WHERE id = ?', [(string) $order['user_id']]);
            if ($u !== null) {
                Mailer::queueTemplate((string) $u['email'], 'plan_purchased', [
                    'name' => (string) $u['name'], 'plan' => (string) $plan['name_en'],
                    'amount' => (string) $order['amount_bdt'] . ' BDT', 'invoice_id' => $id, 'expiry' => substr($expiresAt, 0, 10),
                ]);
            }
        } elseif ($action === 'reject') {
            Db::execute('UPDATE plan_orders SET status = ?, reject_reason = ? WHERE id = ?', ['rejected', $note ?: 'Verification rejected', $id]);
            Db::execute('UPDATE platform_invoices SET status = ? WHERE order_id = ?', ['failed', $id]);
        } else {
            Db::execute('UPDATE plan_orders SET status = ?, reject_reason = ? WHERE id = ?', ['refunded', $note ?: 'Refunded by admin', $id]);
            Db::execute('UPDATE platform_invoices SET status = ? WHERE order_id = ?', ['refunded', $id]);
        }

        AuditService::log((string) $admin['email'], (string) $admin['id'], (string) $admin['role'], 'order.' . $action, $id, ['status' => $order['status']], ['action' => $action], $req);
        Response::json(['ok' => true]);
    }

    public static function platformInvoices(Request $req): void
    {
        $rows = Db::fetchAll(
            'SELECT pi.*, u.name AS user_name, u.email, p.name_en AS plan_name
             FROM platform_invoices pi JOIN users u ON u.id = pi.user_id JOIN plans p ON p.id = pi.plan_id
             ORDER BY pi.created_at DESC LIMIT 200'
        );
        Response::json(['invoices' => $rows]);
    }

    // ---- Coupons ----
    public static function coupons(Request $req): void
    {
        $rows = Db::fetchAll('SELECT * FROM coupons ORDER BY created_at DESC');
        foreach ($rows as &$c) {
            $c['value'] = (float) $c['value'];
            $c['min_amount'] = (float) $c['min_amount'];
            $c['applicable_plan_ids'] = Db::decodeJson((string) ($c['applicable_plan_ids_json'] ?? '[]'));
            unset($c['applicable_plan_ids_json']);
            $c['active'] = (bool) $c['active'];
        }
        Response::json(['coupons' => $rows]);
    }

    public static function saveCoupon(Request $req): void
    {
        $id = $req->param('id', '');
        $code = strtoupper(trim((string) $req->input('code', '')));
        $type = Validator::enum($req->input('type', 'percent'), ['percent', 'fixed']);
        $value = Validator::positiveAmount($req->input('value'), 0.01);
        if ($code === '' || $type === null || $value === null) {
            Response::error('VALIDATION_ERROR', 'Valid code, type, and value are required.', 422);
            return;
        }
        $planIds = Db::encodeJson(is_array($req->input('applicable_plan_ids')) ? $req->input('applicable_plan_ids') : []);
        $maxDisc = $req->input('max_discount') !== null ? (float) $req->input('max_discount') : null;
        $minAmt = max(0, (float) $req->input('min_amount', 0));
        $limitTotal = $req->input('usage_limit_total') !== null && $req->input('usage_limit_total') !== '' ? (int) $req->input('usage_limit_total') : null;
        $limitUser = $req->input('usage_limit_per_user') !== null && $req->input('usage_limit_per_user') !== '' ? (int) $req->input('usage_limit_per_user') : null;
        $active = (int) ((bool) $req->input('active', true));
        $newOnly = (int) ((bool) $req->input('new_users_only', false));

        if ($id !== '') {
            Db::execute(
                'UPDATE coupons SET code=?, type=?, value=?, max_discount=?, applicable_plan_ids_json=?, min_amount=?,
                                    usage_limit_total=?, usage_limit_per_user=?, new_users_only=?, active=? WHERE id=?',
                [$code, $type, $value, $maxDisc, $planIds, $minAmt, $limitTotal, $limitUser, $newOnly, $active, $id]
            );
            Response::json(['coupon' => Db::fetchOne('SELECT * FROM coupons WHERE id = ?', [$id])]);
            return;
        }
        $cid = Crypto::id('cpn');
        Db::execute(
            'INSERT INTO coupons (id, code, type, value, max_discount, applicable_plan_ids_json, min_amount,
                                  usage_limit_total, usage_limit_per_user, new_users_only, active, created_at)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
            [$cid, $code, $type, $value, $maxDisc, $planIds, $minAmt, $limitTotal, $limitUser, $newOnly, $active, Db::nowUtc()]
        );
        Response::json(['coupon' => Db::fetchOne('SELECT * FROM coupons WHERE id = ?', [$cid])], 201);
    }

    public static function deleteCoupon(Request $req): void
    {
        Db::execute('DELETE FROM coupons WHERE id = ?', [$req->param('id')]);
        Response::json(['ok' => true]);
    }

    // ---- Platform Gateway Wallets & Admin Devices ----
    public static function gatewayWallets(Request $req): void
    {
        Response::json(['wallets' => Db::fetchAll('SELECT * FROM platform_wallets ORDER BY priority ASC, created_at DESC')]);
    }

    public static function saveGatewayWallet(Request $req): void
    {
        $id = $req->param('id', '');
        $method = Validator::string($req->input('method'), 2, 32);
        $number = Validator::string($req->input('number'), 4, 80);
        $label = Validator::string($req->input('label', $method), 2, 120);
        if ($method === null || $number === null || $label === null) {
            Response::error('VALIDATION_ERROR', 'Method, number, and label are required.', 422);
            return;
        }
        $type = trim((string) $req->input('type', 'personal'));
        $minAmt = max(0, (float) $req->input('min_amount', 10));
        $maxAmt = max($minAmt, (float) $req->input('max_amount', 50000));
        $priority = (int) $req->input('priority', 1);
        $dailyLimit = max(0, (float) $req->input('daily_limit', 500000));
        $bankDetails = trim((string) $req->input('bank_details', '')) ?: null;
        $active = (int) ((bool) $req->input('active', true));

        if ($id !== '') {
            Db::execute(
                'UPDATE platform_wallets SET method=?, type=?, number=?, label=?, min_amount=?, max_amount=?, priority=?, daily_limit=?, bank_details=?, active=? WHERE id=?',
                [$method, $type, $number, $label, $minAmt, $maxAmt, $priority, $dailyLimit, $bankDetails, $active, $id]
            );
            Response::json(['wallet' => Db::fetchOne('SELECT * FROM platform_wallets WHERE id = ?', [$id])]);
            return;
        }
        $wid = Crypto::id('pwl');
        Db::execute(
            'INSERT INTO platform_wallets (id, method, type, number, label, min_amount, max_amount, priority, daily_limit, bank_details, active, created_at)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
            [$wid, $method, $type, $number, $label, $minAmt, $maxAmt, $priority, $dailyLimit, $bankDetails, $active, Db::nowUtc()]
        );
        Response::json(['wallet' => Db::fetchOne('SELECT * FROM platform_wallets WHERE id = ?', [$wid])], 201);
    }

    public static function deleteGatewayWallet(Request $req): void
    {
        Db::execute('DELETE FROM platform_wallets WHERE id = ?', [$req->param('id')]);
        Response::json(['ok' => true]);
    }

    public static function gatewayDevices(Request $req): void
    {
        $rows = Db::fetchAll('SELECT id, name, device_key, active, online, last_seen_at, battery_pct, queue_size, app_version, sms_count FROM devices WHERE role = ? ORDER BY created_at DESC', ['admin']);
        Response::json(['devices' => $rows]);
    }

    public static function createGatewayDevice(Request $req): void
    {
        $admin = $req->attributes['user'];
        $name = Validator::string($req->input('name', 'Admin Forwarder Phone'), 2, 120) ?? 'Admin Forwarder Phone';
        $sysBrand = Db::fetchOne('SELECT id FROM brands WHERE is_system = 1 LIMIT 1');
        $id = Crypto::id('adev');
        $key = 'adv_' . Crypto::randomHex(12);
        $secret = 'advs_' . Crypto::randomHex(24);
        Db::execute(
            'INSERT INTO devices (id, user_id, brand_id, role, name, device_key, device_secret, active, online, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0, ?)',
            [$id, (string) $admin['id'], $sysBrand['id'] ?? null, 'admin', $name, $key, $secret, Db::nowUtc()]
        );
        Response::json(['device' => Db::fetchOne('SELECT id, name, role, device_key, device_secret, active, created_at FROM devices WHERE id = ?', [$id])], 201);
    }

    // ---- Affiliates ----
    public static function affiliates(Request $req): void
    {
        Response::json([
            'settings' => Db::fetchOne('SELECT * FROM affiliate_settings WHERE id = ?', ['default']),
            'affiliates' => Db::fetchAll('SELECT a.*, u.name, u.email FROM affiliates a JOIN users u ON u.id = a.user_id ORDER BY a.total_earned DESC LIMIT 100'),
            'referrals' => Db::fetchAll('SELECT r.*, u.email AS referred_email FROM referrals r JOIN users u ON u.id = r.referred_user_id ORDER BY r.created_at DESC LIMIT 100'),
            'commissions' => Db::fetchAll('SELECT * FROM commissions ORDER BY created_at DESC LIMIT 100'),
            'payouts' => Db::fetchAll('SELECT p.*, u.name, u.email FROM payout_requests p JOIN users u ON u.id = p.affiliate_user_id ORDER BY p.created_at DESC LIMIT 100'),
        ]);
    }

    public static function updateAffiliateSettings(Request $req): void
    {
        $enabled = (int) ((bool) $req->input('enabled', true));
        $type = Validator::enum($req->input('commission_type', 'percent'), ['percent', 'fixed']) ?? 'percent';
        $val = max(0, (float) $req->input('commission_value', 15));
        $recurring = (int) ((bool) $req->input('recurring', false));
        $minPayout = max(0, (float) $req->input('min_payout_bdt', 500));
        $methods = Db::encodeJson(is_array($req->input('payout_methods')) ? $req->input('payout_methods') : ['bkash', 'nagad', 'rocket', 'bank']);
        Db::execute(
            'UPDATE affiliate_settings SET enabled=?, commission_type=?, commission_value=?, recurring=?, min_payout_bdt=?, payout_methods_json=? WHERE id=?',
            [$enabled, $type, $val, $recurring, $minPayout, $methods, 'default']
        );
        Response::json(['ok' => true]);
    }

    public static function reviewPayout(Request $req): void
    {
        $admin = $req->attributes['user'];
        $id = $req->param('id');
        $status = Validator::enum($req->input('status'), ['approved', 'paid', 'rejected']);
        $note = trim((string) $req->input('note', ''));
        if ($status === null) {
            Response::error('VALIDATION_ERROR', 'Status must be approved, paid, or rejected.', 422);
            return;
        }
        $p = Db::fetchOne('SELECT * FROM payout_requests WHERE id = ?', [$id]);
        if ($p === null) {
            Response::error('NOT_FOUND', 'Payout request not found.', 404);
            return;
        }
        Db::transaction(static function () use ($p, $id, $status, $note, $admin): void {
            Db::execute(
                'UPDATE payout_requests SET status=?, note=?, processed_by=?, processed_at=? WHERE id=?',
                [$status, $note ?: null, (string) $admin['email'], Db::nowUtc(), $id]
            );
            if ($status === 'paid') {
                Db::execute('UPDATE affiliates SET pending_payout = GREATEST(0, pending_payout - ?) WHERE user_id = ?', [(float) $p['amount'], (string) $p['affiliate_user_id']]);
            } elseif ($status === 'rejected') {
                Db::execute(
                    'UPDATE affiliates SET pending_payout = GREATEST(0, pending_payout - ?), available_balance = available_balance + ? WHERE user_id = ?',
                    [(float) $p['amount'], (float) $p['amount'], (string) $p['affiliate_user_id']]
                );
            }
        });
        AuditService::log((string) $admin['email'], (string) $admin['id'], (string) $admin['role'], 'payout.' . $status, $id, null, null, $req);
        Response::json(['ok' => true]);
    }
}
