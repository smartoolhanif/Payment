<?php
declare(strict_types=1);

namespace App\Http\Controllers;

use App\Core\Crypto;
use App\Core\Db;
use App\Core\Env;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;
use App\Services\AuditService;

final class BillingController
{
    /**
     * Pure coupon calculation helper (unit-testable without DB).
     * @param array<string, mixed> $coupon
     */
    public static function calculateDiscount(array $coupon, float $subtotal): float
    {
        if ($subtotal <= 0) {
            return 0.0;
        }
        $type = (string) ($coupon['type'] ?? 'fixed');
        $val = (float) ($coupon['value'] ?? 0);
        $discount = $type === 'percent' ? ($subtotal * $val / 100.0) : $val;
        if (isset($coupon['max_discount']) && $coupon['max_discount'] !== null && (float) $coupon['max_discount'] > 0) {
            $discount = min($discount, (float) $coupon['max_discount']);
        }
        return round(max(0.0, min($subtotal, $discount)), 2);
    }

    public static function validateCoupon(Request $req): void
    {
        $userId = (string) $req->attributes['user']['id'];
        $code = strtoupper(trim((string) $req->input('code', '')));
        $planId = trim((string) $req->input('plan_id', ''));
        if ($code === '' || $planId === '') {
            Response::error('VALIDATION_ERROR', 'Coupon code and plan_id are required.', 422);
            return;
        }
        $plan = Db::fetchOne('SELECT id, price_bdt FROM plans WHERE id = ? AND active = 1', [$planId]);
        if ($plan === null) {
            Response::error('PLAN_NOT_FOUND', 'Plan not found.', 404);
            return;
        }
        $check = self::checkCouponEligibility($code, $userId, $planId, (float) $plan['price_bdt']);
        if (!$check['ok']) {
            Response::error('COUPON_INVALID', (string) $check['message'], 422);
            return;
        }
        Response::json([
            'valid' => true,
            'code' => $code,
            'discount_bdt' => $check['discount'],
            'final_bdt' => max(0.0, round((float) $plan['price_bdt'] - $check['discount'], 2)),
        ]);
    }

    public static function orders(Request $req): void
    {
        $userId = (string) $req->attributes['user']['id'];
        $rows = Db::fetchAll(
            'SELECT o.*, p.name_en AS plan_name_en, p.name_bn AS plan_name_bn
             FROM plan_orders o JOIN plans p ON p.id = o.plan_id
             WHERE o.user_id = ? ORDER BY o.created_at DESC LIMIT 50',
            [$userId]
        );
        foreach ($rows as &$r) {
            $r['subtotal_bdt'] = (float) $r['subtotal_bdt'];
            $r['discount_bdt'] = (float) $r['discount_bdt'];
            $r['tax_bdt'] = (float) $r['tax_bdt'];
            $r['credit_used_bdt'] = (float) $r['credit_used_bdt'];
            $r['amount_bdt'] = (float) $r['amount_bdt'];
            $r['created_at'] = Db::toIso($r['created_at']);
        }
        Response::json(['orders' => $rows]);
    }

    public static function invoices(Request $req): void
    {
        $userId = (string) $req->attributes['user']['id'];
        $rows = Db::fetchAll(
            'SELECT pi.*, p.name_en AS plan_name_en
             FROM platform_invoices pi JOIN plans p ON p.id = pi.plan_id
             WHERE pi.user_id = ? ORDER BY pi.created_at DESC LIMIT 50',
            [$userId]
        );
        foreach ($rows as &$r) {
            $r['subtotal_bdt'] = (float) $r['subtotal_bdt'];
            $r['discount_bdt'] = (float) $r['discount_bdt'];
            $r['total_bdt'] = (float) $r['total_bdt'];
            $r['paid_at'] = Db::toIso($r['paid_at']);
            $r['created_at'] = Db::toIso($r['created_at']);
        }
        Response::json(['invoices' => $rows]);
    }

    public static function createOrder(Request $req): void
    {
        $user = $req->attributes['user'];
        $userId = (string) $user['id'];
        $planId = trim((string) $req->input('plan_id', ''));
        $method = Validator::enum($req->input('method', 'bkash'), ['bkash', 'nagad', 'rocket', 'upay', 'binance', 'bank', 'credit']) ?? 'bkash';
        $couponCode = strtoupper(trim((string) $req->input('coupon_code', '')));
        $useCredit = (bool) $req->input('use_credit', false);

        $plan = Db::fetchOne('SELECT * FROM plans WHERE id = ? AND active = 1 AND archived = 0', [$planId]);
        if ($plan === null) {
            Response::error('PLAN_NOT_FOUND', 'Plan not found.', 404);
            return;
        }
        $subtotal = (float) $plan['price_bdt'];
        $discount = 0.0;
        $couponRow = null;
        if ($couponCode !== '') {
            $check = self::checkCouponEligibility($couponCode, $userId, $planId, $subtotal);
            if (!$check['ok']) {
                Response::error('COUPON_INVALID', (string) $check['message'], 422);
                return;
            }
            $discount = $check['discount'];
            $couponRow = $check['coupon'];
        }

        $afterDiscount = max(0.0, round($subtotal - $discount, 2));
        $creditUsed = 0.0;
        if ($useCredit && $afterDiscount > 0) {
            $avail = (float) (Db::fetchValue('SELECT wallet_balance FROM users WHERE id = ?', [$userId]) ?? 0);
            $creditUsed = min($avail, $afterDiscount);
        }
        $amountDue = max(0.0, round($afterDiscount - $creditUsed, 2));
        $now = Db::nowUtc();
        $orderId = Crypto::id('ord');
        $piId = Crypto::id('pinv');
        $invNumber = 'PN-' . gmdate('Ymd') . '-' . strtoupper(substr(bin2hex(random_bytes(3)), 0, 6));

        $sysBrand = Db::fetchOne('SELECT * FROM brands WHERE is_system = 1 AND active = 1 ORDER BY created_at ASC LIMIT 1');
        $systemPublicId = null;
        if ($amountDue > 0 && $sysBrand !== null) {
            $systemPublicId = 'INV-' . strtoupper(substr(bin2hex(random_bytes(5)), 0, 10));
        }

        Db::transaction(static function () use ($orderId, $piId, $invNumber, $userId, $user, $plan, $subtotal, $discount, $creditUsed, $amountDue, $couponCode, $couponRow, $method, $sysBrand, $systemPublicId, $now): void {
            if ($creditUsed > 0) {
                $curBal = (float) (Db::fetchValue('SELECT wallet_balance FROM users WHERE id = ? FOR UPDATE', [$userId]) ?? 0);
                $newBal = max(0.0, round($curBal - $creditUsed, 2));
                Db::execute('UPDATE users SET wallet_balance = ? WHERE id = ?', [$newBal, $userId]);
                Db::execute(
                    'INSERT INTO credits_ledger (id, user_id, amount, balance_after, type, reason, actor, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                    [Crypto::id('crd'), $userId, -$creditUsed, $newBal, 'debit', 'Applied to order ' . $orderId, (string) $user['email'], $now]
                );
            }

            if ($systemPublicId !== null && $sysBrand !== null) {
                $expiresAt = gmdate('Y-m-d H:i:s', time() + 1800);
                Db::execute(
                    'INSERT INTO invoices (id, public_id, brand_id, user_id, amount, currency, customer_name, order_id, method, status, metadata_json, source, expires_at, created_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                    [
                        Crypto::id('inv'), $systemPublicId, (string) $sysBrand['id'], $userId,
                        $amountDue, 'BDT', (string) $user['name'], $orderId,
                        in_array($method, ['bkash', 'nagad', 'rocket', 'upay', 'binance'], true) ? $method : null,
                        'pending', Db::encodeJson(['plan_id' => $plan['id'], 'order_id' => $orderId]),
                        'platform', $expiresAt, $now,
                    ]
                );
            }

            $status = $amountDue <= 0 ? 'paid' : 'pending';
            Db::execute(
                'INSERT INTO plan_orders (id, user_id, plan_id, subtotal_bdt, discount_bdt, tax_bdt, credit_used_bdt, amount_bdt, coupon_code, method, invoice_public_id, status, created_at)
                 VALUES (?, ?, ?, ?, ?, 0.00, ?, ?, ?, ?, ?, ?, ?)',
                [$orderId, $userId, (string) $plan['id'], $subtotal, $discount, $creditUsed, $amountDue, $couponCode ?: null, $method, $systemPublicId, $status, $now]
            );
            Db::execute(
                'INSERT INTO platform_invoices (id, invoice_number, user_id, plan_id, order_id, system_invoice_public_id, subtotal_bdt, discount_bdt, tax_bdt, credit_used_bdt, total_bdt, currency, status, paid_at, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0.00, ?, ?, ?, ?, ?, ?)',
                [$piId, $invNumber, $userId, (string) $plan['id'], $orderId, $systemPublicId, $subtotal, $discount, $creditUsed, $amountDue, 'BDT', $status, $amountDue <= 0 ? $now : null, $now]
            );

            if ($couponRow !== null) {
                Db::execute('UPDATE coupons SET used_count = used_count + 1 WHERE id = ?', [(string) $couponRow['id']]);
                Db::execute(
                    'INSERT INTO coupon_redemptions (id, coupon_id, user_id, order_id, discount_amount, created_at) VALUES (?, ?, ?, ?, ?, ?)',
                    [Crypto::id('crp'), (string) $couponRow['id'], $userId, $orderId, $discount, $now]
                );
            }

            if ($amountDue <= 0) {
                $days = max(1, (int) $plan['duration_days']);
                $expiresAt = gmdate('Y-m-d H:i:s', time() + ($days * 86400));
                Db::execute('UPDATE subscriptions SET status = ? WHERE user_id = ? AND status IN (?, ?)', ['expired', $userId, 'active', 'trial']);
                Db::execute(
                    'INSERT INTO subscriptions (id, user_id, plan_id, starts_at, expires_at, amount_paid, source, status, created_at) VALUES (?, ?, ?, ?, ?, 0.00, ?, ?, ?)',
                    [Crypto::id('sub'), $userId, (string) $plan['id'], $now, $expiresAt, 'coupon', 'active', $now]
                );
                Db::execute('UPDATE users SET plan_id = ?, plan_expires_at = ? WHERE id = ?', [(string) $plan['id'], $expiresAt, $userId]);
            }
        });

        $appUrl = rtrim(Env::get('APP_URL', 'https://payment.hanifyt.shop'), '/');
        Response::json([
            'order_id' => $orderId,
            'invoice_number' => $invNumber,
            'amount_bdt' => $amountDue,
            'status' => $amountDue <= 0 ? 'paid' : 'pending',
            'system_invoice_public_id' => $systemPublicId,
            'payment_url' => $systemPublicId !== null ? $appUrl . '/pay/' . $systemPublicId : null,
        ], 201);
    }

    public static function submitTrx(Request $req): void
    {
        $userId = (string) $req->attributes['user']['id'];
        $orderId = $req->param('id');
        $trxId = Validator::trxId($req->input('trx_id'));
        $note = trim((string) $req->input('proof_note', ''));
        if ($trxId === null) {
            Response::error('VALIDATION_ERROR', 'Valid TrxID is required.', 422);
            return;
        }
        $order = Db::fetchOne('SELECT * FROM plan_orders WHERE id = ? AND user_id = ?', [$orderId, $userId]);
        if ($order === null) {
            Response::error('NOT_FOUND', 'Order not found.', 404);
            return;
        }
        if (in_array((string) $order['status'], ['paid', 'approved'], true)) {
            Response::json(['ok' => true, 'status' => $order['status']]);
            return;
        }
        Db::execute(
            'UPDATE plan_orders SET trx_id = ?, proof_note = ?, status = ? WHERE id = ?',
            [$trxId, $note ?: null, 'awaiting_verification', $orderId]
        );
        Response::json(['ok' => true, 'status' => 'awaiting_verification']);
    }

    public static function affiliateSummary(Request $req): void
    {
        $userId = (string) $req->attributes['user']['id'];
        $settings = Db::fetchOne('SELECT * FROM affiliate_settings WHERE id = ?', ['default']);
        $aff = Db::fetchOne('SELECT * FROM affiliates WHERE user_id = ?', [$userId]);
        if ($aff === null) {
            $code = 'PN' . strtoupper(substr(bin2hex(random_bytes(3)), 0, 6));
            Db::execute(
                'INSERT INTO affiliates (user_id, code, status, created_at) VALUES (?, ?, ?, ?)',
                [$userId, $code, 'active', Db::nowUtc()]
            );
            $aff = Db::fetchOne('SELECT * FROM affiliates WHERE user_id = ?', [$userId]);
        }
        $payouts = Db::fetchAll('SELECT * FROM payout_requests WHERE affiliate_user_id = ? ORDER BY created_at DESC LIMIT 30', [$userId]);
        $commissions = Db::fetchAll('SELECT * FROM commissions WHERE affiliate_user_id = ? ORDER BY created_at DESC LIMIT 30', [$userId]);
        Response::json([
            'settings' => $settings,
            'affiliate' => $aff,
            'payouts' => $payouts,
            'commissions' => $commissions,
        ]);
    }

    public static function requestPayout(Request $req): void
    {
        $userId = (string) $req->attributes['user']['id'];
        $amount = Validator::positiveAmount($req->input('amount'), 10.0);
        $method = Validator::enum($req->input('method'), ['bkash', 'nagad', 'rocket', 'bank']);
        $account = Validator::string($req->input('account_number'), 6, 80);
        if ($amount === null || $method === null || $account === null) {
            Response::error('VALIDATION_ERROR', 'Valid amount, method, and account number are required.', 422);
            return;
        }
        $settings = Db::fetchOne('SELECT min_payout_bdt FROM affiliate_settings WHERE id = ?', ['default']);
        $minPayout = (float) ($settings['min_payout_bdt'] ?? 500);
        if ($amount < $minPayout) {
            Response::error('MIN_PAYOUT', sprintf('Minimum payout is %.2f BDT.', $minPayout), 422);
            return;
        }

        $ok = Db::transaction(static function () use ($userId, $amount, $method, $account): bool {
            $aff = Db::fetchOne('SELECT * FROM affiliates WHERE user_id = ? FOR UPDATE', [$userId]);
            if ($aff === null || (float) $aff['available_balance'] < $amount) {
                return false;
            }
            Db::execute(
                'UPDATE affiliates SET available_balance = available_balance - ?, pending_payout = pending_payout + ? WHERE user_id = ?',
                [$amount, $amount, $userId]
            );
            Db::execute(
                'INSERT INTO payout_requests (id, affiliate_user_id, amount, method, account_number, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
                [Crypto::id('pyr'), $userId, $amount, $method, $account, 'pending', Db::nowUtc()]
            );
            return true;
        });

        if (!$ok) {
            Response::error('INSUFFICIENT_BALANCE', 'Insufficient available affiliate balance.', 422);
            return;
        }
        AuditService::notifyUser($userId, 'Payout Requested', sprintf('Affiliate payout request of %.2f BDT submitted.', $amount), 'plan');
        Response::json(['ok' => true], 201);
    }

    /** @return array{ok:bool, message?:string, discount?:float, coupon?:array<string,mixed>} */
    private static function checkCouponEligibility(string $code, string $userId, string $planId, float $subtotal): array
    {
        $coupon = Db::fetchOne('SELECT * FROM coupons WHERE code = ? AND active = 1', [$code]);
        if ($coupon === null) {
            return ['ok' => false, 'message' => 'Coupon code not found or inactive.'];
        }
        $nowTs = time();
        if (!empty($coupon['valid_from']) && strtotime((string) $coupon['valid_from'] . ' UTC') > $nowTs) {
            return ['ok' => false, 'message' => 'Coupon is not yet active.'];
        }
        if (!empty($coupon['valid_to']) && strtotime((string) $coupon['valid_to'] . ' UTC') < $nowTs) {
            return ['ok' => false, 'message' => 'Coupon has expired.'];
        }
        if ($subtotal < (float) $coupon['min_amount']) {
            return ['ok' => false, 'message' => sprintf('Minimum order amount is %.2f BDT.', (float) $coupon['min_amount'])];
        }
        $allowedPlans = Db::decodeJson((string) ($coupon['applicable_plan_ids_json'] ?? '[]'));
        if ($allowedPlans !== [] && !in_array($planId, $allowedPlans, true)) {
            return ['ok' => false, 'message' => 'Coupon does not apply to this plan.'];
        }
        if ($coupon['usage_limit_total'] !== null && (int) $coupon['used_count'] >= (int) $coupon['usage_limit_total']) {
            return ['ok' => false, 'message' => 'Coupon usage limit reached.'];
        }
        if ($coupon['usage_limit_per_user'] !== null) {
            $used = (int) (Db::fetchValue(
                'SELECT COUNT(*) FROM coupon_redemptions WHERE coupon_id = ? AND user_id = ?',
                [(string) $coupon['id'], $userId]
            ) ?? 0);
            if ($used >= (int) $coupon['usage_limit_per_user']) {
                return ['ok' => false, 'message' => 'You have already used this coupon.'];
            }
        }
        if ((int) $coupon['new_users_only'] === 1) {
            $paidOrders = (int) (Db::fetchValue(
                'SELECT COUNT(*) FROM plan_orders WHERE user_id = ? AND status IN (?, ?)',
                [$userId, 'paid', 'approved']
            ) ?? 0);
            if ($paidOrders > 0) {
                return ['ok' => false, 'message' => 'This coupon is for new users only.'];
            }
        }
        return ['ok' => true, 'discount' => self::calculateDiscount($coupon, $subtotal), 'coupon' => $coupon];
    }
}
