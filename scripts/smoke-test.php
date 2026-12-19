<?php
declare(strict_types=1);

/**
 * Post-deployment live smoke test for PayNest cPanel instance.
 * Usage: php scripts/smoke-test.php https://payment.hanifyt.shop
 */

$base = rtrim((string) ($argv[1] ?? 'https://payment.hanifyt.shop'), '/');
$passed = 0;
$failed = 0;

function fetchUrl(string $url): array
{
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 12,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_HEADER => false,
        CURLOPT_SSL_VERIFYPEER => true,
    ]);
    $body = curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $err = curl_error($ch);
    curl_close($ch);
    return ['code' => $code, 'body' => is_string($body) ? $body : '', 'error' => $err];
}

function check(bool $ok, string $label, string $detail = ''): void
{
    global $passed, $failed;
    if ($ok) {
        $passed++;
        echo "[PASS] {$label}\n";
    } else {
        $failed++;
        echo "[FAIL] {$label}" . ($detail !== '' ? " ({$detail})" : '') . "\n";
    }
}

$health = fetchUrl($base . '/api/v1/health');
check($health['code'] === 200 && str_contains($health['body'], '"ok"'), 'GET /api/v1/health returns 200 ok', "HTTP {$health['code']}");

$plans = fetchUrl($base . '/api/v1/plans');
check($plans['code'] === 200 && str_contains($plans['body'], 'plans'), 'GET /api/v1/plans returns public plans', "HTTP {$plans['code']}");

$settings = fetchUrl($base . '/api/v1/settings/public');
check($settings['code'] === 200 && str_contains($settings['body'], 'site'), 'GET /api/v1/settings/public returns 200', "HTTP {$settings['code']}");

$me = fetchUrl($base . '/api/v1/auth/me');
check($me['code'] === 401, 'GET /api/v1/auth/me rejects unauthenticated caller (401)', "HTTP {$me['code']}");

$adminApk = fetchUrl($base . '/api/v1/admin/app/download');
check($adminApk['code'] === 401, 'GET /api/v1/admin/app/download rejects unauthenticated caller (401)', "HTTP {$adminApk['code']}");

$sitemap = fetchUrl($base . '/sitemap.xml');
check($sitemap['code'] === 200 && str_contains($sitemap['body'], '<urlset'), 'GET /sitemap.xml returns valid XML sitemap', "HTTP {$sitemap['code']}");

$robots = fetchUrl($base . '/robots.txt');
check($robots['code'] === 200 && str_contains($robots['body'], 'User-agent'), 'GET /robots.txt returns robots rules', "HTTP {$robots['code']}");

$envLeak = fetchUrl($base . '/.env');
check(in_array($envLeak['code'], [403, 404], true), 'GET /.env blocked (403/404)', "HTTP {$envLeak['code']}");

$spa = fetchUrl($base . '/pricing');
check($spa['code'] === 200 && str_contains(strtolower($spa['body']), '<!doctype html'), 'SPA fallback /pricing returns 200 HTML', "HTTP {$spa['code']}");

echo "\nSmoke test results: {$passed} passed, {$failed} failed.\n";
exit($failed > 0 ? 1 : 0);
