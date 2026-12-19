<?php
declare(strict_types=1);

namespace App\Http\Controllers;

use App\Core\Crypto;
use App\Core\Db;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;
use App\Services\AuditService;
use App\Services\MatchingEngine;

final class PayController
{
    public static function context(Request $req): void
    {
        $invoiceId = trim((string) $req->queryParam('invoice_id', ''));
        $linkSlug = trim((string) $req->queryParam('link', ''));

        if ($invoiceId !== '') {
            $inv = Db::fetchOne('SELECT * FROM invoices WHERE public_id = ? OR id = ?', [$invoiceId, $invoiceId]);
            if ($inv === null) {
                Response::error('INVOICE_NOT_FOUND', 'Payment invoice not found.', 404);
                return;
            }
            $brand = Db::fetchOne(
                'SELECT id, name, logo_url, website_url, contact_number, theme_color, is_system FROM brands WHERE id = ?',
                [(string) $inv['brand_id']]
            );
            $isPlatform = ((int) ($brand['is_system'] ?? 0) === 1) || ($inv['source'] ?? '') === 'platform';
            if ($isPlatform) {
                $wallets = Db::fetchAll(
                    'SELECT id, method, type, number, label, min_amount, max_amount, bank_details
                     FROM platform_wallets WHERE active = 1 ORDER BY priority ASC'
                );
            } else {
                $wallets = Db::fetchAll(
                    'SELECT id, method, type, number, min_amount, max_amount, note
                     FROM wallets WHERE brand_id = ? AND active = 1 ORDER BY method ASC',
                    [(string) $inv['brand_id']]
                );
            }
            foreach ($wallets as &$w) {
                $w['min_amount'] = (float) $w['min_amount'];
                $w['max_amount'] = (float) $w['max_amount'];
            }
            Response::json([
                'mode' => 'invoice',
                'server_time' => Db::toIso(Db::nowUtc()),
                'invoice' => [
                    'public_id' => (string) $inv['public_id'],
                    'amount' => (float) $inv['amount'],
                    'currency' => (string) $inv['currency'],
                    'order_id' => $inv['order_id'],
                    'customer_name' => $inv['customer_name'],
                    'method' => $inv['method'],
                    'status' => (string) $inv['status'],
                    'locked' => (bool) $inv['locked'],
                    'attempts' => (int) $inv['attempts'],
                    'success_url' => $inv['success_url'],
                    'cancel_url' => $inv['cancel_url'],
                    'expires_at' => Db::toIso((string) $inv['expires_at']),
                    'completed_at' => Db::toIso($inv['completed_at']),
                ],
                'brand' => $brand,
                'wallets' => $wallets,
            ]);
            return;
        }

        if ($linkSlug !== '') {
            $link = Db::fetchOne('SELECT * FROM payment_links WHERE (slug = ? OR id = ?) AND active = 1', [$linkSlug, $linkSlug]);
            if ($link === null) {
                Response::error('LINK_NOT_FOUND', 'Payment link not found or inactive.', 404);
                return;
            }
            if (!empty($link['expires_at']) && strtotime((string) $link['expires_at'] . ' UTC') <= time()) {
                Response::error('LINK_EXPIRED', 'This payment link has expired.', 410);
                return;
            }
            $brand = Db::fetchOne(
                'SELECT id, name, logo_url, website_url, contact_number, theme_color FROM brands WHERE id = ?',
                [(string) $link['brand_id']]
            );
            Response::json([
                'mode' => 'link',
                'server_time' => Db::toIso(Db::nowUtc()),
                'link' => [
                    'id' => (string) $link['id'],
                    'slug' => (string) $link['slug'],
                    'title' => (string) $link['title'],
                    'note' => $link['note'],
                    'amount_mode' => (string) $link['amount_mode'],
                    'fixed_amount' => $link['fixed_amount'] !== null ? (float) $link['fixed_amount'] : null,
                    'min_amount' => (float) $link['min_amount'],
                    'max_amount' => (float) $link['max_amount'],
                ],
                'brand' => $brand,
            ]);
            return;
        }

        Response::error('VALIDATION_ERROR', 'Provide invoice_id or link parameter.', 422);
    }

    public static function createFromLink(Request $req): void
    {
        $linkId = $req->param('id');
        $link = Db::fetchOne('SELECT * FROM payment_links WHERE (id = ? OR slug = ?) AND active = 1', [$linkId, $linkId]);
        if ($link === null) {
            Response::error('LINK_NOT_FOUND', 'Payment link not found.', 404);
            return;
        }
        $brand = Db::fetchOne('SELECT * FROM brands WHERE id = ? AND active = 1', [(string) $link['brand_id']]);
        if ($brand === null) {
            Response::error('BRAND_INACTIVE', 'Merchant brand is inactive.', 400);
            return;
        }

        $block = AuditService::checkBlocklist($req->ip(), null, Validator::phone($req->input('customer_phone', '')));
        if ($block['blocked']) {
            Response::error('BLOCKED', 'Request blocked by security policy.', 403);
            return;
        }

        $amount = $link['amount_mode'] === 'fixed'
            ? (float) $link['fixed_amount']
            : Validator::positiveAmount($req->input('amount'), (float) $link['min_amount'], (float) $link['max_amount']);
        if ($amount === null) {
            Response::error('VALIDATION_ERROR', sprintf('Amount must be between %.2f and %.2f.', (float) $link['min_amount'], (float) $link['max_amount']), 422);
            return;
        }

        $timeoutMin = max(5, min(120, (int) ($brand['payment_timeout_minutes'] ?? 15)));
        $now = Db::nowUtc();
        $expiresAt = gmdate('Y-m-d H:i:s', time() + ($timeoutMin * 60));
        $invId = Crypto::id('inv');
        $publicId = 'INV-' . strtoupper(substr(bin2hex(random_bytes(5)), 0, 10));

        Db::execute(
            'INSERT INTO invoices (id, public_id, brand_id, user_id, amount, currency, customer_name, customer_ref, status,
                                   success_url, cancel_url, webhook_url, metadata_json, source, payment_link_id, expires_at, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [
                $invId,
                $publicId,
                (string) $brand['id'],
                (string) $brand['user_id'],
                $amount,
                'BDT',
                trim((string) $req->input('customer_name', '')) ?: null,
                trim((string) $req->input('customer_phone', '')) ?: null,
                'pending',
                $link['redirect_url'] ?: $brand['success_url'],
                $brand['cancel_url'],
                $brand['webhook_url'],
                '{}',
                'link',
                (string) $link['id'],
                $expiresAt,
                $now,
            ]
        );
        Response::json(['invoice_id' => $publicId, 'amount' => $amount, 'expires_at' => Db::toIso($expiresAt)], 201);
    }

    public static function verify(Request $req): void
    {
        $invoiceId = $req->param('id');
        $trxId = Validator::trxId($req->input('trx_id'));
        $method = $req->input('method') !== null ? Validator::enum($req->input('method'), ['bkash', 'nagad', 'rocket', 'upay', 'binance']) : null;
        if ($trxId === null) {
            Response::error('VALIDATION_ERROR', 'Please enter a valid Transaction ID (6-32 alphanumeric chars).', 422);
            return;
        }
        $block = AuditService::checkBlocklist($req->ip());
        if ($block['blocked']) {
            Response::error('BLOCKED', 'Verification blocked by security policy.', 403);
            return;
        }

        $res = MatchingEngine::verifyInvoiceByTrx($invoiceId, $trxId, $method);
        if (!$res['ok']) {
            Response::error($res['code'], $res['message'], $res['status']);
            return;
        }
        Response::json([
            'ok' => true,
            'code' => $res['code'],
            'message' => $res['message'],
            'invoice' => [
                'public_id' => (string) ($res['invoice']['public_id'] ?? $invoiceId),
                'status' => (string) ($res['invoice']['status'] ?? 'completed'),
                'amount' => (float) ($res['invoice']['amount'] ?? 0),
                'trx_id' => (string) ($res['invoice']['trx_id'] ?? $trxId),
                'success_url' => $res['invoice']['success_url'] ?? null,
                'completed_at' => Db::toIso($res['invoice']['completed_at'] ?? null),
            ],
        ]);
    }

    public static function cancel(Request $req): void
    {
        $id = $req->param('id');
        $count = Db::execute(
            'UPDATE invoices SET status = ? WHERE (public_id = ? OR id = ?) AND status = ?',
            ['cancelled', $id, $id, 'pending']
        );
        if ($count === 0) {
            Response::error('NOT_FOUND', 'Pending invoice not found.', 404);
            return;
        }
        Response::json(['ok' => true, 'status' => 'cancelled']);
    }
}
