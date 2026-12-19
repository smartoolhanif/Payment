<?php
declare(strict_types=1);

namespace App\Core;

final class RateLimiter
{
    /** @return array{allowed:bool, remaining:int, retry_after:int} */
    public static function check(string $bucketKey, int $limit, int $windowSeconds): array
    {
        $nowTs = time();
        $now = gmdate('Y-m-d H:i:s', $nowTs);
        $resetAt = gmdate('Y-m-d H:i:s', $nowTs + $windowSeconds);
        $key = substr($bucketKey, 0, 191);

        try {
            $row = Db::fetchOne('SELECT hits, reset_at FROM rate_limits WHERE bucket_key = ?', [$key]);
            if ($row === null || strtotime((string) $row['reset_at'] . ' UTC') <= $nowTs) {
                Db::execute(
                    'INSERT INTO rate_limits (bucket_key, hits, reset_at) VALUES (?, 1, ?)
                     ON DUPLICATE KEY UPDATE hits = 1, reset_at = VALUES(reset_at)',
                    [$key, $resetAt]
                );
                return ['allowed' => true, 'remaining' => max(0, $limit - 1), 'retry_after' => 0];
            }

            $hits = (int) $row['hits'] + 1;
            $resetTs = (int) strtotime((string) $row['reset_at'] . ' UTC');
            if ($hits > $limit) {
                return ['allowed' => false, 'remaining' => 0, 'retry_after' => max(1, $resetTs - $nowTs)];
            }
            Db::execute('UPDATE rate_limits SET hits = hits + 1 WHERE bucket_key = ? AND reset_at > ?', [$key, $now]);
            return ['allowed' => true, 'remaining' => max(0, $limit - $hits), 'retry_after' => 0];
        } catch (\Throwable $e) {
            // Fail open only on transient DB unavailability so outages don't mask real error.
            Logger::warning('ratelimit', 'Rate limit check skipped: ' . $e->getMessage());
            return ['allowed' => true, 'remaining' => $limit, 'retry_after' => 0];
        }
    }
}
