import assert from 'node:assert/strict';
import test from 'node:test';
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { parseIncomingSms, type ParserRuleRow } from '../src/engine/parser.js';
import { ingestDeviceSms, verifyInvoiceWithTrx } from '../src/engine/matcher.js';
import { verifyDeviceSignature } from '../src/middleware/auth.js';
import { hmacSha256Hex, isSafeWebhookUrl, maskPhone, maskTrx } from '../src/utils/crypto.js';

const DEFAULT_RULES: ParserRuleRow[] = [
  {
    id: 'rule_bkash',
    method: 'bkash',
    name: 'bKash v1',
    sender_whitelist_json: JSON.stringify(['bKash']),
    pattern: 'received Tk ([\\d,]+(?:\\.\\d{1,2})?) from (01\\d{9}).*?Balance Tk ([\\d,]+(?:\\.\\d{1,2})?).*?TrxID ([A-Z0-9]{8,12})',
    flags: 'i',
    groups_json: JSON.stringify({ amount: 1, counterparty: 2, balance: 3, trxId: 4 }),
    version: 1,
    active: 1,
  },
  {
    id: 'rule_nagad',
    method: 'nagad',
    name: 'Nagad v1',
    sender_whitelist_json: JSON.stringify(['NAGAD']),
    pattern: 'Amount:\\s*Tk\\s*([\\d,]+(?:\\.\\d{1,2})?).*?Sender:\\s*(01\\d{9}).*?TxnID:\\s*([A-Z0-9]{7,12}).*?Balance:\\s*Tk\\s*([\\d,]+(?:\\.\\d{1,2})?)',
    flags: 'i',
    groups_json: JSON.stringify({ amount: 1, counterparty: 2, trxId: 3, balance: 4 }),
    version: 1,
    active: 1,
  },
  {
    id: 'rule_rocket',
    method: 'rocket',
    name: 'Rocket v1',
    sender_whitelist_json: JSON.stringify(['16216']),
    pattern: 'Tk\\s*([\\d,]+(?:\\.\\d{1,2})?) received from A/C:\\s*(01\\d{9}(?:-\\d)?).*?Balance:\\s*Tk\\s*([\\d,]+(?:\\.\\d{1,2})?).*?TxnId:\\s*([A-Z0-9]{8,14})',
    flags: 'i',
    groups_json: JSON.stringify({ amount: 1, counterparty: 2, balance: 3, trxId: 4 }),
    version: 1,
    active: 1,
  },
  {
    id: 'rule_upay',
    method: 'upay',
    name: 'Upay v1',
    sender_whitelist_json: JSON.stringify(['Upay']),
    pattern: 'received Tk ([\\d,]+(?:\\.\\d{1,2})?) from (01\\d{9}).*?TrxID ([A-Z0-9]{8,12}).*?Balance Tk ([\\d,]+(?:\\.\\d{1,2})?)',
    flags: 'i',
    groups_json: JSON.stringify({ amount: 1, counterparty: 2, trxId: 3, balance: 4 }),
    version: 1,
    active: 1,
  },
];

function createTestDb() {
  const db = new Database(':memory:');
  const schema = fs.readFileSync(path.resolve(process.cwd(), 'db', 'schema.sql'), 'utf8');
  db.exec(schema);
  db.prepare(`INSERT INTO users (id, name, email, phone, password_hash) VALUES ('u1', 'Merchant', 'm@test.com', '01711223344', 'hash')`).run();
  db.prepare(`INSERT INTO brands (id, user_id, name, webhook_secret, brand_key, brand_key_hash) VALUES ('b1', 'u1', 'Shop', 'whsec_test', 'bk_test', 'hash_test')`).run();
  db.prepare(`INSERT INTO devices (id, user_id, name, device_key, device_secret) VALUES ('d1', 'u1', 'Phone', 'dk_test', 'ds_secret')`).run();
  const ins = db.prepare(`INSERT INTO parser_rules (id, method, name, sender_whitelist_json, pattern, flags, groups_json, version, active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  for (const r of DEFAULT_RULES) ins.run(r.id, r.method, r.name, r.sender_whitelist_json, r.pattern, r.flags, r.groups_json, r.version, r.active);
  return db;
}

test('1. parses valid bKash SMS', () => {
  const res = parseIncomingSms('bKash', 'You have received Tk 840.00 from 01712345678. Fee Tk 0.00. Balance Tk 1,240.50. TrxID DK49X8P2Q1 at 18/12/2026 10:33', DEFAULT_RULES);
  assert.equal(res.matched, true);
  assert.equal(res.trxId, 'DK49X8P2Q1');
  assert.equal(res.amount, 840);
  assert.equal(res.balance, 1240.5);
});

test('2. parses valid Nagad SMS', () => {
  const res = parseIncomingSms('NAGAD', 'Money Received. Amount: Tk 500.00 Sender: 01812345678 Ref: N/A TxnID: 7A9KP2LM Balance: Tk 700.00 18/12/2026 10:35', DEFAULT_RULES);
  assert.equal(res.matched, true);
  assert.equal(res.method, 'nagad');
  assert.equal(res.amount, 500);
});

test('3. parses valid Rocket SMS', () => {
  const res = parseIncomingSms('16216', 'Tk500.00 received from A/C: 01712345678-1 Fee: Tk0, Your A/C Balance: Tk700.00 TxnId: 1294827164 18/12/26 10:40', DEFAULT_RULES);
  assert.equal(res.matched, true);
  assert.equal(res.trxId, '1294827164');
});

test('4. parses valid Upay SMS', () => {
  const res = parseIncomingSms('Upay', 'You have received Tk 500.00 from 01912345678. TrxID UP58K9M2LP. Balance Tk 900.00', DEFAULT_RULES);
  assert.equal(res.matched, true);
  assert.equal(res.method, 'upay');
});

test('5. ignores spoofed / non-whitelisted sender', () => {
  const db = createTestDb();
  const res = ingestDeviceSms(db, {
    deviceId: 'd1',
    userId: 'u1',
    sender: 'bKash-Fake',
    body: 'You have received Tk 500.00 from 01712345678. Balance Tk 900.00. TrxID FAKE12345',
    receivedAt: '2026-12-18T10:00:00Z',
    smsHash: 'hash_spoof_1',
  });
  assert.equal(res.status, 'ignored');
  assert.equal(res.reason, 'sender_not_whitelisted');
});

test('6. completes invoice on exact match', () => {
  const db = createTestDb();
  db.prepare(`INSERT INTO invoices (id, public_id, brand_id, user_id, amount, expires_at, created_at) VALUES ('inv1', 'INV-1', 'b1', 'u1', 500, '2027-01-01T00:00:00Z', '2026-12-18T09:00:00Z')`).run();
  ingestDeviceSms(db, {
    deviceId: 'd1',
    userId: 'u1',
    sender: 'bKash',
    body: 'You have received Tk 500.00 from 01712345678. Fee Tk 0.00. Balance Tk 900.00. TrxID OK12345678 at 18/12/2026 09:05',
    receivedAt: '2026-12-18T09:05:00Z',
    smsHash: 'hash_ok_1',
  });
  const ver = verifyInvoiceWithTrx(db, { invoicePublicId: 'INV-1', trxId: 'OK12345678', method: 'bkash', nowIso: '2026-12-18T09:06:00Z' });
  assert.equal(ver.ok, true);
  assert.equal(ver.status, 'completed');
});

test('7. flags wrong amount as amount_mismatch', () => {
  const db = createTestDb();
  db.prepare(`INSERT INTO invoices (id, public_id, brand_id, user_id, amount, expires_at) VALUES ('inv2', 'INV-2', 'b1', 'u1', 500, '2027-01-01T00:00:00Z')`).run();
  ingestDeviceSms(db, {
    deviceId: 'd1',
    userId: 'u1',
    sender: 'bKash',
    body: 'You have received Tk 450.00 from 01712345678. Balance Tk 900.00. TrxID WR12345678 at 18/12/2026 09:05',
    receivedAt: '2026-12-18T09:05:00Z',
    smsHash: 'hash_wrong_1',
  });
  const ver = verifyInvoiceWithTrx(db, { invoicePublicId: 'INV-2', trxId: 'WR12345678', method: 'bkash', nowIso: '2026-12-18T09:06:00Z' });
  assert.equal(ver.ok, false);
  assert.equal(ver.reason, 'amount_mismatch');
  assert.equal(ver.receivedAmount, 450);
});

test('8. rejects duplicate sms_hash per device', () => {
  const db = createTestDb();
  const payload = {
    deviceId: 'd1',
    userId: 'u1',
    sender: 'bKash',
    body: 'You have received Tk 500.00 from 01712345678. Balance Tk 900.00. TrxID DP12345678 at 18/12/2026 09:05',
    receivedAt: '2026-12-18T09:05:00Z',
    smsHash: 'hash_dup_1',
  };
  assert.equal(ingestDeviceSms(db, payload).status, 'unused');
  assert.equal(ingestDeviceSms(db, payload).status, 'duplicate');
});

test('9. rejects reusing a TrxID on a second invoice', () => {
  const db = createTestDb();
  db.prepare(`INSERT INTO invoices (id, public_id, brand_id, user_id, amount, expires_at) VALUES ('inv_a', 'INV-A', 'b1', 'u1', 500, '2027-01-01T00:00:00Z'), ('inv_b', 'INV-B', 'b1', 'u1', 500, '2027-01-01T00:00:00Z')`).run();
  ingestDeviceSms(db, {
    deviceId: 'd1',
    userId: 'u1',
    sender: 'bKash',
    body: 'You have received Tk 500.00 from 01712345678. Balance Tk 900.00. TrxID REUSE12345 at 18/12/2026 09:05',
    receivedAt: '2026-12-18T09:05:00Z',
    smsHash: 'hash_reuse_1',
  });
  assert.equal(verifyInvoiceWithTrx(db, { invoicePublicId: 'INV-A', trxId: 'REUSE12345', method: 'bkash', nowIso: '2026-12-18T09:06:00Z' }).ok, true);
  assert.equal(verifyInvoiceWithTrx(db, { invoicePublicId: 'INV-B', trxId: 'REUSE12345', method: 'bkash', nowIso: '2026-12-18T09:06:00Z' }).reason, 'duplicate_trx');
});

test('10. rejects expired invoice', () => {
  const db = createTestDb();
  db.prepare(`INSERT INTO invoices (id, public_id, brand_id, user_id, amount, expires_at) VALUES ('inv_exp', 'INV-EXP', 'b1', 'u1', 500, '2026-12-18T08:00:00Z')`).run();
  const ver = verifyInvoiceWithTrx(db, { invoicePublicId: 'INV-EXP', trxId: 'EX12345678', method: 'bkash', nowIso: '2026-12-18T09:00:00Z' });
  assert.equal(ver.ok, false);
  assert.equal(ver.reason, 'expired');
});

test('11. blocks TrxID present in blocked_trx table', () => {
  const db = createTestDb();
  db.prepare(`INSERT INTO blocked_trx (id, user_id, scope, trx_id, reason, added_by) VALUES ('bl1', NULL, 'global', 'BLK998877', 'Fraud', 'Admin')`).run();
  db.prepare(`INSERT INTO invoices (id, public_id, brand_id, user_id, amount, expires_at) VALUES ('inv_bl', 'INV-BL', 'b1', 'u1', 500, '2027-01-01T00:00:00Z')`).run();
  const ver = verifyInvoiceWithTrx(db, { invoicePublicId: 'INV-BL', trxId: 'BLK998877', method: 'bkash' });
  assert.equal(ver.reason, 'blocked_trx');
});

test('12. out-of-order SMS arrival stays unused and matches later', () => {
  const db = createTestDb();
  const ingest = ingestDeviceSms(db, {
    deviceId: 'd1',
    userId: 'u1',
    sender: 'bKash',
    body: 'You have received Tk 840.00 from 01712345678. Balance Tk 900.00. TrxID EARLY12345 at 18/12/2026 09:00',
    receivedAt: '2026-12-18T09:00:00Z',
    smsHash: 'hash_early_1',
  });
  assert.equal(ingest.status, 'unused');
  db.prepare(`INSERT INTO invoices (id, public_id, brand_id, user_id, amount, expires_at, created_at) VALUES ('inv_late', 'INV-LATE', 'b1', 'u1', 840, '2027-01-01T00:00:00Z', '2026-12-18T09:01:00Z')`).run();
  const ver = verifyInvoiceWithTrx(db, { invoicePublicId: 'INV-LATE', trxId: 'EARLY12345', method: 'bkash', nowIso: '2026-12-18T09:02:00Z' });
  assert.equal(ver.ok, true);
});

test('13. locks invoice after 5 wrong attempts', () => {
  const db = createTestDb();
  db.prepare(`INSERT INTO invoices (id, public_id, brand_id, user_id, amount, expires_at, attempts) VALUES ('inv_lk', 'INV-LK', 'b1', 'u1', 500, '2027-01-01T00:00:00Z', 5)`).run();
  const ver = verifyInvoiceWithTrx(db, { invoicePublicId: 'INV-LK', trxId: 'ANY123456', method: 'bkash' });
  assert.equal(ver.reason, 'locked');
});

test('14. verifies valid HMAC device signature and rejects timestamp skew', () => {
  const ts = String(Math.floor(Date.now() / 1000));
  const rawBody = JSON.stringify({ test: true });
  const sig = hmacSha256Hex(`${rawBody}${ts}`, 'ds_secret');
  assert.equal(verifyDeviceSignature({ rawBody, timestamp: ts, signature: sig, secret: 'ds_secret' }).ok, true);
  assert.equal(verifyDeviceSignature({ rawBody, timestamp: '1000', signature: sig, secret: 'ds_secret' }).reason, 'timestamp_skew');
});

test('15. blocks private/loopback webhook URLs against SSRF', () => {
  assert.equal(isSafeWebhookUrl('https://merchant.example/webhook'), true);
  assert.equal(isSafeWebhookUrl('http://127.0.0.1/hook'), false);
  assert.equal(isSafeWebhookUrl('http://169.254.169.254/latest/meta-data'), false);
  assert.equal(isSafeWebhookUrl('http://192.168.1.5/hook'), false);
});

test('16. masks TrxID and phone numbers for logs', () => {
  assert.equal(maskPhone('01711223344'), '0171••••344');
  assert.equal(maskTrx('DK49X8P2Q1'), 'DK4•••Q1');
});
