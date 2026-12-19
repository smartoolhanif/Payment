<?php
declare(strict_types=1);

namespace App\Core;

final class Env
{
    /** @var array<string, string> */
    private static array $values = [];
    private static bool $loaded = false;

    public static function load(string $path): void
    {
        if (self::$loaded) {
            return;
        }
        self::$loaded = true;
        if (!is_file($path) || !is_readable($path)) {
            return;
        }
        $lines = file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        if ($lines === false) {
            return;
        }
        foreach ($lines as $line) {
            $trimmed = trim($line);
            if ($trimmed === '' || str_starts_with($trimmed, '#')) {
                continue;
            }
            $pos = strpos($trimmed, '=');
            if ($pos === false) {
                continue;
            }
            $key = trim(substr($trimmed, 0, $pos));
            $val = trim(substr($trimmed, $pos + 1));
            if ($val !== '' && (($val[0] === '"' && str_ends_with($val, '"')) || ($val[0] === "'" && str_ends_with($val, "'")))) {
                $val = substr($val, 1, -1);
            }
            if ($key !== '') {
                self::$values[$key] = $val;
                if (getenv($key) === false) {
                    putenv($key . '=' . $val);
                }
            }
        }
    }

    public static function get(string $key, string $default = ''): string
    {
        if (array_key_exists($key, self::$values)) {
            return self::$values[$key];
        }
        $env = getenv($key);
        if ($env !== false) {
            return $env;
        }
        return $_ENV[$key] ?? $default;
    }

    public static function bool(string $key, bool $default = false): bool
    {
        $val = strtolower(trim(self::get($key, $default ? 'true' : 'false')));
        return in_array($val, ['1', 'true', 'yes', 'on'], true);
    }

    public static function int(string $key, int $default = 0): int
    {
        $val = self::get($key, '');
        return $val === '' ? $default : (int) $val;
    }

    public static function resetForTests(array $values): void
    {
        self::$values = $values;
        self::$loaded = true;
    }

    /** @return array<string, mixed> */
    public static function config(string $name): array
    {
        static $cache = [];
        if (isset($cache[$name])) {
            return $cache[$name];
        }
        $file = PAYNEST_BASE_PATH . '/config/' . $name . '.php';
        if (!is_file($file)) {
            return [];
        }
        $data = require $file;
        $cache[$name] = is_array($data) ? $data : [];
        return $cache[$name];
    }
}
