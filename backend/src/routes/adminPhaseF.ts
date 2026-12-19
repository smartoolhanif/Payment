import { Router } from 'express';
import type { DbInstance } from '../../db/index.js';
import { requireAdmin, requireCookieAuth, requirePermission } from '../middleware/auth.js';

export function buildAdminPhaseFRouter(db: DbInstance): Router {
  const router = Router();
  router.use(requireCookieAuth, requireAdmin);

  const writeAudit = (actor: string, actorId: string | undefined, action: string, target: string, after?: unknown) => {
    db.prepare(
      `INSERT INTO audit_logs (id, actor, actor_id, actor_role, action, target, after_json)
       VALUES (?, ?, ?, 'admin', ?, ?, ?)`,
    ).run(`aud_${Date.now()}_${Math.floor(Math.random() * 1000)}`, actor, actorId ?? null, action, target, after ? JSON.stringify(after) : null);
  };

  // --- Site Content CMS (versioned) ---
  router.get('/content', requirePermission(db, 'content.edit'), (_req, res) => {
    const latest = db.prepare('SELECT * FROM site_content ORDER BY version DESC LIMIT 1').get();
    const history = db.prepare('SELECT id, version, note, updated_by, created_at FROM site_content ORDER BY version DESC LIMIT 20').all();
    res.json({ latest: latest ?? null, history });
  });

  router.post('/content', requirePermission(db, 'content.edit'), (req, res) => {
    const maxRow = db.prepare('SELECT COALESCE(MAX(version), 0) as v FROM site_content').get() as { v: number };
    const nextVersion = maxRow.v + 1;
    const id = `cnt_${Date.now()}`;
    const note = String(req.body?.note ?? `Revision v${nextVersion}`);
    db.prepare('INSERT INTO site_content (id, version, data_json, note, updated_by) VALUES (?, ?, ?, ?, ?)').run(
      id,
      nextVersion,
      JSON.stringify(req.body?.data ?? {}),
      note,
      req.authUser!.email,
    );
    writeAudit(req.authUser!.email, req.authUser!.id, 'content.publish', `v${nextVersion}`, { note });
    res.status(201).json({ id, version: nextVersion });
  });

  // --- Announcements ---
  router.get('/announcements', requirePermission(db, 'campaigns.manage'), (_req, res) => {
    res.json({ items: db.prepare('SELECT * FROM announcements ORDER BY created_at DESC').all() });
  });

  router.post('/announcements', requirePermission(db, 'campaigns.manage'), (req, res) => {
    const a = req.body as Record<string, unknown>;
    const id = String(a.id ?? `ann_${Date.now()}`);
    db.prepare(
      `INSERT INTO announcements (id, title, message, placement, audience, tone, link_url, dismissible, active, starts_at, ends_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET title=excluded.title, message=excluded.message, placement=excluded.placement,
       audience=excluded.audience, tone=excluded.tone, link_url=excluded.link_url, dismissible=excluded.dismissible,
       active=excluded.active, starts_at=excluded.starts_at, ends_at=excluded.ends_at`,
    ).run(
      id,
      String(a.title ?? ''),
      String(a.message ?? ''),
      String(a.placement ?? 'topbar'),
      String(a.audience ?? 'all'),
      String(a.tone ?? 'indigo'),
      String(a.linkUrl ?? ''),
      a.dismissible ? 1 : 0,
      a.active ? 1 : 0,
      a.startsAt ? String(a.startsAt) : null,
      a.endsAt ? String(a.endsAt) : null,
    );
    writeAudit(req.authUser!.email, req.authUser!.id, 'announcement.save', String(a.title ?? id));
    res.json({ ok: true, id });
  });

  router.delete('/announcements/:id', requirePermission(db, 'campaigns.manage'), (req, res) => {
    db.prepare('DELETE FROM announcements WHERE id = ?').run(req.params.id);
    writeAudit(req.authUser!.email, req.authUser!.id, 'announcement.delete', req.params.id);
    res.json({ ok: true });
  });

  // --- Campaigns ---
  router.get('/campaigns', requirePermission(db, 'campaigns.manage'), (_req, res) => {
    res.json({ items: db.prepare('SELECT * FROM campaigns ORDER BY created_at DESC').all() });
  });

  router.post('/campaigns', requirePermission(db, 'campaigns.manage'), (req, res) => {
    const c = req.body as Record<string, unknown>;
    const id = `cmp_${Date.now()}`;
    const recipients = (db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'user' AND deleted_at IS NULL").get() as { c: number }).c;
    const status = c.sendNow ? 'sent' : c.scheduledAt ? 'scheduled' : 'draft';
    db.prepare(
      `INSERT INTO campaigns (id, name, channel, segment, subject, body, status, recipient_count, delivered_count, scheduled_at, sent_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      String(c.name ?? 'Campaign'),
      String(c.channel ?? 'email'),
      String(c.segment ?? 'all'),
      String(c.subject ?? ''),
      String(c.body ?? ''),
      status,
      recipients,
      status === 'sent' ? recipients : 0,
      c.scheduledAt ? String(c.scheduledAt) : null,
      status === 'sent' ? new Date().toISOString() : null,
    );
    writeAudit(req.authUser!.email, req.authUser!.id, 'campaign.create', String(c.name ?? id), { status, recipients });
    res.status(201).json({ ok: true, id, status, recipients });
  });

  // --- Email Templates ---
  router.get('/templates', requirePermission(db, 'templates.manage'), (_req, res) => {
    res.json({ items: db.prepare('SELECT * FROM email_templates ORDER BY name ASC').all() });
  });

  router.put('/templates/:key', requirePermission(db, 'templates.manage'), (req, res) => {
    const t = req.body as Record<string, unknown>;
    db.prepare(
      `INSERT INTO email_templates (key, name, subject, html_body, text_body, variables_json, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET subject=excluded.subject, html_body=excluded.html_body,
       text_body=excluded.text_body, updated_at=datetime('now')`,
    ).run(req.params.key, String(t.name ?? req.params.key), String(t.subject ?? ''), String(t.htmlBody ?? ''), String(t.textBody ?? ''), JSON.stringify(t.variables ?? []));
    writeAudit(req.authUser!.email, req.authUser!.id, 'template.update', req.params.key);
    res.json({ ok: true });
  });

  // --- Notifications ---
  router.post('/notifications/push', requirePermission(db, 'campaigns.manage'), (req, res) => {
    const { userId, title, body, type } = req.body as { userId?: string; title: string; body: string; type?: string };
    const targets = userId
      ? [{ id: userId }]
      : (db.prepare("SELECT id FROM users WHERE role = 'user' AND deleted_at IS NULL").all() as Array<{ id: string }>);
    const stmt = db.prepare('INSERT INTO notifications (id, user_id, title, body, type) VALUES (?, ?, ?, ?, ?)');
    for (const t of targets) {
      stmt.run(`ntf_${Date.now()}_${Math.floor(Math.random() * 10000)}`, t.id, title, body, type ?? 'plan');
    }
    writeAudit(req.authUser!.email, req.authUser!.id, 'notification.push', `${targets.length} recipient(s)`, { title });
    res.status(201).json({ ok: true, count: targets.length });
  });

  // --- Support Tickets ---
  router.get('/tickets', requirePermission(db, 'tickets.manage'), (_req, res) => {
    const items = db.prepare('SELECT t.*, u.name as user_name, u.email as user_email FROM tickets t JOIN users u ON u.id = t.user_id ORDER BY t.created_at DESC').all();
    res.json({ items });
  });

  router.post('/tickets/:id/reply', requirePermission(db, 'tickets.manage'), (req, res) => {
    const { body, role, status } = req.body as { body: string; role?: 'admin' | 'note'; status?: string };
    const msgId = `tm_${Date.now()}`;
    db.prepare('INSERT INTO ticket_messages (id, ticket_id, sender_name, sender_role, body) VALUES (?, ?, ?, ?, ?)').run(
      msgId,
      req.params.id,
      req.authUser!.email,
      role ?? 'admin',
      body,
    );
    if (status) {
      db.prepare('UPDATE tickets SET status = ? WHERE id = ?').run(status, req.params.id);
    }
    writeAudit(req.authUser!.email, req.authUser!.id, 'ticket.reply', req.params.id, { role: role ?? 'admin' });
    res.status(201).json({ ok: true, id: msgId });
  });

  return router;
}
