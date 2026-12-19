<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\Crypto;
use App\Core\Db;
use App\Core\Env;
use App\Core\Logger;
use App\Core\Mailer;

final class CronService
{
    /** Run all due cron jobs (or a single forced job by key). @return array<int, array<string, mixed>> */
    public static function runDue(?string $forceJobKey = null): array
    {
        $nowTs = time();
        $jobs = $forceJobKey !== null
            ? Db::fetchAll('SELECT * FROM cron_jobs WHERE job_key = ?', [$forceJobKey])
            : Db::fetchAll('SELECT * FROM cron_jobs WHERE enabled = 1 ORDER BY cadence_minutes ASC');

        $results = [];
        foreach ($jobs as $job) {
            $key = (string) $job['job_key'];
            $cadenceSec = max(60, ((int) $job['cadence_minutes']) * 60);
            $lastRun = !empty($job['last_run_at']) ? strtotime((string) $job['last_run_at'] . ' UTC') : 0;
            if ($forceJobKey === null && $lastRun > 0 && ($nowTs - $lastRun) < ($cadenceSec - 5)) {
                continue;
            }
            $results[] = self::executeJob($key);
        }
        return $results;
    }

    /** @return array<string, mixed> */
    public static function executeJob(string $jobKey): array
    {
        $runId = Crypto::id('crn');
        $startedAt = Db::nowUtc();
        $t0 = microtime(true);
        Db::execute(
            'INSERT INTO cron_runs (id, job_key, status, started_at) VALUES (?, ?, ?, ?)',
            [$runId, $jobKey, 'running', $startedAt]
        );

        try {
            $outcome = match ($jobKey) {
                'expire_invoices' => self::jobExpireInvoices(),
                'process_webhooks' => self::jobProcessWebhooks(),
                'process_emails' => self::jobProcessEmails(),
                'cleanup_security' => self::jobCleanupSecurity(),
                'device_offline_check' => self::jobDeviceOfflineCheck(),
                'process_campaigns' => self::jobProcessCampaigns(),
                'expire_subscriptions' => self::jobExpireSubscriptions(),
                'expiry_reminders' => self::jobExpiryReminders(),
                'retention_cleanup' => self::jobRetentionCleanup(),
                'regenerate_sitemap' => self::jobRegenerateSitemap(),
                'daily_backup' => self::jobDailyBackup(),
                default => ['count' => 0, 'summary' => 'Unknown job key'],
            };
            $ms = (int) round((microtime(true) - $t0) * 1000);
            $now = Db::nowUtc();
            Db::execute(
                'UPDATE cron_runs SET status = ?, items_processed = ?, duration_ms = ?, summary = ?, finished_at = ? WHERE id = ?',
                ['success', (int) $outcome['count'], $ms, substr((string) $outcome['summary'], 0, 255), $now, $runId]
            );
            Db::execute('UPDATE cron_jobs SET last_run_at = ? WHERE job_key = ?', [$now, $jobKey]);
            return ['job_key' => $jobKey, 'status' => 'success', 'items' => (int) $outcome['count'], 'summary' => $outcome['summary'], 'duration_ms' => $ms];
        } catch (\Throwable $e) {
            $ms = (int) round((microtime(true) - $t0) * 1000);
            $now = Db::nowUtc();
            Db::execute(
                'UPDATE cron_runs SET status = ?, duration_ms = ?, error_text = ?, finished_at = ? WHERE id = ?',
                ['failed', $ms, $e->getMessage(), $now, $runId]
            );
            Db::execute(
                'INSERT INTO jobs_failed (id, queue_name, payload_json, error_text, failed_at) VALUES (?, ?, ?, ?, ?)',
                [Crypto::id('jbf'), $jobKey, '{}', $e->getMessage(), $now]
            );
            Logger::error('cron', "Job {$jobKey} failed: " . $e->getMessage());
            return ['job_key' => $jobKey, 'status' => 'failed', 'error' => $e->getMessage(), 'duration_ms' => $ms];
        }
    }

    /** @return array{count:int, summary:string} */
    private static function jobExpireInvoices(): array
    {
        $now = Db::nowUtc();
        $count = Db::execute(
            'UPDATE invoices SET status = ? WHERE status = ? AND expires_at <= ?',
            ['expired', 'pending', $now]
        );
        return ['count' => $count, 'summary' => "Expired {$count} pending invoice(s)"];
    }

    /** @return array{count:int, summary:string} */
    private static function jobProcessWebhooks(): array
    {
        $now = Db::nowUtc();
        $rows = Db::fetchAll(
            'SELECT id FROM webhook_deliveries WHERE status = ? AND next_attempt_at <= ? ORDER BY next_attempt_at ASC LIMIT 25',
            ['pending', $now]
        );
        $ok = 0;
        foreach ($rows as $row) {
            $res = WebhookDispatcher::attempt((string) $row['id']);
            if (!empty($res['ok'])) {
                $ok++;
            }
        }
        return ['count' => count($rows), 'summary' => "Retried " . count($rows) . " webhook(s), {$ok} delivered"];
    }

    /** @return array{count:int, summary:string} */
    private static function jobProcessEmails(): array
    {
        $now = Db::nowUtc();
        $rows = Db::fetchAll(
            'SELECT * FROM email_queue WHERE status = ? AND next_attempt_at <= ? ORDER BY created_at ASC LIMIT 20',
            ['pending', $now]
        );
        $sent = 0;
        foreach ($rows as $row) {
            $res = Mailer::sendNow((string) $row['to_email'], (string) $row['subject'], (string) $row['html_body'], (string) ($row['text_body'] ?? ''));
            $attempts = (int) $row['attempts'] + 1;
            if ($res['ok']) {
                $sent++;
                Db::execute('UPDATE email_queue SET status = ?, attempts = ?, last_error = NULL WHERE id = ?', ['sent', $attempts, (string) $row['id']]);
            } elseif ($attempts >= 3) {
                Db::execute('UPDATE email_queue SET status = ?, attempts = ?, last_error = ? WHERE id = ?', ['failed', $attempts, substr((string) $res['error'], 0, 255), (string) $row['id']]);
            } else {
                $next = gmdate('Y-m-d H:i:s', time() + (300 * $attempts));
                Db::execute('UPDATE email_queue SET attempts = ?, next_attempt_at = ?, last_error = ? WHERE id = ?', [$attempts, $next, substr((string) $res['error'], 0, 255), (string) $row['id']]);
            }
        }
        return ['count' => count($rows), 'summary' => "Processed " . count($rows) . " email(s), {$sent} sent"];
    }

    /** @return array{count:int, summary:string} */
    private static function jobCleanupSecurity(): array
    {
        $now = Db::nowUtc();
        $n1 = Db::execute('DELETE FROM request_nonces WHERE expires_at <= ?', [$now]);
        $n2 = Db::execute('DELETE FROM rate_limits WHERE reset_at <= ?', [$now]);
        return ['count' => $n1 + $n2, 'summary' => "Cleaned {$n1} nonce(s), {$n2} rate limit bucket(s)"];
    }

    /** @return array{count:int, summary:string} */
    private static function jobDeviceOfflineCheck(): array
    {
        $cutoff = gmdate('Y-m-d H:i:s', time() - 1800);
        $stale = Db::fetchAll(
            'SELECT d.id, d.name, d.user_id, u.email, u.name AS user_name, u.notify_email
             FROM devices d JOIN users u ON u.id = d.user_id
             WHERE d.active = 1 AND d.online = 1 AND d.last_seen_at IS NOT NULL AND d.last_seen_at < ?',
            [$cutoff]
        );
        foreach ($stale as $dev) {
            Db::execute('UPDATE devices SET online = 0 WHERE id = ?', [(string) $dev['id']]);
            AuditService::notifyUser((string) $dev['user_id'], 'Device Offline', "Device {$dev['name']} has been offline for over 30 minutes.", 'device');
            if ((int) ($dev['notify_email'] ?? 1) === 1) {
                Mailer::queueTemplate((string) $dev['email'], 'device_offline', [
                    'name' => (string) $dev['user_name'],
                    'device' => (string) $dev['name'],
                ]);
            }
        }
        return ['count' => count($stale), 'summary' => 'Marked ' . count($stale) . ' device(s) offline'];
    }

    /** @return array{count:int, summary:string} */
    private static function jobProcessCampaigns(): array
    {
        $now = Db::nowUtc();
        $campaigns = Db::fetchAll(
            'SELECT * FROM campaigns WHERE status = ? AND (scheduled_at IS NULL OR scheduled_at <= ?) LIMIT 5',
            ['scheduled', $now]
        );
        $queued = 0;
        foreach ($campaigns as $cmp) {
            $users = Db::fetchAll('SELECT id, name, email FROM users WHERE deleted_at IS NULL AND status = ? LIMIT 200', ['active']);
            foreach ($users as $u) {
                if ((string) $cmp['channel'] === 'in_app') {
                    AuditService::notifyUser((string) $u['id'], (string) ($cmp['subject'] ?: $cmp['name']), (string) $cmp['body'], 'plan');
                } elseif ((string) $cmp['channel'] === 'email') {
                    Mailer::queueRaw((string) $u['email'], (string) ($cmp['subject'] ?: $cmp['name']), nl2br(htmlspecialchars((string) $cmp['body'], ENT_QUOTES, 'UTF-8')));
                }
                Db::execute(
                    'INSERT INTO campaign_logs (id, campaign_id, user_id, recipient, status, sent_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
                    [Crypto::id('cpl'), (string) $cmp['id'], (string) $u['id'], (string) $u['email'], 'sent', $now, $now]
                );
                $queued++;
            }
            Db::execute(
                'UPDATE campaigns SET status = ?, recipient_count = ?, delivered_count = ?, sent_at = ? WHERE id = ?',
                ['sent', count($users), count($users), $now, (string) $cmp['id']]
            );
        }
        return ['count' => $queued, 'summary' => 'Dispatched ' . count($campaigns) . " campaign(s) ({$queued} messages)"];
    }

    /** @return array{count:int, summary:string} */
    private static function jobExpireSubscriptions(): array
    {
        $now = Db::nowUtc();
        $expired = Db::fetchAll(
            'SELECT s.id, s.user_id, s.plan_id, p.name_en, p.grace_period_days, u.email, u.name
             FROM subscriptions s
             JOIN plans p ON p.id = s.plan_id
             JOIN users u ON u.id = s.user_id
             WHERE s.status IN (?, ?) AND DATE_ADD(s.expires_at, INTERVAL p.grace_period_days DAY) < ?',
            ['active', 'trial', $now]
        );
        foreach ($expired as $sub) {
            Db::execute('UPDATE subscriptions SET status = ? WHERE id = ?', ['expired', (string) $sub['id']]);
            AuditService::notifyUser((string) $sub['user_id'], 'Plan Expired', "Your {$sub['name_en']} plan has expired.", 'plan');
            Mailer::queueTemplate((string) $sub['email'], 'plan_expired', [
                'name' => (string) $sub['name'],
                'plan' => (string) $sub['name_en'],
                'expiry' => substr($now, 0, 10),
            ]);
        }
        return ['count' => count($expired), 'summary' => 'Expired ' . count($expired) . ' subscription(s)'];
    }

    /** @return array{count:int, summary:string} */
    private static function jobExpiryReminders(): array
    {
        $sent = 0;
        foreach ([7, 3, 1] as $days) {
            $start = gmdate('Y-m-d 00:00:00', time() + ($days * 86400));
            $end = gmdate('Y-m-d 23:59:59', time() + ($days * 86400));
            $rows = Db::fetchAll(
                'SELECT u.name, u.email, u.plan_expires_at, p.name_en
                 FROM users u JOIN plans p ON p.id = u.plan_id
                 WHERE u.deleted_at IS NULL AND u.status = ? AND u.plan_expires_at BETWEEN ? AND ?',
                ['active', $start, $end]
            );
            foreach ($rows as $r) {
                Mailer::queueTemplate((string) $r['email'], 'plan_expiring', [
                    'name' => (string) $r['name'],
                    'plan' => (string) $r['name_en'],
                    'expiry' => substr((string) $r['plan_expires_at'], 0, 10),
                ]);
                $sent++;
            }
        }
        return ['count' => $sent, 'summary' => "Queued {$sent} expiry reminder email(s)"];
    }

    /** @return array{count:int, summary:string} */
    private static function jobRetentionCleanup(): array
    {
        $logDays = max(7, Env::int('LOG_RETENTION_DAYS', 30));
        $cutoff = gmdate('Y-m-d H:i:s', time() - ($logDays * 86400));
        $c1 = Db::execute('DELETE FROM system_error_logs WHERE created_at < ?', [$cutoff]);
        $c2 = Db::execute('DELETE FROM cron_runs WHERE started_at < ?', [$cutoff]);
        $c3 = Db::execute('DELETE FROM email_queue WHERE status = ? AND created_at < ?', ['sent', $cutoff]);

        $smsCutoff = gmdate('Y-m-d H:i:s', time() - (180 * 86400));
        $c4 = Db::execute('DELETE FROM sms_messages WHERE status IN (?, ?) AND created_at < ?', ['ignored', 'duplicate', $smsCutoff]);

        $logDir = PAYNEST_BASE_PATH . '/storage/logs';
        if (is_dir($logDir)) {
            foreach (glob($logDir . '/app-*.log') ?: [] as $file) {
                if (filemtime($file) < time() - ($logDays * 86400)) {
                    @unlink($file);
                }
            }
        }
        return ['count' => $c1 + $c2 + $c3 + $c4, 'summary' => "Removed {$c1} errors, {$c2} cron runs, {$c3} sent emails, {$c4} old SMS"];
    }

    /** @return array{count:int, summary:string} */
    private static function jobRegenerateSitemap(): array
    {
        $xml = self::buildSitemapXml();
        $dir = PAYNEST_BASE_PATH . '/storage/cache';
        if (!is_dir($dir)) {
            @mkdir($dir, 0750, true);
        }
        file_put_contents($dir . '/sitemap.xml', $xml, LOCK_EX);
        return ['count' => substr_count($xml, '<url>'), 'summary' => 'Regenerated sitemap.xml cache'];
    }

    public static function buildSitemapXml(): string
    {
        $base = rtrim(Env::get('APP_URL', 'https://payment.hanifyt.shop'), '/');
        $pages = Db::fetchAll('SELECT path, priority, changefreq, updated_at FROM seo_pages WHERE include_in_sitemap = 1 ORDER BY priority DESC');
        $blogs = Db::fetchAll('SELECT slug, updated_at FROM blogs WHERE status = ? ORDER BY published_at DESC', ['published']);

        $xml = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n";
        $xml .= "<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n";
        foreach ($pages as $p) {
            $loc = htmlspecialchars($base . '/' . ltrim((string) $p['path'], '/'), ENT_XML1);
            $lastmod = substr((string) ($p['updated_at'] ?? Db::nowUtc()), 0, 10);
            $xml .= "  <url><loc>{$loc}</loc><lastmod>{$lastmod}</lastmod><changefreq>{$p['changefreq']}</changefreq><priority>{$p['priority']}</priority></url>\n";
        }
        foreach ($blogs as $b) {
            $loc = htmlspecialchars($base . '/blog/' . urlencode((string) $b['slug']), ENT_XML1);
            $lastmod = substr((string) ($b['updated_at'] ?? Db::nowUtc()), 0, 10);
            $xml .= "  <url><loc>{$loc}</loc><lastmod>{$lastmod}</lastmod><changefreq>weekly</changefreq><priority>0.70</priority></url>\n";
        }
        $xml .= "</urlset>\n";
        return $xml;
    }

    /**
     * Pure-PHP MySQL backup dumper (zero shell/mysqldump dependency for cPanel shared hosting).
     * @return array{count:int, summary:string, backup?:array<string,mixed>}
     */
    public static function jobDailyBackup(string $source = 'scheduled', string $actor = 'cron'): array
    {
        $dir = PAYNEST_BASE_PATH . '/storage/backups';
        if (!is_dir($dir)) {
            @mkdir($dir, 0750, true);
        }
        $filename = 'paynest-backup-' . gmdate('Ymd-His') . '.sql';
        $fullPath = $dir . '/' . $filename;
        $pdo = Db::pdo();

        $tables = $pdo->query('SHOW TABLES')->fetchAll(\PDO::FETCH_COLUMN);
        $fh = fopen($fullPath, 'wb');
        if ($fh === false) {
            throw new \RuntimeException('Cannot write backup file.');
        }
        fwrite($fh, "-- PayNest MySQL Backup (" . Db::nowUtc() . " UTC)\nSET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS = 0;\n\n");
        foreach ($tables as $table) {
            $tName = '`' . str_replace('`', '``', (string) $table) . '`';
            $createRow = $pdo->query("SHOW CREATE TABLE {$tName}")->fetch(\PDO::FETCH_NUM);
            if ($createRow && isset($createRow[1])) {
                fwrite($fh, "DROP TABLE IF EXISTS {$tName};\n" . $createRow[1] . ";\n\n");
            }
            $rows = $pdo->query("SELECT * FROM {$tName}");
            while ($row = $rows->fetch(\PDO::FETCH_ASSOC)) {
                fwrite($fh, self::buildInsertSql($tName, $row, static fn (mixed $v): string => $v === null ? 'NULL' : $pdo->quote((string) $v)) . "\n");
            }
            fwrite($fh, "\n");
        }
        fwrite($fh, "SET FOREIGN_KEY_CHECKS = 1;\n");
        fclose($fh);

        $size = (int) filesize($fullPath);
        $id = Crypto::id('bkp');
        Db::execute(
            'INSERT INTO backups (id, filename, size_bytes, source, created_by, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [$id, $filename, $size, $source, $actor, 'Pure-PHP SQL dump', Db::nowUtc()]
        );

        // Enforce retention
        $retDays = max(3, Env::int('BACKUP_RETENTION_DAYS', 14));
        $old = Db::fetchAll('SELECT id, filename FROM backups WHERE created_at < ?', [gmdate('Y-m-d H:i:s', time() - ($retDays * 86400))]);
        foreach ($old as $o) {
            $p = $dir . '/' . basename((string) $o['filename']);
            if (is_file($p)) {
                @unlink($p);
            }
            Db::execute('DELETE FROM backups WHERE id = ?', [(string) $o['id']]);
        }

        return [
            'count' => count($tables),
            'summary' => "Backed up " . count($tables) . " tables ({$filename})",
            'backup' => ['id' => $id, 'filename' => $filename, 'size_bytes' => $size],
        ];
    }

    /**
     * Pure SQL INSERT statement builder (unit-testable).
     * @param array<string, mixed> $row
     * @param callable(mixed):string $quoter
     */
    public static function buildInsertSql(string $quotedTable, array $row, callable $quoter): string
    {
        $cols = array_map(static fn (string $c): string => '`' . str_replace('`', '``', $c) . '`', array_keys($row));
        $vals = array_map($quoter, array_values($row));
        return sprintf('INSERT INTO %s (%s) VALUES (%s);', $quotedTable, implode(', ', $cols), implode(', ', $vals));
    }
}
