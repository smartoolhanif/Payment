import type { NextFunction, Request, Response } from 'express';
import type { DbInstance } from '../../db/index.js';

export type LimitResource = 'brands' | 'devices' | 'wallets' | 'payment_links' | 'invoices';

export interface EffectiveLimits {
  planId: string | null;
  planName: string;
  expired: boolean;
  expiresAt: string | null;
  maxBrands: number;
  maxDevices: number;
  maxWallets: number;
  maxPaymentLinks: number;
  maxMonthlyPayments: number;
}

export function getEffectiveLimits(db: DbInstance, userId: string): EffectiveLimits {
  const user = db
    .prepare('SELECT plan_id, plan_expires_at, limits_override_json FROM users WHERE id = ? LIMIT 1')
    .get(userId) as
    | { plan_id: string | null; plan_expires_at: string | null; limits_override_json: string | null }
    | undefined;

  if (!user || !user.plan_id) {
    return {
      planId: null,
      planName: 'None',
      expired: true,
      expiresAt: null,
      maxBrands: 0,
      maxDevices: 0,
      maxWallets: 0,
      maxPaymentLinks: 0,
      maxMonthlyPayments: 0,
    };
  }

  const plan = db
    .prepare(
      `SELECT id, name_en, grace_period_days, max_brands, max_devices, max_wallets, max_payment_links, max_monthly_payments
       FROM plans WHERE id = ? LIMIT 1`,
    )
    .get(user.plan_id) as
    | {
        id: string;
        name_en: string;
        grace_period_days: number;
        max_brands: number;
        max_devices: number;
        max_wallets: number;
        max_payment_links: number;
        max_monthly_payments: number;
      }
    | undefined;

  if (!plan) {
    return {
      planId: user.plan_id,
      planName: 'Unknown',
      expired: true,
      expiresAt: user.plan_expires_at,
      maxBrands: 0,
      maxDevices: 0,
      maxWallets: 0,
      maxPaymentLinks: 0,
      maxMonthlyPayments: 0,
    };
  }

  let overrides: Record<string, number> = {};
  try {
    overrides = user.limits_override_json ? (JSON.parse(user.limits_override_json) as Record<string, number>) : {};
  } catch {
    overrides = {};
  }

  const graceMs = (plan.grace_period_days ?? 0) * 86400000;
  const expired = user.plan_expires_at
    ? new Date(user.plan_expires_at).getTime() + graceMs < Date.now()
    : false;

  return {
    planId: plan.id,
    planName: plan.name_en,
    expired,
    expiresAt: user.plan_expires_at,
    maxBrands: overrides.maxBrands ?? plan.max_brands,
    maxDevices: overrides.maxDevices ?? plan.max_devices,
    maxWallets: overrides.maxWallets ?? plan.max_wallets,
    maxPaymentLinks: overrides.maxPaymentLinks ?? plan.max_payment_links ?? 5,
    maxMonthlyPayments: overrides.maxMonthlyPayments ?? plan.max_monthly_payments,
  };
}

function countResourceUsage(db: DbInstance, userId: string, resource: LimitResource): number {
  switch (resource) {
    case 'brands':
      return (db.prepare('SELECT COUNT(*) as c FROM brands WHERE user_id = ? AND active = 1 AND is_system = 0').get(userId) as { c: number }).c;
    case 'devices':
      return (db.prepare('SELECT COUNT(*) as c FROM devices WHERE user_id = ? AND active = 1').get(userId) as { c: number }).c;
    case 'wallets':
      return (db.prepare('SELECT COUNT(*) as c FROM wallets WHERE user_id = ? AND active = 1').get(userId) as { c: number }).c;
    case 'payment_links':
      return (db.prepare('SELECT COUNT(*) as c FROM payment_links WHERE user_id = ? AND active = 1').get(userId) as { c: number }).c;
    case 'invoices': {
      const monthPrefix = new Date().toISOString().slice(0, 7);
      return (
        db
          .prepare("SELECT COUNT(*) as c FROM invoices WHERE user_id = ? AND created_at LIKE ?")
          .get(userId, `${monthPrefix}%`) as { c: number }
      ).c;
    }
  }
}

/**
 * Single reusable entitlement middleware used by brand/device/wallet/link/invoice creation routes.
 */
export function enforcePlanLimits(db: DbInstance, resource: LimitResource) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const userId = req.authUser?.id ?? req.brand?.user_id;
    if (!userId) {
      res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } });
      return;
    }

    const limits = getEffectiveLimits(db, userId);
    if (limits.expired) {
      res.status(403).json({
        error: {
          code: 'PLAN_EXPIRED',
          message: `Your plan (${limits.planName}) has expired. Renew or upgrade to create ${resource}.`,
        },
      });
      return;
    }

    const used = countResourceUsage(db, userId, resource);
    const maxMap: Record<LimitResource, number> = {
      brands: limits.maxBrands,
      devices: limits.maxDevices,
      wallets: limits.maxWallets,
      payment_links: limits.maxPaymentLinks,
      invoices: limits.maxMonthlyPayments,
    };
    const limit = maxMap[resource];

    if (used >= limit) {
      res.status(403).json({
        error: {
          code: 'PLAN_LIMIT_REACHED',
          message: `Plan limit reached for ${resource} (${used}/${limit}). Upgrade your plan to add more.`,
          resource,
          used,
          limit,
        },
      });
      return;
    }

    next();
  };
}

/**
 * Soft-disables excess brands, devices, and wallets after downgrade/expiration without deleting data.
 */
export function enforceDowngradeLimits(db: DbInstance, userId: string): {
  disabledBrands: number;
  disabledDevices: number;
  disabledWallets: number;
} {
  const limits = getEffectiveLimits(db, userId);
  const disableExcess = (table: 'brands' | 'devices' | 'wallets', keep: number, extraWhere = '') => {
    const ids = db
      .prepare(`SELECT id FROM ${table} WHERE user_id = ? AND active = 1 ${extraWhere} ORDER BY created_at ASC`)
      .all(userId) as Array<{ id: string }>;
    const toDisable = ids.slice(Math.max(0, keep));
    const stmt = db.prepare(`UPDATE ${table} SET active = 0 WHERE id = ?`);
    for (const row of toDisable) stmt.run(row.id);
    return toDisable.length;
  };

  return {
    disabledBrands: disableExcess('brands', limits.maxBrands, 'AND is_system = 0'),
    disabledDevices: disableExcess('devices', limits.maxDevices),
    disabledWallets: disableExcess('wallets', limits.maxWallets),
  };
}
