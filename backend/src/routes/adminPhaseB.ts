import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import type { DbInstance } from '../../db/index.js';
import { env } from '../config/env.js';
import {
  csrfOriginCheck,
  requireCookieAuth,
  requirePermission,
  writeAuditLog,
} from '../middleware/auth.js';
import { enforceDowngradeLimits, getEffectiveLimits } from '../middleware/entitlements.js';

export function buildAdminPhaseBRouter(db: DbInstance): Router {
  const r = Router();
  r.use(requireCookieAuth);

  // --- Users List (with plan visibility, filters, sorting, pagination) ---
  r.get('/users', requirePermission(db, 'users.view'), (req, res) => {
    const q = String(req.query.q ?? '').trim();
    const planId = String(req.query.planId ?? '').trim();
    const status = String(req.query.status ?? '').trim();
    const expiringDays = Number(req.query.expiringDays ?? 0);
    const planStatus = String(req.query.planStatus ?? '').trim();
    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize ?? 20) || 20));
    const sortRaw = String(req.query.sort ?? 'created_at');
    const dir = String(req.query.dir ?? 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';
    const sortCol = ['created_at', 'name', 'email', 'plan_expires_at', 'wallet_balance', 'last_login_at'].includes(sortRaw)
      ? `u.${sortRaw}`
      : 'u.created_at';

    const where: string[] = ['u.deleted_at IS NULL'];
    const params: unknown[] = [];

    if (q) {
      where.push(
        `(u.name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?
          OR EXISTS (SELECT 1 FROM brands b WHERE b.user_id = u.id AND b.brand_key LIKE ?)
          OR EXISTS (SELECT 1 FROM devices d WHERE d.user_id = u.id AND d.device_key LIKE ?)
          OR EXISTS (SELECT 1 FROM invoices i WHERE i.user_id = u.id AND i.trx_id LIKE ?))`,
      );
      const like = `%${q}%`;
      params.push(like, like, like, like, like, like);
    }
    if (planId) {
      where.push('u.plan_id = ?');
      params.push(planId);
    }
    if (status && ['active', 'suspended', 'banned'].includes(status)) {
      where.push('u.status = ?');
      params.push(status);
    }
    if (planStatus === 'expired') {
      where.push("(u.plan_expires_at IS NOT NULL AND u.plan_expires_at < datetime('now'))");
    } else if (planStatus === 'none') {
      where.push('u.plan_id IS NULL');
    } else if (planStatus === 'trial') {
      where.push("p.billing_cycle = 'trial'");
    } else if (planStatus === 'active') {
      where.push("(u.plan_id IS NOT NULL AND (u.plan_expires_at IS NULL OR u.plan_expires_at >= datetime('now')))");
    }
    if (expiringDays > 0) {
      const future = new Date(Date.now() + expiringDays * 86400000).toISOString();
      where.push("u.plan_expires_at >= datetime('now') AND u.plan_expires_at <= ?");
      params.push(future);
    }

    const whereSql = `WHERE ${where.join(' AND ')}`;
    const total = (
      db
        .prepare(`SELECT COUNT(*) as c FROM users u LEFT JOIN plans p ON p.id = u.plan_id ${whereSql}`)
        .get(...params) as { c: number }
    ).c;

    const rows = db
      .prepare(
        `SELECT u.id, u.name, u.email, u.phone, u.role, u.status, u.plan_id as planId,
                p.name_en as planName, p.billing_cycle as billingCycle, p.color as planColor,
                p.max_brands as maxBrands, p.max_devices as maxDevices, p.max_wallets as maxWallets,
                u.plan_expires_at as planExpiresAt, u.wallet_balance as walletBalance,
                u.tags_json as tagsJson, u.last_login_at as lastLoginAt, u.created_at as createdAt,
                (SELECT COUNT(*) FROM brands b WHERE b.user_id = u.id AND b.is_system = 0) as brandsUsed,
                (SELECT COUNT(*) FROM devices d WHERE d.user_id = u.id) as devicesUsed,
                (SELECT COUNT(*) FROM wallets w WHERE w.user_id = u.id) as walletsUsed,
                (SELECT COALESCE(SUM(i.amount), 0) FROM invoices i WHERE i.user_id = u.id AND i.status = 'completed') as totalCollected
         FROM users u
         LEFT JOIN plans p ON p.id = u.plan_id
         ${whereSql}
         ORDER BY ${sortCol} ${dir}
         LIMIT ? OFFSET ?`,
      )
      .all(...params, pageSize, (page - 1) * pageSize);

    res.json({ items: rows, total, page, pageSize });
  });

  // --- User Detail ---
  r.get('/users/:id', requirePermission(db, 'users.view'), (req, res) => {
    const user = db
      .prepare(
        `SELECT u.id, u.name, u.email, u.phone, u.role, u.status, u.plan_id as planId,
                u.plan_expires_at as planExpiresAt, u.wallet_balance as walletBalance,
                u.two_factor_enabled as twoFactorEnabled, u.tags_json as tagsJson,
                u.internal_notes as internalNotes, u.limits_override_json as limitsOverrideJson,
                u.last_login_at as lastLoginAt, u.created_at as createdAt
         FROM users u WHERE u.id = ? AND u.deleted_at IS NULL LIMIT 1`,
      )
      .get(req.params.id);
    if (!user) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found.' } });
      return;
    }

    const limits = getEffectiveLimits(db, req.params.id);
    const brands = db.prepare('SELECT * FROM brands WHERE user_id = ? AND is_system = 0').all(req.params.id);
    const devices = db.prepare('SELECT id, name, active, online, last_seen_at as lastSeenAt, battery_pct as batteryPct, app_version as appVersion, sms_count as smsCount FROM devices WHERE user_id = ?').all(req.params.id);
    const wallets = db.prepare('SELECT * FROM wallets WHERE user_id = ?').all(req.params.id);
    const invoices = db.prepare('SELECT * FROM invoices WHERE user_id = ? ORDER BY created_at DESC LIMIT 50').all(req.params.id);
    const sms = db.prepare('SELECT * FROM sms_messages WHERE user_id = ? ORDER BY received_at DESC LIMIT 50').all(req.params.id);
    const planOrders = db.prepare('SELECT * FROM plan_orders WHERE user_id = ? ORDER BY created_at DESC').all(req.params.id);
    const planHistory = db.prepare('SELECT * FROM plan_history WHERE user_id = ? ORDER BY created_at DESC').all(req.params.id);
    const creditsLedger = db.prepare('SELECT * FROM credits_ledger WHERE user_id = ? ORDER BY created_at DESC').all(req.params.id);
    const loginHistory = db.prepare('SELECT * FROM login_history WHERE user_id = ? ORDER BY created_at DESC LIMIT 30').all(req.params.id);
    const auditLogs = db.prepare('SELECT * FROM audit_logs WHERE target LIKE ? OR actor_id = ? ORDER BY created_at DESC LIMIT 30').all(`%${req.params.id}%`, req.params.id);

    res.json({ user, limits, brands, devices, wallets, invoices, sms, planOrders, planHistory, creditsLedger, loginHistory, auditLogs });
  });

  // --- Update User Profile / Tags / Notes / Limit Overrides ---
  r.put('/users/:id', requirePermission(db, 'users.edit'), csrfOriginCheck, (req, res) => {
    const parsed = z
      .object({
        name: z.string().min(2).max(80).optional(),
        phone: z.string().min(8).max(20).optional(),
        tags: z.array(z.string()).optional(),
        internalNotes: z.string().max(4000).optional(),
        limitsOverride: z.record(z.number().nonnegative()).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid user update.' } });
      return;
    }
    const before = db.prepare('SELECT id, name, phone, tags_json, internal_notes, limits_override_json FROM users WHERE id = ?').get(req.params.id);
    if (!before) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found.' } });
      return;
    }
    db.prepare(
      `UPDATE users SET
         name = COALESCE(?, name),
         phone = COALESCE(?, phone),
         tags_json = COALESCE(?, tags_json),
         internal_notes = COALESCE(?, internal_notes),
         limits_override_json = COALESCE(?, limits_override_json)
       WHERE id = ?`,
    ).run(
      parsed.data.name ?? null,
      parsed.data.phone ?? null,
      parsed.data.tags ? JSON.stringify(parsed.data.tags) : null,
      parsed.data.internalNotes ?? null,
      parsed.data.limitsOverride ? JSON.stringify(parsed.data.limitsOverride) : null,
      req.params.id,
    );
    writeAuditLog(db, req, { action: 'user.update', target: req.params.id, before, after: parsed.data });
    res.json({ ok: true });
  });

  // --- Update User Status (active / suspended / banned) ---
  r.post('/users/:id/status', requirePermission(db, 'users.suspend'), csrfOriginCheck, (req, res) => {
    const parsed = z.object({ status: z.enum(['active', 'suspended', 'banned']), reason: z.string().max(300).optional() }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid status.' } });
      return;
    }
    const before = db.prepare('SELECT id, email, status FROM users WHERE id = ?').get(req.params.id);
    if (!before) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found.' } });
      return;
    }
    db.prepare('UPDATE users SET status = ? WHERE id = ?').run(parsed.data.status, req.params.id);
    writeAuditLog(db, req, { action: `user.status.${parsed.data.status}`, target: req.params.id, before, after: parsed.data });
    res.json({ ok: true });
  });

  // --- Assign / Change / Extend / Revoke Plan ---
  r.post('/users/:id/plan', requirePermission(db, 'subscriptions.manage'), csrfOriginCheck, (req, res) => {
    const parsed = z
      .object({
        action: z.enum(['assign', 'extend', 'revoke']),
        planId: z.string().optional(),
        days: z.number().int().min(1).max(3650).optional(),
        reason: z.string().max(300).default('Admin action'),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid plan action payload.' } });
      return;
    }
    const user = db.prepare('SELECT id, email, plan_id, plan_expires_at FROM users WHERE id = ?').get(req.params.id) as
      | { id: string; email: string; plan_id: string | null; plan_expires_at: string | null }
      | undefined;
    if (!user) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found.' } });
      return;
    }

    const now = Date.now();
    let newPlanId = user.plan_id;
    let newExpiresAt = user.plan_expires_at;

    if (parsed.data.action === 'revoke') {
      newPlanId = null;
      newExpiresAt = new Date(now - 1000).toISOString();
      db.prepare('UPDATE users SET plan_id = NULL, plan_expires_at = ? WHERE id = ?').run(newExpiresAt, user.id);
      db.prepare("UPDATE subscriptions SET status = 'cancelled', cancelled_at = datetime('now') WHERE user_id = ? AND status IN ('active','trial')").run(user.id);
      const downgraded = enforceDowngradeLimits(db, user.id);
      db.prepare(
        `INSERT INTO plan_history (id, user_id, action, from_plan_id, to_plan_id, days_delta, reason, actor)
         VALUES (?, ?, 'revoked', ?, NULL, 0, ?, ?)`,
      ).run(`ph_${Date.now()}`, user.id, user.plan_id, parsed.data.reason, req.authUser!.email);
      writeAuditLog(db, req, { action: 'user.plan.revoke', target: user.email, before: user, after: { ...parsed.data, downgraded } });
      res.json({ ok: true, downgraded });
      return;
    }

    if (parsed.data.action === 'extend') {
      const days = parsed.data.days ?? 30;
      const baseMs = user.plan_expires_at ? Math.max(now, new Date(user.plan_expires_at).getTime()) : now;
      newExpiresAt = new Date(baseMs + days * 86400000).toISOString();
      db.prepare('UPDATE users SET plan_expires_at = ? WHERE id = ?').run(newExpiresAt, user.id);
      db.prepare(
        `INSERT INTO plan_history (id, user_id, action, from_plan_id, to_plan_id, days_delta, reason, actor)
         VALUES (?, ?, 'extended', ?, ?, ?, ?, ?)`,
      ).run(`ph_${Date.now()}`, user.id, user.plan_id, user.plan_id, days, parsed.data.reason, req.authUser!.email);
      writeAuditLog(db, req, { action: 'user.plan.extend', target: user.email, before: user, after: { days, newExpiresAt, reason: parsed.data.reason } });
      res.json({ ok: true, planExpiresAt: newExpiresAt });
      return;
    }

    // assign / change
    const plan = db.prepare('SELECT id, name_en, duration_days, price_bdt, billing_cycle FROM plans WHERE id = ?').get(parsed.data.planId) as
      | { id: string; name_en: string; duration_days: number; price_bdt: number; billing_cycle: string }
      | undefined;
    if (!plan) {
      res.status(404).json({ error: { code: 'PLAN_NOT_FOUND', message: 'Plan not found.' } });
      return;
    }
    const days = parsed.data.days ?? plan.duration_days;
    newPlanId = plan.id;
    newExpiresAt = new Date(now + days * 86400000).toISOString();
    db.prepare('UPDATE users SET plan_id = ?, plan_expires_at = ? WHERE id = ?').run(newPlanId, newExpiresAt, user.id);
    db.prepare(
      `INSERT INTO subscriptions (id, user_id, plan_id, starts_at, expires_at, amount_paid, source, status, reason)
       VALUES (?, ?, ?, datetime('now'), ?, 0, 'admin_assigned', ?, ?)`,
    ).run(`sub_${Date.now()}`, user.id, plan.id, newExpiresAt, plan.billing_cycle === 'trial' ? 'trial' : 'active', parsed.data.reason);
    db.prepare(
      `INSERT INTO plan_history (id, user_id, action, from_plan_id, to_plan_id, days_delta, reason, actor)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(`ph_${Date.now()}`, user.id, user.plan_id ? 'changed' : 'assigned', user.plan_id, plan.id, days, parsed.data.reason, req.authUser!.email);
    const downgraded = enforceDowngradeLimits(db, user.id);
    writeAuditLog(db, req, { action: 'user.plan.assign', target: user.email, before: user, after: { plan: plan.name_en, days, newExpiresAt, downgraded } });
    res.json({ ok: true, planId: newPlanId, planExpiresAt: newExpiresAt, downgraded });
  });

  // --- Credit Balance Adjustment ---
  r.post('/users/:id/credit', requirePermission(db, 'users.edit'), csrfOriginCheck, (req, res) => {
    const parsed = z
      .object({
        amount: z.number().refine((n) => n !== 0, 'Amount must be non-zero'),
        reason: z.string().min(2).max(240),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid credit.' } });
      return;
    }
    const user = db.prepare('SELECT id, email, wallet_balance FROM users WHERE id = ?').get(req.params.id) as
      | { id: string; email: string; wallet_balance: number }
      | undefined;
    if (!user) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found.' } });
      return;
    }
    const nextBalance = Math.max(0, Number((user.wallet_balance + parsed.data.amount).toFixed(2)));
    db.prepare('UPDATE users SET wallet_balance = ? WHERE id = ?').run(nextBalance, user.id);
    db.prepare(
      `INSERT INTO credits_ledger (id, user_id, amount, balance_after, type, reason, actor)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(`cr_${Date.now()}`, user.id, parsed.data.amount, nextBalance, parsed.data.amount > 0 ? 'credit' : 'debit', parsed.data.reason, req.authUser!.email);
    writeAuditLog(db, req, { action: 'user.credit.adjust', target: user.email, before: { balance: user.wallet_balance }, after: { balance: nextBalance, delta: parsed.data.amount, reason: parsed.data.reason } });
    res.json({ ok: true, walletBalance: nextBalance });
  });

  // --- Impersonate User ---
  r.post('/users/:id/impersonate', requirePermission(db, 'users.impersonate'), csrfOriginCheck, (req, res) => {
    const target = db.prepare('SELECT id, name, email, role, plan_id FROM users WHERE id = ? AND deleted_at IS NULL').get(req.params.id) as
      | { id: string; name: string; email: string; role: string; plan_id: string | null }
      | undefined;
    if (!target) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found.' } });
      return;
    }
    const impToken = jwt.sign({ id: target.id, email: target.email, role: target.role, impersonatedBy: req.authUser!.id }, env.jwtSecret, { expiresIn: '2h' });
    writeAuditLog(db, req, { action: 'user.impersonate', target: target.email });
    res.json({ ok: true, user: target, token: impToken });
  });

  // --- Soft Delete User ---
  r.delete('/users/:id', requirePermission(db, 'users.delete'), csrfOriginCheck, (req, res) => {
    db.prepare("UPDATE users SET deleted_at = datetime('now'), status = 'suspended' WHERE id = ?").run(req.params.id);
    writeAuditLog(db, req, { action: 'user.delete.soft', target: req.params.id });
    res.json({ ok: true });
  });

  // --- Subscriptions Overview ---
  r.get('/subscriptions', requirePermission(db, 'plans.view'), (req, res) => {
    const status = String(req.query.status ?? '').trim();
    const planId = String(req.query.planId ?? '').trim();
    const where: string[] = [];
    const params: unknown[] = [];
    if (status) {
      where.push('s.status = ?');
      params.push(status);
    }
    if (planId) {
      where.push('s.plan_id = ?');
      params.push(planId);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const items = db
      .prepare(
        `SELECT s.id, s.user_id as userId, u.name as userName, u.email as userEmail,
                s.plan_id as planId, p.name_en as planName, s.status, s.starts_at as startsAt,
                s.expires_at as expiresAt, s.amount_paid as amountPaid, s.source, s.auto_renew as autoRenew
         FROM subscriptions s
         JOIN users u ON u.id = s.user_id
         JOIN plans p ON p.id = s.plan_id
         ${whereSql}
         ORDER BY s.created_at DESC LIMIT 200`,
      )
      .all(...params);
    res.json({ items });
  });

  // --- Plans CRUD + Duplicate + Archive + Reorder ---
  r.get('/plans', requirePermission(db, 'plans.view'), (_req, res) => {
    const rows = db
      .prepare(
        `SELECT p.*, (SELECT COUNT(*) FROM users u WHERE u.plan_id = p.id AND u.deleted_at IS NULL) as subscriberCount
         FROM plans p ORDER BY p.sort_order ASC, p.created_at ASC`,
      )
      .all();
    res.json(rows);
  });

  r.post('/plans', requirePermission(db, 'plans.edit'), csrfOriginCheck, (req, res) => {
    const parsed = z
      .object({
        nameEn: z.string().min(2).max(80),
        nameBn: z.string().min(1).max(80).optional(),
        description: z.string().max(400).optional(),
        priceBdt: z.number().nonnegative(),
        priceUsd: z.number().nonnegative().default(0),
        billingCycle: z.enum(['trial', 'daily', 'weekly', 'monthly', 'quarterly', 'half_yearly', 'yearly', 'lifetime', 'custom']).default('monthly'),
        durationDays: z.number().int().positive(),
        gracePeriodDays: z.number().int().nonnegative().default(3),
        maxBrands: z.number().int().positive().default(1),
        maxDevices: z.number().int().positive().default(1),
        maxWallets: z.number().int().positive().default(2),
        maxMonthlyPayments: z.number().int().positive().default(500),
        maxPaymentLinks: z.number().int().positive().default(5),
        removeBranding: z.boolean().default(false),
        popular: z.boolean().default(false),
        active: z.boolean().default(true),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid plan.' } });
      return;
    }
    const id = `plan_${Date.now()}`;
    const slug = `${parsed.data.nameEn.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${String(Date.now()).slice(-3)}`;
    db.prepare(
      `INSERT INTO plans (id, slug, name_en, name_bn, description, price_bdt, price_usd, billing_cycle, duration_days, grace_period_days, max_brands, max_devices, max_wallets, max_monthly_payments, max_payment_links, remove_branding, popular, active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      slug,
      parsed.data.nameEn,
      parsed.data.nameBn ?? parsed.data.nameEn,
      parsed.data.description ?? '',
      parsed.data.priceBdt,
      parsed.data.priceUsd,
      parsed.data.billingCycle,
      parsed.data.durationDays,
      parsed.data.gracePeriodDays,
      parsed.data.maxBrands,
      parsed.data.maxDevices,
      parsed.data.maxWallets,
      parsed.data.maxMonthlyPayments,
      parsed.data.maxPaymentLinks,
      parsed.data.removeBranding ? 1 : 0,
      parsed.data.popular ? 1 : 0,
      parsed.data.active ? 1 : 0,
    );
    writeAuditLog(db, req, { action: 'plan.create', target: parsed.data.nameEn, after: parsed.data });
    res.status(201).json({ id, slug, ...parsed.data });
  });

  r.post('/plans/:id/archive', requirePermission(db, 'plans.edit'), csrfOriginCheck, (req, res) => {
    db.prepare('UPDATE plans SET archived = 1, active = 0 WHERE id = ?').run(req.params.id);
    writeAuditLog(db, req, { action: 'plan.archive', target: req.params.id });
    res.json({ ok: true });
  });

  return r;
}
