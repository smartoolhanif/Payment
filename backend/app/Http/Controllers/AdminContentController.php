<?php
declare(strict_types=1);

namespace App\Http\Controllers;

use App\Core\Crypto;
use App\Core\Db;
use App\Core\Mailer;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;
use App\Services\AuditService;
use App\Services\CronService;
use App\Services\WebhookDispatcher;

final class AdminContentController
{
    // ---- Site Content CMS ----
    public static function content(Request $req): void
    {
        $latest = Db::fetchOne('SELECT * FROM site_content ORDER BY version DESC LIMIT 1');
        $history = Db::fetchAll('SELECT id, version, note, updated_by, created_at FROM site_content ORDER BY version DESC LIMIT 20');
        Response::json([
            'current' => $latest !== null ? ['id' => $latest['id'], 'version' => (int) $latest['version'], 'data' => Db::decodeJson((string) $latest['data_json']), 'note' => $latest['note']] : null,
            'history' => $history,
        ]);
    }

    public static function saveContent(Request $req): void
    {
        $admin = $req->attributes['user'];
        $data = $req->input('data');
        if (!is_array($data)) {
            Response::error('VALIDATION_ERROR', 'data object is required.', 422);
            return;
        }
        $nextVer = ((int) (Db::fetchValue('SELECT MAX(version) FROM site_content') ?? 0)) + 1;
        $id = Crypto::id('cms');
        Db::execute(
            'INSERT INTO site_content (id, version, data_json, note, updated_by, created_at) VALUES (?,?,?,?,?,?)',
            [$id, $nextVer, Db::encodeJson($data), trim((string) $req->input('note', 'CMS update')), (string) $admin['email'], Db::nowUtc()]
        );
        Response::json(['ok' => true, 'version' => $nextVer], 201);
    }

    // ---- Announcements ----
    public static function announcements(Request $req): void
    {
        Response::json(['announcements' => Db::fetchAll('SELECT * FROM announcements ORDER BY created_at DESC')]);
    }

    public static function saveAnnouncement(Request $req): void
    {
        $id = $req->param('id', '');
        $title = Validator::string($req->input('title'), 2, 180);
        $message = Validator::string($req->input('message'), 2, 2000);
        if ($title === null || $message === null) {
            Response::error('VALIDATION_ERROR', 'Title and message are required.', 422);
            return;
        }
        $placement = Validator::enum($req->input('placement', 'topbar'), ['topbar', 'popup']) ?? 'topbar';
        $audience = trim((string) $req->input('audience', 'all')) ?: 'all';
        $tone = trim((string) $req->input('tone', 'indigo')) ?: 'indigo';
        $linkUrl = trim((string) $req->input('link_url', ''));
        $dismissible = (int) ((bool) $req->input('dismissible', true));
        $active = (int) ((bool) $req->input('active', true));

        if ($id !== '') {
            Db::execute(
                'UPDATE announcements SET title=?, message=?, placement=?, audience=?, tone=?, link_url=?, dismissible=?, active=? WHERE id=?',
                [$title, $message, $placement, $audience, $tone, $linkUrl, $dismissible, $active, $id]
            );
            Response::json(['ok' => true]);
            return;
        }
        Db::execute(
            'INSERT INTO announcements (id, title, message, placement, audience, tone, link_url, dismissible, active, created_at)
             VALUES (?,?,?,?,?,?,?,?,?,?)',
            [Crypto::id('ann'), $title, $message, $placement, $audience, $tone, $linkUrl, $dismissible, $active, Db::nowUtc()]
        );
        Response::json(['ok' => true], 201);
    }

    public static function deleteAnnouncement(Request $req): void
    {
        Db::execute('DELETE FROM announcements WHERE id = ?', [$req->param('id')]);
        Response::json(['ok' => true]);
    }

    // ---- Campaigns ----
    public static function campaigns(Request $req): void
    {
        Response::json(['campaigns' => Db::fetchAll('SELECT * FROM campaigns ORDER BY created_at DESC LIMIT 100')]);
    }

    public static function saveCampaign(Request $req): void
    {
        $name = Validator::string($req->input('name'), 2, 160);
        $channel = Validator::enum($req->input('channel', 'in_app'), ['email', 'in_app', 'telegram', 'sms']);
        $body = Validator::string($req->input('body'), 2, 10000);
        if ($name === null || $channel === null || $body === null) {
            Response::error('VALIDATION_ERROR', 'Name, channel, and body are required.', 422);
            return;
        }
        $id = Crypto::id('cmp');
        $status = Validator::enum($req->input('status', 'draft'), ['draft', 'scheduled']) ?? 'draft';
        Db::execute(
            'INSERT INTO campaigns (id, name, channel, segment, subject, body, status, created_at) VALUES (?,?,?,?,?,?,?,?)',
            [$id, $name, $channel, (string) $req->input('segment', 'all'), (string) $req->input('subject', ''), $body, $status, Db::nowUtc()]
        );
        Response::json(['id' => $id, 'ok' => true], 201);
    }

    // ---- Email Templates ----
    public static function templates(Request $req): void
    {
        Response::json(['templates' => Db::fetchAll('SELECT * FROM email_templates ORDER BY tpl_key ASC')]);
    }

    public static function saveTemplate(Request $req): void
    {
        $key = $req->param('key');
        $subject = Validator::string($req->input('subject'), 2, 200);
        $html = (string) $req->input('html_body', '');
        $text = (string) $req->input('text_body', '');
        if ($subject === null || $html === '') {
            Response::error('VALIDATION_ERROR', 'Subject and HTML body are required.', 422);
            return;
        }
        Db::execute('UPDATE email_templates SET subject=?, html_body=?, text_body=? WHERE tpl_key=?', [$subject, $html, $text, $key]);
        Response::json(['ok' => true]);
    }

    public static function testTemplate(Request $req): void
    {
        $key = $req->param('key');
        $to = Validator::email((string) $req->input('to_email', (string) $req->attributes['user']['email']));
        if ($to === null) {
            Response::error('VALIDATION_ERROR', 'Valid recipient email required.', 422);
            return;
        }
        $ok = Mailer::queueTemplate($to, $key, ['name' => 'Admin Test', 'plan' => 'Pro Monthly', 'amount' => '499 BDT', 'invoice_id' => 'INV-TEST', 'expiry' => gmdate('Y-m-d')]);
        Response::json(['ok' => $ok]);
    }

    // ---- Broadcast Notifications ----
    public static function broadcastNotification(Request $req): void
    {
        $title = Validator::string($req->input('title'), 2, 180);
        $body = Validator::string($req->input('body'), 2, 2000);
        $type = Validator::enum($req->input('type', 'plan'), ['payment', 'device', 'plan', 'security']) ?? 'plan';
        if ($title === null || $body === null) {
            Response::error('VALIDATION_ERROR', 'Title and body are required.', 422);
            return;
        }
        $users = Db::fetchAll('SELECT id FROM users WHERE deleted_at IS NULL AND role = ?', ['user']);
        foreach ($users as $u) {
            AuditService::notifyUser((string) $u['id'], $title, $body, $type);
        }
        Response::json(['ok' => true, 'sent' => count($users)]);
    }

    // ---- Support Tickets ----
    public static function tickets(Request $req): void
    {
        $rows = Db::fetchAll(
            'SELECT t.*, u.name AS user_name, u.email AS user_email
             FROM tickets t JOIN users u ON u.id = t.user_id ORDER BY t.updated_at DESC LIMIT 200'
        );
        foreach ($rows as &$t) {
            $t['messages'] = Db::fetchAll('SELECT * FROM ticket_messages WHERE ticket_id = ? ORDER BY created_at ASC', [(string) $t['id']]);
        }
        Response::json(['tickets' => $rows]);
    }

    public static function replyTicket(Request $req): void
    {
        $admin = $req->attributes['user'];
        $id = $req->param('id');
        $body = Validator::string($req->input('body'), 1, 5000);
        $role = Validator::enum($req->input('sender_role', 'admin'), ['admin', 'note']) ?? 'admin';
        if ($body === null) {
            Response::error('VALIDATION_ERROR', 'Message body is required.', 422);
            return;
        }
        $tkt = Db::fetchOne('SELECT * FROM tickets WHERE id = ?', [$id]);
        if ($tkt === null) {
            Response::error('NOT_FOUND', 'Ticket not found.', 404);
            return;
        }
        Db::execute(
            'INSERT INTO ticket_messages (id, ticket_id, sender_name, sender_role, body, created_at) VALUES (?,?,?,?,?,?)',
            [Crypto::id('tmsg'), $id, (string) $admin['name'], $role, $body, Db::nowUtc()]
        );
        if ($req->input('status') !== null) {
            $status = Validator::enum($req->input('status'), ['open', 'pending', 'solved', 'closed']) ?? (string) $tkt['status'];
            Db::execute('UPDATE tickets SET status=?, updated_at=? WHERE id=?', [$status, Db::nowUtc(), $id]);
        }
        if ($role === 'admin') {
            $u = Db::fetchOne('SELECT name, email FROM users WHERE id = ?', [(string) $tkt['user_id']]);
            if ($u !== null) {
                Mailer::queueTemplate((string) $u['email'], 'ticket_reply', ['name' => (string) $u['name'], 'ticket_id' => $id]);
            }
        }
        Response::json(['ok' => true], 201);
    }

    // ---- FAQs & Testimonials ----
    public static function faqsAndTestimonials(Request $req): void
    {
        Response::json([
            'faqs' => Db::fetchAll('SELECT * FROM faqs ORDER BY sort_order ASC'),
            'testimonials' => Db::fetchAll('SELECT * FROM testimonials ORDER BY sort_order ASC'),
        ]);
    }

    public static function saveFaq(Request $req): void
    {
        $id = $req->param('id', '');
        $qEn = (string) $req->input('question_en', '');
        $qBn = (string) $req->input('question_bn', $qEn);
        $aEn = (string) $req->input('answer_en', '');
        $aBn = (string) $req->input('answer_bn', $aEn);
        $order = (int) $req->input('sort_order', 0);
        if ($id !== '') {
            Db::execute('UPDATE faqs SET question_bn=?, question_en=?, answer_bn=?, answer_en=?, sort_order=? WHERE id=?', [$qBn, $qEn, $aBn, $aEn, $order, $id]);
        } else {
            Db::execute('INSERT INTO faqs (id, question_bn, question_en, answer_bn, answer_en, sort_order) VALUES (?,?,?,?,?,?)', [Crypto::id('faq'), $qBn, $qEn, $aBn, $aEn, $order]);
        }
        Response::json(['ok' => true]);
    }

    public static function saveTestimonial(Request $req): void
    {
        $id = $req->param('id', '');
        $author = (string) $req->input('author_name', '');
        $role = (string) $req->input('role_company', '');
        $qEn = (string) $req->input('quote_en', '');
        $qBn = (string) $req->input('quote_bn', $qEn);
        $rating = max(1, min(5, (int) $req->input('rating', 5)));
        $visible = (int) ((bool) $req->input('visible', true));
        $order = (int) $req->input('sort_order', 0);
        if ($id !== '') {
            Db::execute('UPDATE testimonials SET author_name=?, role_company=?, quote_en=?, quote_bn=?, rating=?, visible=?, sort_order=? WHERE id=?', [$author, $role, $qEn, $qBn, $rating, $visible, $order, $id]);
        } else {
            Db::execute('INSERT INTO testimonials (id, author_name, role_company, quote_en, quote_bn, rating, visible, sort_order) VALUES (?,?,?,?,?,?,?,?)', [Crypto::id('tst'), $author, $role, $qEn, $qBn, $rating, $visible, $order]);
        }
        Response::json(['ok' => true]);
    }

    // ---- Health, Cron, Backups, Webhooks, Settings ----
    public static function health(Request $req): void
    {
        $diskFree = @disk_free_space(PAYNEST_BASE_PATH);
        Response::json([
            'php_version' => PHP_VERSION,
            'utc_time' => Db::toIso(Db::nowUtc()),
            'disk_free_mb' => $diskFree !== false ? round($diskFree / 1048576, 1) : null,
            'error_logs' => Db::fetchAll('SELECT * FROM system_error_logs ORDER BY created_at DESC LIMIT 50'),
            'failed_jobs' => Db::fetchAll('SELECT * FROM jobs_failed ORDER BY failed_at DESC LIMIT 50'),
            'pending_emails' => (int) (Db::fetchValue('SELECT COUNT(*) FROM email_queue WHERE status = ?', ['pending']) ?? 0),
            'pending_webhooks' => (int) (Db::fetchValue('SELECT COUNT(*) FROM webhook_deliveries WHERE status = ?', ['pending']) ?? 0),
        ]);
    }

    public static function cronStatus(Request $req): void
    {
        Response::json([
            'jobs' => Db::fetchAll('SELECT * FROM cron_jobs ORDER BY cadence_minutes ASC'),
            'runs' => Db::fetchAll('SELECT * FROM cron_runs ORDER BY started_at DESC LIMIT 60'),
        ]);
    }

    public static function runCronJob(Request $req): void
    {
        $key = $req->param('key');
        $res = CronService::executeJob($key);
        Response::json(['result' => $res]);
    }

    public static function toggleCronJob(Request $req): void
    {
        $key = $req->param('key');
        $enabled = (int) ((bool) $req->input('enabled', true));
        Db::execute('UPDATE cron_jobs SET enabled = ? WHERE job_key = ?', [$enabled, $key]);
        Response::json(['ok' => true]);
    }

    public static function backups(Request $req): void
    {
        Response::json(['backups' => Db::fetchAll('SELECT * FROM backups ORDER BY created_at DESC LIMIT 50')]);
    }

    public static function createBackup(Request $req): void
    {
        $admin = $req->attributes['user'];
        $res = CronService::jobDailyBackup('manual', (string) $admin['email']);
        Response::json(['ok' => true, 'backup' => $res['backup'] ?? null, 'summary' => $res['summary']], 201);
    }

    public static function downloadBackup(Request $req): void
    {
        $row = Db::fetchOne('SELECT filename FROM backups WHERE id = ?', [$req->param('id')]);
        if ($row === null) {
            Response::error('NOT_FOUND', 'Backup not found.', 404);
            return;
        }
        $safeName = basename((string) $row['filename']);
        $path = PAYNEST_BASE_PATH . '/storage/backups/' . $safeName;
        if (!is_file($path)) {
            Response::error('NOT_FOUND', 'Backup file missing on disk.', 404);
            return;
        }
        header('Content-Type: application/sql');
        header('Content-Disposition: attachment; filename="' . $safeName . '"');
        header('Content-Length: ' . filesize($path));
        header('X-Content-Type-Options: nosniff');
        readfile($path);
    }

    public static function webhooks(Request $req): void
    {
        Response::json(['deliveries' => Db::fetchAll('SELECT * FROM webhook_deliveries ORDER BY created_at DESC LIMIT 100')]);
    }

    public static function retryWebhook(Request $req): void
    {
        $res = WebhookDispatcher::attempt($req->param('id'));
        Response::json(['result' => $res]);
    }

    public static function settings(Request $req): void
    {
        $rows = Db::fetchAll('SELECT setting_key, value_json FROM settings');
        $out = [];
        foreach ($rows as $r) {
            $out[(string) $r['setting_key']] = Db::decodeJson((string) $r['value_json']);
        }
        Response::json(['settings' => $out]);
    }

    public static function saveSetting(Request $req): void
    {
        $admin = $req->attributes['user'];
        $key = Validator::string($req->param('key', (string) $req->input('key', 'site')), 2, 120) ?? 'site';
        $value = $req->input('value');
        if (!is_array($value)) {
            Response::error('VALIDATION_ERROR', 'Setting value must be an object/array.', 422);
            return;
        }
        Db::execute(
            'INSERT INTO settings (setting_key, value_json, value_type) VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE value_json = VALUES(value_json)',
            [$key, Db::encodeJson($value), 'json']
        );
        AuditService::log((string) $admin['email'], (string) $admin['id'], (string) $admin['role'], 'setting.updated', $key, null, null, $req);
        Response::json(['ok' => true]);
    }
}
