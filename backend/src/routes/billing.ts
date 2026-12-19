import { Router } from 'express';
import { z } from 'zod';
import type { DbInstance } from '../../db/index.js';
import { env } from '../config/env.js';
import { csrfOriginCheck, requireCookieAuth } from '../middleware/auth.js';

export function buildBillingRouter(db: DbInstance): Router {
  const router = Router();
  router.use(requireCookieAuth);

  // Validate a coupon against a plan
  router.post('/coupon/validate', (req, res) => {
    const parsed = z.object({ code: z.string().min(1), planId: z.string().min(1) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Coupon code and planId required.' } });
      return;
    }
    const plan = db.prepare('SELECT id, price_bdt FROM plans WHERE id = ?').get(parsed.data.planId) as
      | { id: string; price_bdt: number }
      | undefined;
    if (!plan) {
      res.status(404).json({ error: { code: 'PLAN_NOT_FOUND', message: 'Plan not found.' } });
      return;
    }
    const coupon = db.prepare('SELECT * FROM coupons WHERE UPPER(code) = UPPER(?) AND active = 1 LIMIT 1').get(parsed.data.code.trim()) as
      | {
          id: string;
          code: string;
          type: 'percent' | 'fixed';
          value: number;
          max_discount: number | null;
          applicable_plan_ids_json: string;
          min_amount: number;
          usage_limit_total: number | null;
          usage_limit_per_user: number | null;
          used_count: number;
          valid_from: string | null;
          valid_to: string | null;
        }
      | undefined;
    if (!coupon) {
      res.status(404).json({ error: { code: 'INVALID_COUPON', message: 'Coupon not found or inactive.' } });
      return;
    }
    const now = Date.now();
    if (coupon.valid_from && new Date(coupon.valid_from).getTime() > now) {
      res.status(400).json({ error: { code: 'COUPON_NOT_STARTED', message: 'Coupon is not active yet.' } });
      return;
    }
    if (coupon.valid_to && new Date(coupon.valid_to).getTime() < now) {
      res.status(400).json({ error: { code: 'COUPON_EXPIRED', message: 'Coupon has expired.' } });
      return;
    }
    if (coupon.usage_limit_total && coupon.used_count >= coupon.usage_limit_total) {
      res.status(400).json({ error: { code: 'COUPON_EXHAUSTED', message: 'Coupon usage limit reached.' } });
      return;
    }
    const applicable = JSON.parse(coupon.applicable_plan_ids_json || '[]') as string[];
    if (applicable.length > 0 && !applicable.includes(plan.id)) {
      res.status(400).json({ error: { code: 'COUPON_PLAN_MISMATCH', message: 'Coupon is not valid for this plan.' } });
      return;
    }
    if (plan.price_bdt < coupon.min_amount) {
      res.status(400).json({ error: { code: 'COUPON_MIN_AMOUNT', message: `Minimum order ৳${coupon.min_amount} required.` } });
      return;
    }
    let discount = coupon.type === 'percent' ? (plan.price_bdt * coupon.value) / 100 : coupon.value;
    if (coupon.max_discount !== null) discount = Math.min(discount, coupon.max_discount);
    discount = Math.min(plan.price_bdt, Math.round(discount * 100) / 100);
    res.json({ valid: true, code: coupon.code, discountBdt: discount, couponId: coupon.id });
  });

  // Create plan purchase order + system-brand platform invoice
  router.post('/orders', csrfOriginCheck, (req, res) => {
    const parsed = z
      .object({
        planId: z.string().min(1),
        couponCode: z.string().optional(),
        useCredit: z.boolean().default(false),
        paymentMode: z.enum(['auto', 'manual', 'credit']).default('auto'),
        method: z.string().default('bkash'),
        trxId: z.string().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid order.' } });
      return;
    }

    const plan = db.prepare('SELECT * FROM plans WHERE id = ?').get(parsed.data.planId) as
      | { id: string; name_en: string; price_bdt: number; duration_days: number }
      | undefined;
    if (!plan) {
      res.status(404).json({ error: { code: 'PLAN_NOT_FOUND', message: 'Plan not found.' } });
      return;
    }

    const user = db.prepare('SELECT id, name, wallet_balance FROM users WHERE id = ?').get(req.authUser!.id) as {
      id: string;
      name: string;
      wallet_balance: number;
    };

    const gwSettingsRow = db.prepare(`SELECT value_json FROM settings WHERE key = 'platform_gateway_settings'`).get() as
      | { value_json: string }
      | undefined;
    const gwSettings = gwSettingsRow ? (JSON.parse(gwSettingsRow.value_json) as { taxPercent?: number; invoiceExpiryMinutes?: number }) : {};
    const taxPercent = Number(gwSettings.taxPercent ?? 0);
    const expiryMinutes = Number(gwSettings.invoiceExpiryMinutes ?? 30);

    const subtotal = plan.price_bdt;
    let discount = 0;
    let appliedCouponId: string | null = null;
    if (parsed.data.couponCode) {
      const coupon = db.prepare('SELECT * FROM coupons WHERE UPPER(code) = UPPER(?) AND active = 1 LIMIT 1').get(parsed.data.couponCode.trim()) as
        | { id: string; type: 'percent' | 'fixed'; value: number; max_discount: number | null }
        | undefined;
      if (coupon) {
        discount = coupon.type === 'percent' ? (subtotal * coupon.value) / 100 : coupon.value;
        if (coupon.max_discount !== null) discount = Math.min(discount, coupon.max_discount);
        discount = Math.min(subtotal, Math.round(discount * 100) / 100);
        appliedCouponId = coupon.id;
      }
    }
    const taxable = Math.max(0, subtotal - discount);
    const tax = Math.round(((taxable * taxPercent) / 100) * 100) / 100;
    const gross = taxable + tax;
    const creditUsed = parsed.data.useCredit ? Math.min(user.wallet_balance, gross) : 0;
    const totalDue = Math.max(0, Math.round((gross - creditUsed) * 100) / 100);

    const orderId = `po_${Date.now()}`;
    const pinvNum = `PINV-${new Date().toISOString().slice(0, 7).replace('-', '')}-${String(Date.now()).slice(-4)}`;
    const sysBrand = db.prepare('SELECT id, user_id FROM brands WHERE is_system = 1 LIMIT 1').get() as
      | { id: string; user_id: string }
      | undefined;

    if (totalDue === 0 && parsed.data.useCredit) {
      db.prepare(`UPDATE users SET wallet_balance = wallet_balance - ?, plan_id = ?, plan_expires_at = ? WHERE id = ?`).run(
        creditUsed,
        plan.id,
        new Date(Date.now() + (plan.duration_days || 30) * 86400000).toISOString(),
        user.id,
      );
      db.prepare(
        `INSERT INTO plan_orders (id, user_id, plan_id, subtotal_bdt, discount_bdt, tax_bdt, credit_used_bdt, amount_bdt, coupon_code, method, trx_id, invoice_public_id, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, 'credit', ?, ?, 'paid')`,
      ).run(orderId, user.id, plan.id, subtotal, discount, tax, creditUsed, parsed.data.couponCode ?? null, `CREDIT-${String(Date.now()).slice(-6)}`, pinvNum);
      db.prepare(
        `INSERT INTO platform_invoices (id, invoice_number, user_id, plan_id, order_id, system_invoice_public_id, subtotal_bdt, discount_bdt, tax_bdt, credit_used_bdt, total_bdt, status, paid_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'paid', datetime('now'))`,
      ).run(`pi_${Date.now()}`, pinvNum, user.id, plan.id, orderId, pinvNum, subtotal, discount, tax, creditUsed);
      res.status(201).json({ orderId, invoiceNumber: pinvNum, status: 'paid', paymentUrl: null });
      return;
    }

    if (sysBrand && parsed.data.paymentMode === 'auto') {
      const expiresAt = new Date(Date.now() + expiryMinutes * 60000).toISOString();
      db.prepare(
        `INSERT INTO invoices (id, public_id, brand_id, user_id, amount, currency, customer_name, customer_ref, order_id, success_url, cancel_url, webhook_url, source, expires_at)
         VALUES (?, ?, ?, ?, ?, 'BDT', ?, ?, ?, '/app/plans?paid=1', '/app/plans', '', 'api', ?)`,
      ).run(`inv_${Date.now()}`, pinvNum, sysBrand.id, sysBrand.user_id, totalDue, user.name, user.id, orderId, expiresAt);
    }

    const orderStatus = parsed.data.paymentMode === 'manual' ? 'awaiting_verification' : 'pending';
    db.prepare(
      `INSERT INTO plan_orders (id, user_id, plan_id, subtotal_bdt, discount_bdt, tax_bdt, credit_used_bdt, amount_bdt, coupon_code, method, trx_id, invoice_public_id, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(orderId, user.id, plan.id, subtotal, discount, tax, creditUsed, totalDue, parsed.data.couponCode ?? null, parsed.data.method, parsed.data.trxId ?? 'PENDING', pinvNum, orderStatus);

    db.prepare(
      `INSERT INTO platform_invoices (id, invoice_number, user_id, plan_id, order_id, system_invoice_public_id, subtotal_bdt, discount_bdt, tax_bdt, credit_used_bdt, total_bdt, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
    ).run(`pi_${Date.now()}`, pinvNum, user.id, plan.id, orderId, pinvNum, subtotal, discount, tax, creditUsed, totalDue);

    if (appliedCouponId) {
      db.prepare('UPDATE coupons SET used_count = used_count + 1 WHERE id = ?').run(appliedCouponId);
      db.prepare('INSERT INTO coupon_redemptions (id, coupon_id, user_id, order_id, discount_amount) VALUES (?, ?, ?, ?, ?)').run(
        `cr_${Date.now()}`,
        appliedCouponId,
        user.id,
        orderId,
        discount,
      );
    }

    res.status(201).json({
      orderId,
      invoiceNumber: pinvNum,
      totalDue,
      status: orderStatus,
      paymentUrl: parsed.data.paymentMode === 'auto' ? `${env.appPublicUrl}/pay/?id=${encodeURIComponent(pinvNum)}` : null,
    });
  });

  router.get('/orders', (req, res) => {
    const rows = db
      .prepare('SELECT o.*, p.name_en as plan_name FROM plan_orders o LEFT JOIN plans p ON p.id = o.plan_id WHERE o.user_id = ? ORDER BY o.created_at DESC')
      .all(req.authUser!.id);
    res.json(rows);
  });

  router.get('/subscription', (req, res) => {
    const sub = db
      .prepare('SELECT s.*, p.name_en as plan_name FROM subscriptions s LEFT JOIN plans p ON p.id = s.plan_id WHERE s.user_id = ? ORDER BY s.created_at DESC LIMIT 1')
      .get(req.authUser!.id);
    res.json(sub ?? null);
  });

  router.post('/cancel', csrfOriginCheck, (req, res) => {
    db.prepare(`UPDATE subscriptions SET status = 'cancelled', auto_renew = 0, cancelled_at = datetime('now') WHERE user_id = ? AND status IN ('active', 'trial')`).run(req.authUser!.id);
    res.json({ ok: true });
  });

  return router;
}
