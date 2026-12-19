<?php
declare(strict_types=1);

namespace App\Http\Controllers;

use App\Core\Crypto;
use App\Core\Env;
use App\Core\Request;
use App\Core\Response;
use App\Services\CronService;

final class CronController
{
    /**
     * HTTP fallback cron endpoint for hosts without CLI cron access:
     *   POST /api/v1/cron/run   Header: X-Cron-Token: <CRON_TOKEN>
     */
    public static function runHttp(Request $req): void
    {
        $configured = Env::get('CRON_TOKEN', '');
        $provided = trim($req->header('x-cron-token', (string) $req->queryParam('token', '')));
        if ($configured === '' || $provided === '' || !Crypto::equals($configured, $provided)) {
            Response::error('FORBIDDEN', 'Invalid cron token.', 403);
            return;
        }

        $lockDir = PAYNEST_BASE_PATH . '/storage/cache';
        if (!is_dir($lockDir)) {
            @mkdir($lockDir, 0750, true);
        }
        $fp = fopen($lockDir . '/cron.lock', 'c+');
        if ($fp === false || !flock($fp, LOCK_EX | LOCK_NB)) {
            Response::json(['ok' => true, 'skipped' => true, 'reason' => 'Cron already running']);
            return;
        }

        $jobKey = trim((string) $req->input('job', (string) $req->queryParam('job', '')));
        $results = CronService::runDue($jobKey !== '' ? $jobKey : null);
        flock($fp, LOCK_UN);
        fclose($fp);

        Response::json(['ok' => true, 'executed' => count($results), 'results' => $results]);
    }
}
