<?php
declare(strict_types=1);

namespace App\Http\Controllers;

use App\Core\Crypto;
use App\Core\Db;
use App\Core\Env;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;
use App\Services\CronService;

final class SeoController
{
    public static function isBotUserAgent(string $ua): bool
    {
        if ($ua === '') {
            return false;
        }
        return preg_match('/(googlebot|bingbot|yandex|baiduspider|facebookexternalhit|twitterbot|rogerbot|linkedinbot|embedly|quora link preview|showyoubot|outbrain|pinterest|slackbot|vkshare|w3c_validator|whatsapp|telegrambot|discordbot)/i', $ua) === 1;
    }

    public static function publicBlogs(Request $req): void
    {
        $rows = Db::fetchAll(
            'SELECT b.id, b.title, b.slug, b.excerpt, b.featured_image, b.author_name, b.published_at,
                    b.reading_time_min, b.tags_json, c.name AS category_name, c.slug AS category_slug
             FROM blogs b LEFT JOIN blog_categories c ON c.id = b.category_id
             WHERE b.status = ? ORDER BY b.published_at DESC LIMIT 50',
            ['published']
        );
        foreach ($rows as &$b) {
            $b['tags'] = Db::decodeJson((string) ($b['tags_json'] ?? '[]'));
            unset($b['tags_json']);
            $b['published_at'] = Db::toIso($b['published_at']);
        }
        Response::json(['blogs' => $rows]);
    }

    public static function publicBlogBySlug(Request $req): void
    {
        $slug = $req->param('slug');
        $b = Db::fetchOne(
            'SELECT b.*, c.name AS category_name, c.slug AS category_slug
             FROM blogs b LEFT JOIN blog_categories c ON c.id = b.category_id
             WHERE b.slug = ? AND b.status = ?',
            [$slug, 'published']
        );
        if ($b === null) {
            Response::error('NOT_FOUND', 'Article not found.', 404);
            return;
        }
        $b['tags'] = Db::decodeJson((string) ($b['tags_json'] ?? '[]'));
        unset($b['tags_json']);
        $b['published_at'] = Db::toIso($b['published_at']);
        Response::json(['blog' => $b]);
    }

    public static function sitemapXml(Request $req): void
    {
        $cacheFile = PAYNEST_BASE_PATH . '/storage/cache/sitemap.xml';
        if (is_file($cacheFile) && (time() - (int) filemtime($cacheFile)) < 3600) {
            Response::text((string) file_get_contents($cacheFile), 200, 'application/xml; charset=utf-8');
            return;
        }
        $xml = CronService::buildSitemapXml();
        Response::text($xml, 200, 'application/xml; charset=utf-8');
    }

    public static function robotsTxt(Request $req): void
    {
        $row = Db::fetchOne('SELECT data_json FROM seo_settings WHERE id = ?', ['default']);
        $data = $row !== null ? Db::decodeJson((string) $row['data_json']) : [];
        $base = rtrim(Env::get('APP_URL', 'https://payment.hanifyt.shop'), '/');
        $default = "User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /app\nDisallow: /api/\nSitemap: {$base}/sitemap.xml\n";
        $robots = (string) ($data['robotsTxt'] ?? $default);
        Response::text($robots, 200, 'text/plain; charset=utf-8');
    }

    // ---- Admin SEO Endpoints ----
    public static function adminSettings(Request $req): void
    {
        $row = Db::fetchOne('SELECT data_json FROM seo_settings WHERE id = ?', ['default']);
        Response::json([
            'settings' => $row !== null ? Db::decodeJson((string) $row['data_json']) : [],
            'pages' => Db::fetchAll('SELECT * FROM seo_pages ORDER BY path ASC'),
            'redirects' => Db::fetchAll('SELECT * FROM redirects ORDER BY created_at DESC'),
            'not_found_log' => Db::fetchAll('SELECT * FROM not_found_log ORDER BY hits DESC LIMIT 100'),
            'keywords' => Db::fetchAll('SELECT * FROM keywords ORDER BY updated_at DESC'),
            'categories' => Db::fetchAll('SELECT * FROM blog_categories ORDER BY name ASC'),
        ]);
    }

    public static function saveSettings(Request $req): void
    {
        $data = $req->input('settings');
        if (!is_array($data)) {
            Response::error('VALIDATION_ERROR', 'settings object is required.', 422);
            return;
        }
        Db::execute(
            'INSERT INTO seo_settings (id, data_json) VALUES (?, ?) ON DUPLICATE KEY UPDATE data_json = VALUES(data_json)',
            ['default', Db::encodeJson($data)]
        );
        Response::json(['ok' => true]);
    }

    public static function savePage(Request $req): void
    {
        $id = $req->param('id', '');
        $path = '/' . ltrim(trim((string) $req->input('path', '/')), '/');
        $label = Validator::string($req->input('label', $path), 1, 120) ?? $path;
        $title = Validator::string($req->input('seo_title'), 1, 200) ?? 'PayNest';
        $desc = (string) $req->input('meta_description', '');
        $robots = (string) $req->input('robots', 'index,follow');
        $inc = (int) ((bool) $req->input('include_in_sitemap', true));
        $prio = (float) $req->input('priority', 0.8);
        $freq = (string) $req->input('changefreq', 'weekly');

        if ($id !== '') {
            Db::execute(
                'UPDATE seo_pages SET path=?, label=?, seo_title=?, meta_description=?, focus_keyword=?, canonical_url=?, robots=?, og_title=?, og_description=?, og_image=?, schema_type=?, include_in_sitemap=?, priority=?, changefreq=? WHERE id=?',
                [
                    $path, $label, $title, $desc, (string) $req->input('focus_keyword', ''),
                    (string) $req->input('canonical_url', ''), $robots, (string) $req->input('og_title', $title),
                    (string) $req->input('og_description', $desc), (string) $req->input('og_image', ''),
                    (string) $req->input('schema_type', 'WebPage'), $inc, $prio, $freq, $id,
                ]
            );
            Response::json(['ok' => true]);
            return;
        }
        Db::execute(
            'INSERT INTO seo_pages (id, path, label, seo_title, meta_description, focus_keyword, canonical_url, robots, og_title, og_description, og_image, schema_type, include_in_sitemap, priority, changefreq)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
             ON DUPLICATE KEY UPDATE seo_title=VALUES(seo_title), meta_description=VALUES(meta_description), robots=VALUES(robots)',
            [
                Crypto::id('seop'), $path, $label, $title, $desc, (string) $req->input('focus_keyword', ''),
                (string) $req->input('canonical_url', ''), $robots, (string) $req->input('og_title', $title),
                (string) $req->input('og_description', $desc), (string) $req->input('og_image', ''),
                (string) $req->input('schema_type', 'WebPage'), $inc, $prio, $freq,
            ]
        );
        Response::json(['ok' => true], 201);
    }

    public static function saveRedirect(Request $req): void
    {
        $source = '/' . ltrim(trim((string) $req->input('source_path', '')), '/');
        $target = trim((string) $req->input('target_url', ''));
        $code = in_array((int) $req->input('status_code', 301), [301, 302, 307], true) ? (int) $req->input('status_code', 301) : 301;
        if ($source === '/' || $target === '') {
            Response::error('VALIDATION_ERROR', 'Valid source_path and target_url are required.', 422);
            return;
        }
        Db::execute(
            'INSERT INTO redirects (id, source_path, target_url, status_code, active, created_at) VALUES (?,?,?,?,1,?)
             ON DUPLICATE KEY UPDATE target_url=VALUES(target_url), status_code=VALUES(status_code), active=1',
            [Crypto::id('rdr'), $source, $target, $code, Db::nowUtc()]
        );
        Response::json(['ok' => true], 201);
    }

    public static function deleteRedirect(Request $req): void
    {
        Db::execute('DELETE FROM redirects WHERE id = ?', [$req->param('id')]);
        Response::json(['ok' => true]);
    }

    // ---- Admin Blogs ----
    public static function adminBlogs(Request $req): void
    {
        Response::json([
            'blogs' => Db::fetchAll('SELECT * FROM blogs ORDER BY created_at DESC LIMIT 200'),
            'categories' => Db::fetchAll('SELECT * FROM blog_categories ORDER BY name ASC'),
        ]);
    }

    public static function saveBlog(Request $req): void
    {
        $id = $req->param('id', '');
        $title = Validator::string($req->input('title'), 2, 220);
        if ($title === null) {
            Response::error('VALIDATION_ERROR', 'Title is required.', 422);
            return;
        }
        $slug = Validator::slug((string) $req->input('slug', $title));
        $status = Validator::enum($req->input('status', 'draft'), ['draft', 'scheduled', 'published']) ?? 'draft';
        $tags = Db::encodeJson(is_array($req->input('tags')) ? $req->input('tags') : []);
        $now = Db::nowUtc();
        $pubAt = $status === 'published' ? $now : null;

        if ($id !== '') {
            Db::execute(
                'UPDATE blogs SET title=?, slug=?, excerpt=?, content=?, category_id=?, tags_json=?, featured_image=?, author_name=?,
                                  status=?, published_at=COALESCE(published_at, ?), seo_title=?, meta_description=?, focus_keyword=?, schema_type=? WHERE id=?',
                [
                    $title, $slug, (string) $req->input('excerpt', ''), (string) $req->input('content', ''),
                    trim((string) $req->input('category_id', '')) ?: null, $tags, (string) $req->input('featured_image', ''),
                    (string) $req->input('author_name', 'PayNest Team'), $status, $pubAt,
                    (string) $req->input('seo_title', $title), (string) $req->input('meta_description', ''),
                    (string) $req->input('focus_keyword', ''), (string) $req->input('schema_type', 'Article'), $id,
                ]
            );
            Response::json(['ok' => true]);
            return;
        }
        $bid = Crypto::id('blg');
        Db::execute(
            'INSERT INTO blogs (id, title, slug, excerpt, content, category_id, tags_json, featured_image, author_name,
                                status, published_at, seo_title, meta_description, focus_keyword, schema_type, created_at)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
            [
                $bid, $title, $slug, (string) $req->input('excerpt', ''), (string) $req->input('content', ''),
                trim((string) $req->input('category_id', '')) ?: null, $tags, (string) $req->input('featured_image', ''),
                (string) $req->input('author_name', 'PayNest Team'), $status, $pubAt,
                (string) $req->input('seo_title', $title), (string) $req->input('meta_description', ''),
                (string) $req->input('focus_keyword', ''), (string) $req->input('schema_type', 'Article'), $now,
            ]
        );
        Response::json(['id' => $bid, 'ok' => true], 201);
    }

    public static function deleteBlog(Request $req): void
    {
        Db::execute('DELETE FROM blogs WHERE id = ?', [$req->param('id')]);
        Response::json(['ok' => true]);
    }
}
