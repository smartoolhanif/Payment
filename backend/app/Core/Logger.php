<?php
declare(strict_types=1);

namespace App\Core;

final class Logger
{
    private const LEVELS = [
        'debug' => 10,
        'info' => 20,
        'warning' => 30,
        'error' => 40,
    ];

    /** @param array<string, mixed> $context */
    public static function debug(string $service, string $message, array $context = []): void
    {
        self::write('debug', $service, $message, $context);
    }

    /** @param array<string, mixed> $context */
    public static function info(string $service, string $message, array $context = []): void
    {
        self::write('info', $service, $message, $context);
    }

    /** @param array<string, mixed> $context */
    public static function warning(string $service, string $message, array $context = []): void
    {
        self::write('warning', $service, $message, $context);
    }

    /** @param array<string, mixed> $context */
    public static function error(string $service, string $message, array $context = []): void
    {
        self::write('error', $service, $message, $context);
    }

    /** @param array<string, mixed> $context */
    private static function write(string $level, string $service, string $message, array $context): void
    {
        $configured = strtolower(Env::get('LOG_LEVEL', 'warning'));
        $minWeight = self::LEVELS[$configured] ?? 30;
        $weight = self::LEVELS[$level] ?? 40;
        if ($weight < $minWeight) {
            return;
        }

        $safeContext = self::scrubContext($context);
        $line = sprintf(
            "[%s] %s.%s: %s %s\n",
            gmdate('Y-m-d\TH:i:s\Z'),
            strtoupper($level),
            $service,
            self::scrubString($message),
            $safeContext !== [] ? json_encode($safeContext, JSON_UNESCAPED_SLASHES) : ''
        );

        $dir = (defined('PAYNEST_BASE_PATH') ? PAYNEST_BASE_PATH : sys_get_temp_dir()) . '/storage/logs';
        if (!is_dir($dir)) {
            @mkdir($dir, 0750, true);
        }
        $file = $dir . '/app-' . gmdate('Y-m-d') . '.log';
        @file_put_contents($file, $line, FILE_APPEND | LOCK_EX);

        // Best-effort mirror errors to DB system_error_logs table when available
        if ($level === 'error' && $service !== 'db' && $service !== 'logger') {
            try {
                Db::execute(
                    'INSERT INTO system_error_logs (id, level, service, message, created_at) VALUES (?, ?, ?, ?, ?)',
                    [Crypto::id('err'), 'error', substr($service, 0, 64), substr(self::scrubString($message), 0, 1000), Db::nowUtc()]
                );
            } catch (\Throwable) {
                // Swallow to avoid recursion when DB is unavailable
            }
        }
    }

    private static function scrubString(string $text): string
    {
        // Mask obvious 11-digit BD phone numbers
        $text = preg_replace('/\b(01\d)\d{5}(\d{3})\b/', '$1*****$2', $text) ?? $text;
        return $text;
    }

    /**
     * @param array<string, mixed> $context
     * @return array<string, mixed>
     */
    private static function scrubContext(array $context): array
    {
        $redactKeys = ['password', 'pass', 'secret', 'token', 'authorization', 'cookie', 'jwt', 'trx_id', 'trx', 'phone'];
        $clean = [];
        foreach ($context as $k => $v) {
            $lk = strtolower((string) $k);
            if (in_array($lk, $redactKeys, true)) {
                $clean[$k] = '[REDACTED]';
                continue;
            }
            if (is_array($v)) {
                $clean[$k] = self::scrubContext($v);
            } elseif (is_string($v)) {
                $clean[$k] = self::scrubString($v);
            } else {
                $clean[$k] = $v;
            }
        }
        return $clean;
    }
}
