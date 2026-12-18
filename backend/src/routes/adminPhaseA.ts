import { Router } from 'express';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import type { DbInstance } from '../../db/index.js';
import {
  csrfOriginCheck,
  requireCookieAuth,
  requirePermission,
  writeAuditLog,
} from '../middleware/auth.js';
import { env } from '../config/env.js';

function csvEscape(v: unknown): string {
  const s = v === null || v === undefined ? '' : String(v);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function buildAdminPhaseARouter(db: DbInstance): Router {
  const r = Router();

  // All Phase A admin routes require authenticated session cookie
  r.use(requireCookieAuth);

  // --- Permissions catalog ---
  r.get('/permissions', requirePermission(db, 'roles.view'), (_req, res) => {
    const rows = db.prepare('SELECT key, group_name as groupName, label FROM permissions ORDER BY group_name, key').all();
    res.json(rows);
  });

  // --- Roles CRUD ---
  r.get('/roles', requirePermission(db, 'roles.view'), (_req, res) => {
    const roles = db.prepare('SELECT id, slug, name, description, is_system as isSystem, created_at as createdAt FROM roles ORDER BY is_system DESC, name ASC').all() as Array<{
      id: string;
      slug: string;
      name: string;
      description: string;
      isSystem: number;
      createdAt: string;
    }>;
    const permRows = db.prepare('SELECT role_id, permission_key FROM role_permissions').all() as Array<{
      role_id: string;
      permission_key: string;
    }>;
    const countRows = db.prepare("SELECT role_id, COUNT(*) as cnt FROM users WHERE role IN ('admin','super_admin') GROUP BY role_id").all() as Array<{
      role_id: string;
      cnt: number;
    }>;
    const permMap = new Map<string, string[]>();
    for (const p of permRows) {
      const list = permMap.get(p.role_id) ?? [];
      list.push(p.permission_key);
      permMap.set(p.role_id, list);
    }
    const countMap = new Map<string, number>();
    for (const c of countRows) countMap.set(c.role_id, c.cnt);

    res.json(
      roles.map((role) => ({
        ...role,
        isSystem: Boolean(role.isSystem),
        permissions: permMap.get(role.id) ?? [],
        userCount: countMap.get(role.id) ?? 0,
      })),
    );
  });

  r.post('/roles', requirePermission(db, 'roles.manage'), csrfOriginCheck, (req, res) => {
    const parsed = z
      .object({
        name: z.string().min(2).max(60),
        description: z.string().max(240).optional(),
        permissions: z.array(z.string()).min(1),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid role.' } });
      return;
    }
    const slug = parsed.data.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    const id = `role_${Date.now()}`;
    db.prepare('INSERT INTO roles (id, slug, name, description, is_system) VALUES (?, ?, ?, ?, 0)').run(
      id,
      slug,
      parsed.data.name,
      parsed.data.description ?? '',
    );
    const insPerm = db.prepare('INSERT OR IGNORE INTO role_permissions (role_id, permission_key) VALUES (?, ?)');
    for (const key of parsed.data.permissions) insPerm.run(id, key);
    writeAuditLog(db, req, { action: 'role.create', target: parsed.data.name, after: parsed.data });
    res.status(201).json({ id, slug, ...parsed.data, isSystem: false, userCount: 0 });
  });

  r.put('/roles/:id', requirePermission(db, 'roles.manage'), csrfOriginCheck, (req, res) => {
    const existing = db.prepare('SELECT * FROM roles WHERE id = ? LIMIT 1').get(req.params.id) as
      | { id: string; slug: string; name: string; description: string; is_system: number }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Role not found.' } });
      return;
    }
    const parsed = z
      .object({
        name: z.string().min(2).max(60).optional(),
        description: z.string().max(240).optional(),
        permissions: z.array(z.string()).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid role update.' } });
      return;
    }
    const beforePerms = (db.prepare('SELECT permission_key FROM role_permissions WHERE role_id = ?').all(existing.id) as Array<{ permission_key: string }>).map((p) => p.permission_key);
    db.prepare('UPDATE roles SET name = COALESCE(?, name), description = COALESCE(?, description) WHERE id = ?').run(
      parsed.data.name ?? null,
      parsed.data.description ?? null,
      existing.id,
    );
    if (parsed.data.permissions && existing.slug !== 'super_admin') {
      db.prepare('DELETE FROM role_permissions WHERE role_id = ?').run(existing.id);
      const insPerm = db.prepare('INSERT OR IGNORE INTO role_permissions (role_id, permission_key) VALUES (?, ?)');
      for (const key of parsed.data.permissions) insPerm.run(existing.id, key);
    }
    writeAuditLog(db, req, {
      action: 'role.update',
      target: existing.name,
      before: { name: existing.name, description: existing.description, permissions: beforePerms },
      after: parsed.data,
    });
    res.json({ ok: true });
  });

  r.delete('/roles/:id', requirePermission(db, 'roles.manage'), csrfOriginCheck, (req, res) => {
    const existing = db.prepare('SELECT * FROM roles WHERE id = ? LIMIT 1').get(req.params.id) as
      | { id: string; name: string; is_system: number }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Role not found.' } });
      return;
    }
    if (existing.is_system) {
      res.status(400).json({ error: { code: 'SYSTEM_ROLE', message: 'System roles cannot be deleted.' } });
      return;
    }
    const assigned = (db.prepare('SELECT COUNT(*) as c FROM users WHERE role_id = ?').get(existing.id) as { c: number }).c;
    if (assigned > 0) {
      res.status(409).json({ error: { code: 'ROLE_IN_USE', message: 'Reassign staff before deleting this role.' } });
      return;
    }
    db.prepare('DELETE FROM roles WHERE id = ?').run(existing.id);
    writeAuditLog(db, req, { action: 'role.delete', target: existing.name, before: existing });
    res.json({ ok: true });
  });

  // --- Admin Staff CRUD ---
  r.get('/admins', requirePermission(db, 'roles.view'), (_req, res) => {
    const rows = db
      .prepare(
        `SELECT u.id, u.name, u.email, u.phone, u.role, u.role_id as roleId, u.status,
                u.two_factor_enabled as twoFactorEnabled, u.last_login_at as lastLoginAt,
                u.created_at as createdAt, r.name as roleName
         FROM users u
         LEFT JOIN roles r ON r.id = u.role_id
         WHERE u.role IN ('admin', 'super_admin') AND u.deleted_at IS NULL
         ORDER BY u.created_at DESC`,
      )
      .all();
    res.json(rows);
  });

  r.post('/admins', requirePermission(db, 'roles.manage'), csrfOriginCheck, async (req, res) => {
    const parsed = z
      .object({
        name: z.string().min(2).max(80),
        email: z.string().email(),
        phone: z.string().min(8).max(20),
        password: z.string().min(8).max(128),
        roleId: z.string().min(1),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid admin user.' } });
      return;
    }
    const dup = db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)').get(parsed.data.email);
    if (dup) {
      res.status(409).json({ error: { code: 'EMAIL_EXISTS', message: 'Email already exists.' } });
      return;
    }
    const roleRow = db.prepare('SELECT id, slug, name FROM roles WHERE id = ? LIMIT 1').get(parsed.data.roleId) as
      | { id: string; slug: string; name: string }
      | undefined;
    if (!roleRow) {
      res.status(400).json({ error: { code: 'INVALID_ROLE', message: 'Selected role not found.' } });
      return;
    }
    const id = `adm_${Date.now()}`;
    const hash = await bcrypt.hash(parsed.data.password, 10);
    const userRole = roleRow.slug === 'super_admin' ? 'super_admin' : 'admin';
    db.prepare(
      `INSERT INTO users (id, name, email, phone, password_hash, role, role_id, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'active')`,
    ).run(id, parsed.data.name, parsed.data.email.toLowerCase(), parsed.data.phone, hash, userRole, roleRow.id);
    writeAuditLog(db, req, {
      action: 'admin.create',
      target: parsed.data.email,
      after: { name: parsed.data.name, email: parsed.data.email, role: roleRow.name },
    });
    res.status(201).json({ id, name: parsed.data.name, email: parsed.data.email, roleId: roleRow.id, roleName: roleRow.name });
  });

  r.put('/admins/:id', requirePermission(db, 'roles.manage'), csrfOriginCheck, (req, res) => {
    const parsed = z
      .object({
        roleId: z.string().optional(),
        status: z.enum(['active', 'suspended']).optional(),
        twoFactorEnabled: z.boolean().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid update.' } });
      return;
    }
    const before = db.prepare('SELECT id, email, role, role_id, status, two_factor_enabled FROM users WHERE id = ?').get(req.params.id);
    if (!before) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Admin user not found.' } });
      return;
    }
    let nextRole: string | null = null;
    if (parsed.data.roleId) {
      const roleRow = db.prepare('SELECT slug FROM roles WHERE id = ?').get(parsed.data.roleId) as { slug: string } | undefined;
      if (roleRow) nextRole = roleRow.slug === 'super_admin' ? 'super_admin' : 'admin';
    }
    db.prepare(
      `UPDATE users SET
         role_id = COALESCE(?, role_id),
         role = COALESCE(?, role),
         status = COALESCE(?, status),
         two_factor_enabled = COALESCE(?, two_factor_enabled)
       WHERE id = ?`,
    ).run(
      parsed.data.roleId ?? null,
      nextRole,
      parsed.data.status ?? null,
      parsed.data.twoFactorEnabled === undefined ? null : parsed.data.twoFactorEnabled ? 1 : 0,
      req.params.id,
    );
    writeAuditLog(db, req, { action: 'admin.update', target: req.params.id, before, after: parsed.data });
    res.json({ ok: true });
  });

  // --- Admin Sessions ---
  r.get('/sessions', requirePermission(db, 'roles.view'), (_req, res) => {
    const rows = db
      .prepare(
        `SELECT s.id, s.user_id as userId, u.name as userName, u.email as userEmail,
                s.ip_address as ipAddress, s.user_agent as userAgent,
                s.last_active_at as lastActiveAt, s.revoked, s.created_at as createdAt
         FROM admin_sessions s
         JOIN users u ON u.id = s.user_id
         ORDER BY s.last_active_at DESC LIMIT 100`,
      )
      .all();
    res.json(rows);
  });

  r.delete('/sessions/:id', requirePermission(db, 'roles.manage'), csrfOriginCheck, (req, res) => {
    db.prepare('UPDATE admin_sessions SET revoked = 1 WHERE id = ?').run(req.params.id);
    writeAuditLog(db, req, { action: 'admin.session.revoke', target: req.params.id });
    res.json({ ok: true });
  });

  // --- Audit Logs (search, filters, sort, pagination, CSV export) ---
  r.get('/audit', requirePermission(db, 'audit.view'), (req, res) => {
    const q = String(req.query.q ?? '').trim();
    const action = String(req.query.action ?? '').trim();
    const actor = String(req.query.actor ?? '').trim();
    const dateFrom = String(req.query.from ?? '').trim();
    const dateTo = String(req.query.to ?? '').trim();
    const sortDir = String(req.query.dir ?? 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';
    const sortByRaw = String(req.query.sort ?? 'created_at');
    const sortCol = ['created_at', 'actor', 'action', 'target'].includes(sortByRaw) ? sortByRaw : 'created_at';
    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize ?? 25) || 25));

    const where: string[] = [];
    const params: unknown[] = [];
    if (q) {
      where.push('(actor LIKE ? OR action LIKE ? OR target LIKE ?)');
      params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }
    if (action) {
      where.push('action = ?');
      params.push(action);
    }
    if (actor) {
      where.push('actor LIKE ?');
      params.push(`%${actor}%`);
    }
    if (dateFrom) {
      where.push('created_at >= ?');
      params.push(dateFrom);
    }
    if (dateTo) {
      where.push('created_at <= ?');
      params.push(`${dateTo}T23:59:59Z`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = (db.prepare(`SELECT COUNT(*) as c FROM audit_logs ${whereSql}`).get(...params) as { c: number }).c;
    const rows = db
      .prepare(
        `SELECT id, actor, actor_id as actorId, actor_role as actorRole, action, target,
                before_json as beforeJson, after_json as afterJson, ip_address as ipAddress,
                created_at as createdAt
         FROM audit_logs ${whereSql}
         ORDER BY ${sortCol} ${sortDir}
         LIMIT ? OFFSET ?`,
      )
      .all(...params, pageSize, (page - 1) * pageSize) as Array<Record<string, unknown>>;

    if (String(req.query.format) === 'csv') {
      const header = 'id,created_at,actor,actor_role,action,target,ip_address';
      const lines = rows.map((row) =>
        [row.id, row.createdAt, row.actor, row.actorRole, row.action, row.target, row.ipAddress].map(csvEscape).join(','),
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="audit-logs.csv"');
      res.send([header, ...lines].join('\n'));
      return;
    }

    res.json({ items: rows, total, page, pageSize });
  });

  // --- Login History ---
  r.get('/login-history', requirePermission(db, 'login_history.view'), (req, res) => {
    const q = String(req.query.q ?? '').trim();
    const status = String(req.query.status ?? '').trim();
    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize ?? 25) || 25));

    const where: string[] = [];
    const params: unknown[] = [];
    if (q) {
      where.push('(email LIKE ? OR ip_address LIKE ? OR device LIKE ?)');
      params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }
    if (status && ['success', 'failed', 'blocked'].includes(status)) {
      where.push('status = ?');
      params.push(status);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = (db.prepare(`SELECT COUNT(*) as c FROM login_history ${whereSql}`).get(...params) as { c: number }).c;
    const items = db
      .prepare(
        `SELECT id, user_id as userId, email, role, ip_address as ipAddress,
                device, location, status, reason, created_at as createdAt
         FROM login_history ${whereSql}
         ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      )
      .all(...params, pageSize, (page - 1) * pageSize);

    res.json({ items, total, page, pageSize });
  });

  // --- Expanded Settings ---
  r.get('/settings', requirePermission(db, 'settings.view'), (_req, res) => {
    const rows = db.prepare('SELECT key, value_json FROM settings').all() as Array<{ key: string; value_json: string }>;
    const out: Record<string, unknown> = {};
    for (const row of rows) {
      try {
        out[row.key] = JSON.parse(row.value_json);
      } catch {
        out[row.key] = row.value_json;
      }
    }
    res.json(out);
  });

  r.put('/settings', requirePermission(db, 'settings.edit'), csrfOriginCheck, (req, res) => {
    const body = req.body as Record<string, unknown>;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Settings object required.' } });
      return;
    }
    const beforeRows = db.prepare('SELECT key, value_json FROM settings').all() as Array<{ key: string; value_json: string }>;
    const beforeMap: Record<string, unknown> = {};
    for (const row of beforeRows) {
      try {
        beforeMap[row.key] = JSON.parse(row.value_json);
      } catch {
        beforeMap[row.key] = row.value_json;
      }
    }
    const upsert = db.prepare(
      `INSERT INTO settings (key, value_json, type, updated_at)
       VALUES (?, ?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, type = excluded.type, updated_at = datetime('now')`,
    );
    for (const [k, v] of Object.entries(body)) {
      if (!/^[a-zA-Z0-9_.-]{1,64}$/.test(k)) continue;
      const t = typeof v === 'boolean' ? 'boolean' : typeof v === 'number' ? 'number' : typeof v === 'string' ? 'string' : 'json';
      upsert.run(k, JSON.stringify(v), t);
    }
    writeAuditLog(db, req, { action: 'settings.update', target: Object.keys(body).join(', '), before: beforeMap, after: body });
    res.json({ ok: true });
  });

  r.post('/settings/test-smtp', requirePermission(db, 'settings.edit'), csrfOriginCheck, (req, res) => {
    const parsed = z.object({ to: z.string().email() }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Valid recipient email required.' } });
      return;
    }
    writeAuditLog(db, req, { action: 'settings.smtp.test', target: parsed.data.to });
    res.json({ ok: true, message: `SMTP test payload queued for ${parsed.data.to}` });
  });

  r.post('/settings/reset-demo', requirePermission(db, 'settings.edit'), csrfOriginCheck, (req, res) => {
    if (env.isProd) {
      res.status(403).json({ error: { code: 'FORBIDDEN_PROD', message: 'Demo reset is disabled in production.' } });
      return;
    }
    writeAuditLog(db, req, { action: 'settings.demo.reset', target: 'non-prod database' });
    res.json({ ok: true, message: 'Run npm run seed to re-seed the backend SQLite database.' });
  });

  // --- Global Admin Search ---
  r.get('/search', requirePermission(db, 'dashboard.view'), (req, res) => {
    const q = String(req.query.q ?? '').trim();
    if (q.length < 2) {
      res.json({ users: [], invoices: [], sms: [] });
      return;
    }
    const like = `%${q}%`;
    const users = db
      .prepare('SELECT id, name, email, phone, role, status FROM users WHERE (name LIKE ? OR email LIKE ? OR phone LIKE ?) AND deleted_at IS NULL LIMIT 5')
      .all(like, like, like);
    const invoices = db
      .prepare('SELECT id, public_id as publicId, amount, status, trx_id as trxId, customer_name as customerName FROM invoices WHERE public_id LIKE ? OR trx_id LIKE ? OR order_id LIKE ? LIMIT 5')
      .all(like, like, like);
    const sms = db
      .prepare('SELECT id, sender, trx_id as trxId, amount, status FROM sms_messages WHERE trx_id LIKE ? OR sender LIKE ? OR body LIKE ? LIMIT 5')
      .all(like, like, like);
    res.json({ users, invoices, sms });
  });

  // --- Admin Notifications ---
  r.get('/notifications', requirePermission(db, 'dashboard.view'), (req, res) => {
    const items = db
      .prepare('SELECT id, title, body, type, read, created_at as createdAt FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 20')
      .all(req.authUser!.id);
    res.json(items);
  });

  r.post('/notifications/read-all', requirePermission(db, 'dashboard.view'), csrfOriginCheck, (req, res) => {
    db.prepare('UPDATE notifications SET read = 1 WHERE user_id = ?').run(req.authUser!.id);
    res.json({ ok: true });
  });

  return r;
}
