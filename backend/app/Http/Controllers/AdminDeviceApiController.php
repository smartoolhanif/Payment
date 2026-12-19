<?php
declare(strict_types=1);

namespace App\Http\Controllers;

use App\Core\Db;
use App\Core\Request;
use App\Core\Response;

final class AdminDeviceApiController
{
    public static function register(Request $req): void
    {
        $deviceKey = trim($req->header('x-device-key', (string) $req->input('device_key', '')));
        if ($deviceKey === '') {
            Response::error('DEVICE_KEY_REQUIRED', 'Device key required.', 401);
            return;
        }
        $device = Db::fetchOne(
            'SELECT d.*, u.status AS owner_status FROM devices d JOIN users u ON u.id = d.user_id
             WHERE d.device_key = ? AND d.role = ? AND d.active = 1 AND u.deleted_at IS NULL',
            [$deviceKey, 'admin']
        );
        if ($device === null || ($device['owner_status'] ?? '') !== 'active') {
            Response::error('DEVICE_INVALID', 'Invalid or inactive admin device key.', 401);
            return;
        }
        $now = Db::nowUtc();
        Db::execute(
            'UPDATE devices SET online = 1, last_seen_at = ?, android_version = ?, app_version = ? WHERE id = ?',
            [
                $now,
                substr((string) $req->input('android_version', (string) ($device['android_version'] ?? '')), 0, 40) ?: null,
                substr((string) $req->input('app_version', (string) ($device['app_version'] ?? '')), 0, 40) ?: null,
                (string) $device['id'],
            ]
        );
        Response::json([
            'device_id' => (string) $device['id'],
            'name' => (string) $device['name'],
            'role' => 'admin',
            'device_secret' => (string) $device['device_secret'],
            'server_time' => Db::toIso($now),
        ]);
    }

    public static function config(Request $req): void
    {
        DeviceApiController::config($req);
    }

    public static function heartbeat(Request $req): void
    {
        DeviceApiController::heartbeat($req);
    }

    public static function sms(Request $req): void
    {
        DeviceApiController::sms($req);
    }

    public static function summary(Request $req): void
    {
        $todayStart = gmdate('Y-m-d 00:00:00');
        $todayRevenue = (float) (Db::fetchValue(
            'SELECT COALESCE(SUM(total_bdt), 0) FROM platform_invoices WHERE status = ? AND paid_at >= ?',
            ['paid', $todayStart]
        ) ?? 0);
        $pendingOrders = (int) (Db::fetchValue(
            'SELECT COUNT(*) FROM plan_orders WHERE status IN (?, ?)',
            ['pending', 'awaiting_verification']
        ) ?? 0);
        $openTickets = (int) (Db::fetchValue(
            'SELECT COUNT(*) FROM tickets WHERE status IN (?, ?)',
            ['open', 'pending']
        ) ?? 0);
        $openFlags = (int) (Db::fetchValue(
            'SELECT COUNT(*) FROM flags WHERE status = ?',
            ['open']
        ) ?? 0);
        $onlineAdminDevices = (int) (Db::fetchValue(
            'SELECT COUNT(*) FROM devices WHERE role = ? AND active = 1 AND online = 1',
            ['admin']
        ) ?? 0);

        Response::json([
            'today_revenue_bdt' => $todayRevenue,
            'pending_orders' => $pendingOrders,
            'open_tickets' => $openTickets,
            'open_fraud_flags' => $openFlags,
            'online_admin_devices' => $onlineAdminDevices,
            'server_time' => Db::toIso(Db::nowUtc()),
        ]);
    }
}
