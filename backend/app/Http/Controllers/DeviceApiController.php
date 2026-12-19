<?php
declare(strict_types=1);

namespace App\Http\Controllers;

use App\Core\Crypto;
use App\Core\Db;
use App\Core\Request;
use App\Core\Response;
use App\Services\MatchingEngine;
use App\Services\SmsParser;

final class DeviceApiController
{
    /**
     * POST /api/v1/device/register
     * Exchanges valid X-Device-Key (active) for device metadata & confirms pairing.
     */
    public static function register(Request $req): void
    {
        $deviceKey = trim($req->header('x-device-key', (string) $req->input('device_key', '')));
        if ($deviceKey === '') {
            Response::error('DEVICE_KEY_REQUIRED', 'Device key is required.', 401);
            return;
        }
        $device = Db::fetchOne(
            'SELECT d.*, u.status AS owner_status
             FROM devices d JOIN users u ON u.id = d.user_id
             WHERE d.device_key = ? AND d.active = 1 AND u.deleted_at IS NULL',
            [$deviceKey]
        );
        if ($device === null || ($device['owner_status'] ?? '') !== 'active') {
            Response::error('DEVICE_INVALID', 'Invalid or inactive device key.', 401);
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
            'role' => (string) $device['role'],
            'device_secret' => (string) $device['device_secret'],
            'server_time' => Db::toIso($now),
        ]);
    }

    /** GET /api/v1/device/config (deviceSigned) */
    public static function config(Request $req): void
    {
        $device = $req->attributes['device'];
        $track = (string) ($device['role'] ?? 'user');
        $rules = SmsParser::loadRules();
        $senders = [];
        foreach ($rules as $rule) {
            foreach ($rule['sender_whitelist'] as $s) {
                $senders[strtoupper((string) $s)] = true;
            }
        }
        $release = Db::fetchOne(
            'SELECT version, version_code, min_supported_version_code, mandatory, download_url, sha256
             FROM app_releases WHERE track = ? ORDER BY version_code DESC LIMIT 1',
            [$track]
        );
        Response::json([
            'device_id' => (string) $device['id'],
            'heartbeat_interval_sec' => 60,
            'sender_whitelist' => array_keys($senders),
            'rules' => $rules,
            'latest_release' => $release,
            'server_time' => Db::toIso(Db::nowUtc()),
        ]);
    }

    /** POST /api/v1/device/heartbeat (deviceSigned) */
    public static function heartbeat(Request $req): void
    {
        $device = $req->attributes['device'];
        $now = Db::nowUtc();
        $battery = $req->input('battery_pct');
        $batteryVal = is_numeric($battery) ? max(0, min(100, (int) $battery)) : null;
        $queueSize = max(0, (int) $req->input('queue_size', 0));
        $androidVer = substr(trim((string) $req->input('android_version', '')), 0, 40) ?: null;
        $appVer = substr(trim((string) $req->input('app_version', '')), 0, 40) ?: null;

        Db::execute(
            'UPDATE devices SET online = 1, last_seen_at = ?, battery_pct = COALESCE(?, battery_pct),
                                queue_size = ?, android_version = COALESCE(?, android_version), app_version = COALESCE(?, app_version)
             WHERE id = ?',
            [$now, $batteryVal, $queueSize, $androidVer, $appVer, (string) $device['id']]
        );
        Response::json(['ok' => true, 'server_time' => Db::toIso($now)]);
    }

    /**
     * POST /api/v1/device/sms (deviceSigned)
     * Accepts a single SMS object or { "messages": [...] } batch from the Android queue.
     */
    public static function sms(Request $req): void
    {
        $device = $req->attributes['device'];
        $deviceId = (string) $device['id'];
        $userId = (string) $device['user_id'];
        $input = $req->json();
        $batch = isset($input['messages']) && is_array($input['messages']) ? $input['messages'] : [$input];
        $rules = SmsParser::loadRules();

        $results = [];
        $now = Db::nowUtc();

        foreach (array_slice($batch, 0, 50) as $item) {
            if (!is_array($item)) {
                continue;
            }
            $sender = trim((string) ($item['sender'] ?? ''));
            $body = trim((string) ($item['body'] ?? ''));
            if ($sender === '' || $body === '') {
                $results[] = ['status' => 'skipped', 'reason' => 'Empty sender or body'];
                continue;
            }
            $simSlot = max(0, min(3, (int) ($item['sim_slot'] ?? 0)));
            $receivedTs = isset($item['received_at']) && is_numeric($item['received_at'])
                ? (int) $item['received_at']
                : (isset($item['received_at']) && strtotime((string) $item['received_at']) !== false
                    ? (int) strtotime((string) $item['received_at'])
                    : time());
            // Normalize millisecond timestamps if sent by Android
            if ($receivedTs > 20000000000) {
                $receivedTs = intdiv($receivedTs, 1000);
            }
            $receivedAt = gmdate('Y-m-d H:i:s', $receivedTs);
            $smsHash = (string) ($item['sms_hash'] ?? Crypto::sha256($deviceId . '|' . $sender . '|' . $body . '|' . $receivedTs));

            $parsed = SmsParser::parse($sender, $body, $rules);
            $status = 'unused';
            if ($parsed['spoofed_sender']) {
                $status = 'blocked';
                MatchingEngine::recordFlag('spoofed_sender', 85, 'SMS matched pattern but sender not whitelisted: ' . $sender, null, $device['brand_id'] ?? null, $userId);
            } elseif ($parsed['matched'] && $parsed['trx_id'] !== null) {
                if (MatchingEngine::isTrxBlocked($parsed['trx_id'], $userId) !== null) {
                    $status = 'blocked';
                }
            }

            $smsId = Crypto::id('sms');
            try {
                Db::execute(
                    'INSERT INTO sms_messages (id, device_id, user_id, sender, body, sms_hash, method, trx_id, amount,
                                               counterparty, balance, sim_slot, received_at, status, created_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                    [
                        $smsId,
                        $deviceId,
                        $userId,
                        substr($sender, 0, 64),
                        $body,
                        substr($smsHash, 0, 128),
                        $parsed['method'],
                        $parsed['trx_id'],
                        $parsed['amount'],
                        $parsed['counterparty'],
                        $parsed['balance'],
                        $simSlot,
                        $receivedAt,
                        $status,
                        $now,
                    ]
                );
            } catch (\Throwable $e) {
                if (Db::isUniqueViolation($e)) {
                    $results[] = ['sms_hash' => $smsHash, 'status' => 'duplicate'];
                    continue;
                }
                throw $e;
            }

            Db::execute('UPDATE devices SET online = 1, last_seen_at = ?, sms_count = sms_count + 1 WHERE id = ?', [$now, $deviceId]);

            $matchedInvoice = null;
            if ($status === 'unused' && $parsed['matched']) {
                $match = MatchingEngine::autoMatchSms($smsId);
                if ($match['matched']) {
                    $matchedInvoice = $match['invoice_id'];
                    $status = 'matched';
                }
            }

            $results[] = [
                'id' => $smsId,
                'sms_hash' => $smsHash,
                'status' => $status,
                'parsed' => $parsed['matched'],
                'trx_id' => $parsed['trx_id'],
                'matched_invoice_id' => $matchedInvoice,
            ];
        }

        Response::json(['ok' => true, 'processed' => count($results), 'results' => $results]);
    }
}
