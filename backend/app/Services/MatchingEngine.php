<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\Crypto;
use App\Core\Db;

final class MatchingEngine
{
    public const MAX_ATTEMPTS = 5;

    /**
     * Pure evaluation helper (DB-free) so matching rules can be unit-tested thoroughly.
     *
     * @param array<string, mixed> $invoice
     * @param array<string, mixed> $sms
     * @return array{ok:bool, code:string, message:string}
     */
    public static function evaluateCandidate(array $invoice, array $sms, string $nowUtc): array
    {
        $status = (string) ($invoice['status'] ?? '');
        if ($status === 'completed') {
            return ['ok' => false, 'code' => 'ALREADY_COMPLETED', 'message' => 'Invoice is already paid.'];
        }
        if ($status !== 'pending') {
            return ['ok' => false, 'code' => 'INVOICE_NOT_PENDING', 'message' => 'Invoice is no longer pending.'];
        }
        if ((int) ($invoice['locked'] ?? 0) === 1 || (int) ($invoice['attempts'] ?? 0) >= self::MAX_ATTEMPTS) {
            return ['ok' => false, 'code' => 'INVOICE_LOCKED', 'message' => 'Too many invalid attempts. Invoice is locked.'];
        }
        $expiresAt = (string) ($invoice['expires_at'] ?? '');
        if ($expiresAt !== '' && strtotime($expiresAt . ' UTC') <= strtotime($nowUtc . ' UTC')) {
            return ['ok' => false, 'code' => 'INVOICE_EXPIRED', 'message' => 'This invoice has expired.'];
        }

        if ((string) ($sms['status'] ?? '') === 'matched') {
            return ['ok' => false, 'code' => 'TRX_ALREADY_USED', 'message' => 'This Transaction ID has already been used.'];
        }
        if ((string) ($sms['status'] ?? '') === 'blocked') {
            return ['ok' => false, 'code' => 'TRX_BLOCKED', 'message' => 'This Transaction ID is blocked.'];
        }

        $invMethod = strtolower((string) ($invoice['method'] ?? ''));
        $smsMethod = strtolower((string) ($sms['method'] ?? ''));
        if ($invMethod !== '' && $smsMethod !== '' && $invMethod !== $smsMethod) {
            return ['ok' => false, 'code' => 'METHOD_MISMATCH', 'message' => 'Payment method does not match invoice.'];
        }

        $invAmount = round((float) ($invoice['amount'] ?? 0), 2);
        $smsAmount = round((float) ($sms['amount'] ?? 0), 2);
        if (abs($invAmount - $smsAmount) > 0.009) {
            return ['ok' => false, 'code' => 'AMOUNT_MISMATCH', 'message' => sprintf('Amount mismatch: expected %.2f, received %.2f.', $invAmount, $smsAmount)];
        }

        $invCreated = (string) ($invoice['created_at'] ?? '');
        $smsReceived = (string) ($sms['received_at'] ?? '');
        if ($invCreated !== '' && $smsReceived !== '' && strtotime($smsReceived . ' UTC') < strtotime($invCreated . ' UTC')) {
            return ['ok' => false, 'code' => 'SMS_BEFORE_INVOICE', 'message' => 'This SMS was received before the invoice was created.'];
        }

        return ['ok' => true, 'code' => 'MATCHED', 'message' => 'Payment verified successfully.'];
    }

    /**
     * Check whether a TrxID is blocked globally or for this merchant.
     */
    public static function isTrxBlocked(string $trxId, string $merchantUserId): ?string
    {
        $row = Db::fetchOne(
            'SELECT reason FROM blocked_trx
             WHERE trx_id = ? AND (scope = ? OR user_id = ?)
             LIMIT 1',
            [strtoupper($trxId), 'global', $merchantUserId]
        );
        return $row !== null ? (string) ($row['reason'] ?: 'Transaction ID blocked') : null;
    }

    /**
     * Customer-submitted TrxID verification against an invoice with full DB locking.
     *
     * @return array{ok:bool, status:int, code:string, message:string, invoice?:array<string,mixed>, webhook?:array<string,mixed>|null}
     */
    public static function verifyInvoiceByTrx(string $publicOrId, string $trxId, ?string $method = null): array
    {
        $normTrx = strtoupper(trim($trxId));
        $now = Db::nowUtc();

        $txResult = Db::transaction(static function () use ($publicOrId, $normTrx, $method, $now): array {
            $invoice = Db::fetchOne(
                'SELECT * FROM invoices WHERE (public_id = ? OR id = ?) FOR UPDATE',
                [$publicOrId, $publicOrId]
            );
            if ($invoice === null) {
                return ['ok' => false, 'status' => 404, 'code' => 'INVOICE_NOT_FOUND', 'message' => 'Invoice not found.'];
            }

            if ((string) $invoice['status'] === 'pending' && strtotime((string) $invoice['expires_at'] . ' UTC') <= strtotime($now . ' UTC')) {
                Db::execute('UPDATE invoices SET status = ? WHERE id = ?', ['expired', (string) $invoice['id']]);
                return ['ok' => false, 'status' => 410, 'code' => 'INVOICE_EXPIRED', 'message' => 'Invoice has expired.'];
            }

            if ((string) $invoice['status'] === 'completed') {
                return ['ok' => true, 'status' => 200, 'code' => 'ALREADY_COMPLETED', 'message' => 'Invoice is already verified.', 'invoice' => $invoice, 'dispatch' => false];
            }

            if ((int) $invoice['locked'] === 1 || (int) $invoice['attempts'] >= self::MAX_ATTEMPTS) {
                return ['ok' => false, 'status' => 429, 'code' => 'INVOICE_LOCKED', 'message' => 'Too many failed verification attempts. Invoice is locked.'];
            }

            $blockedReason = self::isTrxBlocked($normTrx, (string) $invoice['user_id']);
            if ($blockedReason !== null) {
                Db::execute(
                    'UPDATE invoices SET status = ?, trx_id = ?, mismatch_reason = ?, attempts = attempts + 1 WHERE id = ?',
                    ['blocked', $normTrx, $blockedReason, (string) $invoice['id']]
                );
                self::recordFlag('blocked_trx', 90, 'Blocked TrxID submitted: ' . $blockedReason, $normTrx, (string) $invoice['brand_id'], (string) $invoice['user_id']);
                return ['ok' => false, 'status' => 403, 'code' => 'TRX_BLOCKED', 'message' => 'This Transaction ID has been blocked.'];
            }

            $smsSql = 'SELECT * FROM sms_messages WHERE trx_id = ? AND user_id = ?';
            $smsParams = [$normTrx, (string) $invoice['user_id']];
            if ($method !== null && $method !== '') {
                $smsSql .= ' AND method = ?';
                $smsParams[] = strtolower($method);
            }
            $smsSql .= ' ORDER BY created_at DESC LIMIT 1 FOR UPDATE';
            $sms = Db::fetchOne($smsSql, $smsParams);

            if ($sms === null) {
                $attempts = (int) $invoice['attempts'] + 1;
                $locked = $attempts >= self::MAX_ATTEMPTS ? 1 : 0;
                Db::execute(
                    'UPDATE invoices SET attempts = ?, locked = ? WHERE id = ?',
                    [$attempts, $locked, (string) $invoice['id']]
                );
                if ($locked === 1) {
                    self::recordFlag('brute_force_trx', 75, 'Invoice locked after 5 failed TrxID attempts', $normTrx, (string) $invoice['brand_id'], (string) $invoice['user_id']);
                }
                return [
                    'ok' => false,
                    'status' => 404,
                    'code' => $locked === 1 ? 'INVOICE_LOCKED' : 'TRX_NOT_FOUND',
                    'message' => $locked === 1
                        ? 'Too many wrong attempts. This invoice is now locked.'
                        : 'Transaction ID not found yet. Please wait a few seconds and retry.',
                ];
            }

            $evalInvoice = $invoice;
            if ($method !== null && $method !== '' && empty($evalInvoice['method'])) {
                $evalInvoice['method'] = strtolower($method);
            }
            $eval = self::evaluateCandidate($evalInvoice, $sms, $now);
            if (!$eval['ok']) {
                $attempts = (int) $invoice['attempts'] + 1;
                $locked = $attempts >= self::MAX_ATTEMPTS ? 1 : 0;
                if ($eval['code'] === 'AMOUNT_MISMATCH') {
                    Db::execute(
                        'UPDATE invoices SET mismatch_reason = ?, received_amount = ?, attempts = ?, locked = ? WHERE id = ?',
                        [$eval['message'], (float) $sms['amount'], $attempts, $locked, (string) $invoice['id']]
                    );
                } elseif ($eval['code'] === 'TRX_ALREADY_USED') {
                    self::recordFlag('duplicate_trx', 70, 'Duplicate TrxID verification attempt', $normTrx, (string) $invoice['brand_id'], (string) $invoice['user_id']);
                    Db::execute('UPDATE invoices SET attempts = ?, locked = ? WHERE id = ?', [$attempts, $locked, (string) $invoice['id']]);
                } else {
                    Db::execute('UPDATE invoices SET attempts = ?, locked = ? WHERE id = ?', [$attempts, $locked, (string) $invoice['id']]);
                }
                return ['ok' => false, 'status' => 422, 'code' => $eval['code'], 'message' => $eval['message']];
            }

            $effectiveMethod = strtolower((string) ($invoice['method'] ?: $sms['method']));
            Db::execute(
                'UPDATE invoices
                 SET status = ?, method = ?, trx_id = ?, sender_number = ?, sms_id = ?, received_amount = ?,
                     mismatch_reason = NULL, completed_at = ?
                 WHERE id = ?',
                ['completed', $effectiveMethod, $normTrx, (string) ($sms['counterparty'] ?? ''), (string) $sms['id'], (float) $sms['amount'], $now, (string) $invoice['id']]
            );
            Db::execute(
                'UPDATE sms_messages SET status = ?, matched_invoice_id = ? WHERE id = ?',
                ['matched', (string) $invoice['id'], (string) $sms['id']]
            );

            if (!empty($invoice['payment_link_id'])) {
                Db::execute(
                    'UPDATE payment_links SET total_collected = total_collected + ?, payment_count = payment_count + 1 WHERE id = ?',
                    [(float) $invoice['amount'], (string) $invoice['payment_link_id']]
                );
            }

            $completed = Db::fetchOne('SELECT * FROM invoices WHERE id = ?', [(string) $invoice['id']]);
            return [
                'ok' => true,
                'status' => 200,
                'code' => 'MATCHED',
                'message' => 'Payment verified successfully.',
                'invoice' => $completed,
                'dispatch' => true,
            ];
        });

        if (!empty($txResult['dispatch']) && !empty($txResult['invoice'])) {
            $invoice = $txResult['invoice'];
            $brand = Db::fetchOne('SELECT * FROM brands WHERE id = ?', [(string) $invoice['brand_id']]);
            if ($brand !== null) {
                if ((int) ($brand['is_system'] ?? 0) === 1 || ($invoice['source'] ?? '') === 'platform') {
                    self::activatePlatformPlanOrder($invoice);
                }
                $txResult['webhook'] = WebhookDispatcher::dispatchForInvoice($invoice, $brand, 'payment.completed');
            }
            AuditService::notifyUser(
                (string) $invoice['user_id'],
                'Payment Verified',
                sprintf('Received %.2f %s via %s (%s)', (float) $invoice['amount'], (string) $invoice['currency'], strtoupper((string) $invoice['method']), Crypto::maskTrx((string) $invoice['trx_id'])),
                'payment'
            );
            unset($txResult['dispatch']);
        }

        return $txResult;
    }

    /**
     * Auto-match an unused parsed SMS against any pending matching invoice of the same user.
     *
     * @return array{matched:bool, invoice_id:?string}
     */
    public static function autoMatchSms(string $smsId): array
    {
        $now = Db::nowUtc();
        $res = Db::transaction(static function () use ($smsId, $now): array {
            $sms = Db::fetchOne('SELECT * FROM sms_messages WHERE id = ? FOR UPDATE', [$smsId]);
            if ($sms === null || (string) $sms['status'] !== 'unused' || empty($sms['trx_id']) || $sms['amount'] === null) {
                return ['matched' => false, 'invoice' => null];
            }

            // First check if a pending invoice explicitly has this TrxID or unique exact amount+method.
            $candidates = Db::fetchAll(
                'SELECT * FROM invoices
                 WHERE user_id = ? AND status = ? AND locked = 0 AND expires_at > ?
                   AND ABS(amount - ?) < 0.01 AND (method IS NULL OR method = ?)
                   AND created_at <= ?
                 ORDER BY created_at DESC LIMIT 2 FOR UPDATE',
                [(string) $sms['user_id'], 'pending', $now, (float) $sms['amount'], (string) $sms['method'], (string) $sms['received_at']]
            );

            // Auto-match only when unambiguous (exactly 1 matching pending invoice).
            if (count($candidates) !== 1) {
                return ['matched' => false, 'invoice' => null];
            }
            $invoice = $candidates[0];
            $eval = self::evaluateCandidate($invoice, $sms, $now);
            if (!$eval['ok']) {
                return ['matched' => false, 'invoice' => null];
            }

            Db::execute(
                'UPDATE invoices
                 SET status = ?, method = ?, trx_id = ?, sender_number = ?, sms_id = ?, received_amount = ?, completed_at = ?
                 WHERE id = ?',
                ['completed', (string) $sms['method'], (string) $sms['trx_id'], (string) ($sms['counterparty'] ?? ''), (string) $sms['id'], (float) $sms['amount'], $now, (string) $invoice['id']]
            );
            Db::execute(
                'UPDATE sms_messages SET status = ?, matched_invoice_id = ? WHERE id = ?',
                ['matched', (string) $invoice['id'], (string) $sms['id']]
            );
            if (!empty($invoice['payment_link_id'])) {
                Db::execute(
                    'UPDATE payment_links SET total_collected = total_collected + ?, payment_count = payment_count + 1 WHERE id = ?',
                    [(float) $invoice['amount'], (string) $invoice['payment_link_id']]
                );
            }

            return ['matched' => true, 'invoice' => Db::fetchOne('SELECT * FROM invoices WHERE id = ?', [(string) $invoice['id']])];
        });

        if ($res['matched'] && $res['invoice'] !== null) {
            $invoice = $res['invoice'];
            $brand = Db::fetchOne('SELECT * FROM brands WHERE id = ?', [(string) $invoice['brand_id']]);
            if ($brand !== null) {
                if ((int) ($brand['is_system'] ?? 0) === 1 || ($invoice['source'] ?? '') === 'platform') {
                    self::activatePlatformPlanOrder($invoice);
                }
                WebhookDispatcher::dispatchForInvoice($invoice, $brand, 'payment.completed');
            }
            return ['matched' => true, 'invoice_id' => (string) $invoice['public_id']];
        }
        return ['matched' => false, 'invoice_id' => null];
    }

    /**
     * When a system-brand invoice completes, activate the corresponding plan_order & subscription.
     *
     * @param array<string, mixed> $invoice
     */
    public static function activatePlatformPlanOrder(array $invoice): void
    {
        $publicId = (string) ($invoice['public_id'] ?? '');
        $order = Db::fetchOne(
            'SELECT * FROM plan_orders WHERE invoice_public_id = ? AND status IN (?, ?)',
            [$publicId, 'pending', 'awaiting_verification']
        );
        if ($order === null) {
            return;
        }
        $plan = Db::fetchOne('SELECT * FROM plans WHERE id = ?', [(string) $order['plan_id']]);
        if ($plan === null) {
            return;
        }
        $now = Db::nowUtc();
        $days = max(1, (int) $plan['duration_days']);
        $user = Db::fetchOne('SELECT plan_id, plan_expires_at FROM users WHERE id = ?', [(string) $order['user_id']]);
        $baseTs = time();
        if ($user !== null && ($user['plan_id'] ?? '') === $order['plan_id'] && !empty($user['plan_expires_at'])) {
            $existingTs = strtotime((string) $user['plan_expires_at'] . ' UTC');
            if ($existingTs > $baseTs) {
                $baseTs = $existingTs;
            }
        }
        $expiresAt = gmdate('Y-m-d H:i:s', $baseTs + ($days * 86400));

        Db::execute(
            'UPDATE plan_orders SET status = ?, trx_id = ?, matched_sms_id = ? WHERE id = ?',
            ['paid', (string) ($invoice['trx_id'] ?? ''), $invoice['sms_id'] ?? null, (string) $order['id']]
        );
        Db::execute(
            'UPDATE platform_invoices SET status = ?, paid_at = ? WHERE order_id = ?',
            ['paid', $now, (string) $order['id']]
        );
        Db::execute(
            'UPDATE subscriptions SET status = ? WHERE user_id = ? AND status IN (?, ?)',
            ['expired', (string) $order['user_id'], 'active', 'trial']
        );
        Db::execute(
            'INSERT INTO subscriptions (id, user_id, plan_id, starts_at, expires_at, amount_paid, source, status, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [Crypto::id('sub'), (string) $order['user_id'], (string) $order['plan_id'], $now, $expiresAt, (float) $order['amount_bdt'], 'self_purchase', 'active', $now]
        );
        Db::execute(
            'UPDATE users SET plan_id = ?, plan_expires_at = ? WHERE id = ?',
            [(string) $order['plan_id'], $expiresAt, (string) $order['user_id']]
        );
        Db::execute(
            'INSERT INTO plan_history (id, user_id, action, from_plan_id, to_plan_id, days_delta, reason, actor, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [Crypto::id('plh'), (string) $order['user_id'], 'renewed', $user['plan_id'] ?? null, (string) $order['plan_id'], $days, 'Auto-activated via Platform Gateway', 'system', $now]
        );
        AuditService::notifyUser(
            (string) $order['user_id'],
            'Plan Activated',
            sprintf('Your %s plan is now active until %s.', (string) $plan['name_en'], substr($expiresAt, 0, 10)),
            'plan'
        );
    }

    public static function recordFlag(
        string $type,
        int $riskScore,
        string $reason,
        ?string $trxId,
        ?string $brandId,
        ?string $userId
    ): void {
        try {
            Db::execute(
                'INSERT INTO flags (id, type, risk_score, reason, trx_id, brand_id, user_id, metadata_json, status, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [Crypto::id('flg'), $type, $riskScore, $reason, $trxId, $brandId, $userId, '{}', 'open', Db::nowUtc()]
            );
        } catch (\Throwable) {
            // Non-fatal
        }
    }
}
