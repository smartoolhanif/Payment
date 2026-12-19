<?php
declare(strict_types=1);

namespace App\Core;

final class Csrf
{
    public const COOKIE_NAME = 'paynest_csrf';
    public const HEADER_NAME = 'x-csrf-token';

    public static function issue(bool $secure, string $domain = ''): string
    {
        $token = Crypto::randomToken(24);
        Response::setCookie(self::COOKIE_NAME, $token, time() + 604800, false, $secure, 'Lax', $domain);
        return $token;
    }

    public static function ensure(Request $req): string
    {
        $existing = $req->cookie(self::COOKIE_NAME);
        if ($existing !== '' && strlen($existing) >= 20) {
            return $existing;
        }
        $cfg = Env::config('app');
        $secure = $req->isHttps() || ($cfg['env'] ?? 'production') === 'production';
        return self::issue($secure, (string) ($cfg['cookie_domain'] ?? ''));
    }

    public static function verify(Request $req): bool
    {
        $cookie = $req->cookie(self::COOKIE_NAME);
        $header = $req->header(self::HEADER_NAME);
        if ($cookie === '' || $header === '') {
            return false;
        }
        return hash_equals($cookie, $header);
    }
}
