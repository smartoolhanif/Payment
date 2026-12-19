<?php
declare(strict_types=1);

namespace App\Core;

final class Request
{
    public readonly string $method;
    public readonly string $path;
    public readonly string $rawBody;
    /** @var array<string, mixed> */
    public readonly array $query;
    /** @var array<string, string> */
    public readonly array $headers;
    /** @var array<string, string> */
    public readonly array $cookies;
    /** @var array<string, mixed>|null */
    private ?array $parsedBody = null;
    /** @var array<string, string> */
    public array $params = [];
    /** @var array<string, mixed> */
    public array $attributes = [];

    /**
     * @param array<string, mixed> $query
     * @param array<string, string> $headers
     * @param array<string, string> $cookies
     */
    public function __construct(
        string $method,
        string $path,
        array $query = [],
        array $headers = [],
        array $cookies = [],
        string $rawBody = ''
    ) {
        $this->method = strtoupper($method);
        $this->path = '/' . ltrim(rawurldecode($path), '/');
        $this->query = $query;
        $norm = [];
        foreach ($headers as $k => $v) {
            $norm[strtolower((string) $k)] = (string) $v;
        }
        $this->headers = $norm;
        $this->cookies = $cookies;
        $this->rawBody = $rawBody;
    }

    public static function capture(): self
    {
        $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
        $uri = $_SERVER['REQUEST_URI'] ?? '/';
        $path = (string) (parse_url($uri, PHP_URL_PATH) ?? '/');

        $headers = [];
        if (function_exists('getallheaders')) {
            $all = getallheaders();
            if (is_array($all)) {
                foreach ($all as $k => $v) {
                    $headers[(string) $k] = (string) $v;
                }
            }
        }
        foreach ($_SERVER as $k => $v) {
            if (str_starts_with($k, 'HTTP_')) {
                $name = str_replace('_', '-', substr($k, 5));
                $headers[$name] = (string) $v;
            }
        }
        if (isset($_SERVER['CONTENT_TYPE']) && !isset($headers['CONTENT-TYPE'])) {
            $headers['Content-Type'] = (string) $_SERVER['CONTENT_TYPE'];
        }
        if (isset($_SERVER['REDIRECT_HTTP_AUTHORIZATION']) && !isset($headers['AUTHORIZATION'])) {
            $headers['Authorization'] = (string) $_SERVER['REDIRECT_HTTP_AUTHORIZATION'];
        }

        $raw = file_get_contents('php://input');
        return new self(
            $method,
            $path,
            $_GET,
            $headers,
            $_COOKIE,
            $raw === false ? '' : $raw
        );
    }

    public function header(string $name, string $default = ''): string
    {
        return $this->headers[strtolower($name)] ?? $default;
    }

    public function cookie(string $name, string $default = ''): string
    {
        return $this->cookies[$name] ?? $default;
    }

    public function queryParam(string $name, mixed $default = null): mixed
    {
        return $this->query[$name] ?? $default;
    }

    public function param(string $name, string $default = ''): string
    {
        return $this->params[$name] ?? $default;
    }

    /** @return array<string, mixed> */
    public function json(): array
    {
        if ($this->parsedBody !== null) {
            return $this->parsedBody;
        }
        if ($this->rawBody === '') {
            $this->parsedBody = !empty($_POST) ? $_POST : [];
            return $this->parsedBody;
        }
        $decoded = json_decode($this->rawBody, true);
        $this->parsedBody = is_array($decoded) ? $decoded : [];
        return $this->parsedBody;
    }

    public function input(string $key, mixed $default = null): mixed
    {
        $body = $this->json();
        return $body[$key] ?? $default;
    }

    public function ip(): string
    {
        $cf = $this->header('cf-connecting-ip');
        if ($cf !== '' && filter_var($cf, FILTER_VALIDATE_IP)) {
            return $cf;
        }
        $xff = $this->header('x-forwarded-for');
        if ($xff !== '') {
            $first = trim(explode(',', $xff)[0]);
            if (filter_var($first, FILTER_VALIDATE_IP)) {
                return $first;
            }
        }
        $remote = $_SERVER['REMOTE_ADDR'] ?? '127.0.0.1';
        return filter_var($remote, FILTER_VALIDATE_IP) ? $remote : '127.0.0.1';
    }

    public function userAgent(): string
    {
        return substr($this->header('user-agent', ''), 0, 255);
    }

    public function isHttps(): bool
    {
        if (!empty($_SERVER['HTTPS']) && strtolower((string) $_SERVER['HTTPS']) !== 'off') {
            return true;
        }
        if (strtolower($this->header('x-forwarded-proto')) === 'https') {
            return true;
        }
        return (int) ($_SERVER['SERVER_PORT'] ?? 80) === 443;
    }

    public function bearerToken(): ?string
    {
        $auth = $this->header('authorization');
        if (preg_match('/^Bearer\s+(.+)$/i', $auth, $m)) {
            return trim($m[1]);
        }
        return null;
    }
}
