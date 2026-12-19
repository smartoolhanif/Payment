<?php
declare(strict_types=1);

namespace App\Services;

final class TotpService
{
    private const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

    public static function generateSecret(int $bytes = 20): string
    {
        $raw = random_bytes($bytes);
        $bits = '';
        for ($i = 0, $len = strlen($raw); $i < $len; $i++) {
            $bits .= str_pad(decbin(ord($raw[$i])), 8, '0', STR_PAD_LEFT);
        }
        $out = '';
        foreach (str_split($bits, 5) as $chunk) {
            $chunk = str_pad($chunk, 5, '0', STR_PAD_RIGHT);
            $out .= self::ALPHABET[bindec($chunk)];
        }
        return $out;
    }

    public static function codeForTimestamp(string $base32Secret, int $timestamp, int $period = 30, int $digits = 6): string
    {
        $key = self::base32Decode($base32Secret);
        $counter = intdiv($timestamp, $period);
        $binaryCounter = pack('N*', 0) . pack('N*', $counter);
        $hash = hash_hmac('sha1', $binaryCounter, $key, true);
        $offset = ord($hash[strlen($hash) - 1]) & 0x0F;
        $truncated = (
            ((ord($hash[$offset]) & 0x7F) << 24) |
            ((ord($hash[$offset + 1]) & 0xFF) << 16) |
            ((ord($hash[$offset + 2]) & 0xFF) << 8) |
            (ord($hash[$offset + 3]) & 0xFF)
        );
        $otp = $truncated % (10 ** $digits);
        return str_pad((string) $otp, $digits, '0', STR_PAD_LEFT);
    }

    public static function verify(string $base32Secret, string $code, int $window = 1, ?int $now = null): bool
    {
        $clean = preg_replace('/\D/', '', $code) ?? '';
        if (strlen($clean) !== 6) {
            return false;
        }
        $ts = $now ?? time();
        for ($i = -$window; $i <= $window; $i++) {
            $expected = self::codeForTimestamp($base32Secret, $ts + ($i * 30));
            if (hash_equals($expected, $clean)) {
                return true;
            }
        }
        return false;
    }

    public static function otpauthUri(string $issuer, string $email, string $secret): string
    {
        $label = rawurlencode($issuer . ':' . $email);
        return sprintf('otpauth://totp/%s?secret=%s&issuer=%s&digits=6&period=30', $label, rawurlencode($secret), rawurlencode($issuer));
    }

    private static function base32Decode(string $input): string
    {
        $input = strtoupper(preg_replace('/[^A-Z2-7]/', '', $input) ?? '');
        $bits = '';
        for ($i = 0, $len = strlen($input); $i < $len; $i++) {
            $pos = strpos(self::ALPHABET, $input[$i]);
            if ($pos === false) {
                continue;
            }
            $bits .= str_pad(decbin($pos), 5, '0', STR_PAD_LEFT);
        }
        $out = '';
        foreach (str_split($bits, 8) as $byte) {
            if (strlen($byte) === 8) {
                $out .= chr(bindec($byte));
            }
        }
        return $out;
    }
}
