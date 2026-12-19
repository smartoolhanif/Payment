<?php
declare(strict_types=1);

namespace App\Core;

final class Validator
{
    /** @return array<string, string> */
    public static function email(string $value): ?string
    {
        $v = trim(strtolower($value));
        if ($v === '' || !filter_var($v, FILTER_VALIDATE_EMAIL) || strlen($v) > 191) {
            return null;
        }
        return $v;
    }

    public static function string(mixed $value, int $min = 1, int $max = 255): ?string
    {
        if (!is_string($value)) {
            return null;
        }
        $v = trim($value);
        $len = mb_strlen($v, 'UTF-8');
        if ($len < $min || $len > $max) {
            return null;
        }
        return $v;
    }

    public static function phone(mixed $value): ?string
    {
        if (!is_string($value)) {
            return null;
        }
        $v = preg_replace('/[^0-9+]/', '', trim($value)) ?? '';
        if (strlen($v) < 8 || strlen($v) > 20) {
            return null;
        }
        return $v;
    }

    public static function positiveAmount(mixed $value, float $min = 0.01, float $max = 10000000.0): ?float
    {
        if (!is_numeric($value)) {
            return null;
        }
        $num = round((float) $value, 2);
        if (!is_finite($num) || $num < $min || $num > $max) {
            return null;
        }
        return $num;
    }

    public static function url(mixed $value, bool $allowEmpty = true): ?string
    {
        if ($value === null || $value === '') {
            return $allowEmpty ? '' : null;
        }
        if (!is_string($value)) {
            return null;
        }
        $v = trim($value);
        if ($v === '') {
            return $allowEmpty ? '' : null;
        }
        if (!filter_var($v, FILTER_VALIDATE_URL)) {
            return null;
        }
        $scheme = strtolower((string) parse_url($v, PHP_URL_SCHEME));
        if (!in_array($scheme, ['http', 'https'], true)) {
            return null;
        }
        return $v;
    }

    public static function enum(mixed $value, array $allowed): ?string
    {
        if (!is_string($value)) {
            return null;
        }
        return in_array($value, $allowed, true) ? $value : null;
    }

    public static function slug(string $value): string
    {
        $slug = strtolower(trim($value));
        $slug = preg_replace('/[^a-z0-9\-_]+/', '-', $slug) ?? '';
        $slug = trim($slug, '-');
        return $slug !== '' ? substr($slug, 0, 120) : 'link-' . bin2hex(random_bytes(3));
    }

    public static function trxId(mixed $value): ?string
    {
        if (!is_string($value)) {
            return null;
        }
        $v = strtoupper(trim($value));
        if (!preg_match('/^[A-Z0-9]{6,32}$/', $v)) {
            return null;
        }
        return $v;
    }

    public static function passwordStrong(string $password, int $minLength = 8): bool
    {
        return mb_strlen($password, 'UTF-8') >= $minLength;
    }

    public static function isSafeExternalUrl(string $url): bool
    {
        if (!filter_var($url, FILTER_VALIDATE_URL)) {
            return false;
        }
        $parts = parse_url($url);
        $scheme = strtolower((string) ($parts['scheme'] ?? ''));
        $host = strtolower((string) ($parts['host'] ?? ''));
        if (!in_array($scheme, ['http', 'https'], true) || $host === '') {
            return false;
        }
        if (in_array($host, ['localhost', '127.0.0.1', '::1', '0.0.0.0'], true)) {
            return false;
        }
        if (filter_var($host, FILTER_VALIDATE_IP)) {
            return filter_var($host, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) !== false;
        }
        $resolved = gethostbynamel($host);
        if (is_array($resolved)) {
            foreach ($resolved as $ip) {
                if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) === false) {
                    return false;
                }
            }
        }
        return true;
    }
}
