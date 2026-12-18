import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { DbInstance } from '../../db/index.js';
import { env } from '../config/env.js';
import { hmacSha256Hex, sha256Hex, timingSafeEqualHex } from '../utils/crypto.js';

export interface AuthUser {
  id: string;
  email: string;
  role: 'user' | 'admin' | 'super_admin';
  roleId?: string | null;
}

declare global {
  namespace Express {
    interface Request {
      rawBody?: string;
      authUser?: AuthUser;
      brand?: { id: string; user_id: string; name: string; webhook_url: string | null; success_url: string | null; cancel_url: string | null; payment_timeout_minutes: number };
      device?: { id: string; user_id: string; device_secret: string };
    }
  }
}

export function requireCookieAuth(req: Request, res: Response, next: NextFunction): void {
  const token = req.cookies?.paynest_token as string | undefined;
  if (!token) {
    res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } });
    return;
  }
  try {
    const decoded = jwt.verify(token, env.jwtSecret) as AuthUser;
    req.authUser = decoded;
    next();
  } catch {
    res.status(401).json({ error: { code: 'INVALID_TOKEN', message: 'Session expired or invalid.' } });
  }
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.authUser || (req.authUser.role !== 'admin' && req.authUser.role !== 'super_admin')) {
    res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Admin privileges required.' } });
    return;
  }
  next();
}

export function getUserPermissions(db: DbInstance, authUser: AuthUser): string[] {
  if (authUser.role === 'super_admin') {
    const rows = db.prepare('SELECT key FROM permissions').all() as Array<{ key: string }>;
    return rows.map((r) => r.key);
  }
  const userRow = db
    .prepare('SELECT role, role_id FROM users WHERE id = ? LIMIT 1')
    .get(authUser.id) as { role: string; role_id: string | null } | undefined;
  if (!userRow) return [];
  if (userRow.role === 'super_admin') {
    const rows = db.prepare('SELECT key FROM permissions').all() as Array<{ key: string }>;
    return rows.map((r) => r.key);
  }
  const roleId = userRow.role_id || authUser.roleId;
  if (!roleId) return [];
  const rows = db
    .prepare('SELECT permission_key FROM role_permissions WHERE role_id = ?')
    .all(roleId) as Array<{ permission_key: string }>;
  return rows.map((r) => r.permission_key);
}

export function requirePermission(db: DbInstance, permissionKey: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.authUser || (req.authUser.role !== 'admin' && req.authUser.role !== 'super_admin')) {
      res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Admin privileges required.' } });
      return;
    }
    if (req.authUser.role === 'super_admin') {
      next();
      return;
    }
    const perms = getUserPermissions(db, req.authUser);
    if (!perms.includes(permissionKey)) {
      res.status(403).json({
        error: { code: 'MISSING_PERMISSION', message: `Permission required: ${permissionKey}` },
      });
      return;
    }
    next();
  };
}

export function writeAuditLog(
  db: DbInstance,
  req: Request,
  entry: {
    action: string;
    target: string;
    before?: unknown;
    after?: unknown;
  },
): void {
  const actorEmail = req.authUser?.email ?? 'system';
  const id = `aud_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  db.prepare(
    `INSERT INTO audit_logs (id, actor, actor_id, actor_role, action, target, before_json, after_json, ip_address, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    actorEmail,
    req.authUser?.id ?? null,
    req.authUser?.role ?? 'system',
    entry.action,
    entry.target,
    entry.before !== undefined ? JSON.stringify(entry.before) : null,
    entry.after !== undefined ? JSON.stringify(entry.after) : null,
    req.ip || req.socket?.remoteAddress || null,
    String(req.headers['user-agent'] ?? '').slice(0, 240) || null,
  );
}

/**
 * CSRF protection for cookie-authenticated mutating requests.
 */
export function csrfOriginCheck(req: Request, res: Response, next: NextFunction): void {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.headers.origin;
  const xRequested = req.headers['x-requested-with'];
  if (xRequested) return next();
  if (origin && origin === env.corsOrigin) return next();
  res.status(403).json({ error: { code: 'CSRF_BLOCKED', message: 'Invalid request origin.' } });
}

export function requireBrandKey(db: DbInstance) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = String(req.headers['x-brand-key'] ?? '').trim();
    if (!key) {
      res.status(401).json({ error: { code: 'MISSING_BRAND_KEY', message: 'X-Brand-Key header is required.' } });
      return;
    }
    const keyHash = sha256Hex(key);
    const brand = db
      .prepare('SELECT id, user_id, name, webhook_url, success_url, cancel_url, payment_timeout_minutes FROM brands WHERE brand_key_hash = ? AND active = 1 LIMIT 1')
      .get(keyHash) as Express.Request['brand'] | undefined;
    if (!brand) {
      res.status(401).json({ error: { code: 'INVALID_BRAND_KEY', message: 'Invalid or inactive Brand Key.' } });
      return;
    }
    req.brand = brand;
    next();
  };
}

export function verifyDeviceSignature(params: {
  rawBody: string;
  timestamp: string;
  signature: string;
  secret: string;
  nowMs?: number;
}): { ok: boolean; reason?: string } {
  const tsNum = Number(params.timestamp);
  if (!Number.isFinite(tsNum)) return { ok: false, reason: 'invalid_timestamp' };
  const skewMs = Math.abs((params.nowMs ?? Date.now()) - tsNum * 1000);
  if (skewMs > 5 * 60 * 1000) return { ok: false, reason: 'timestamp_skew' };

  const expected = hmacSha256Hex(`${params.rawBody}${params.timestamp}`, params.secret);
  const supplied = params.signature.replace(/^sha256=/i, '').trim();
  if (!timingSafeEqualHex(expected, supplied)) {
    return { ok: false, reason: 'invalid_signature' };
  }
  return { ok: true };
}

export function requireDeviceAuth(db: DbInstance) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const deviceKey = String(req.headers['x-device-key'] ?? '').trim();
    const signature = String(req.headers['x-signature'] ?? '').trim();
    const timestamp = String(req.headers['x-timestamp'] ?? '').trim();
    const nonce = String(req.headers['x-nonce'] ?? '').trim();

    if (!deviceKey || !signature || !timestamp || !nonce) {
      res.status(401).json({ error: { code: 'MISSING_DEVICE_HEADERS', message: 'Signed device headers required.' } });
      return;
    }

    const device = db
      .prepare('SELECT id, user_id, device_secret FROM devices WHERE device_key = ? AND active = 1 LIMIT 1')
      .get(deviceKey) as Express.Request['device'] | undefined;

    if (!device) {
      res.status(401).json({ error: { code: 'INVALID_DEVICE', message: 'Invalid or disabled device.' } });
      return;
    }

    const check = verifyDeviceSignature({
      rawBody: req.rawBody ?? '',
      timestamp,
      signature,
      secret: device.device_secret,
    });
    if (!check.ok) {
      res.status(401).json({ error: { code: 'INVALID_SIGNATURE', message: check.reason ?? 'Signature mismatch.' } });
      return;
    }

    // Nonce replay protection
    const seen = db
      .prepare('SELECT nonce FROM device_nonces WHERE device_id = ? AND nonce = ?')
      .get(device.id, nonce);
    if (seen) {
      res.status(409).json({ error: { code: 'REPLAY_DETECTED', message: 'Duplicate request nonce.' } });
      return;
    }
    db.prepare('INSERT INTO device_nonces (device_id, nonce) VALUES (?, ?)').run(device.id, nonce);

    req.device = device;
    next();
  };
}
