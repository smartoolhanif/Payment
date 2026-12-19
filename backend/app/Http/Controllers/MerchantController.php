<?php
declare(strict_types=1);

namespace App\Http\Controllers;

use App\Core\Crypto;
use App\Core\Db;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;
use App\Services\AuditService;

final class MerchantController
{
    public static function dashboard(Request $req): void
    {
        $userId = (string) $req->attributes['user']['id'];
        $todayStart = gmdate('Y-m-d 00:00:00');
        $monthStart = gmdate('Y-m-01 00:00:00');

        $todayCollected = (float) (Db::fetchValue(
            'SELECT COALESCE(SUM(amount), 0) FROM invoices WHERE user_id = ? AND status = ? AND completed_at >= ?',
            [$userId, 'completed', $todayStart]
        ) ?? 0);
        $monthCollected = (float) (Db::fetchValue(
            'SELECT COALESCE(SUM(amount), 0) FROM invoices WHERE user_id = ? AND status = ? AND completed_at >= ?',
            [$userId, 'completed', $monthStart]
        ) ?? 0);
        $pendingCount = (int) (Db::fetchValue(
            'SELECT COUNT(*) FROM invoices WHERE user_id = ? AND status = ?',
            [$userId, 'pending']
        ) ?? 0);
        $completedCount = (int) (Db::fetchValue(
            'SELECT COUNT(*) FROM invoices WHERE user_id = ? AND status = ?',
            [$userId, 'completed']
        ) ?? 0);
        $onlineDevices = (int) (Db::fetchValue(
            'SELECT COUNT(*) FROM devices WHERE user_id = ? AND active = 1 AND online = 1',
            [$userId]
        ) ?? 0);
        $totalDevices = (int) (Db::fetchValue('SELECT COUNT(*) FROM devices WHERE user_id = ?', [$userId]) ?? 0);
        $totalBrands = (int) (Db::fetchValue('SELECT COUNT(*) FROM brands WHERE user_id = ? AND is_system = 0', [$userId]) ?? 0);
        $totalWallets = (int) (Db::fetchValue('SELECT COUNT(*) FROM wallets WHERE user_id = ?', [$userId]) ?? 0);
        $recentInvoices = Db::fetchAll(
            'SELECT id, public_id, amount, currency, method, status, trx_id, order_id, created_at, completed_at
             FROM invoices WHERE user_id = ? ORDER BY created_at DESC LIMIT 8',
            [$userId]
        );
        foreach ($recentInvoices as &$inv) {
            $inv['amount'] = (float) $inv['amount'];
            $inv['created_at'] = Db::toIso($inv['created_at']);
            $inv['completed_at'] = Db::toIso($inv['completed_at']);
        }

        Response::json([
            'kpis' => [
                'today_collected' => $todayCollected,
                'month_collected' => $monthCollected,
                'pending_invoices' => $pendingCount,
                'completed_invoices' => $completedCount,
                'online_devices' => $onlineDevices,
                'total_devices' => $totalDevices,
                'total_brands' => $totalBrands,
                'total_wallets' => $totalWallets,
            ],
            'recent_invoices' => $recentInvoices,
        ]);
    }

    public static function notifications(Request $req): void
    {
        $userId = (string) $req->attributes['user']['id'];
        $rows = Db::fetchAll(
            'SELECT id, title, body, type, is_read, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50',
            [$userId]
        );
        foreach ($rows as &$r) {
            $r['is_read'] = (bool) $r['is_read'];
            $r['created_at'] = Db::toIso($r['created_at']);
        }
        Response::json(['notifications' => $rows]);
    }

    public static function markNotificationsRead(Request $req): void
    {
        $userId = (string) $req->attributes['user']['id'];
        Db::execute('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [$userId]);
        Response::json(['ok' => true]);
    }

    // ---- Brands ----
    public static function brands(Request $req): void
    {
        $userId = (string) $req->attributes['user']['id'];
        $rows = Db::fetchAll(
            'SELECT id, name, logo_url, website_url, contact_number, webhook_url, success_url, cancel_url,
                    payment_timeout_minutes, theme_color, brand_key, active, created_at
             FROM brands WHERE user_id = ? AND is_system = 0 ORDER BY created_at DESC',
            [$userId]
        );
        foreach ($rows as &$b) {
            $b['active'] = (bool) $b['active'];
            $b['created_at'] = Db::toIso($b['created_at']);
        }
        Response::json(['brands' => $rows]);
    }

    public static function saveBrand(Request $req): void
    {
        $userId = (string) $req->attributes['user']['id'];
        $id = $req->param('id', '');
        $name = Validator::string($req->input('name'), 2, 120);
        if ($name === null) {
            Response::error('VALIDATION_ERROR', 'Brand name is required.', 422);
            return;
        }
        $logoUrl = Validator::url($req->input('logo_url', ''));
        $websiteUrl = Validator::url($req->input('website_url', ''));
        $webhookUrl = Validator::url($req->input('webhook_url', ''));
        $successUrl = Validator::url($req->input('success_url', ''));
        $cancelUrl = Validator::url($req->input('cancel_url', ''));
        if ($webhookUrl === null || $successUrl === null || $cancelUrl === null || $logoUrl === null || $websiteUrl === null) {
            Response::error('VALIDATION_ERROR', 'Invalid URL format.', 422);
            return;
        }
        $contact = trim((string) $req->input('contact_number', ''));
        $timeout = max(5, min(120, (int) $req->input('payment_timeout_minutes', 15)));
        $color = preg_match('/^#[0-9a-fA-F]{3,8}$/', (string) $req->input('theme_color', '#2563eb')) ? (string) $req->input('theme_color') : '#2563eb';
        $active = (int) ((bool) $req->input('active', true));

        if ($id !== '') {
            $existing = Db::fetchOne('SELECT id FROM brands WHERE id = ? AND user_id = ? AND is_system = 0', [$id, $userId]);
            if ($existing === null) {
                Response::error('NOT_FOUND', 'Brand not found.', 404);
                return;
            }
            Db::execute(
                'UPDATE brands SET name = ?, logo_url = ?, website_url = ?, contact_number = ?, webhook_url = ?,
                                   success_url = ?, cancel_url = ?, payment_timeout_minutes = ?, theme_color = ?, active = ?
                 WHERE id = ? AND user_id = ?',
                [$name, $logoUrl ?: null, $websiteUrl ?: null, $contact ?: null, $webhookUrl ?: null, $successUrl ?: null, $cancelUrl ?: null, $timeout, $color, $active, $id, $userId]
            );
            $brand = Db::fetchOne('SELECT id, name, logo_url, website_url, contact_number, webhook_url, success_url, cancel_url, payment_timeout_minutes, theme_color, brand_key, active, created_at FROM brands WHERE id = ?', [$id]);
            Response::json(['brand' => $brand]);
            return;
        }

        $brandId = Crypto::id('br');
        $brandKey = 'pn_live_' . Crypto::randomHex(16);
        $webhookSecret = 'whsec_' . Crypto::randomHex(20);
        Db::execute(
            'INSERT INTO brands (id, user_id, name, logo_url, website_url, contact_number, webhook_url, webhook_secret,
                                 success_url, cancel_url, payment_timeout_minutes, theme_color, brand_key, brand_key_hash, is_system, active, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)',
            [$brandId, $userId, $name, $logoUrl ?: null, $websiteUrl ?: null, $contact ?: null, $webhookUrl ?: null, $webhookSecret, $successUrl ?: null, $cancelUrl ?: null, $timeout, $color, $brandKey, Crypto::sha256($brandKey), $active, Db::nowUtc()]
        );
        $brand = Db::fetchOne('SELECT id, name, logo_url, website_url, contact_number, webhook_url, webhook_secret, success_url, cancel_url, payment_timeout_minutes, theme_color, brand_key, active, created_at FROM brands WHERE id = ?', [$brandId]);
        Response::json(['brand' => $brand], 201);
    }

    public static function regenerateBrandKey(Request $req): void
    {
        $userId = (string) $req->attributes['user']['id'];
        $id = $req->param('id');
        $exists = Db::fetchOne('SELECT id FROM brands WHERE id = ? AND user_id = ? AND is_system = 0', [$id, $userId]);
        if ($exists === null) {
            Response::error('NOT_FOUND', 'Brand not found.', 404);
            return;
        }
        $newKey = 'pn_live_' . Crypto::randomHex(16);
        Db::execute('UPDATE brands SET brand_key = ?, brand_key_hash = ? WHERE id = ?', [$newKey, Crypto::sha256($newKey), $id]);
        AuditService::log((string) $req->attributes['user']['email'], $userId, 'user', 'brand.key_rotated', $id, null, null, $req);
        Response::json(['brand_key' => $newKey]);
    }

    public static function deleteBrand(Request $req): void
    {
        $userId = (string) $req->attributes['user']['id'];
        $id = $req->param('id');
        $count = Db::execute('DELETE FROM brands WHERE id = ? AND user_id = ? AND is_system = 0', [$id, $userId]);
        if ($count === 0) {
            Response::error('NOT_FOUND', 'Brand not found.', 404);
            return;
        }
        Response::json(['ok' => true]);
    }

    // ---- Devices ----
    public static function devices(Request $req): void
    {
        $userId = (string) $req->attributes['user']['id'];
        $rows = Db::fetchAll(
            'SELECT id, brand_id, role, name, device_key, active, online, last_seen_at, battery_pct, queue_size,
                    android_version, app_version, sms_count, created_at
             FROM devices WHERE user_id = ? ORDER BY created_at DESC',
            [$userId]
        );
        foreach ($rows as &$d) {
            $d['active'] = (bool) $d['active'];
            $d['online'] = (bool) $d['online'];
            $d['last_seen_at'] = Db::toIso($d['last_seen_at']);
            $d['created_at'] = Db::toIso($d['created_at']);
        }
        Response::json(['devices' => $rows]);
    }

    public static function createDevice(Request $req): void
    {
        $userId = (string) $req->attributes['user']['id'];
        $name = Validator::string($req->input('name'), 2, 120);
        $brandId = trim((string) $req->input('brand_id', ''));
        if ($name === null) {
            Response::error('VALIDATION_ERROR', 'Device name is required.', 422);
            return;
        }
        if ($brandId !== '' && Db::fetchOne('SELECT id FROM brands WHERE id = ? AND user_id = ?', [$brandId, $userId]) === null) {
            Response::error('NOT_FOUND', 'Brand not found.', 404);
            return;
        }
        $id = Crypto::id('dev');
        $key = 'dv_' . Crypto::randomHex(12);
        $secret = 'dvs_' . Crypto::randomHex(24);
        Db::execute(
            'INSERT INTO devices (id, user_id, brand_id, role, name, device_key, device_secret, active, online, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0, ?)',
            [$id, $userId, $brandId ?: null, 'user', $name, $key, $secret, Db::nowUtc()]
        );
        $dev = Db::fetchOne('SELECT id, brand_id, role, name, device_key, device_secret, active, online, created_at FROM devices WHERE id = ?', [$id]);
        Response::json(['device' => $dev], 201);
    }

    public static function updateDevice(Request $req): void
    {
        $userId = (string) $req->attributes['user']['id'];
        $id = $req->param('id');
        $row = Db::fetchOne('SELECT * FROM devices WHERE id = ? AND user_id = ?', [$id, $userId]);
        if ($row === null) {
            Response::error('NOT_FOUND', 'Device not found.', 404);
            return;
        }
        $name = Validator::string($req->input('name', $row['name']), 2, 120) ?? (string) $row['name'];
        $active = (int) ((bool) $req->input('active', (bool) $row['active']));
        Db::execute('UPDATE devices SET name = ?, active = ? WHERE id = ?', [$name, $active, $id]);
        Response::json(['ok' => true]);
    }

    public static function regenerateDeviceKey(Request $req): void
    {
        $userId = (string) $req->attributes['user']['id'];
        $id = $req->param('id');
        $row = Db::fetchOne('SELECT id FROM devices WHERE id = ? AND user_id = ?', [$id, $userId]);
        if ($row === null) {
            Response::error('NOT_FOUND', 'Device not found.', 404);
            return;
        }
        $key = 'dv_' . Crypto::randomHex(12);
        $secret = 'dvs_' . Crypto::randomHex(24);
        Db::execute('UPDATE devices SET device_key = ?, device_secret = ? WHERE id = ?', [$key, $secret, $id]);
        Response::json(['device_key' => $key, 'device_secret' => $secret]);
    }

    public static function deleteDevice(Request $req): void
    {
        $userId = (string) $req->attributes['user']['id'];
        $id = $req->param('id');
        $count = Db::execute('DELETE FROM devices WHERE id = ? AND user_id = ?', [$id, $userId]);
        if ($count === 0) {
            Response::error('NOT_FOUND', 'Device not found.', 404);
            return;
        }
        Response::json(['ok' => true]);
    }

    // ---- Wallets ----
    public static function wallets(Request $req): void
    {
        $userId = (string) $req->attributes['user']['id'];
        $rows = Db::fetchAll(
            'SELECT w.*, b.name AS brand_name FROM wallets w JOIN brands b ON b.id = w.brand_id WHERE w.user_id = ? ORDER BY w.created_at DESC',
            [$userId]
        );
        foreach ($rows as &$w) {
            $w['min_amount'] = (float) $w['min_amount'];
            $w['max_amount'] = (float) $w['max_amount'];
            $w['active'] = (bool) $w['active'];
            $w['created_at'] = Db::toIso($w['created_at']);
        }
        Response::json(['wallets' => $rows]);
    }

    public static function saveWallet(Request $req): void
    {
        $userId = (string) $req->attributes['user']['id'];
        $id = $req->param('id', '');
        $brandId = trim((string) $req->input('brand_id', ''));
        $method = Validator::enum($req->input('method'), ['bkash', 'nagad', 'rocket', 'upay', 'binance']);
        $type = Validator::enum($req->input('type'), ['personal', 'agent', 'payment', 'pay_id']);
        $number = Validator::string($req->input('number'), 4, 80);
        $minAmount = Validator::positiveAmount($req->input('min_amount', 10), 0.01) ?? 10.0;
        $maxAmount = Validator::positiveAmount($req->input('max_amount', 25000), $minAmount) ?? 25000.0;
        $deviceId = trim((string) $req->input('device_id', 'any')) ?: 'any';
        $note = trim((string) $req->input('note', ''));
        $active = (int) ((bool) $req->input('active', true));

        if ($method === null || $type === null || $number === null || $brandId === '') {
            Response::error('VALIDATION_ERROR', 'Brand, method, type, and wallet number are required.', 422);
            return;
        }
        if (Db::fetchOne('SELECT id FROM brands WHERE id = ? AND user_id = ?', [$brandId, $userId]) === null) {
            Response::error('NOT_FOUND', 'Brand not found.', 404);
            return;
        }

        if ($id !== '') {
            $exists = Db::fetchOne('SELECT id FROM wallets WHERE id = ? AND user_id = ?', [$id, $userId]);
            if ($exists === null) {
                Response::error('NOT_FOUND', 'Wallet not found.', 404);
                return;
            }
            Db::execute(
                'UPDATE wallets SET brand_id = ?, method = ?, type = ?, number = ?, min_amount = ?, max_amount = ?, device_id = ?, note = ?, active = ?
                 WHERE id = ? AND user_id = ?',
                [$brandId, $method, $type, $number, $minAmount, $maxAmount, $deviceId, $note ?: null, $active, $id, $userId]
            );
            Response::json(['wallet' => Db::fetchOne('SELECT * FROM wallets WHERE id = ?', [$id])]);
            return;
        }

        $walletId = Crypto::id('wal');
        Db::execute(
            'INSERT INTO wallets (id, user_id, brand_id, method, type, number, min_amount, max_amount, device_id, note, active, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [$walletId, $userId, $brandId, $method, $type, $number, $minAmount, $maxAmount, $deviceId, $note ?: null, $active, Db::nowUtc()]
        );
        Response::json(['wallet' => Db::fetchOne('SELECT * FROM wallets WHERE id = ?', [$walletId])], 201);
    }

    public static function deleteWallet(Request $req): void
    {
        $userId = (string) $req->attributes['user']['id'];
        $count = Db::execute('DELETE FROM wallets WHERE id = ? AND user_id = ?', [$req->param('id'), $userId]);
        if ($count === 0) {
            Response::error('NOT_FOUND', 'Wallet not found.', 404);
            return;
        }
        Response::json(['ok' => true]);
    }

    // ---- Payment Links ----
    public static function paymentLinks(Request $req): void
    {
        $userId = (string) $req->attributes['user']['id'];
        $rows = Db::fetchAll(
            'SELECT l.*, b.name AS brand_name FROM payment_links l JOIN brands b ON b.id = l.brand_id WHERE l.user_id = ? ORDER BY l.created_at DESC',
            [$userId]
        );
        foreach ($rows as &$l) {
            $l['fixed_amount'] = $l['fixed_amount'] !== null ? (float) $l['fixed_amount'] : null;
            $l['min_amount'] = (float) $l['min_amount'];
            $l['max_amount'] = (float) $l['max_amount'];
            $l['total_collected'] = (float) $l['total_collected'];
            $l['active'] = (bool) $l['active'];
            $l['expires_at'] = Db::toIso($l['expires_at']);
            $l['created_at'] = Db::toIso($l['created_at']);
        }
        Response::json(['links' => $rows]);
    }

    public static function createPaymentLink(Request $req): void
    {
        $userId = (string) $req->attributes['user']['id'];
        $brandId = trim((string) $req->input('brand_id', ''));
        $title = Validator::string($req->input('title'), 2, 160);
        $mode = Validator::enum($req->input('amount_mode'), ['fixed', 'open']);
        $fixedAmount = $mode === 'fixed' ? Validator::positiveAmount($req->input('fixed_amount')) : null;
        $minAmount = Validator::positiveAmount($req->input('min_amount', 10), 0.01) ?? 10.0;
        $maxAmount = Validator::positiveAmount($req->input('max_amount', 50000), $minAmount) ?? 50000.0;
        $slug = Validator::slug((string) $req->input('slug', $title ?? 'link'));
        $redirect = Validator::url($req->input('redirect_url', ''));

        if ($title === null || $mode === null || $brandId === '' || ($mode === 'fixed' && $fixedAmount === null) || $redirect === null) {
            Response::error('VALIDATION_ERROR', 'Brand, title, and valid amount configuration are required.', 422);
            return;
        }
        if (Db::fetchOne('SELECT id FROM brands WHERE id = ? AND user_id = ?', [$brandId, $userId]) === null) {
            Response::error('NOT_FOUND', 'Brand not found.', 404);
            return;
        }
        if (Db::fetchOne('SELECT id FROM payment_links WHERE slug = ?', [$slug]) !== null) {
            $slug .= '-' . bin2hex(random_bytes(2));
        }

        $id = Crypto::id('lnk');
        Db::execute(
            'INSERT INTO payment_links (id, user_id, brand_id, slug, title, note, amount_mode, fixed_amount, min_amount, max_amount, redirect_url, active, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)',
            [$id, $userId, $brandId, $slug, $title, trim((string) $req->input('note', '')) ?: null, $mode, $fixedAmount, $minAmount, $maxAmount, $redirect ?: null, Db::nowUtc()]
        );
        Response::json(['link' => Db::fetchOne('SELECT * FROM payment_links WHERE id = ?', [$id])], 201);
    }

    public static function togglePaymentLink(Request $req): void
    {
        $userId = (string) $req->attributes['user']['id'];
        $id = $req->param('id');
        $row = Db::fetchOne('SELECT active FROM payment_links WHERE id = ? AND user_id = ?', [$id, $userId]);
        if ($row === null) {
            Response::error('NOT_FOUND', 'Payment link not found.', 404);
            return;
        }
        $next = $req->input('active') !== null ? (int) ((bool) $req->input('active')) : ((int) $row['active'] === 1 ? 0 : 1);
        Db::execute('UPDATE payment_links SET active = ? WHERE id = ?', [$next, $id]);
        Response::json(['ok' => true, 'active' => (bool) $next]);
    }

    public static function deletePaymentLink(Request $req): void
    {
        $userId = (string) $req->attributes['user']['id'];
        $count = Db::execute('DELETE FROM payment_links WHERE id = ? AND user_id = ?', [$req->param('id'), $userId]);
        if ($count === 0) {
            Response::error('NOT_FOUND', 'Payment link not found.', 404);
            return;
        }
        Response::json(['ok' => true]);
    }

    // ---- Blocked TrxIDs ----
    public static function blockedTrx(Request $req): void
    {
        $userId = (string) $req->attributes['user']['id'];
        $rows = Db::fetchAll(
            'SELECT id, scope, trx_id, reason, added_by, created_at FROM blocked_trx WHERE user_id = ? OR scope = ? ORDER BY created_at DESC',
            [$userId, 'global']
        );
        Response::json(['items' => $rows]);
    }

    public static function addBlockedTrx(Request $req): void
    {
        $user = $req->attributes['user'];
        $trxId = Validator::trxId($req->input('trx_id'));
        $reason = Validator::string($req->input('reason', 'Suspicious transaction'), 2, 255);
        if ($trxId === null || $reason === null) {
            Response::error('VALIDATION_ERROR', 'Valid TrxID and reason are required.', 422);
            return;
        }
        $id = Crypto::id('btx');
        Db::execute(
            'INSERT INTO blocked_trx (id, user_id, scope, trx_id, reason, added_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [$id, (string) $user['id'], 'merchant', $trxId, $reason, (string) $user['email'], Db::nowUtc()]
        );
        Response::json(['item' => Db::fetchOne('SELECT * FROM blocked_trx WHERE id = ?', [$id])], 201);
    }

    public static function removeBlockedTrx(Request $req): void
    {
        $userId = (string) $req->attributes['user']['id'];
        $count = Db::execute('DELETE FROM blocked_trx WHERE id = ? AND user_id = ? AND scope = ?', [$req->param('id'), $userId, 'merchant']);
        if ($count === 0) {
            Response::error('NOT_FOUND', 'Blocked TrxID not found.', 404);
            return;
        }
        Response::json(['ok' => true]);
    }
}
