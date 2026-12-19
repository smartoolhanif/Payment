<?php
declare(strict_types=1);

// Base private path (backend root)
if (!defined('PAYNEST_BASE_PATH')) {
    define('PAYNEST_BASE_PATH', __DIR__);
}

// Hand-written PSR-4 autoloader: App\ -> backend/app/
spl_autoload_register(static function (string $class): void {
    $prefix = 'App\\';
    if (!str_starts_with($class, $prefix)) {
        return;
    }
    $relative = substr($class, strlen($prefix));
    $file = PAYNEST_BASE_PATH . '/app/' . str_replace('\\', '/', $relative) . '.php';
    if (is_file($file)) {
        require_once $file;
    }
});

// Internal server timezone is always UTC for consistent DATETIME storage.
date_default_timezone_set('UTC');

use App\Core\Env;
use App\Core\Logger;
use App\Core\Response;

Env::load(PAYNEST_BASE_PATH . '/.env');

$debug = Env::bool('APP_DEBUG', false);
ini_set('display_errors', '0');
ini_set('log_errors', '1');
error_reporting(E_ALL);

set_exception_handler(static function (Throwable $e) use ($debug): void {
    Logger::error('exception', get_class($e) . ': ' . $e->getMessage(), [
        'file' => basename($e->getFile()),
        'line' => $e->getLine(),
    ]);
    if (PHP_SAPI === 'cli') {
        fwrite(STDERR, '[ERROR] ' . $e->getMessage() . PHP_EOL);
        exit(1);
    }
    if (!headers_sent()) {
        $payload = [
            'error' => [
                'code' => 'INTERNAL_ERROR',
                'message' => $debug ? $e->getMessage() : 'An unexpected error occurred.',
            ],
        ];
        if ($debug) {
            $payload['error']['exception'] = get_class($e);
        }
        Response::json($payload, 500);
    }
});

set_error_handler(static function (int $severity, string $message, string $file, int $line): bool {
    if (!(error_reporting() & $severity)) {
        return false;
    }
    Logger::warning('php_error', $message, [
        'severity' => $severity,
        'file' => basename($file),
        'line' => $line,
    ]);
    return true;
});
