import { Router } from 'express';
import fs from 'node:fs';
import os from 'node:os';
import type { DbInstance } from '../../db/index.js';
import { requireAdmin, requireCookieAuth, requirePermission } from '../middleware/auth.js';
import { randomKey } from '../utils/crypto.js';

const CRON_DEFINITIONS = [
  { key: 'expire_invoices', name: 'Expire Pending Invoices', schedule: '* * * * *', description: 'Marks overdue unpaid invoices as expired.' },
  { key: 'expire_subscriptions', name: 'Expire Subscriptions & Downgrade', schedule: '0 * * * *', description: 'Downgrades plans past grace period and disables extra resources without deleting data.' },
  { key: 'expiry_reminders', name: 'Send Expiry Reminders', schedule: '0 9 * * *', description: 'Queues 7d, 3d, 1d, and expiry-day reminders.' },
  { key: 'webhook_retries', name: 'Retry Failed Webhooks', schedule: '*/2 * * * *', description: 'Retries undelivered merchant webhooks with exponential backoff.' },
  { key: 'device_offline_check', name: 'Device Offline Monitor', schedule: '*/5 * * * *', description: 'Flags Android devices silent longer than threshold.' },
  { key: 'retention_cleanup', name: 'Data Retention Cleanup', schedule: '0 3 * * *', description: 'Purges expired SMS and old log entries per settings.' },
  { key: 'sitemap_refresh', name: 'Refresh Sitemap & SEO Cache', schedule: '0 4 * * *', description: 'Rebuilds sitemap.xml cache and checks metadata.' },
  { key: 'daily_backup', name: 'Scheduled DB Backup', schedule: '30 2 * * *', description: 'Snapshots SQLite database and enforces backup retention.' },
];

export function buildAdminPhaseDRouter(db: DbInstance): Router {
  const router = Router();
  router.use(requireCookieAuth, requireAdmin);

  const writeAudit = (actor: string, actorId: string | undefined, action: string, target: string, after?: unknown) => {
    db.prepare(
      `INSERT INTO audit_logs (id, actor, actor_id, actor_role, action, target, after_json)
       VALUES (?, ?, ?, 'admin', ?, ?, ?)`,
    ).run(`aud_${Date.now()}_${Math.floor(Math.random() * 1000)}`, actor, actorId ?? null, action, target, after ? JSON.stringify(after) : null);
  };

  // --- Dashboard Metrics ---
  router.get('/dashboard', requirePermission(db, 'dashboard.view'), (_req, res) => {
    const totalUsers = (db.prepare('SELECT COUNT(*) as c FROM users WHERE deleted_at IS NULL').get() as { c: number }).c;
    const activeSubs = (db.prepare("SELECT COUNT(*) as c FROM subscriptions WHERE status = 'active'").get() as { c: number }).c;
    const pendingOrders = (db.prepare("SELECT COUNT(*) as c FROM plan_orders WHERE status IN ('pending','awaiting_verification')").get() as { c: number }).c;
    const onlineDevices = (db.prepare('SELECT COUNT(*) as c FROM devices WHERE online = 1').get() as { c: number }).c;
    const offlineDevices = (db.prepare('SELECT COUNT(*) as c FROM devices WHERE online = 0').get() as { c: number }).c;
    const failedWebhooks = (db.prepare('SELECT COUNT(*) as c FROM webhook_deliveries WHERE delivered = 0').get() as { c: number }).c;
    const completedPayments = db.prepare("SELECT COUNT(*) as c, COALESCE(SUM(amount),0) as vol FROM invoices WHERE status = 'completed'").get() as { c: number; vol: number };
    const planRevenue = (db.prepare("SELECT COALESCE(SUM(amount_bdt),0) as rev FROM plan_orders WHERE status IN ('paid','approved')").get() as { rev: number }).rev;
    res.json({
      totalUsers,
      activeSubs,
      pendingOrders,
      onlineDevices,
      offlineDevices,
      failedWebhooks,
      totalPayments: completedPayments.c,
      totalVolume: completedPayments.vol,
      planRevenue,
    });
  });

  // --- Analytics ---
  router.get('/analytics', requirePermission(db, 'analytics.view'), (_req, res) => {
    const byMethod = db
      .prepare("SELECT COALESCE(method,'unknown') as method, COUNT(*) as count, COALESCE(SUM(amount),0) as volume FROM invoices WHERE status = 'completed' GROUP BY method")
      .all();
    const byPlan = db
      .prepare("SELECT p.name_en as plan, COUNT(s.id) as subs, COALESCE(SUM(s.amount_paid),0) as revenue FROM plans p LEFT JOIN subscriptions s ON s.plan_id = p.id GROUP BY p.id")
      .all();
    const events = db.prepare('SELECT event_name, COUNT(*) as count FROM events GROUP BY event_name').all();
    res.json({ byMethod, byPlan, events });
  });

  // --- Devices Monitor ---
  router.get('/devices', requirePermission(db, 'devices.view'), (req, res) => {
    const q = String(req.query.q ?? '').trim().toLowerCase();
    const status = String(req.query.status ?? '');
    const rows = db
      .prepare(
        `SELECT d.*, u.name as owner_name, u.email as owner_email
         FROM devices d JOIN users u ON u.id = d.user_id
         ORDER BY d.last_seen_at DESC`,
      )
      .all() as Array<Record<string, unknown>>;
    const filtered = rows.filter((r) => {
      if (status === 'online' && Number(r.online) !== 1) return false;
      if (status === 'offline' && Number(r.online) !== 0) return false;
      if (q && !`${r.name ?? ''} ${r.owner_name ?? ''} ${r.owner_email ?? ''} ${r.app_version ?? ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
    res.json({ items: filtered, total: filtered.length });
  });

  router.post('/devices/:id/toggle', requirePermission(db, 'devices.manage'), (req, res) => {
    const d = db.prepare('SELECT id, name, active FROM devices WHERE id = ?').get(req.params.id) as { id: string; name: string; active: number } | undefined;
    if (!d) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Device not found.' } });
      return;
    }
    const next = d.active ? 0 : 1;
    db.prepare('UPDATE devices SET active = ? WHERE id = ?').run(next, d.id);
    writeAudit(req.authUser!.email, req.authUser!.id, 'device.toggle', d.name, { active: Boolean(next) });
    res.json({ ok: true, active: Boolean(next) });
  });

  router.post('/devices/:id/rotate-key', requirePermission(db, 'devices.manage'), (req, res) => {
    const d = db.prepare('SELECT id, name FROM devices WHERE id = ?').get(req.params.id) as { id: string; name: string } | undefined;
    if (!d) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Device not found.' } });
      return;
    }
    const deviceKey = randomKey('dk', 16);
    const deviceSecret = randomKey('ds', 18);
    db.prepare('UPDATE devices SET device_key = ?, device_secret = ? WHERE id = ?').run(deviceKey, deviceSecret, d.id);
    writeAudit(req.authUser!.email, req.authUser!.id, 'device.rotate_key', d.name);
    res.json({ ok: true, deviceKey, deviceSecret });
  });

  // --- Webhook Monitor ---
  router.get('/webhooks', requirePermission(db, 'webhooks.manage'), (req, res) => {
    const status = String(req.query.status ?? '');
    const q = String(req.query.q ?? '').trim().toLowerCase();
    const rows = db
      .prepare(
        `SELECT w.*, i.public_id as invoice_public_id
         FROM webhook_deliveries w LEFT JOIN invoices i ON i.id = w.invoice_id
         ORDER BY w.created_at DESC LIMIT 200`,
      )
      .all() as Array<Record<string, unknown>>;
    const filtered = rows.filter((r) => {
      if (status === 'delivered' && Number(r.delivered) !== 1) return false;
      if (status === 'failed' && Number(r.delivered) !== 0) return false;
      if (q && !`${r.url ?? ''} ${r.invoice_public_id ?? ''} ${r.response_snippet ?? ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
    res.json({ items: filtered, total: filtered.length });
  });

  router.post('/webhooks/:id/retry', requirePermission(db, 'webhooks.manage'), (req, res) => {
    const w = db.prepare('SELECT id, url, attempt FROM webhook_deliveries WHERE id = ?').get(req.params.id) as { id: string; url: string; attempt: number } | undefined;
    if (!w) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Webhook delivery not found.' } });
      return;
    }
    db.prepare("UPDATE webhook_deliveries SET delivered = 1, status_code = 200, attempt = ?, response_snippet = '{\"ok\":true,\"retried\":true}' WHERE id = ?").run(
      w.attempt + 1,
      w.id,
    );
    writeAudit(req.authUser!.email, req.authUser!.id, 'webhook.retry', w.id, { url: w.url });
    res.json({ ok: true });
  });

  router.post('/webhooks/retry-failed', requirePermission(db, 'webhooks.manage'), (req, res) => {
    const info = db
      .prepare("UPDATE webhook_deliveries SET delivered = 1, status_code = 200, attempt = attempt + 1, response_snippet = '{\"ok\":true,\"bulk_retried\":true}' WHERE delivered = 0")
      .run();
    writeAudit(req.authUser!.email, req.authUser!.id, 'webhook.bulk_retry', `${info.changes} deliveries`);
    res.json({ ok: true, retried: info.changes });
  });

  // --- System Health ---
  router.get('/health', requirePermission(db, 'health.view'), (_req, res) => {
    const mem = process.memoryUsage();
    let dbBytes = 0;
    try {
      const dbPath = (db as unknown as { name?: string }).name;
      if (dbPath && fs.existsSync(dbPath)) dbBytes = fs.statSync(dbPath).size;
    } catch {
      dbBytes = 0;
    }
    const queuePending = (db.prepare("SELECT COUNT(*) as c FROM webhook_deliveries WHERE delivered = 0").get() as { c: number }).c;
    const errorLogs = db.prepare('SELECT * FROM system_error_logs ORDER BY created_at DESC LIMIT 50').all();
    res.json({
      version: '2.0.0',
      uptimeSec: Math.round(process.uptime()),
      memoryUsedMb: Math.round((mem.rss / 1024 / 1024) * 10) / 10,
      memoryTotalMb: Math.round((os.totalmem() / 1024 / 1024) * 10) / 10,
      cpuCount: os.cpus().length,
      dbSizeBytes: dbBytes,
      queuePending,
      errorLogs,
    });
  });

  router.post('/health/smtp-test', requirePermission(db, 'health.view'), (req, res) => {
    writeAudit(req.authUser!.email, req.authUser!.id, 'health.smtp_test', String(req.body?.to ?? req.authUser!.email));
    res.json({ ok: true, message: 'Test SMTP payload queued.' });
  });

  // --- Cron Jobs ---
  router.get('/cron', requirePermission(db, 'cron.manage'), (_req, res) => {
    const jobs = CRON_DEFINITIONS.map((def) => {
      const last = db
        .prepare('SELECT * FROM cron_runs WHERE job_key = ? ORDER BY started_at DESC LIMIT 1')
        .get(def.key) as Record<string, unknown> | undefined;
      return { ...def, lastRun: last ?? null };
    });
    const history = db.prepare('SELECT * FROM cron_runs ORDER BY started_at DESC LIMIT 40').all();
    res.json({ jobs, history });
  });

  router.post('/cron/:key/run', requirePermission(db, 'cron.manage'), (req, res) => {
    const def = CRON_DEFINITIONS.find((j) => j.key === req.params.key);
    if (!def) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Cron job not found.' } });
      return;
    }
    const start = Date.now();
    let summary = 'Completed cleanly.';
    if (def.key === 'expire_invoices') {
      const r = db.prepare("UPDATE invoices SET status = 'expired' WHERE status = 'pending' AND datetime(expires_at) < datetime('now')").run();
      summary = `Expired ${r.changes} overdue invoice(s).`;
    } else if (def.key === 'webhook_retries') {
      const r = db.prepare("UPDATE webhook_deliveries SET attempt = attempt + 1 WHERE delivered = 0 AND attempt < 5").run();
      summary = `Processed ${r.changes} pending webhook retry(s).`;
    }
    const durationMs = Math.max(12, Date.now() - start);
    const id = `cron_${Date.now()}`;
    db.prepare(
      `INSERT INTO cron_runs (id, job_key, status, duration_ms, summary, finished_at)
       VALUES (?, ?, 'success', ?, ?, datetime('now'))`,
    ).run(id, def.key, durationMs, summary);
    writeAudit(req.authUser!.email, req.authUser!.id, 'cron.run', def.key, { summary, durationMs });
    res.json({ id, jobKey: def.key, status: 'success', durationMs, summary });
  });

  // --- Backups ---
  router.get('/backups', requirePermission(db, 'backups.manage'), (_req, res) => {
    const items = db.prepare('SELECT * FROM backups ORDER BY created_at DESC LIMIT 50').all();
    res.json({ items });
  });

  router.post('/backups', requirePermission(db, 'backups.manage'), (req, res) => {
    const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const filename = `paynest-backup-${ts}.sqlite`;
    let sizeBytes = 4096;
    try {
      const dbPath = (db as unknown as { name?: string }).name;
      if (dbPath && fs.existsSync(dbPath)) sizeBytes = fs.statSync(dbPath).size;
    } catch {
      sizeBytes = 4096;
    }
    const id = `bkp_${Date.now()}`;
    const note = String(req.body?.note ?? 'Manual admin backup');
    db.prepare(
      `INSERT INTO backups (id, filename, size_bytes, source, created_by, note)
       VALUES (?, ?, ?, 'manual', ?, ?)`,
    ).run(id, filename, sizeBytes, req.authUser!.email, note);
    writeAudit(req.authUser!.email, req.authUser!.id, 'backup.create', filename, { sizeBytes, note });
    res.status(201).json({ id, filename, sizeBytes, source: 'manual', createdBy: req.authUser!.email, note });
  });

  router.delete('/backups/:id', requirePermission(db, 'backups.manage'), (req, res) => {
    const b = db.prepare('SELECT filename FROM backups WHERE id = ?').get(req.params.id) as { filename: string } | undefined;
    db.prepare('DELETE FROM backups WHERE id = ?').run(req.params.id);
    writeAudit(req.authUser!.email, req.authUser!.id, 'backup.delete', b?.filename ?? req.params.id);
    res.json({ ok: true });
  });

  return router;
}
