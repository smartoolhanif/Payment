import { Router } from 'express';
import { z } from 'zod';
import type { DbInstance } from '../../db/index.js';
import { env } from '../config/env.js';
import { csrfOriginCheck, requireCookieAuth, requirePermission, writeAuditLog } from '../middleware/auth.js';

export function buildAdminPhaseCRouter(db: DbInstance): Router {
  const router = Router();
  router.use(requireCookieAuth);

  // Helper to activate subscription when a plan order is approved/paid
  const activateOrderPlan = (orderId: string, actor: string) => {
    const order = db.prepare('SELECT * FROM plan_orders WHERE id = ? LIMIT 1').get(orderId) as
      | { id: string; user_id: string; plan_id: string; amount_bdt: number; invoice_public_id: string | null }
      | undefined;
    if (!order) return null;
    const plan = db.prepare('SELECT * FROM plans WHERE id = ? LIMIT 1').get(order.plan_id) as
      | { id: string; name_en: string; duration_days: number; billing_cycle: string }
      | undefined;
    if (!plan) return null;

    const user = db.prepare('SELECT plan_id, plan_expires_at FROM users WHERE id = ? LIMIT 1').get(order.user_id) as
      | { plan_id: string | null; plan_expires_at: string | null }
      | undefined;

    const base =
      user?.plan_expires_at && new Date(user.plan_expires_at).getTime() > Date.now()
        ? new Date(user.plan_expires_at).getTime()
        : Date.now();
    const expiresAt = new Date(base + (plan.duration_days || 30) * 86400000).toISOString();

    db.prepare(`UPDATE users SET plan_id = ?, plan_expires_at = ? WHERE id = ?`).run(plan.id, expiresAt, order.user_id);
    db.prepare(`UPDATE subscriptions SET status = 'cancelled', cancelled_at = datetime('now') WHERE user_id = ? AND status IN ('active', 'trial')`).run(order.user_id);
    db.prepare(
      `INSERT INTO subscriptions (id, user_id, plan_id, starts_at, expires_at, amount_paid, source, status)
       VALUES (?, ?, ?, datetime('now'), ?, ?, 'self_purchase', ?)`,
    ).run(`sub_${Date.now()}`, order.user_id, plan.id, expiresAt, order.amount_bdt, plan.billing_cycle === 'trial' ? 'trial' : 'active');
    db.prepare(
      `INSERT INTO plan_history (id, user_id, action, from_plan_id, to_plan_id, days_delta, reason, actor)
       VALUES (?, ?, 'renewed', ?, ?, ?, ?, ?)`,
    ).run(`ph_${Date.now()}`, order.user_id, user?.plan_id ?? null, plan.id, plan.duration_days || 30, `Order ${order.id} approved`, actor);
    db.prepare(`UPDATE platform_invoices SET status = 'paid', paid_at = datetime('now') WHERE order_id = ?`).run(order.id);
    return { order, plan, expiresAt };
  };

  // --- Platform Gateway Wallets ---
  router.get('/platform-gateway/wallets', requirePermission(db, 'gateway.view'), (_req, res) => {
    const rows = db.prepare('SELECT * FROM platform_wallets ORDER BY priority ASC, created_at DESC').all();
    res.json(rows);
  });

  router.post('/platform-gateway/wallets', csrfOriginCheck, requirePermission(db, 'gateway.edit'), (req, res) => {
    const parsed = z
      .object({
        method: z.enum(['bkash', 'nagad', 'rocket', 'upay', 'binance', 'bank']),
        type: z.string().min(1).max(32),
        number: z.string().min(3).max(80),
        label: z.string().min(2).max(80),
        minAmount: z.number().nonnegative().default(10),
        maxAmount: z.number().positive().default(50000),
        deviceId: z.string().optional().nullable(),
        priority: z.number().int().min(1).default(1),
        dailyLimit: z.number().positive().default(500000),
        bankDetails: z.string().optional().nullable(),
        active: z.boolean().default(true),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid wallet' } });
      return;
    }
    const id = `pw_${Date.now()}`;
    const d = parsed.data;
    db.prepare(
      `INSERT INTO platform_wallets (id, method, type, number, label, min_amount, max_amount, device_id, priority, daily_limit, bank_details, active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, d.method, d.type, d.number, d.label, d.minAmount, d.maxAmount, d.deviceId ?? null, d.priority, d.dailyLimit, d.bankDetails ?? null, d.active ? 1 : 0);
    writeAuditLog(db, req, { action: 'gateway.wallet.create', target: `${d.method}:${d.number}`, after: d });
    res.status(201).json({ id, ...d });
  });

  router.put('/platform-gateway/wallets/:id', csrfOriginCheck, requirePermission(db, 'gateway.edit'), (req, res) => {
    const existing = db.prepare('SELECT * FROM platform_wallets WHERE id = ? LIMIT 1').get(req.params.id);
    if (!existing) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Platform wallet not found.' } });
      return;
    }
    const d = req.body as Record<string, unknown>;
    db.prepare(
      `UPDATE platform_wallets SET label = COALESCE(?, label), number = COALESCE(?, number), active = COALESCE(?, active), priority = COALESCE(?, priority), daily_limit = COALESCE(?, daily_limit), bank_details = COALESCE(?, bank_details) WHERE id = ?`,
    ).run(
      typeof d.label === 'string' ? d.label : null,
      typeof d.number === 'string' ? d.number : null,
      typeof d.active === 'boolean' ? (d.active ? 1 : 0) : null,
      typeof d.priority === 'number' ? d.priority : null,
      typeof d.dailyLimit === 'number' ? d.dailyLimit : null,
      typeof d.bankDetails === 'string' ? d.bankDetails : null,
      req.params.id,
    );
    writeAuditLog(db, req, { action: 'gateway.wallet.update', target: req.params.id, before: existing, after: d });
    res.json({ ok: true });
  });

  router.delete('/platform-gateway/wallets/:id', csrfOriginCheck, requirePermission(db, 'gateway.edit'), (req, res) => {
    const existing = db.prepare('SELECT * FROM platform_wallets WHERE id = ? LIMIT 1').get(req.params.id);
    db.prepare('DELETE FROM platform_wallets WHERE id = ?').run(req.params.id);
    writeAuditLog(db, req, { action: 'gateway.wallet.delete', target: req.params.id, before: existing });
    res.json({ ok: true });
  });

  // --- Platform Gateway Settings ---
  router.get('/platform-gateway/settings', requirePermission(db, 'gateway.view'), (_req, res) => {
    const row = db.prepare(`SELECT value_json FROM settings WHERE key = 'platform_gateway_settings'`).get() as
      | { value_json: string }
      | undefined;
    res.json(row ? JSON.parse(row.value_json) : {});
  });

  router.put('/platform-gateway/settings', csrfOriginCheck, requirePermission(db, 'gateway.edit'), (req, res) => {
    const beforeRow = db.prepare(`SELECT value_json FROM settings WHERE key = 'platform_gateway_settings'`).get() as
      | { value_json: string }
      | undefined;
    db.prepare(
      `INSERT INTO settings (key, value_json, type, updated_at) VALUES ('platform_gateway_settings', ?, 'json', datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')`,
    ).run(JSON.stringify(req.body ?? {}));
    writeAuditLog(db, req, {
      action: 'gateway.settings.update',
      target: 'platform_gateway_settings',
      before: beforeRow ? JSON.parse(beforeRow.value_json) : null,
      after: req.body,
    });
    res.json({ ok: true, settings: req.body });
  });

  // --- Test Mode Simulation (non-production only) ---
  router.post('/platform-gateway/simulate', csrfOriginCheck, requirePermission(db, 'gateway.edit'), (req, res) => {
    if (env.isProd) {
      res.status(403).json({ error: { code: 'FORBIDDEN_IN_PROD', message: 'Simulation is disabled in production.' } });
      return;
    }
    const orderId = String(req.body?.orderId ?? '');
    if (!orderId) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'orderId required' } });
      return;
    }
    db.prepare(`UPDATE plan_orders SET status = 'paid' WHERE id = ?`).run(orderId);
    const activated = activateOrderPlan(orderId, req.authUser?.email ?? 'simulator');
    writeAuditLog(db, req, { action: 'gateway.simulate.paid', target: orderId });
    res.json({ ok: true, activated });
  });

  // --- Plan Orders ---
  router.get('/plan-orders', requirePermission(db, 'orders.review'), (req, res) => {
    const q = String(req.query.q ?? '').trim().toLowerCase();
    const status = String(req.query.status ?? '').trim();
    const rows = db
      .prepare(
        `SELECT o.*, u.name as user_name, u.email as user_email, p.name_en as plan_name
         FROM plan_orders o
         LEFT JOIN users u ON u.id = o.user_id
         LEFT JOIN plans p ON p.id = o.plan_id
         ORDER BY o.created_at DESC`,
      )
      .all() as Array<Record<string, unknown>>;
    const filtered = rows.filter((r) => {
      if (status && r.status !== status) return false;
      if (q && !`${r.user_name ?? ''} ${r.user_email ?? ''} ${r.trx_id ?? ''} ${r.plan_name ?? ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
    res.json({ items: filtered, total: filtered.length });
  });

  router.post('/plan-orders/:id/approve', csrfOriginCheck, requirePermission(db, 'orders.review'), (req, res) => {
    db.prepare(`UPDATE plan_orders SET status = 'approved' WHERE id = ?`).run(req.params.id);
    const activated = activateOrderPlan(req.params.id, req.authUser?.email ?? 'admin');
    writeAuditLog(db, req, { action: 'plan_order.approve', target: req.params.id, after: { status: 'approved' } });
    res.json({ ok: true, activated });
  });

  router.post('/plan-orders/:id/reject', csrfOriginCheck, requirePermission(db, 'orders.review'), (req, res) => {
    const reason = String(req.body?.reason ?? 'Rejected by admin');
    db.prepare(`UPDATE plan_orders SET status = 'rejected', reject_reason = ? WHERE id = ?`).run(reason, req.params.id);
    db.prepare(`UPDATE platform_invoices SET status = 'failed' WHERE order_id = ?`).run(req.params.id);
    writeAuditLog(db, req, { action: 'plan_order.reject', target: req.params.id, after: { status: 'rejected', reason } });
    res.json({ ok: true });
  });

  router.post('/plan-orders/:id/refund', csrfOriginCheck, requirePermission(db, 'orders.review'), (req, res) => {
    const order = db.prepare('SELECT * FROM plan_orders WHERE id = ? LIMIT 1').get(req.params.id) as
      | { id: string; user_id: string; amount_bdt: number }
      | undefined;
    if (!order) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Order not found.' } });
      return;
    }
    const reason = String(req.body?.reason ?? 'Refunded to wallet credit');
    db.prepare(`UPDATE plan_orders SET status = 'refunded', reject_reason = ? WHERE id = ?`).run(reason, order.id);
    db.prepare(`UPDATE platform_invoices SET status = 'refunded' WHERE order_id = ?`).run(order.id);
    db.prepare(`UPDATE users SET wallet_balance = wallet_balance + ? WHERE id = ?`).run(order.amount_bdt, order.user_id);
    const u = db.prepare('SELECT wallet_balance FROM users WHERE id = ?').get(order.user_id) as { wallet_balance: number };
    db.prepare(
      `INSERT INTO credits_ledger (id, user_id, amount, balance_after, type, reason, actor)
       VALUES (?, ?, ?, ?, 'refund', ?, ?)`,
    ).run(`cl_${Date.now()}`, order.user_id, order.amount_bdt, u.wallet_balance, reason, req.authUser?.email ?? 'admin');
    writeAuditLog(db, req, { action: 'plan_order.refund', target: order.id, after: { amount: order.amount_bdt, reason } });
    res.json({ ok: true });
  });

  // --- Platform Invoices ---
  router.get('/platform-invoices', requirePermission(db, 'orders.review'), (_req, res) => {
    const rows = db
      .prepare(
        `SELECT pi.*, u.name as user_name, u.email as user_email, p.name_en as plan_name
         FROM platform_invoices pi
         LEFT JOIN users u ON u.id = pi.user_id
         LEFT JOIN plans p ON p.id = pi.plan_id
         ORDER BY pi.created_at DESC`,
      )
      .all();
    res.json({ items: rows, total: rows.length });
  });

  // --- Coupons CRUD ---
  router.get('/coupons', requirePermission(db, 'coupons.manage'), (_req, res) => {
    const rows = db.prepare('SELECT * FROM coupons ORDER BY created_at DESC').all();
    res.json(rows);
  });

  router.post('/coupons', csrfOriginCheck, requirePermission(db, 'coupons.manage'), (req, res) => {
    const parsed = z
      .object({
        code: z.string().min(2).max(32),
        type: z.enum(['percent', 'fixed']),
        value: z.number().positive(),
        maxDiscount: z.number().positive().optional().nullable(),
        applicablePlanIds: z.array(z.string()).default([]),
        minAmount: z.number().nonnegative().default(0),
        usageLimitTotal: z.number().int().positive().optional().nullable(),
        usageLimitPerUser: z.number().int().positive().optional().nullable(),
        validFrom: z.string().optional().nullable(),
        validTo: z.string().optional().nullable(),
        newUsersOnly: z.boolean().default(false),
        stackable: z.boolean().default(false),
        active: z.boolean().default(true),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid coupon' } });
      return;
    }
    const id = `cpn_${Date.now()}`;
    const d = parsed.data;
    const code = d.code.trim().toUpperCase();
    db.prepare(
      `INSERT INTO coupons (id, code, type, value, max_discount, applicable_plan_ids_json, min_amount, usage_limit_total, usage_limit_per_user, valid_from, valid_to, new_users_only, stackable, active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      code,
      d.type,
      d.value,
      d.maxDiscount ?? null,
      JSON.stringify(d.applicablePlanIds),
      d.minAmount,
      d.usageLimitTotal ?? null,
      d.usageLimitPerUser ?? null,
      d.validFrom ?? null,
      d.validTo ?? null,
      d.newUsersOnly ? 1 : 0,
      d.stackable ? 1 : 0,
      d.active ? 1 : 0,
    );
    writeAuditLog(db, req, { action: 'coupon.create', target: code, after: d });
    res.status(201).json({ id, ...d, code });
  });

  router.delete('/coupons/:id', csrfOriginCheck, requirePermission(db, 'coupons.manage'), (req, res) => {
    const existing = db.prepare('SELECT code FROM coupons WHERE id = ?').get(req.params.id);
    db.prepare('DELETE FROM coupons WHERE id = ?').run(req.params.id);
    writeAuditLog(db, req, { action: 'coupon.delete', target: req.params.id, before: existing });
    res.json({ ok: true });
  });

  router.get('/coupons/:id/report', requirePermission(db, 'coupons.manage'), (req, res) => {
    const redemptions = db
      .prepare(
        `SELECT cr.*, u.name as user_name, u.email as user_email
         FROM coupon_redemptions cr
         LEFT JOIN users u ON u.id = cr.user_id
         WHERE cr.coupon_id = ?
         ORDER BY cr.created_at DESC`,
      )
      .all(req.params.id);
    res.json({ items: redemptions });
  });

  return router;
}
