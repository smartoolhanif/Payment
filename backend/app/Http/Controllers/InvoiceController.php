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
use App\Services\MatchingEngine;
use App\Services\WebhookDispatcher;

final class InvoiceController
{
    /** Public / Brand-API: POST /api/v1/invoices */
    public static function create(Request $req): void
    {
        $brand = $req->attributes['brand'];
        $amount = Validator::positiveAmount($req->input('amount'), 1.0, 1000000.0);
        if ($amount === null) {
            Response::error('VALIDATION_ERROR', 'Valid positive amount is required.', 422);
            return;
        }
        $currency = strtoupper(trim((string) $req->input('currency', 'BDT')));
        if (!in_array($currency, ['BDT', 'USD', 'USDT'], true)) {
            $currency = 'BDT';
        }
        $method = $req->input('method') !== null ? Validator::enum($req->input('method'), ['bkash', 'nagad', 'rocket', 'upay', 'binance']) : null;
        $successUrl = Validator::url($req->input('success_url', $brand['success_url'] ?? ''));
        $cancelUrl = Validator::url($req->input('cancel_url', $brand['cancel_url'] ?? ''));
        $webhookUrl = Validator::url($req->input('webhook_url', $brand['webhook_url'] ?? ''));
        if ($successUrl === null || $cancelUrl === null || $webhookUrl === null) {
            Response::error('VALIDATION_ERROR', 'Invalid callback URL.', 422);
            return;
        }
        $metadata = is_array($req->input('metadata')) ? $req->input('metadata') : [];
        $timeoutMin = max(5, min(120, (int) ($brand['payment_timeout_minutes'] ?? 15)));
        $now = Db::nowUtc();
        $expiresAt = gmdate('Y-m-d H:i:s', time() + ($timeoutMin * 60));

        $id = Crypto::id('inv');
        $publicId = 'INV-' . strtoupper(substr(bin2hex(random_bytes(5)), 0, 10));
        Db::execute(
            'INSERT INTO invoices (id, public_id, brand_id, user_id, amount, currency, customer_name, customer_ref,
                                   order_id, method, status, success_url, cancel_url, webhook_url, metadata_json,
                                   source, expires_at, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [
                $id,
                $publicId,
                (string) $brand['id'],
                (string) $brand['user_id'],
                $amount,
                $currency,
                trim((string) $req->input('customer_name', '')) ?: null,
                trim((string) $req->input('customer_ref', '')) ?: null,
                trim((string) $req->input('order_id', '')) ?: null,
                $method,
                'pending',
                $successUrl ?: null,
                $cancelUrl ?: null,
                $webhookUrl ?: null,
                Db::encodeJson($metadata),
                'api',
                $expiresAt,
                $now,
            ]
        );

        $appUrl = rtrim(Env::get('APP_URL', 'https://payment.hanifyt.shop'), '/');
        Response::json([
            'invoice_id' => $publicId,
            'status' => 'pending',
            'amount' => $amount,
            'currency' => $currency,
            'payment_url' => $appUrl . '/pay/' . $publicId,
            'expires_at' => Db::toIso($expiresAt),
        ], 201);
    }

    /** Public status check: GET /api/v1/invoices/{id} */
    public static function showPublic(Request $req): void
    {
        $id = $req->param('id');
        $inv = Db::fetchOne(
            'SELECT public_id, amount, currency, order_id, method, status, trx_id, expires_at, completed_at, created_at
             FROM invoices WHERE public_id = ? OR id = ?',
            [$id, $id]
        );
        if ($inv === null) {
            Response::error('NOT_FOUND', 'Invoice not found.', 404);
            return;
        }
        $inv['amount'] = (float) $inv['amount'];
        $inv['expires_at'] = Db::toIso($inv['expires_at']);
        $inv['completed_at'] = Db::toIso($inv['completed_at']);
        $inv['created_at'] = Db::toIso($inv['created_at']);
        Response::json(['invoice' => $inv]);
    }

    /** Merchant dashboard list: GET /api/v1/merchant/invoices */
    public static function index(Request $req): void
    {
        $userId = (string) $req->attributes['user']['id'];
        $status = trim((string) $req->queryParam('status', ''));
        $search = trim((string) $req->queryParam('q', ''));
        $limit = max(1, min(100, (int) $req->queryParam('limit', 50)));

        $where = ['i.user_id = ?'];
        $params = [$userId];
        if ($status !== '' && in_array($status, ['pending', 'completed', 'expired', 'cancelled', 'blocked'], true)) {
            $where[] = 'i.status = ?';
            $params[] = $status;
        }
        if ($search !== '') {
            $where[] = '(i.public_id LIKE ? OR i.trx_id LIKE ? OR i.order_id LIKE ?)';
            $like = '%' . $search . '%';
            array_push($params, $like, $like, $like);
        }

        $sql = 'SELECT i.*, b.name AS brand_name
                FROM invoices i
                JOIN brands b ON b.id = i.brand_id
                WHERE ' . implode(' AND ', $where) . '
                ORDER BY i.created_at DESC
                LIMIT ' . $limit;
        $rows = Db::fetchAll($sql, $params);
        foreach ($rows as &$r) {
            $r['amount'] = (float) $r['amount'];
            $r['received_amount'] = $r['received_amount'] !== null ? (float) $r['received_amount'] : null;
            $r['locked'] = (bool) $r['locked'];
            $r['metadata'] = Db::decodeJson((string) ($r['metadata_json'] ?? '{}'));
            unset($r['metadata_json']);
            $r['expires_at'] = Db::toIso($r['expires_at']);
            $r['completed_at'] = Db::toIso($r['completed_at']);
            $r['created_at'] = Db::toIso($r['created_at']);
        }
        Response::json(['invoices' => $rows]);
    }

    public static function webhooks(Request $req): void
    {
        $userId = (string) $req->attributes['user']['id'];
        $invId = $req->param('id');
        $inv = Db::fetchOne('SELECT id FROM invoices WHERE (id = ? OR public_id = ?) AND user_id = ?', [$invId, $invId, $userId]);
        if ($inv === null) {
            Response::error('NOT_FOUND', 'Invoice not found.', 404);
            return;
        }
        $rows = Db::fetchAll('SELECT * FROM webhook_deliveries WHERE invoice_id = ? ORDER BY created_at DESC', [(string) $inv['id']]);
        foreach ($rows as &$w) {
            $w['delivered'] = (bool) $w['delivered'];
            $w['next_attempt_at'] = Db::toIso($w['next_attempt_at']);
            $w['created_at'] = Db::toIso($w['created_at']);
        }
        Response::json(['deliveries' => $rows]);
    }

    public static function resendWebhook(Request $req): void
    {
        $userId = (string) $req->attributes['user']['id'];
        $invId = $req->param('id');
        $inv = Db::fetchOne('SELECT * FROM invoices WHERE (id = ? OR public_id = ?) AND user_id = ?', [$invId, $invId, $userId]);
        if ($inv === null) {
            Response::error('NOT_FOUND', 'Invoice not found.', 404);
            return;
        }
        $brand = Db::fetchOne('SELECT * FROM brands WHERE id = ?', [(string) $inv['brand_id']]);
        if ($brand === null) {
            Response::error('NOT_FOUND', 'Brand not found.', 404);
            return;
        }
        $result = WebhookDispatcher::dispatchForInvoice($inv, $brand, 'payment.' . $inv['status']);
        if ($result === null) {
            Response::error('NO_WEBHOOK_URL', 'No webhook URL configured for this brand or invoice.', 400);
            return;
        }
        Response::json(['delivery' => $result]);
    }

    public static function approve(Request $req): void
    {
        $user = $req->attributes['user'];
        $userId = (string) $user['id'];
        $invId = $req->param('id');
        $trxId = Validator::trxId($req->input('trx_id', 'MANUAL' . strtoupper(bin2hex(random_bytes(3)))));
        $now = Db::nowUtc();

        $inv = Db::fetchOne('SELECT * FROM invoices WHERE (id = ? OR public_id = ?) AND user_id = ?', [$invId, $invId, $userId]);
        if ($inv === null) {
            Response::error('NOT_FOUND', 'Invoice not found.', 404);
            return;
        }
        if ((string) $inv['status'] === 'completed') {
            Response::json(['ok' => true, 'invoice' => $inv]);
            return;
        }
        $method = Validator::enum($req->input('method', $inv['method'] ?? 'bkash'), ['bkash', 'nagad', 'rocket', 'upay', 'binance']) ?? 'bkash';
        Db::execute(
            'UPDATE invoices SET status = ?, method = ?, trx_id = ?, received_amount = amount, completed_at = ?, mismatch_reason = NULL WHERE id = ?',
            ['completed', $method, $trxId, $now, (string) $inv['id']]
        );
        $updated = Db::fetchOne('SELECT * FROM invoices WHERE id = ?', [(string) $inv['id']]);
        $brand = Db::fetchOne('SELECT * FROM brands WHERE id = ?', [(string) $inv['brand_id']]);
        if ($updated !== null && $brand !== null) {
            if ((int) ($brand['is_system'] ?? 0) === 1 || ($updated['source'] ?? '') === 'platform') {
                MatchingEngine::activatePlatformPlanOrder($updated);
            }
            WebhookDispatcher::dispatchForInvoice($updated, $brand, 'payment.completed');
        }
        AuditService::log((string) $user['email'], $userId, (string) $user['role'], 'invoice.manual_approve', (string) $inv['public_id'], ['status' => $inv['status']], ['status' => 'completed'], $req);
        Response::json(['ok' => true, 'invoice' => $updated]);
    }
}
