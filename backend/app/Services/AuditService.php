<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\Crypto;
use App\Core\Db;
use App\Core\Request;

final class AuditService
{
    /**
     * @param array<string, mixed>|null $before
     * @param array<string, mixed>|null $after
     */
    public static function log(
        string $actor,
        ?string $actorId,
        ?string $actorRole,
        string $action,
        string $target,
        ?array $before = null,
        ?array $after = null,
        ?Request $req = null
    ): void {
        try {
            Db::execute(
                'INSERT INTO audit_logs (id, actor, actor_id, actor_role, action, target, before_json, after_json, ip_address, user_agent, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [
                    Crypto::id('aud'),
                    substr($actor, 0, 191),
                    $actorId,
                    $actorRole,
                    substr($action, 0, 100),
                    substr($target, 0, 191),
                    $before !== null ? Db::encodeJson(self::redact($before)) : null,
                    $after !== null ? Db::encodeJson(self::redact($after)) : null,
                    $req?->ip(),
                    $req?->userAgent(),
                    Db::nowUtc(),
                ]
            );
        } catch (\Throwable) {
            // Do not break user flows if audit write fails transiently.
        }
    }

    public static function loginHistory(
        ?string $userId,
        string $email,
        string $role,
        string $status,
        ?string $reason,
        Request $req
    ): void {
        try {
            Db::execute(
                'INSERT INTO login_history (id, user_id, email, role, ip_address, device, location, status, reason, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [
                    Crypto::id('lgh'),
                    $userId,
                    substr($email, 0, 191),
                    substr($role, 0, 32),
                    $req->ip(),
                    $req->userAgent(),
                    '',
                    $status,
                    $reason !== null ? substr($reason, 0, 120) : null,
                    Db::nowUtc(),
                ]
            );
        } catch (\Throwable) {
            // Ignore non-fatal audit failures.
        }
    }

    /**
     * @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    public static function redact(array $payload): array
    {
        $out = [];
        foreach ($payload as $k => $v) {
            $lk = strtolower((string) $k);
            if (in_array($lk, ['password', 'password_hash', 'device_secret', 'webhook_secret', 'brand_key', 'token', 'secret'], true)) {
                $out[$k] = '[REDACTED]';
            } elseif ($lk === 'phone' && is_string($v)) {
                $out[$k] = Crypto::maskPhone($v);
            } elseif ($lk === 'trx_id' && is_string($v)) {
                $out[$k] = Crypto::maskTrx($v);
            } elseif (is_array($v)) {
                $out[$k] = self::redact($v);
            } else {
                $out[$k] = $v;
            }
        }
        return $out;
    }

    /** @return array{blocked:bool, reason:?string} */
    public static function checkBlocklist(?string $ip = null, ?string $email = null, ?string $phone = null): array
    {
        $now = Db::nowUtc();
        $checks = [
            ['ip', $ip],
            ['email', $email !== null ? strtolower(trim($email)) : null],
            ['phone', $phone !== null ? preg_replace('/[^0-9+]/', '', $phone) : null],
        ];
        foreach ($checks as [$type, $val]) {
            if ($val === null || $val === '') {
                continue;
            }
            $row = Db::fetchOne(
                'SELECT id, reason FROM blocklist
                 WHERE type = ? AND value = ? AND active = 1 AND (expires_at IS NULL OR expires_at > ?)
                 LIMIT 1',
                [$type, $val, $now]
            );
            if ($row !== null) {
                Db::execute('UPDATE blocklist SET hits = hits + 1 WHERE id = ?', [(string) $row['id']]);
                return ['blocked' => true, 'reason' => (string) ($row['reason'] ?: 'Blocked by security policy')];
            }
        }
        if ($ip !== null && $ip !== '') {
            $domain = $email !== null && str_contains($email, '@') ? strtolower(substr(strrchr($email, '@') ?: '', 1)) : '';
            if ($domain !== '') {
                $row = Db::fetchOne(
                    'SELECT id, reason FROM blocklist
                     WHERE type = ? AND value = ? AND active = 1 AND (expires_at IS NULL OR expires_at > ?)
                     LIMIT 1',
                    ['domain', $domain, $now]
                );
                if ($row !== null) {
                    Db::execute('UPDATE blocklist SET hits = hits + 1 WHERE id = ?', [(string) $row['id']]);
                    return ['blocked' => true, 'reason' => (string) ($row['reason'] ?: 'Email domain blocked')];
                }
            }
        }
        return ['blocked' => false, 'reason' => null];
    }

    public static function notifyUser(string $userId, string $title, string $body, string $type = 'plan'): void
    {
        try {
            Db::execute(
                'INSERT INTO notifications (id, user_id, title, body, type, is_read, created_at)
                 VALUES (?, ?, ?, ?, ?, 0, ?)',
                [Crypto::id('ntf'), $userId, substr($title, 0, 180), $body, $type, Db::nowUtc()]
            );
        } catch (\Throwable) {
            // Best-effort notification.
        }
    }
}
