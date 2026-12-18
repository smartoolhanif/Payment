import type { DbInstance } from '../../db/index.js';
import { parseIncomingSms, type ParserRuleRow } from './parser.js';

export interface IngestSmsInput {
  deviceId: string;
  userId: string;
  sender: string;
  body: string;
  receivedAt: string;
  simSlot?: number;
  smsHash: string;
}

export interface IngestSmsResult {
  smsId: string;
  status: 'unused' | 'matched' | 'ignored' | 'duplicate';
  method: string | null;
  trxId: string | null;
  amount: number | null;
  matchedInvoiceId?: string;
  reason?: string;
}

export function isTrxBlocked(db: DbInstance, trxId: string, userId: string): boolean {
  const row = db
    .prepare(
      `SELECT id FROM blocked_trx
       WHERE UPPER(trx_id) = UPPER(?)
         AND (scope = 'global' OR user_id = ?)
       LIMIT 1`,
    )
    .get(trxId, userId);
  return Boolean(row);
}

export function ingestDeviceSms(db: DbInstance, input: IngestSmsInput): IngestSmsResult {
  // 1. De-duplicate per device via sms_hash
  const existingHash = db
    .prepare('SELECT id, status, method, trx_id, amount FROM sms_messages WHERE device_id = ? AND sms_hash = ?')
    .get(input.deviceId, input.smsHash) as
    | { id: string; status: 'unused' | 'matched' | 'ignored' | 'duplicate'; method: string | null; trx_id: string | null; amount: number | null }
    | undefined;

  if (existingHash) {
    return {
      smsId: existingHash.id,
      status: 'duplicate',
      method: existingHash.method,
      trxId: existingHash.trx_id,
      amount: existingHash.amount,
      reason: 'duplicate_sms_hash',
    };
  }

  const rules = db.prepare('SELECT * FROM parser_rules WHERE active = 1').all() as ParserRuleRow[];
  const parsed = parseIncomingSms(input.sender, input.body, rules);
  const smsId = `sms_${Date.now()}_${Math.floor(Math.random() * 100000)}`;

  // 2. Non-whitelisted sender -> stored as Ignored, never parsed
  if (!parsed.whitelisted || !parsed.matched || !parsed.trxId || parsed.amount === null || !parsed.method) {
    db.prepare(
      `INSERT INTO sms_messages (id, device_id, user_id, sender, body, sms_hash, method, trx_id, amount, counterparty, balance, sim_slot, received_at, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, ?, ?, 'ignored')`,
    ).run(
      smsId,
      input.deviceId,
      input.userId,
      input.sender,
      input.body,
      input.smsHash,
      parsed.method,
      input.simSlot ?? 0,
      input.receivedAt,
    );
    return { smsId, status: 'ignored', method: parsed.method, trxId: null, amount: null, reason: parsed.whitelisted ? 'parse_failed' : 'sender_not_whitelisted' };
  }

  // 3. Global uniqueness check per method + trx_id
  const duplicateTrx = db
    .prepare('SELECT id FROM sms_messages WHERE method = ? AND UPPER(trx_id) = UPPER(?) LIMIT 1')
    .get(parsed.method, parsed.trxId);

  if (duplicateTrx) {
    return {
      smsId: '',
      status: 'duplicate',
      method: parsed.method,
      trxId: parsed.trxId,
      amount: parsed.amount,
      reason: 'duplicate_trx_id',
    };
  }

  // 4. Store as Unused initially; out-of-order SMS stay Unused for 24h
  db.prepare(
    `INSERT INTO sms_messages (id, device_id, user_id, sender, body, sms_hash, method, trx_id, amount, counterparty, balance, sim_slot, received_at, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'unused')`,
  ).run(
    smsId,
    input.deviceId,
    input.userId,
    input.sender,
    input.body,
    input.smsHash,
    parsed.method,
    parsed.trxId,
    parsed.amount,
    parsed.counterparty,
    parsed.balance,
    input.simSlot ?? 0,
    input.receivedAt,
  );

  db.prepare('UPDATE devices SET sms_count = sms_count + 1 WHERE id = ?').run(input.deviceId);

  return {
    smsId,
    status: 'unused',
    method: parsed.method,
    trxId: parsed.trxId,
    amount: parsed.amount,
  };
}

export interface VerifyInvoiceResult {
  ok: boolean;
  status: 'completed' | 'pending' | 'failed';
  reason?: 'blocked_trx' | 'expired' | 'locked' | 'duplicate_trx' | 'amount_mismatch' | 'not_found' | 'sms_not_found' | 'counterparty_mismatch';
  invoiceId?: string;
  expectedAmount?: number;
  receivedAmount?: number;
}

export function verifyInvoiceWithTrx(
  db: DbInstance,
  input: {
    invoicePublicId: string;
    trxId: string;
    method: string;
    senderNumber?: string;
    nowIso?: string;
    requireSmsAfterInvoice?: boolean;
  },
): VerifyInvoiceResult {
  const now = new Date(input.nowIso ?? new Date().toISOString());
  const cleanTrx = input.trxId.trim().toUpperCase();

  const invoice = db
    .prepare('SELECT * FROM invoices WHERE public_id = ? OR id = ? LIMIT 1')
    .get(input.invoicePublicId, input.invoicePublicId) as
    | {
        id: string;
        public_id: string;
        user_id: string;
        brand_id: string;
        amount: number;
        status: string;
        attempts: number;
        expires_at: string;
        created_at: string;
      }
    | undefined;

  if (!invoice) return { ok: false, status: 'failed', reason: 'not_found' };

  if (invoice.status === 'completed') {
    return { ok: true, status: 'completed', invoiceId: invoice.id };
  }

  // 1. Check blocked TrxID first
  if (isTrxBlocked(db, cleanTrx, invoice.user_id)) {
    db.prepare(`UPDATE invoices SET status = 'blocked', mismatch_reason = 'blocked_trx', trx_id = ? WHERE id = ?`).run(
      cleanTrx,
      invoice.id,
    );
    return { ok: false, status: 'failed', reason: 'blocked_trx', invoiceId: invoice.id };
  }

  // 2. Expiry check
  if (new Date(invoice.expires_at).getTime() < now.getTime()) {
    db.prepare(`UPDATE invoices SET status = 'expired' WHERE id = ?`).run(invoice.id);
    return { ok: false, status: 'failed', reason: 'expired', invoiceId: invoice.id };
  }

  // 3. Anti-fraud lock after 5 wrong attempts
  if (invoice.attempts >= 5) {
    return { ok: false, status: 'failed', reason: 'locked', invoiceId: invoice.id };
  }

  // 4. Duplicate used TrxID check across completed invoices
  const usedByOther = db
    .prepare(`SELECT id FROM invoices WHERE id != ? AND UPPER(trx_id) = ? AND status = 'completed' LIMIT 1`)
    .get(invoice.id, cleanTrx);

  if (usedByOther) {
    db.prepare('UPDATE invoices SET attempts = attempts + 1 WHERE id = ?').run(invoice.id);
    return { ok: false, status: 'failed', reason: 'duplicate_trx', invoiceId: invoice.id };
  }

  // 5. Look up unused SMS within last 24h
  const sms = db
    .prepare(
      `SELECT * FROM sms_messages
       WHERE user_id = ? AND method = ? AND UPPER(trx_id) = ?
       LIMIT 1`,
    )
    .get(invoice.user_id, input.method, cleanTrx) as
    | {
        id: string;
        amount: number;
        counterparty: string | null;
        status: string;
        received_at: string;
      }
    | undefined;

  if (!sms) {
    db.prepare('UPDATE invoices SET attempts = attempts + 1 WHERE id = ?').run(invoice.id);
    return { ok: false, status: 'pending', reason: 'sms_not_found', invoiceId: invoice.id };
  }

  if (sms.status === 'matched') {
    db.prepare('UPDATE invoices SET attempts = attempts + 1 WHERE id = ?').run(invoice.id);
    return { ok: false, status: 'failed', reason: 'duplicate_trx', invoiceId: invoice.id };
  }

  // Optional anti-fraud: SMS must arrive after invoice creation
  if (input.requireSmsAfterInvoice && new Date(sms.received_at).getTime() < new Date(invoice.created_at).getTime()) {
    db.prepare('UPDATE invoices SET attempts = attempts + 1 WHERE id = ?').run(invoice.id);
    return { ok: false, status: 'failed', reason: 'sms_not_found', invoiceId: invoice.id };
  }

  // 6. Optional counterparty check when customer provided sender number
  if (input.senderNumber && sms.counterparty) {
    const cleanCustomer = input.senderNumber.replace(/\D/g, '');
    const cleanSmsSender = sms.counterparty.replace(/\D/g, '');
    if (cleanCustomer && cleanSmsSender && !cleanSmsSender.startsWith(cleanCustomer.slice(0, 11))) {
      db.prepare('UPDATE invoices SET attempts = attempts + 1 WHERE id = ?').run(invoice.id);
      return { ok: false, status: 'pending', reason: 'counterparty_mismatch', invoiceId: invoice.id };
    }
  }

  // 7. Exact amount check
  if (Math.abs(sms.amount - invoice.amount) > 0.001) {
    db.prepare(
      `UPDATE invoices
       SET attempts = attempts + 1, mismatch_reason = 'amount_mismatch', received_amount = ?, trx_id = ?
       WHERE id = ?`,
    ).run(sms.amount, cleanTrx, invoice.id);
    return {
      ok: false,
      status: 'pending',
      reason: 'amount_mismatch',
      invoiceId: invoice.id,
      expectedAmount: invoice.amount,
      receivedAmount: sms.amount,
    };
  }

  // 8. Atomic completion transaction
  const completeTx = db.transaction(() => {
    db.prepare(
      `UPDATE invoices
       SET status = 'completed', method = ?, trx_id = ?, sender_number = ?, sms_id = ?, mismatch_reason = NULL, completed_at = ?
       WHERE id = ?`,
    ).run(input.method, cleanTrx, sms.counterparty, sms.id, now.toISOString(), invoice.id);

    db.prepare(`UPDATE sms_messages SET status = 'matched', matched_invoice_id = ? WHERE id = ?`).run(
      invoice.id,
      sms.id,
    );

    db.prepare('UPDATE users SET wallet_balance = wallet_balance + ? WHERE id = ?').run(
      invoice.amount,
      invoice.user_id,
    );
  });

  completeTx();

  return { ok: true, status: 'completed', invoiceId: invoice.id };
}
