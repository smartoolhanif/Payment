<?php
declare(strict_types=1);

/**
 * Lightweight PHP Bot-Render Layer for search engine & social crawlers.
 * Serves accurate <title>, meta description, OpenGraph, Twitter Card, canonical URL, and JSON-LD
 * directly from MySQL so SPAs preview properly on Facebook/WhatsApp/Telegram/Google.
 */

$pathFile = __DIR__ . '/api/.path.php';
$privatePath = is_file($pathFile) ? require $pathFile : (dirname(__DIR__, 2) . '/paynest_private');
if (!is_string($privatePath) || !is_file($privatePath . '/bootstrap.php')) {
    $privatePath = dirname(__DIR__, 2) . '/backend';
}
if (!is_file($privatePath . '/bootstrap.php')) {
    readfile(__DIR__ . '/index.html');
    exit;
}

define('PAYNEST_BASE_PATH', rtrim($privatePath, '/\\'));
require_once PAYNEST_BASE_PATH . '/bootstrap.php';

use App\Core\Db;
use App\Core\Env;

$reqPath = '/' . ltrim((string) (parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?? '/'), '/');
$base = rtrim(Env::get('APP_URL', 'https://payment.hanifyt.shop'), '/');

// Check active SEO redirect first
try {
    $redirect = Db::fetchOne('SELECT id, target_url, status_code FROM redirects WHERE source_path = ? AND active = 1', [$reqPath]);
    if ($redirect !== null) {
        Db::execute('UPDATE redirects SET hits = hits + 1 WHERE id = ?', [(string) $redirect['id']]);
        http_response_code((int) $redirect['status_code']);
        header('Location: ' . $redirect['target_url']);
        exit;
    }
} catch (\Throwable) {
    // Fall back to default metadata
}

$title = 'PayNest — Automated MFS SMS Payment Verification Gateway';
$desc = 'Verify bKash, Nagad, Rocket, Upay, and Binance Pay payments automatically via Android SMS forwarding on Bangladesh merchant stores.';
$ogImage = $base . '/og-default.png';
$canonical = $base . $reqPath;
$robots = 'index,follow';
$schemaType = 'WebPage';
$bodySummary = 'PayNest automates bKash, Nagad, Rocket, and Upay payment verification for Bangladesh merchants.';

try {
    $defaultsRow = Db::fetchOne('SELECT data_json FROM seo_settings WHERE id = ?', ['default']);
    $defaults = $defaultsRow !== null ? Db::decodeJson((string) $defaultsRow['data_json']) : [];
    if (!empty($defaults['defaultMetaDescription'])) {
        $desc = (string) $defaults['defaultMetaDescription'];
    }
    if (!empty($defaults['ogImage'])) {
        $ogImage = (string) $defaults['ogImage'];
    }

    if (str_starts_with($reqPath, '/blog/')) {
        $slug = rawurldecode(substr($reqPath, 6));
        $blog = Db::fetchOne('SELECT title, excerpt, content, seo_title, meta_description, featured_image, schema_type FROM blogs WHERE slug = ? AND status = ?', [$slug, 'published']);
        if ($blog !== null) {
            $title = (string) ($blog['seo_title'] ?: $blog['title']) . ' | PayNest';
            $desc = (string) ($blog['meta_description'] ?: $blog['excerpt']);
            if (!empty($blog['featured_image'])) {
                $ogImage = (string) $blog['featured_image'];
            }
            $schemaType = (string) ($blog['schema_type'] ?: 'Article');
            $bodySummary = strip_tags(substr((string) $blog['content'], 0, 1200));
        }
    } else {
        $page = Db::fetchOne('SELECT * FROM seo_pages WHERE path = ?', [$reqPath]);
        if ($page !== null) {
            $title = (string) $page['seo_title'];
            $desc = (string) $page['meta_description'];
            $robots = (string) $page['robots'];
            $schemaType = (string) $page['schema_type'];
            if (!empty($page['canonical_url'])) {
                $canonical = (string) $page['canonical_url'];
            }
            if (!empty($page['og_image'])) {
                $ogImage = (string) $page['og_image'];
            }
        }
    }
} catch (\Throwable) {
    // Graceful fallback if DB is unreachable
}

$e = static fn (string $v): string => htmlspecialchars($v, ENT_QUOTES, 'UTF-8');
$jsonLd = json_encode([
    '@context' => 'https://schema.org',
    '@type' => $schemaType,
    'name' => $title,
    'description' => $desc,
    'url' => $canonical,
], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);

header('Content-Type: text/html; charset=utf-8');
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title><?= $e($title) ?></title>
  <meta name="description" content="<?= $e($desc) ?>">
  <meta name="robots" content="<?= $e($robots) ?>">
  <link rel="canonical" href="<?= $e($canonical) ?>">
  <meta property="og:type" content="<?= $schemaType === 'Article' ? 'article' : 'website' ?>">
  <meta property="og:title" content="<?= $e($title) ?>">
  <meta property="og:description" content="<?= $e($desc) ?>">
  <meta property="og:url" content="<?= $e($canonical) ?>">
  <meta property="og:image" content="<?= $e($ogImage) ?>">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="<?= $e($title) ?>">
  <meta name="twitter:description" content="<?= $e($desc) ?>">
  <script type="application/ld+json"><?= $jsonLd ?></script>
</head>
<body>
  <main>
    <h1><?= $e($title) ?></h1>
    <p><?= $e($desc) ?></p>
    <article><?= $e($bodySummary) ?></article>
  </main>
</body>
</html>
