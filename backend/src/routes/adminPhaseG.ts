import { createHmac, randomBytes } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import type { DbInstance } from '../../db/index.js';
import { requireAdmin, requireCookieAuth, requirePermission } from '../middleware/auth.js';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function toBase32(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return out;
}

function fromBase32(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function computeTotp(secretBase32: string, stepOffset = 0): string {
  const key = fromBase32(secretBase32);
  const counter = Math.floor(Date.now() / 30000) + stepOffset;
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac('sha1', key).update(msg).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binCode =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binCode % 1_000_000).padStart(6, '0');
}

function verifyTotpCode(secretBase32: string, code: string): boolean {
  const normalized = code.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized)) return false;
  return [-1, 0, 1].some((offset) => computeTotp(secretBase32, offset) === normalized);
}

export function isValueBlocked(
  db: DbInstance,
  checks: { ip?: string; email?: string; phone?: string; device?: string },
): { blocked: boolean; match?: { type: string; value: string; reason: string } } {
  const nowIso = new Date().toISOString();
  const rows = db
    .prepare(
      `SELECT id, type, value, reason FROM blocklist
       WHERE active = 1 AND (expires_at IS NULL OR expires_at > ?)`,
    )
    .all(nowIso) as Array<{ id: string; type: string; value: string; reason: string }>;

  const emailLower = checks.email?.toLowerCase().trim() ?? '';
  const domain = emailLower.includes('@') ? emailLower.split('@')[1] : '';
  const ip = checks.ip?.trim() ?? '';
  const phone = checks.phone?.trim() ?? '';
  const device = checks.device?.trim() ?? '';

  for (const r of rows) {
    const val = r.value.toLowerCase().trim();
    const hit =
      (r.type === 'ip' && ip && ip === val) ||
      (r.type === 'cidr' && ip && val.includes('/') && ip.startsWith(val.split('/')[0].split('.').slice(0, 3).join('.'))) ||
      (r.type === 'email' && emailLower && emailLower === val) ||
      (r.type === 'domain' && domain && (domain === val || domain.endsWith(`.${val}`))) ||
      (r.type === 'phone' && phone && phone === val) ||
      (r.type === 'device' && device && device === val);
    if (hit) {
      db.prepare('UPDATE blocklist SET hits = hits + 1 WHERE id = ?').run(r.id);
      return { blocked: true, match: { type: r.type, value: r.value, reason: r.reason } };
    }
  }
  return { blocked: false };
}

export function buildAdminPhaseGRouter(db: DbInstance): Router {
  const router = Router();
  router.use(requireCookieAuth, requireAdmin);

  const writeAudit = (actor: string, actorId: string | undefined, action: string, target: string, after?: unknown) => {
    db.prepare(
      `INSERT INTO audit_logs (id, actor, actor_id, actor_role, action, target, after_json)
       VALUES (?, ?, ?, 'admin', ?, ?, ?)`,
    ).run(
      `aud_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      actor,
      actorId ?? null,
      action,
      target,
      after ? JSON.stringify(after) : null,
    );
  };

  // --- Fraud & Risk Center ---
  router.get('/fraud', requirePermission(db, 'fraud.manage'), (req, res) => {
    const status = String(req.query.status ?? '').trim();
    const items = status
      ? db.prepare('SELECT * FROM flags WHERE status = ? ORDER BY created_at DESC LIMIT 200').all(status)
      : db.prepare('SELECT * FROM flags ORDER BY created_at DESC LIMIT 200').all();
    res.json({ items });
  });

  router.post('/fraud/:id/action', requirePermission(db, 'fraud.manage'), (req, res) => {
    const parsed = z
      .object({
        action: z.enum(['dismiss', 'block_trx', 'block_ip', 'suspend_user']),
        note: z.string().max(400).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid fraud action.' } });
      return;
    }

    const flag = db.prepare('SELECT * FROM flags WHERE id = ? LIMIT 1').get(req.params.id) as
      | { id: string; trx_id: string | null; ip_address: string | null; phone_number: string | null; user_id: string | null; reason: string }
      | undefined;
    if (!flag) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Fraud flag not found.' } });
      return;
    }

    const actor = req.authUser!.email;
    const note = parsed.data.note ?? '';

    if (parsed.data.action === 'dismiss') {
      db.prepare(
        `UPDATE flags SET status = 'dismissed', resolution_note = ?, resolved_by = ?, resolved_at = datetime('now') WHERE id = ?`,
      ).run(note || 'Dismissed by admin', actor, flag.id);
    } else {
      if (parsed.data.action === 'block_trx' && flag.trx_id) {
        db.prepare(
          `INSERT OR IGNORE INTO blocked_trx (id, scope, trx_id, reason, added_by) VALUES (?, 'global', ?, ?, ?)`,
        ).run(`blk_${Date.now()}`, flag.trx_id.toUpperCase(), note || flag.reason, actor);
      }
      if (parsed.data.action === 'block_ip' && (flag.ip_address || flag.phone_number)) {
        const type = flag.ip_address ? 'ip' : 'phone';
        const val = (flag.ip_address || flag.phone_number)!;
        db.prepare(
          `INSERT OR IGNORE INTO blocklist (id, type, value, reason, active, created_by) VALUES (?, ?, ?, ?, 1, ?)`,
        ).run(`bl_${Date.now()}`, type, val, note || flag.reason, actor);
      }
      if (parsed.data.action === 'suspend_user' && flag.user_id) {
        db.prepare(`UPDATE users SET status = 'suspended' WHERE id = ?`).run(flag.user_id);
      }
      db.prepare(
        `UPDATE flags SET status = 'resolved', resolution_note = ?, resolved_by = ?, resolved_at = datetime('now') WHERE id = ?`,
      ).run(note || parsed.data.action, actor, flag.id);
    }

    writeAudit(actor, req.authUser!.id, `fraud.${parsed.data.action}`, flag.id, { note });
    res.json({ ok: true });
  });

  // --- Blocklist ---
  router.get('/blocklist', requirePermission(db, 'blocklist.manage'), (req, res) => {
    const type = String(req.query.type ?? '').trim();
    const items = type
      ? db.prepare('SELECT * FROM blocklist WHERE type = ? ORDER BY created_at DESC').all(type)
      : db.prepare('SELECT * FROM blocklist ORDER BY created_at DESC').all();
    res.json({ items });
  });

  router.post('/blocklist', requirePermission(db, 'blocklist.manage'), (req, res) => {
    const parsed = z
      .object({
        type: z.enum(['ip', 'cidr', 'phone', 'email', 'domain', 'device']),
        value: z.string().min(2).max(160),
        reason: z.string().max(400).optional(),
        expiresAt: z.string().nullable().optional(),
        active: z.boolean().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid entry.' } });
      return;
    }
    const id = `bl_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const value = parsed.data.value.trim();
    db.prepare(
      `INSERT INTO blocklist (id, type, value, reason, expires_at, active, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(type, value) DO UPDATE SET reason=excluded.reason, expires_at=excluded.expires_at, active=excluded.active`,
    ).run(
      id,
      parsed.data.type,
      value,
      parsed.data.reason ?? '',
      parsed.data.expiresAt ?? null,
      parsed.data.active === false ? 0 : 1,
      req.authUser!.email,
    );
    writeAudit(req.authUser!.email, req.authUser!.id, 'blocklist.save', `${parsed.data.type}:${value}`);
    res.status(201).json({ id, ok: true });
  });

  router.put('/blocklist/:id', requirePermission(db, 'blocklist.manage'), (req, res) => {
    const active = req.body?.active ? 1 : 0;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
    if (reason !== undefined) {
      db.prepare('UPDATE blocklist SET active = ?, reason = ? WHERE id = ?').run(active, reason, req.params.id);
    } else {
      db.prepare('UPDATE blocklist SET active = ? WHERE id = ?').run(active, req.params.id);
    }
    writeAudit(req.authUser!.email, req.authUser!.id, 'blocklist.update', req.params.id, { active: Boolean(active) });
    res.json({ ok: true });
  });

  router.delete('/blocklist/:id', requirePermission(db, 'blocklist.manage'), (req, res) => {
    db.prepare('DELETE FROM blocklist WHERE id = ?').run(req.params.id);
    writeAudit(req.authUser!.email, req.authUser!.id, 'blocklist.delete', req.params.id);
    res.json({ ok: true });
  });

  // --- Affiliates / Referrals ---
  router.get('/affiliates', requirePermission(db, 'affiliates.manage'), (_req, res) => {
    const settings = db.prepare('SELECT * FROM affiliate_settings WHERE id = \'default\' LIMIT 1').get();
    const affiliates = db
      .prepare(
        `SELECT a.*, u.name as user_name, u.email as user_email
         FROM affiliates a JOIN users u ON u.id = a.user_id ORDER BY a.total_earned DESC`,
      )
      .all();
    const referrals = db
      .prepare(
        `SELECT r.*, ua.name as affiliate_name, ur.name as referred_name, ur.email as referred_email
         FROM referrals r
         JOIN users ua ON ua.id = r.affiliate_user_id
         JOIN users ur ON ur.id = r.referred_user_id
         ORDER BY r.created_at DESC LIMIT 200`,
      )
      .all();
    const commissions = db
      .prepare(
        `SELECT c.*, u.name as affiliate_name
         FROM commissions c JOIN users u ON u.id = c.affiliate_user_id
         ORDER BY c.created_at DESC LIMIT 200`,
      )
      .all();
    const payouts = db
      .prepare(
        `SELECT p.*, u.name as affiliate_name, u.email as affiliate_email
         FROM payout_requests p JOIN users u ON u.id = p.affiliate_user_id
         ORDER BY p.created_at DESC LIMIT 200`,
      )
      .all();
    res.json({ settings: settings ?? null, affiliates, referrals, commissions, payouts });
  });

  router.put('/affiliates/settings', requirePermission(db, 'affiliates.manage'), (req, res) => {
    const b = req.body as Record<string, unknown>;
    db.prepare(
      `INSERT INTO affiliate_settings (id, enabled, commission_type, commission_value, recurring, min_payout_bdt, payout_methods_json, updated_at)
       VALUES ('default', ?, ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(id) DO UPDATE SET enabled=excluded.enabled, commission_type=excluded.commission_type,
       commission_value=excluded.commission_value, recurring=excluded.recurring, min_payout_bdt=excluded.min_payout_bdt,
       payout_methods_json=excluded.payout_methods_json, updated_at=datetime('now')`,
    ).run(
      b.enabled ? 1 : 0,
      b.commissionType === 'fixed' ? 'fixed' : 'percent',
      Number(b.commissionValue ?? 15),
      b.recurring ? 1 : 0,
      Number(b.minPayoutBdt ?? 500),
      JSON.stringify(Array.isArray(b.payoutMethods) ? b.payoutMethods : ['bkash', 'nagad']),
    );
    writeAudit(req.authUser!.email, req.authUser!.id, 'affiliate.settings_update', 'default', b);
    res.json({ ok: true });
  });

  router.patch('/affiliates/:userId/status', requirePermission(db, 'affiliates.manage'), (req, res) => {
    const status = req.body?.status === 'suspended' ? 'suspended' : 'active';
    db.prepare('UPDATE affiliates SET status = ? WHERE user_id = ?').run(status, req.params.userId);
    writeAudit(req.authUser!.email, req.authUser!.id, 'affiliate.status', req.params.userId, { status });
    res.json({ ok: true });
  });

  router.post('/affiliates/commissions/:id/action', requirePermission(db, 'affiliates.manage'), (req, res) => {
    const action = req.body?.action === 'reject' ? 'rejected' : 'approved';
    const comm = db.prepare('SELECT * FROM commissions WHERE id = ? LIMIT 1').get(req.params.id) as
      | { id: string; affiliate_user_id: string; amount: number; status: string }
      | undefined;
    if (!comm) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Commission not found.' } });
      return;
    }
    db.prepare('UPDATE commissions SET status = ? WHERE id = ?').run(action, comm.id);
    if (comm.status === 'pending' && action === 'approved') {
      db.prepare('UPDATE affiliates SET total_earned = total_earned + ?, available_balance = available_balance + ? WHERE user_id = ?').run(
        comm.amount,
        comm.amount,
        comm.affiliate_user_id,
      );
    }
    writeAudit(req.authUser!.email, req.authUser!.id, `affiliate.commission_${action}`, comm.id);
    res.json({ ok: true });
  });

  router.post('/affiliates/payouts/:id/action', requirePermission(db, 'affiliates.manage'), (req, res) => {
    const parsed = z
      .object({ action: z.enum(['approve', 'mark_paid', 'reject']), note: z.string().max(300).optional() })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid payout action.' } });
      return;
    }
    const payout = db.prepare('SELECT * FROM payout_requests WHERE id = ? LIMIT 1').get(req.params.id) as
      | { id: string; affiliate_user_id: string; amount: number; status: string }
      | undefined;
    if (!payout) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Payout request not found.' } });
      return;
    }
    const nextStatus = parsed.data.action === 'approve' ? 'approved' : parsed.data.action === 'mark_paid' ? 'paid' : 'rejected';
    db.prepare(
      `UPDATE payout_requests SET status = ?, note = COALESCE(?, note), processed_by = ?, processed_at = datetime('now') WHERE id = ?`,
    ).run(nextStatus, parsed.data.note ?? null, req.authUser!.email, payout.id);

    if (nextStatus === 'paid' && payout.status !== 'paid') {
      db.prepare(
        'UPDATE affiliates SET available_balance = MAX(0, available_balance - ?), pending_payout = MAX(0, pending_payout - ?) WHERE user_id = ?',
      ).run(payout.amount, payout.amount, payout.affiliate_user_id);
    } else if (nextStatus === 'rejected' && payout.status === 'pending') {
      db.prepare('UPDATE affiliates SET pending_payout = MAX(0, pending_payout - ?) WHERE user_id = ?').run(
        payout.amount,
        payout.affiliate_user_id,
      );
    }

    writeAudit(req.authUser!.email, req.authUser!.id, `affiliate.payout_${nextStatus}`, payout.id, { note: parsed.data.note });
    res.json({ ok: true });
  });

  // --- Admin 2FA (TOTP) & Security Policy ---
  router.get('/security/2fa/status', (req, res) => {
    const row = db
      .prepare('SELECT enabled, verified_at, backup_codes_json FROM admin_totp WHERE user_id = ? LIMIT 1')
      .get(req.authUser!.id) as { enabled: number; verified_at: string | null; backup_codes_json: string } | undefined;
    res.json({
      enabled: Boolean(row?.enabled),
      verifiedAt: row?.verified_at ?? null,
      backupCodesCount: row ? (JSON.parse(row.backup_codes_json) as string[]).length : 0,
    });
  });

  router.post('/security/2fa/setup', (req, res) => {
    const secret = toBase32(randomBytes(20));
    const backupCodes = Array.from({ length: 8 }, () => randomBytes(4).toString('hex').toUpperCase());
    db.prepare(
      `INSERT INTO admin_totp (user_id, secret, enabled, backup_codes_json, updated_at)
       VALUES (?, ?, 0, ?, datetime('now'))
       ON CONFLICT(user_id) DO UPDATE SET secret=excluded.secret, enabled=0, backup_codes_json=excluded.backup_codes_json, updated_at=datetime('now')`,
    ).run(req.authUser!.id, secret, JSON.stringify(backupCodes));
    const issuer = 'PayNest Admin';
    const otpauthUrl = `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(req.authUser!.email)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}`;
    res.json({ secret, otpauthUrl, backupCodes });
  });

  router.post('/security/2fa/verify', (req, res) => {
    const code = String(req.body?.code ?? '').trim();
    const row = db.prepare('SELECT secret FROM admin_totp WHERE user_id = ? LIMIT 1').get(req.authUser!.id) as
      | { secret: string }
      | undefined;
    if (!row || !verifyTotpCode(row.secret, code)) {
      res.status(400).json({ error: { code: 'INVALID_TOTP', message: 'Invalid 6-digit authenticator code.' } });
      return;
    }
    db.prepare(`UPDATE admin_totp SET enabled = 1, verified_at = datetime('now'), updated_at = datetime('now') WHERE user_id = ?`).run(
      req.authUser!.id,
    );
    db.prepare('UPDATE users SET two_factor_enabled = 1 WHERE id = ?').run(req.authUser!.id);
    writeAudit(req.authUser!.email, req.authUser!.id, 'security.2fa_enabled', req.authUser!.id);
    res.json({ ok: true });
  });

  router.post('/security/2fa/disable', (req, res) => {
    db.prepare('UPDATE admin_totp SET enabled = 0, updated_at = datetime(\'now\') WHERE user_id = ?').run(req.authUser!.id);
    db.prepare('UPDATE users SET two_factor_enabled = 0 WHERE id = ?').run(req.authUser!.id);
    writeAudit(req.authUser!.email, req.authUser!.id, 'security.2fa_disabled', req.authUser!.id);
    res.json({ ok: true });
  });

  router.get('/security/policy', requirePermission(db, 'roles.view'), (_req, res) => {
    const row = db.prepare('SELECT * FROM admin_security_policy WHERE id = \'default\' LIMIT 1').get();
    res.json({ policy: row ?? null });
  });

  router.put('/security/policy', requirePermission(db, 'roles.manage'), (req, res) => {
    const b = req.body as Record<string, unknown>;
    db.prepare(
      `INSERT INTO admin_security_policy (id, enforce_2fa_admins, ip_allowlist_json, min_password_length, require_symbols, session_ttl_hours, updated_at)
       VALUES ('default', ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(id) DO UPDATE SET enforce_2fa_admins=excluded.enforce_2fa_admins, ip_allowlist_json=excluded.ip_allowlist_json,
       min_password_length=excluded.min_password_length, require_symbols=excluded.require_symbols,
       session_ttl_hours=excluded.session_ttl_hours, updated_at=datetime('now')`,
    ).run(
      b.enforce2faAdmins ? 1 : 0,
      JSON.stringify(Array.isArray(b.ipAllowlist) ? b.ipAllowlist : []),
      Math.max(8, Number(b.minPasswordLength ?? 8)),
      b.requireSymbols ? 1 : 0,
      Math.max(1, Number(b.sessionTtlHours ?? 24)),
    );
    writeAudit(req.authUser!.email, req.authUser!.id, 'security.policy_update', 'default', b);
    res.json({ ok: true });
  });

  return router;
}
