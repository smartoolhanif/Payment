import { Router } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import type { DbInstance } from '../../db/index.js';
import { env } from '../config/env.js';
import { ingestDeviceSms, verifyInvoiceWithTrx } from '../engine/matcher.js';
import { dispatchWebhook } from '../engine/webhooks.js';
import {
  csrfOriginCheck,
  getUserPermissions,
  requireAdmin,
  requireBrandKey,
  requireCookieAuth,
  requireDeviceAuth,
} from '../middleware/auth.js';
import { maskTrx, randomKey, sha256Hex } from '../utils/crypto.js';
import { enforcePlanLimits } from '../middleware/entitlements.js';
import { buildAdminPhaseARouter } from './adminPhaseA.js';
import { buildAdminPhaseBRouter } from './adminPhaseB.js';
import { buildAdminPhaseCRouter } from './adminPhaseC.js';
import { buildAdminPhaseDRouter } from './adminPhaseD.js';
import { buildAdminPhaseERouter, buildPublicSeoRouter } from './adminPhaseE.js';
import { buildAdminPhaseFRouter } from './adminPhaseF.js';
import { buildAdminPhaseGRouter, isValueBlocked } from './adminPhaseG.js';
import { buildBillingRouter } from './billing.js';

export function buildApiRouter(db: DbInstance): Router {
  const router = Router();

  // --- Health ---
  router.get('/health', (_req, res) => {
    res.json({ ok: true, time: new Date().toISOString() });
  });

  // --- Auth ---
  router.post('/auth/register', async (req, res) => {
    const parsed = z
      .object({
        name: z.string().min(2).max(80),
        email: z.string().email(),
        phone: z.string().regex(/^01[3-9]\d{8}$/),
        password: z.string().min(6).max(128),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid input.' } });
      return;
    }

    const regIp = req.ip || req.socket?.remoteAddress || 'unknown';
    const regBlock = isValueBlocked(db, { ip: regIp, email: parsed.data.email, phone: parsed.data.phone });
    if (regBlock.blocked) {
      res.status(403).json({ error: { code: 'BLOCKED', message: 'Registration blocked by security policy.' } });
      return;
    }

    const exists = db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)').get(parsed.data.email);
    if (exists) {
      res.status(409).json({ error: { code: 'EMAIL_EXISTS', message: 'Email already registered.' } });
      return;
    }

    const id = `usr_${Date.now()}`;
    const hash = await bcrypt.hash(parsed.data.password, 10);
    const expires = new Date(Date.now() + 14 * 86400000).toISOString();
    db.prepare(
      `INSERT INTO users (id, name, email, phone, password_hash, role, plan_id, plan_expires_at)
       VALUES (?, ?, ?, ?, ?, 'user', 'plan_trial', ?)`,
    ).run(id, parsed.data.name, parsed.data.email.toLowerCase(), parsed.data.phone, hash, expires);

    const token = jwt.sign({ id, email: parsed.data.email.toLowerCase(), role: 'user' }, env.jwtSecret, { expiresIn: '7d' });
    res.cookie('paynest_token', token, {
      httpOnly: true,
      secure: env.isProd,
      sameSite: 'none',
      partitioned: true,
      maxAge: 7 * 86400000,
    });
    res.status(201).json({ user: { id, name: parsed.data.name, email: parsed.data.email, role: 'user' } });
  });

  router.post('/auth/login', async (req, res) => {
    const parsed = z.object({ email: z.string().email(), password: z.string().min(1) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Valid email and password required.' } });
      return;
    }
    const user = db
      .prepare('SELECT id, name, email, role, role_id, status, password_hash FROM users WHERE LOWER(email) = LOWER(?) AND deleted_at IS NULL LIMIT 1')
      .get(parsed.data.email) as
      | { id: string; name: string; email: string; role: 'user' | 'admin' | 'super_admin'; role_id: string | null; status: string; password_hash: string }
      | undefined;

    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const ua = String(req.headers['user-agent'] ?? '').slice(0, 120);

    const loginBlock = isValueBlocked(db, { ip, email: parsed.data.email });
    if (loginBlock.blocked) {
      db.prepare(
        `INSERT INTO login_history (id, user_id, email, role, ip_address, device, location, status, reason)
         VALUES (?, ?, ?, ?, ?, ?, 'Unknown', 'blocked', ?)`,
      ).run(`lh_${Date.now()}_${Math.floor(Math.random() * 1000)}`, user?.id ?? null, parsed.data.email.toLowerCase(), user?.role ?? 'user', ip, ua, `blocklist:${loginBlock.match?.type ?? 'match'}`);
      res.status(403).json({ error: { code: 'BLOCKED', message: 'Sign-in blocked by security policy.' } });
      return;
    }

    if (!user || !(await bcrypt.compare(parsed.data.password, user.password_hash))) {
      db.prepare(
        `INSERT INTO login_history (id, user_id, email, role, ip_address, device, location, status, reason)
         VALUES (?, ?, ?, ?, ?, ?, 'Unknown', 'failed', 'invalid_credentials')`,
      ).run(`lh_${Date.now()}_${Math.floor(Math.random() * 1000)}`, user?.id ?? null, parsed.data.email.toLowerCase(), user?.role ?? 'user', ip, ua);
      res.status(401).json({ error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' } });
      return;
    }
    if (user.status === 'suspended' || user.status === 'banned') {
      db.prepare(
        `INSERT INTO login_history (id, user_id, email, role, ip_address, device, location, status, reason)
         VALUES (?, ?, ?, ?, ?, ?, 'Dhaka, BD', 'blocked', ?)`,
      ).run(`lh_${Date.now()}_${Math.floor(Math.random() * 1000)}`, user.id, user.email, user.role, ip, ua, user.status);
      res.status(403).json({ error: { code: 'ACCOUNT_SUSPENDED', message: `Account ${user.status}.` } });
      return;
    }
    db.prepare('UPDATE users SET last_login_at = datetime(\'now\') WHERE id = ?').run(user.id);
    db.prepare(
      `INSERT INTO login_history (id, user_id, email, role, ip_address, device, location, status)
       VALUES (?, ?, ?, ?, ?, ?, 'Dhaka, BD', 'success')`,
    ).run(`lh_${Date.now()}_${Math.floor(Math.random() * 1000)}`, user.id, user.email, user.role, ip, ua);

    if (user.role === 'admin' || user.role === 'super_admin') {
      db.prepare(
        `INSERT INTO admin_sessions (id, user_id, ip_address, user_agent) VALUES (?, ?, ?, ?)`,
      ).run(`ses_${Date.now()}_${Math.floor(Math.random() * 1000)}`, user.id, ip, ua);
    }

    const token = jwt.sign({ id: user.id, email: user.email, role: user.role, roleId: user.role_id }, env.jwtSecret, { expiresIn: '7d' });
    const permissions =
      user.role === 'admin' || user.role === 'super_admin'
        ? getUserPermissions(db, { id: user.id, email: user.email, role: user.role, roleId: user.role_id })
        : [];
    res.cookie('paynest_token', token, {
      httpOnly: true,
      secure: env.isProd,
      sameSite: 'none',
      partitioned: true,
      maxAge: 7 * 86400000,
    });
    res.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role, roleId: user.role_id, permissions } });
  });

  router.post('/auth/logout', (_req, res) => {
    res.clearCookie('paynest_token');
    res.json({ ok: true });
  });

  // --- Public Plans ---
  router.get('/plans', (_req, res) => {
    const rows = db.prepare('SELECT * FROM plans WHERE active = 1 ORDER BY sort_order ASC').all();
    res.json(rows);
  });

  // --- Public Merchant API (X-Brand-Key) ---
  router.post('/invoices', requireBrandKey(db), enforcePlanLimits(db, 'invoices'), (req, res) => {
    const schema = z.object({
      amount: z.number().positive(),
      currency: z.enum(['BDT', 'USD']).default('BDT'),
      customer_name: z.string().max(120).optional(),
      customer_ref: z.string().max(120).optional(),
      order_id: z.string().max(120).optional(),
      success_url: z.string().url().optional(),
      cancel_url: z.string().url().optional(),
      webhook_url: z.string().url().optional(),
      metadata: z.record(z.unknown()).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid invoice payload.' } });
      return;
    }

    const brand = req.brand!;
    const id = `inv_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const publicId = `INV-${String(Date.now()).slice(-6)}`;
    const expiresAt = new Date(Date.now() + (brand.payment_timeout_minutes || 15) * 60000).toISOString();

    db.prepare(
      `INSERT INTO invoices (id, public_id, brand_id, user_id, amount, currency, customer_name, customer_ref, order_id, success_url, cancel_url, webhook_url, metadata_json, source, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'api', ?)`,
    ).run(
      id,
      publicId,
      brand.id,
      brand.user_id,
      parsed.data.amount,
      parsed.data.currency,
      parsed.data.customer_name ?? 'Customer',
      parsed.data.customer_ref ?? '',
      parsed.data.order_id ?? '',
      parsed.data.success_url ?? brand.success_url ?? '',
      parsed.data.cancel_url ?? brand.cancel_url ?? '',
      parsed.data.webhook_url ?? brand.webhook_url ?? '',
      JSON.stringify(parsed.data.metadata ?? {}),
      expiresAt,
    );

    res.status(201).json({
      invoice_id: publicId,
      payment_url: `${env.appPublicUrl}/pay/?id=${encodeURIComponent(publicId)}`,
      expires_at: expiresAt,
    });
  });

  router.get('/invoices/:id', (req, res) => {
    const inv = db
      .prepare('SELECT public_id, amount, currency, status, trx_id, method, mismatch_reason, completed_at, expires_at FROM invoices WHERE public_id = ? OR id = ? LIMIT 1')
      .get(req.params.id, req.params.id);
    if (!inv) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Invoice not found.' } });
      return;
    }
    res.json(inv);
  });

  router.post('/invoices/:id/verify', async (req, res) => {
    const parsed = z
      .object({
        trx_id: z.string().regex(/^[A-Za-z0-9]{8,12}$/),
        method: z.enum(['bkash', 'nagad', 'rocket', 'upay', 'binance']),
        sender_number: z.string().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { code: 'INVALID_TRX', message: 'TrxID must be 8-12 alphanumeric characters.' } });
      return;
    }

    const result = verifyInvoiceWithTrx(db, {
      invoicePublicId: req.params.id,
      trxId: parsed.data.trx_id,
      method: parsed.data.method,
      senderNumber: parsed.data.sender_number,
    });

    if (result.ok && result.invoiceId) {
      // Dog-fooded platform gateway: if invoice belongs to system brand, auto-activate plan order
      const invRow = db
        .prepare(
          `SELECT i.public_id, i.order_id, b.is_system
           FROM invoices i JOIN brands b ON b.id = i.brand_id
           WHERE i.id = ? LIMIT 1`,
        )
        .get(result.invoiceId) as { public_id: string; order_id: string | null; is_system: number } | undefined;
      if (invRow?.is_system && invRow.order_id) {
        const order = db.prepare('SELECT id, user_id, plan_id, amount_bdt FROM plan_orders WHERE id = ? LIMIT 1').get(invRow.order_id) as
          | { id: string; user_id: string; plan_id: string; amount_bdt: number }
          | undefined;
        if (order) {
          const plan = db.prepare('SELECT id, duration_days, billing_cycle FROM plans WHERE id = ? LIMIT 1').get(order.plan_id) as
            | { id: string; duration_days: number; billing_cycle: string }
            | undefined;
          if (plan) {
            const expiresAt = new Date(Date.now() + (plan.duration_days || 30) * 86400000).toISOString();
            db.prepare('UPDATE plan_orders SET status = \'paid\', trx_id = ? WHERE id = ?').run(parsed.data.trx_id.toUpperCase(), order.id);
            db.prepare('UPDATE platform_invoices SET status = \'paid\', paid_at = datetime(\'now\') WHERE order_id = ?').run(order.id);
            db.prepare('UPDATE users SET plan_id = ?, plan_expires_at = ? WHERE id = ?').run(plan.id, expiresAt, order.user_id);
            db.prepare(
              `INSERT INTO subscriptions (id, user_id, plan_id, starts_at, expires_at, amount_paid, source, status)
               VALUES (?, ?, ?, datetime('now'), ?, ?, 'self_purchase', ?)`,
            ).run(`sub_${Date.now()}`, order.user_id, plan.id, expiresAt, order.amount_bdt, plan.billing_cycle === 'trial' ? 'trial' : 'active');
          }
        }
      }
      void dispatchWebhook(db, result.invoiceId);
    }

    console.info(`[verify] invoice=${req.params.id} trx=${maskTrx(parsed.data.trx_id)} status=${result.status}`);
    res.status(result.ok ? 200 : 422).json(result);
  });

  router.post('/invoices/:id/cancel', (req, res) => {
    db.prepare(`UPDATE invoices SET status = 'cancelled' WHERE (public_id = ? OR id = ?) AND status = 'pending'`).run(
      req.params.id,
      req.params.id,
    );
    res.json({ ok: true });
  });

  // --- Android Device Endpoints (HMAC Signed) ---
  router.get('/device/config', requireDeviceAuth(db), (_req, res) => {
    const rules = db.prepare('SELECT sender_whitelist_json FROM parser_rules WHERE active = 1').all() as Array<{
      sender_whitelist_json: string;
    }>;
    const whitelist = Array.from(new Set(rules.flatMap((r) => JSON.parse(r.sender_whitelist_json) as string[])));
    const release = db.prepare('SELECT version, min_version, mandatory, download_url FROM app_releases ORDER BY created_at DESC LIMIT 1').get();
    res.json({ sender_whitelist: whitelist, release });
  });

  router.post('/device/heartbeat', requireDeviceAuth(db), (req, res) => {
    const parsed = z
      .object({
        battery_pct: z.number().min(0).max(100).optional(),
        android_version: z.string().max(40).optional(),
        app_version: z.string().max(40).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid heartbeat payload.' } });
      return;
    }
    db.prepare(
      `UPDATE devices SET online = 1, last_seen_at = ?, battery_pct = COALESCE(?, battery_pct), android_version = COALESCE(?, android_version), app_version = COALESCE(?, app_version)
       WHERE id = ?`,
    ).run(
      new Date().toISOString(),
      parsed.data.battery_pct ?? null,
      parsed.data.android_version ?? null,
      parsed.data.app_version ?? null,
      req.device!.id,
    );
    res.json({ ok: true });
  });

  router.post('/device/sms', requireDeviceAuth(db), (req, res) => {
    const parsed = z
      .object({
        sender: z.string().min(1).max(40),
        body: z.string().min(1).max(2000),
        received_at: z.string(),
        sim_slot: z.number().int().min(0).max(3).default(0),
        sms_hash: z.string().min(8).max(128),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid SMS payload.' } });
      return;
    }

    const result = ingestDeviceSms(db, {
      deviceId: req.device!.id,
      userId: req.device!.user_id,
      sender: parsed.data.sender,
      body: parsed.data.body,
      receivedAt: parsed.data.received_at,
      simSlot: parsed.data.sim_slot,
      smsHash: parsed.data.sms_hash,
    });
    res.status(result.status === 'duplicate' ? 200 : 201).json(result);
  });

  // --- Authenticated Merchant Routes (Cookie + CSRF guard) ---
  router.get('/brands', requireCookieAuth, (req, res) => {
    const rows = db
      .prepare('SELECT id, name, logo_url, website_url, contact_number, webhook_url, success_url, cancel_url, payment_timeout_minutes, theme_color, active, created_at FROM brands WHERE user_id = ?')
      .all(req.authUser!.id);
    res.json(rows);
  });

  router.post('/brands', requireCookieAuth, csrfOriginCheck, enforcePlanLimits(db, 'brands'), (req, res) => {
    const parsed = z.object({ name: z.string().min(2).max(80), website_url: z.string().optional(), webhook_url: z.string().optional() }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Brand name is required.' } });
      return;
    }
    const id = `br_${Date.now()}`;
    const brandKey = randomKey('bk', 12);
    const webhookSecret = randomKey('whsec', 16);
    db.prepare(
      `INSERT INTO brands (id, user_id, name, website_url, webhook_url, webhook_secret, brand_key, brand_key_hash)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, req.authUser!.id, parsed.data.name, parsed.data.website_url ?? '', parsed.data.webhook_url ?? '', webhookSecret, brandKey, sha256Hex(brandKey));
    // Return plaintext key & secret only once upon creation
    res.status(201).json({ id, name: parsed.data.name, brand_key: brandKey, webhook_secret: webhookSecret });
  });

  // --- Admin Routes ---
  router.get('/admin/overview', requireCookieAuth, requireAdmin, (_req, res) => {
    const usersCount = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
    const invoicesCount = (db.prepare('SELECT COUNT(*) as c FROM invoices').get() as { c: number }).c;
    const activeDevices = (db.prepare('SELECT COUNT(*) as c FROM devices WHERE online = 1').get() as { c: number }).c;
    res.json({ usersCount, invoicesCount, activeDevices });
  });

  router.use('/billing', buildBillingRouter(db));
  router.use('/admin', buildAdminPhaseARouter(db));
  router.use('/admin', buildAdminPhaseBRouter(db));
  router.use('/seo', buildPublicSeoRouter(db));
  router.use('/admin', buildAdminPhaseCRouter(db));
  router.use('/admin', buildAdminPhaseDRouter(db));
  router.use('/admin', buildAdminPhaseERouter(db));
  router.use('/admin', buildAdminPhaseFRouter(db));
  router.use('/admin', buildAdminPhaseGRouter(db));

  return router;
}
