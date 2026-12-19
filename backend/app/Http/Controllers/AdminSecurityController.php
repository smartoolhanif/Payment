<?php
declare(strict_types=1);

namespace App\Http\Controllers;

use App\Core\Crypto;
use App\Core\Db;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;
use App\Services\AuditService;
use App\Services\TotpService;

final class AdminSecurityController
{
    public static function globalData(Request $req): void
    {
        $invoices = Db::fetchAll(
            'SELECT i.*, b.name AS brand_name, u.email AS user_email
             FROM invoices i JOIN brands b ON b.id = i.brand_id JOIN users u ON u.id = i.user_id
             ORDER BY i.created_at DESC LIMIT 100'
        );
        $sms = Db::fetchAll(
            'SELECT s.*, d.name AS device_name, u.email AS user_email
             FROM sms_messages s JOIN devices d ON d.id = s.device_id JOIN users u ON u.id = s.user_id
             ORDER BY s.received_at DESC LIMIT 100'
        );
        Response::json(['invoices' => $invoices, 'sms' => $sms]);
    }

    // ---- Parser Rules ----
    public static function parserRules(Request $req): void
    {
        $rows = Db::fetchAll('SELECT * FROM parser_rules ORDER BY method ASC, version DESC');
        foreach ($rows as &$r) {
            $r['sender_whitelist'] = Db::decodeJson((string) ($r['sender_whitelist_json'] ?? '[]'));
            $r['groups'] = Db::decodeJson((string) ($r['groups_json'] ?? '{}'));
            unset($r['sender_whitelist_json'], $r['groups_json']);
            $r['active'] = (bool) $r['active'];
        }
        Response::json(['rules' => $rows]);
    }

    public static function saveParserRule(Request $req): void
    {
        $id = $req->param('id', '');
        $method = Validator::enum($req->input('method'), ['bkash', 'nagad', 'rocket', 'upay', 'binance']);
        $name = Validator::string($req->input('name'), 2, 120);
        $pattern = (string) $req->input('pattern', '');
        if ($method === null || $name === null || $pattern === '') {
            Response::error('VALIDATION_ERROR', 'Valid method, name, and regex pattern are required.', 422);
            return;
        }
        if (@preg_match('#' . str_replace('#', '\\#', $pattern) . '#is', '') === false) {
            Response::error('INVALID_REGEX', 'Invalid regular expression pattern.', 422);
            return;
        }
        $whitelist = Db::encodeJson(is_array($req->input('sender_whitelist')) ? $req->input('sender_whitelist') : []);
        $groups = Db::encodeJson(is_array($req->input('groups')) ? $req->input('groups') : ['amount' => 1, 'trx_id' => 2]);
        $flags = substr(preg_replace('/[^imsxu]/i', '', (string) $req->input('flags', 'i')) ?? 'i', 0, 10);
        $sample = (string) $req->input('sample_sms', '');
        $active = (int) ((bool) $req->input('active', true));

        if ($id !== '') {
            Db::execute(
                'UPDATE parser_rules SET method=?, name=?, sender_whitelist_json=?, pattern=?, flags=?, groups_json=?, sample_sms=?, version=version+1, active=? WHERE id=?',
                [$method, $name, $whitelist, $pattern, $flags, $groups, $sample, $active, $id]
            );
            Response::json(['rule' => Db::fetchOne('SELECT * FROM parser_rules WHERE id = ?', [$id])]);
            return;
        }
        $rid = Crypto::id('pr');
        Db::execute(
            'INSERT INTO parser_rules (id, method, name, sender_whitelist_json, pattern, flags, groups_json, sample_sms, version, active)
             VALUES (?,?,?,?,?,?,?,?,1,?)',
            [$rid, $method, $name, $whitelist, $pattern, $flags, $groups, $sample, $active]
        );
        Response::json(['rule' => Db::fetchOne('SELECT * FROM parser_rules WHERE id = ?', [$rid])], 201);
    }

    public static function deleteParserRule(Request $req): void
    {
        Db::execute('DELETE FROM parser_rules WHERE id = ?', [$req->param('id')]);
        Response::json(['ok' => true]);
    }

    // ---- Global Blocked TrxIDs ----
    public static function blockedTrx(Request $req): void
    {
        Response::json(['items' => Db::fetchAll('SELECT * FROM blocked_trx ORDER BY created_at DESC LIMIT 200')]);
    }

    public static function addBlockedTrx(Request $req): void
    {
        $admin = $req->attributes['user'];
        $trxId = Validator::trxId($req->input('trx_id'));
        $reason = Validator::string($req->input('reason', 'Blocked by admin'), 2, 255) ?? 'Blocked by admin';
        if ($trxId === null) {
            Response::error('VALIDATION_ERROR', 'Valid TrxID is required.', 422);
            return;
        }
        $id = Crypto::id('btx');
        Db::execute(
            'INSERT INTO blocked_trx (id, user_id, scope, trx_id, reason, added_by, created_at) VALUES (?, NULL, ?, ?, ?, ?, ?)',
            [$id, 'global', $trxId, $reason, (string) $admin['email'], Db::nowUtc()]
        );
        Response::json(['item' => Db::fetchOne('SELECT * FROM blocked_trx WHERE id = ?', [$id])], 201);
    }

    public static function deleteBlockedTrx(Request $req): void
    {
        Db::execute('DELETE FROM blocked_trx WHERE id = ?', [$req->param('id')]);
        Response::json(['ok' => true]);
    }

    // ---- Devices Monitor ----
    public static function devices(Request $req): void
    {
        $rows = Db::fetchAll(
            'SELECT d.id, d.user_id, d.brand_id, d.role, d.name, d.device_key, d.active, d.online, d.last_seen_at,
                    d.battery_pct, d.queue_size, d.android_version, d.app_version, d.sms_count, d.created_at,
                    u.email AS user_email, u.name AS user_name
             FROM devices d JOIN users u ON u.id = d.user_id ORDER BY d.online DESC, d.last_seen_at DESC LIMIT 200'
        );
        Response::json(['devices' => $rows]);
    }

    public static function toggleDevice(Request $req): void
    {
        $id = $req->param('id');
        $active = (int) ((bool) $req->input('active', false));
        Db::execute('UPDATE devices SET active = ? WHERE id = ?', [$active, $id]);
        Response::json(['ok' => true]);
    }

    public static function rotateDevice(Request $req): void
    {
        $id = $req->param('id');
        $key = 'dv_' . Crypto::randomHex(12);
        $secret = 'dvs_' . Crypto::randomHex(24);
        Db::execute('UPDATE devices SET device_key = ?, device_secret = ? WHERE id = ?', [$key, $secret, $id]);
        Response::json(['device_key' => $key, 'device_secret' => $secret]);
    }

    // ---- Fraud Flags ----
    public static function fraudFlags(Request $req): void
    {
        $status = trim((string) $req->queryParam('status', ''));
        $where = $status !== '' ? 'WHERE status = ?' : '';
        $params = $status !== '' ? [$status] : [];
        Response::json(['flags' => Db::fetchAll("SELECT * FROM flags {$where} ORDER BY created_at DESC LIMIT 200", $params)]);
    }

    public static function resolveFlag(Request $req): void
    {
        $admin = $req->attributes['user'];
        $id = $req->param('id');
        $status = Validator::enum($req->input('status', 'resolved'), ['open', 'dismissed', 'resolved']) ?? 'resolved';
        $note = trim((string) $req->input('resolution_note', ''));
        Db::execute(
            'UPDATE flags SET status=?, resolution_note=?, resolved_by=?, resolved_at=? WHERE id=?',
            [$status, $note ?: null, (string) $admin['email'], Db::nowUtc(), $id]
        );
        Response::json(['ok' => true]);
    }

    // ---- Blocklist ----
    public static function blocklist(Request $req): void
    {
        Response::json(['items' => Db::fetchAll('SELECT * FROM blocklist ORDER BY created_at DESC LIMIT 200')]);
    }

    public static function addBlocklist(Request $req): void
    {
        $admin = $req->attributes['user'];
        $type = Validator::enum($req->input('type'), ['ip', 'cidr', 'phone', 'email', 'domain', 'device']);
        $value = trim(strtolower((string) $req->input('value', '')));
        $reason = trim((string) $req->input('reason', 'Blocked by admin'));
        if ($type === null || $value === '') {
            Response::error('VALIDATION_ERROR', 'Valid type and value are required.', 422);
            return;
        }
        $id = Crypto::id('blk');
        Db::execute(
            'INSERT INTO blocklist (id, type, value, reason, active, created_by, created_at) VALUES (?,?,?,?,1,?,?)
             ON DUPLICATE KEY UPDATE reason = VALUES(reason), active = 1',
            [$id, $type, substr($value, 0, 160), substr($reason, 0, 255), (string) $admin['email'], Db::nowUtc()]
        );
        AuditService::log((string) $admin['email'], (string) $admin['id'], (string) $admin['role'], 'blocklist.added', "{$type}:{$value}", null, null, $req);
        Response::json(['ok' => true], 201);
    }

    public static function deleteBlocklist(Request $req): void
    {
        Db::execute('DELETE FROM blocklist WHERE id = ?', [$req->param('id')]);
        Response::json(['ok' => true]);
    }

    // ---- Roles, Permissions, Admins & Sessions ----
    public static function roles(Request $req): void
    {
        $roles = Db::fetchAll('SELECT * FROM roles ORDER BY is_system DESC, name ASC');
        foreach ($roles as &$r) {
            $perms = Db::fetchAll('SELECT perm_key FROM role_permissions WHERE role_id = ?', [(string) $r['id']]);
            $r['permissions'] = array_values(array_map(static fn (array $p): string => (string) $p['perm_key'], $perms));
        }
        $allPerms = Db::fetchAll('SELECT * FROM permissions ORDER BY group_name ASC, perm_key ASC');
        $admins = Db::fetchAll(
            'SELECT id, name, email, phone, role, role_id, status, two_factor_enabled, last_login_at, created_at
             FROM users WHERE role IN (?, ?) AND deleted_at IS NULL ORDER BY created_at ASC',
            ['admin', 'super_admin']
        );
        $policy = Db::fetchOne('SELECT * FROM admin_security_policy WHERE id = ?', ['default']);
        Response::json(['roles' => $roles, 'permissions' => $allPerms, 'admins' => $admins, 'policy' => $policy]);
    }

    public static function updateRolePermissions(Request $req): void
    {
        $admin = $req->attributes['user'];
        $roleId = $req->param('id');
        $perms = is_array($req->input('permissions')) ? $req->input('permissions') : [];
        if ($roleId === 'role_super_admin') {
            Response::error('FORBIDDEN', 'Super Admin role permissions cannot be restricted.', 403);
            return;
        }
        Db::transaction(static function () use ($roleId, $perms): void {
            Db::execute('DELETE FROM role_permissions WHERE role_id = ?', [$roleId]);
            foreach ($perms as $p) {
                if (is_string($p) && $p !== '') {
                    Db::execute('INSERT IGNORE INTO role_permissions (role_id, perm_key) VALUES (?, ?)', [$roleId, $p]);
                }
            }
        });
        AuditService::log((string) $admin['email'], (string) $admin['id'], (string) $admin['role'], 'role.permissions_updated', $roleId, null, ['count' => count($perms)], $req);
        Response::json(['ok' => true]);
    }

    public static function updateSecurityPolicy(Request $req): void
    {
        $enforce = (int) ((bool) $req->input('enforce_2fa_admins', false));
        $allowlist = Db::encodeJson(is_array($req->input('ip_allowlist')) ? $req->input('ip_allowlist') : []);
        $minLen = max(8, min(32, (int) $req->input('min_password_length', 8)));
        $requireSymbols = (int) ((bool) $req->input('require_symbols', true));
        $ttl = max(1, min(168, (int) $req->input('session_ttl_hours', 24)));
        Db::execute(
            'UPDATE admin_security_policy SET enforce_2fa_admins=?, ip_allowlist_json=?, min_password_length=?, require_symbols=?, session_ttl_hours=? WHERE id=?',
            [$enforce, $allowlist, $minLen, $requireSymbols, $ttl, 'default']
        );
        Response::json(['ok' => true]);
    }

    public static function sessions(Request $req): void
    {
        $rows = Db::fetchAll(
            'SELECT s.*, u.name, u.email FROM admin_sessions s JOIN users u ON u.id = s.user_id ORDER BY s.last_active_at DESC LIMIT 100'
        );
        Response::json(['sessions' => $rows]);
    }

    public static function revokeSession(Request $req): void
    {
        Db::execute('UPDATE admin_sessions SET revoked = 1 WHERE id = ?', [$req->param('id')]);
        Response::json(['ok' => true]);
    }

    // ---- Admin TOTP 2FA ----
    public static function totpSetup(Request $req): void
    {
        $admin = $req->attributes['user'];
        $secret = TotpService::generateSecret();
        $backupCodes = [];
        for ($i = 0; $i < 6; $i++) {
            $backupCodes[] = strtoupper(bin2hex(random_bytes(4)));
        }
        Db::execute(
            'INSERT INTO admin_totp (user_id, secret, enabled, backup_codes_json) VALUES (?, ?, 0, ?)
             ON DUPLICATE KEY UPDATE secret = VALUES(secret), enabled = 0, backup_codes_json = VALUES(backup_codes_json)',
            [(string) $admin['id'], $secret, Db::encodeJson($backupCodes)]
        );
        Response::json([
            'secret' => $secret,
            'otpauth_uri' => TotpService::otpauthUri('PayNest', (string) $admin['email'], $secret),
            'backup_codes' => $backupCodes,
        ]);
    }

    public static function totpVerify(Request $req): void
    {
        $admin = $req->attributes['user'];
        $code = (string) $req->input('code', '');
        $row = Db::fetchOne('SELECT * FROM admin_totp WHERE user_id = ?', [(string) $admin['id']]);
        if ($row === null || !TotpService::verify((string) $row['secret'], $code)) {
            Response::error('INVALID_TOTP', 'Invalid 6-digit authenticator code.', 422);
            return;
        }
        Db::execute('UPDATE admin_totp SET enabled = 1, verified_at = ? WHERE user_id = ?', [Db::nowUtc(), (string) $admin['id']]);
        Db::execute('UPDATE users SET two_factor_enabled = 1 WHERE id = ?', [(string) $admin['id']]);
        Response::json(['ok' => true, 'enabled' => true]);
    }

    public static function totpDisable(Request $req): void
    {
        $admin = $req->attributes['user'];
        Db::execute('UPDATE admin_totp SET enabled = 0 WHERE user_id = ?', [(string) $admin['id']]);
        Db::execute('UPDATE users SET two_factor_enabled = 0 WHERE id = ?', [(string) $admin['id']]);
        Response::json(['ok' => true, 'enabled' => false]);
    }

    // ---- Audit Logs & Login History ----
    public static function auditLogs(Request $req): void
    {
        $format = strtolower((string) $req->queryParam('format', 'json'));
        $rows = Db::fetchAll('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 300');
        if ($format === 'csv') {
            header('Content-Type: text/csv; charset=utf-8');
            header('Content-Disposition: attachment; filename="paynest-audit-logs.csv"');
            $out = fopen('php://output', 'wb');
            if ($out !== false) {
                fputcsv($out, ['id', 'actor', 'actor_role', 'action', 'target', 'ip_address', 'created_at']);
                foreach ($rows as $r) {
                    fputcsv($out, [$r['id'], $r['actor'], $r['actor_role'], $r['action'], $r['target'], $r['ip_address'], $r['created_at']]);
                }
                fclose($out);
            }
            return;
        }
        Response::json(['logs' => $rows]);
    }

    public static function loginHistory(Request $req): void
    {
        $role = trim((string) $req->queryParam('role', ''));
        $where = $role !== '' ? 'WHERE role = ?' : '';
        $params = $role !== '' ? [$role] : [];
        $rows = Db::fetchAll("SELECT * FROM login_history {$where} ORDER BY created_at DESC LIMIT 200", $params);
        Response::json(['history' => $rows]);
    }
}
