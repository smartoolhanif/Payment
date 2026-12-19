<?php
declare(strict_types=1);

namespace App\Core;

final class Response
{
    /** @param array<string, string> $headers */
    public static function json(mixed $data, int $status = 200, array $headers = []): void
    {
        if (!headers_sent()) {
            http_response_code($status);
            header('Content-Type: application/json; charset=utf-8');
            header('X-Content-Type-Options: nosniff');
            header('Cache-Control: no-store, private');
            foreach ($headers as $k => $v) {
                header($k . ': ' . $v);
            }
        }
        echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }

    public static function error(string $code, string $message, int $status = 400, array $extra = []): void
    {
        $body = ['error' => array_merge(['code' => $code, 'message' => $message], $extra)];
        self::json($body, $status);
    }

    public static function noContent(): void
    {
        if (!headers_sent()) {
            http_response_code(204);
        }
    }

    public static function text(string $content, int $status = 200, string $contentType = 'text/plain; charset=utf-8'): void
    {
        if (!headers_sent()) {
            http_response_code($status);
            header('Content-Type: ' . $contentType);
            header('X-Content-Type-Options: nosniff');
        }
        echo $content;
    }

    public static function setCookie(
        string $name,
        string $value,
        int $expiresAt,
        bool $httpOnly = true,
        bool $secure = true,
        string $sameSite = 'Lax',
        string $domain = ''
    ): void {
        if (headers_sent()) {
            return;
        }
        $opts = [
            'expires' => $expiresAt,
            'path' => '/',
            'secure' => $secure,
            'httponly' => $httpOnly,
            'samesite' => $sameSite,
        ];
        if ($domain !== '' && !in_array($domain, ['localhost', '127.0.0.1'], true)) {
            $opts['domain'] = $domain;
        }
        setcookie($name, $value, $opts);
    }

    public static function clearCookie(string $name, bool $secure = true, string $domain = ''): void
    {
        self::setCookie($name, '', time() - 3600, true, $secure, 'Lax', $domain);
    }
}
