import bcrypt from 'bcrypt';
import { openDatabase } from '../db/index.js';
import { env } from './config/env.js';
import { DEFAULT_ROLES, PERMISSIONS } from './config/permissions.js';
import { randomKey, sha256Hex } from './utils/crypto.js';

async function seed() {
  const db = openDatabase(env.databasePath);

  const demoPass = process.env.SEED_DEMO_PASSWORD || 'merchant123';
  const adminPass = process.env.SEED_ADMIN_PASSWORD || 'admin123';

  const merchantHash = await bcrypt.hash(demoPass, 10);
  const adminHash = await bcrypt.hash(adminPass, 10);

  db.prepare(
    `INSERT OR IGNORE INTO plans (id, slug, name_bn, name_en, price_bdt, billing_cycle, duration_days, max_brands, max_devices, max_wallets, max_monthly_payments, remove_branding, priority_support, popular, active, sort_order)
     VALUES
       ('plan_trial', 'free-trial', 'ফ্রি ট্রায়াল', 'Free Trial', 0, 'trial', 14, 1, 1, 2, 100, 0, 0, 0, 1, 1),
       ('plan_pro', 'starter-monthly', 'স্টার্টার প্রো', 'Starter Pro', 299, 'monthly', 30, 3, 3, 10, 2500, 0, 1, 1, 1, 2),
       ('plan_business', 'business-yearly', 'বিজনেস বার্ষিক', 'Business Yearly', 2990, 'yearly', 365, 15, 10, 50, 50000, 1, 1, 0, 1, 3)`,
  ).run();

  db.prepare(
    `INSERT OR IGNORE INTO users (id, name, email, phone, password_hash, role, role_id, plan_id, plan_expires_at, wallet_balance)
     VALUES
       ('usr_merchant_1', 'Rafiqul Islam', 'merchant@demo.com', '01711223344', ?, 'user', NULL, 'plan_pro', '2027-01-18T00:00:00Z', 48620),
       ('usr_admin_1', 'Nadia Rahman', 'admin@demo.com', '01811998877', ?, 'super_admin', 'role_super_admin', 'plan_business', '2028-12-31T00:00:00Z', 0)`,
  ).run(merchantHash, adminHash);

  const bk1 = randomKey('bk', 10);
  db.prepare(
    `INSERT OR IGNORE INTO brands (id, user_id, name, website_url, contact_number, webhook_url, webhook_secret, brand_key, brand_key_hash)
     VALUES ('br_1', 'usr_merchant_1', 'Dhaka Gadget Hub', 'https://dhakagadget.example', '01711223344', 'https://dhakagadget.example/webhook', ?, ?, ?)`,
  ).run(randomKey('whsec', 16), bk1, sha256Hex(bk1));

  db.prepare(
    `INSERT OR IGNORE INTO devices (id, user_id, name, device_key, device_secret, active, online, last_seen_at, battery_pct, android_version, app_version, sms_count)
     VALUES ('dev_1', 'usr_merchant_1', 'Xiaomi Redmi Note 12', ?, ?, 1, 1, datetime('now'), 84, 'Android 13', '1.0.0', 0)`,
  ).run(randomKey('dk', 10), randomKey('ds', 14));

  const rules = [
    [
      'rule_bkash',
      'bkash',
      'bKash Receive Money v1',
      JSON.stringify(['bKash']),
      'received Tk ([\\d,]+(?:\\.\\d{1,2})?) from (01\\d{9}).*?Balance Tk ([\\d,]+(?:\\.\\d{1,2})?).*?TrxID ([A-Z0-9]{8,12})',
      'i',
      JSON.stringify({ amount: 1, counterparty: 2, balance: 3, trxId: 4 }),
      'You have received Tk 840.00 from 01712345678. Fee Tk 0.00. Balance Tk 1,240.50. TrxID DK49X8P2Q1 at 18/12/2026 10:33',
    ],
    [
      'rule_nagad',
      'nagad',
      'Nagad Money Received v1',
      JSON.stringify(['NAGAD']),
      'Amount:\\s*Tk\\s*([\\d,]+(?:\\.\\d{1,2})?).*?Sender:\\s*(01\\d{9}).*?TxnID:\\s*([A-Z0-9]{7,12}).*?Balance:\\s*Tk\\s*([\\d,]+(?:\\.\\d{1,2})?)',
      'i',
      JSON.stringify({ amount: 1, counterparty: 2, trxId: 3, balance: 4 }),
      'Money Received. Amount: Tk 500.00 Sender: 01812345678 Ref: N/A TxnID: 7A9KP2LM Balance: Tk 700.00 18/12/2026 10:35',
    ],
    [
      'rule_rocket',
      'rocket',
      'Rocket A/C Receive v1',
      JSON.stringify(['16216']),
      'Tk\\s*([\\d,]+(?:\\.\\d{1,2})?) received from A/C:\\s*(01\\d{9}(?:-\\d)?).*?Balance:\\s*Tk\\s*([\\d,]+(?:\\.\\d{1,2})?).*?TxnId:\\s*([A-Z0-9]{8,14})',
      'i',
      JSON.stringify({ amount: 1, counterparty: 2, balance: 3, trxId: 4 }),
      'Tk500.00 received from A/C: 01712345678-1 Fee: Tk0, Your A/C Balance: Tk700.00 TxnId: 1294827164 18/12/26 10:40',
    ],
    [
      'rule_upay',
      'upay',
      'Upay Received v1',
      JSON.stringify(['Upay']),
      'received Tk ([\\d,]+(?:\\.\\d{1,2})?) from (01\\d{9}).*?TrxID ([A-Z0-9]{8,12}).*?Balance Tk ([\\d,]+(?:\\.\\d{1,2})?)',
      'i',
      JSON.stringify({ amount: 1, counterparty: 2, trxId: 3, balance: 4 }),
      'You have received Tk 500.00 from 01912345678. TrxID UP58K9M2LP. Balance Tk 900.00',
    ],
  ];

  const insertRule = db.prepare(
    `INSERT OR IGNORE INTO parser_rules (id, method, name, sender_whitelist_json, pattern, flags, groups_json, sample_sms, version, active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1)`,
  );
  for (const r of rules) insertRule.run(...r);

  // Seed RBAC permissions & default roles
  const insPerm = db.prepare('INSERT OR IGNORE INTO permissions (key, group_name, label) VALUES (?, ?, ?)');
  for (const p of PERMISSIONS) insPerm.run(p.key, p.group, p.label);

  const insRole = db.prepare('INSERT OR IGNORE INTO roles (id, slug, name, description, is_system) VALUES (?, ?, ?, ?, ?)');
  const insRolePerm = db.prepare('INSERT OR IGNORE INTO role_permissions (role_id, permission_key) VALUES (?, ?)');
  for (const role of DEFAULT_ROLES) {
    insRole.run(role.id, role.slug, role.name, role.description, role.isSystem ? 1 : 0);
    for (const pk of role.permissions) insRolePerm.run(role.id, pk);
  }

  db.prepare("UPDATE users SET role_id = 'role_super_admin' WHERE id = 'usr_admin_1' AND role_id IS NULL").run();

  db.prepare(
    `INSERT OR IGNORE INTO audit_logs (id, actor, actor_id, actor_role, action, target, before_json, after_json, ip_address)
     VALUES
       ('aud_seed_1', 'admin@demo.com', 'usr_admin_1', 'super_admin', 'roles.bootstrap', 'DEFAULT_ROLES', NULL, '{"roles":5}', '127.0.0.1')`,
  ).run();

  db.prepare(
    `INSERT OR IGNORE INTO login_history (id, user_id, email, role, ip_address, device, location, status)
     VALUES
       ('lh_seed_1', 'usr_admin_1', 'admin@demo.com', 'super_admin', '103.112.45.18', 'Chrome 131 / macOS', 'Dhaka, BD', 'success'),
       ('lh_seed_2', 'usr_merchant_1', 'merchant@demo.com', 'user', '103.92.118.42', 'Android 13 / Chrome', 'Chattogram, BD', 'success')`,
  ).run();

  console.info(`Seed complete. Brand sample key generated: ${bk1}`);
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
