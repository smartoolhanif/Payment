<?php
declare(strict_types=1);

namespace App\Http\Middleware;

use App\Core\Crypto;
use App\Core\Db;
use App\Core\Request;
use App\Core\Response;

final class DeviceSignedMiddleware
{
    public const MAX_SKEW_SECONDS = 300;
    public const NONCE_TTL_SECONDS = 600;

    /** @return callable(Request, callable):mixed */
    public static function handle(?string $requiredRole = null): callable
    {
        return static function (Request $req, callable $next) use ($requiredRole): mixed {
            $deviceKey = trim($req->header('x-device-key'));
            $timestamp = trim($req->header('x-timestamp'));
            $nonce = trim($req->header('x-nonce'));
            $signature = strtolower(trim($req->header('x-signature')));

            if ($deviceKey === '' || $timestamp === '' || $nonce === '' || $signature === '') {
                Response::error('DEVICE_AUTH_MISSING', 'Missing device signature headers.', 401);
                return null;
            }

            if (!ctype_digit($timestamp)) {
                Response::error('DEVICE_TIMESTAMP_INVALID', 'X-Timestamp must be Unix epoch seconds.', 401);
                return null;
            }
            $ts = (int) $timestamp;
            if (abs(time() - $ts) > self::MAX_SKEW_SECONDS) {
                Response::error('DEVICE_TIMESTAMP_SKEW', 'Device clock skew exceeds 5 minutes.', 401);
                return null;
            }

            if (strlen($nonce) < 8 || strlen($nonce) > 128) {
                Response::error('DEVICE_NONCE_INVALID', 'Invalid X-Nonce header.', 401);
                return null;
            }

            $device = Db::fetchOne(
                'SELECT d.*, u.status AS owner_status
                 FROM devices d
                 JOIN users u ON u.id = d.user_id
                 WHERE d.device_key = ? AND d.active = 1 AND u.deleted_at IS NULL',
                [$deviceKey]
            );
            if ($device === null) {
                Response::error('DEVICE_NOT_FOUND', 'Unknown or inactive device.', 401);
                return null;
            }
            if (($device['owner_status'] ?? '') !== 'active') {
                Response::error('ACCOUNT_DISABLED', 'Device owner account is disabled.', 403);
                return null;
            }
            if ($requiredRole !== null && ($device['role'] ?? 'user') !== $requiredRole) {
                Response::error('DEVICE_ROLE_MISMATCH', 'Device is not authorized for this endpoint.', 403);
                return null;
            }

            $expected = Crypto::deviceSignature(
                $req->method,
                $req->path,
                $timestamp,
                $nonce,
                $req->rawBody,
                (string) $device['device_secret']
            );
            if (!Crypto::equals($expected, $signature)) {
                Response::error('DEVICE_SIGNATURE_INVALID', 'HMAC signature verification failed.', 401);
                return null;
            }

            // Anti-replay nonce check
            $expiresAt = gmdate('Y-m-d H:i:s', time() + self::NONCE_TTL_SECONDS);
            try {
                Db::execute(
                    'INSERT INTO request_nonces (device_id, nonce, expires_at, created_at) VALUES (?, ?, ?, ?)',
                    [(string) $device['id'], $nonce, $expiresAt, Db::nowUtc()]
                );
            } catch (\Throwable $e) {
                if (Db::isUniqueViolation($e)) {
                    Response::error('DEVICE_NONCE_REPLAY', 'Replay detected: nonce already used.', 401);
                    return null;
                }
                throw $e;
            }

            $req->attributes['device'] = $device;
            return $next($req);
        };
    }
}
