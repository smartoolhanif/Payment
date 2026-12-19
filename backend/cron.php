<?php
declare(strict_types=1);

/**
 * PayNest cPanel Cron Entry Point
 * Run every minute via cPanel Cron Jobs:
 *   * * * * * /usr/local/bin/php /home/USER/paynest_private/cron.php >/dev/null 2>&1
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit("CLI only.\n");
}

define('PAYNEST_BASE_PATH', __DIR__);
require_once __DIR__ . '/bootstrap.php';

use App\Services\CronService;

$lockDir = __DIR__ . '/storage/cache';
if (!is_dir($lockDir)) {
    @mkdir($lockDir, 0750, true);
}
$lockPath = $lockDir . '/cron.lock';
$fp = fopen($lockPath, 'c+');
if ($fp === false || !flock($fp, LOCK_EX | LOCK_NB)) {
    echo "Cron already running, skipping.\n";
    exit(0);
}

$force = isset($argv[1]) && trim((string) $argv[1]) !== '' ? trim((string) $argv[1]) : null;
$results = CronService::runDue($force);
foreach ($results as $r) {
    echo sprintf("[%s] %s (%dms): %s\n", strtoupper((string) $r['status']), (string) $r['job_key'], (int) $r['duration_ms'], (string) ($r['summary'] ?? $r['error'] ?? ''));
}
if ($results === []) {
    echo "No cron jobs due.\n";
}

flock($fp, LOCK_UN);
fclose($fp);
