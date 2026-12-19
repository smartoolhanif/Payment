<?php
declare(strict_types=1);

namespace App\Core;

final class Crypto
{
    public static function id(string $prefix = 'id'): string
    {
        return $prefix . '_' . bin2hex(random_bytes(8));
    }

    public static function randomToken(int $bytes = 32): string
    {
        return rtrim(strtr(base64_encode(random_bytes($bytes)), '+/', '-_'), '=');
    }

    public static function randomHex(int $bytes = 24): string
    {
        return bin2hex(random_bytes($bytes));
    }

    public static function sha256(string $value): string
    {
        return hash('sha256', $value);
    }

    public static function hmacSha256(string $payload, string $secret): string
    {
        return hash_hmac('sha256', $payload, $secret);
    }

    public static function hashPassword(string $password): string
    {
        if (defined('PASSWORD_ARGON2ID')) {
            return password_hash($password, PASSWORD_ARGON2ID);
        }
        return password_hash($password, PASSWORD_BCRYPT, ['cost' => 12]);
    }

    public static function verifyPassword(string $password, string $hash): bool
    {
        return password_verify($password, $hash);
    }

    public static function equals(string $known, string $user): bool
    {
        return hash_equals($known, $user);
    }

    public static function deviceSignature(
        string $method,
        string $path,
        string $timestamp,
        string $nonce,
        string $body,
        string $secret
    ): string {
        $canonical = strtoupper($method) . "\n" . $path . "\n" . $timestamp . "\n" . $nonce . "\n" . $body;
        return hash_hmac('sha256', $canonical, $secret);
    }

    public static function maskPhone(?string $phone): string
    {
        if ($phone === null || $phone === '') {
            return '';
        }
        $clean = preg_replace('/\s+/', '', $phone) ?? $phone;
        $len = strlen($clean);
        if ($len <= 5) {
            return str_repeat('*', $len);
        }
        return substr($clean, 0, 3) . str_repeat('*', max(1, $len - 6)) . substr($clean, -3);
    }

    public static function maskTrx(?string $trx): string
    {
        if ($trx === null || $trx === '') {
            return '';
        }
        $len = strlen($trx);
        if ($len <= 4) {
            return str_repeat('*', $len);
        }
        return substr($trx, 0, 2) . str_repeat('*', max(1, $len - 4)) . substr($trx, -2);
    }

    public static function maskSecret(string $secret): string
    {
        if (strlen($secret) <= 8) {
            return '••••••••';
        }
        return substr($secret, 0, 4) . '••••••••' . substr($secret, -4);
    }
}
