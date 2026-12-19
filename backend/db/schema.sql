PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin', 'super_admin')),
  role_id TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'banned')),
  plan_id TEXT,
  plan_expires_at TEXT,
  wallet_balance REAL NOT NULL DEFAULT 0,
  two_factor_enabled INTEGER NOT NULL DEFAULT 0,
  notify_email INTEGER NOT NULL DEFAULT 1,
  notify_telegram INTEGER NOT NULL DEFAULT 0,
  telegram_chat_id TEXT,
  default_timeout_minutes INTEGER NOT NULL DEFAULT 15,
  api_ip_allow_list TEXT NOT NULL DEFAULT '[]',
  limits_override_json TEXT NOT NULL DEFAULT '{}',
  tags_json TEXT NOT NULL DEFAULT '[]',
  internal_notes TEXT NOT NULL DEFAULT '',
  last_login_at TEXT,
  deleted_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS plans (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name_bn TEXT NOT NULL,
  name_en TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price_bdt REAL NOT NULL DEFAULT 0,
  price_usd REAL NOT NULL DEFAULT 0,
  billing_cycle TEXT NOT NULL CHECK (billing_cycle IN ('trial', 'daily', 'weekly', 'monthly', 'quarterly', 'half_yearly', 'yearly', 'lifetime', 'custom')),
  duration_days INTEGER NOT NULL,
  trial_days INTEGER NOT NULL DEFAULT 0,
  grace_period_days INTEGER NOT NULL DEFAULT 3,
  max_brands INTEGER NOT NULL DEFAULT 1,
  max_devices INTEGER NOT NULL DEFAULT 1,
  max_wallets INTEGER NOT NULL DEFAULT 2,
  max_monthly_payments INTEGER NOT NULL DEFAULT 100,
  max_payment_links INTEGER NOT NULL DEFAULT 5,
  api_rpm INTEGER NOT NULL DEFAULT 60,
  webhook_retries INTEGER NOT NULL DEFAULT 5,
  sms_retention_days INTEGER NOT NULL DEFAULT 90,
  remove_branding INTEGER NOT NULL DEFAULT 0,
  custom_logo INTEGER NOT NULL DEFAULT 0,
  priority_support INTEGER NOT NULL DEFAULT 0,
  binance_tab INTEGER NOT NULL DEFAULT 0,
  multi_device_failover INTEGER NOT NULL DEFAULT 0,
  custom_domain INTEGER NOT NULL DEFAULT 0,
  advanced_analytics INTEGER NOT NULL DEFAULT 0,
  badge_text TEXT,
  color TEXT NOT NULL DEFAULT '#2563eb',
  visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'hidden', 'private_link')),
  popular INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  archived INTEGER NOT NULL DEFAULT 0,
  features_json TEXT NOT NULL DEFAULT '[]',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL REFERENCES plans(id),
  starts_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  amount_paid REAL NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'self_purchase' CHECK (source IN ('self_purchase', 'admin_assigned', 'coupon', 'trial', 'affiliate_reward')),
  auto_renew INTEGER NOT NULL DEFAULT 0,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'trial', 'expired', 'cancelled')),
  cancelled_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS plan_history (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action TEXT NOT NULL CHECK (action IN ('assigned', 'changed', 'extended', 'revoked', 'expired', 'renewed')),
  from_plan_id TEXT,
  to_plan_id TEXT,
  days_delta INTEGER,
  reason TEXT,
  actor TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS credits_ledger (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount REAL NOT NULL,
  balance_after REAL NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('credit', 'debit', 'refund', 'proration')),
  reason TEXT NOT NULL,
  actor TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS plan_orders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL REFERENCES plans(id),
  subtotal_bdt REAL NOT NULL DEFAULT 0,
  discount_bdt REAL NOT NULL DEFAULT 0,
  tax_bdt REAL NOT NULL DEFAULT 0,
  credit_used_bdt REAL NOT NULL DEFAULT 0,
  amount_bdt REAL NOT NULL,
  coupon_code TEXT,
  method TEXT NOT NULL,
  trx_id TEXT NOT NULL,
  invoice_public_id TEXT,
  proof_note TEXT,
  reject_reason TEXT,
  matched_sms_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'awaiting_verification', 'paid', 'approved', 'failed', 'expired', 'refunded', 'rejected')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS platform_wallets (
  id TEXT PRIMARY KEY,
  method TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'personal',
  number TEXT NOT NULL,
  label TEXT NOT NULL,
  min_amount REAL NOT NULL DEFAULT 10,
  max_amount REAL NOT NULL DEFAULT 50000,
  device_id TEXT,
  priority INTEGER NOT NULL DEFAULT 1,
  daily_limit REAL NOT NULL DEFAULT 500000,
  bank_details TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS platform_invoices (
  id TEXT PRIMARY KEY,
  invoice_number TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL REFERENCES plans(id),
  order_id TEXT REFERENCES plan_orders(id) ON DELETE SET NULL,
  system_invoice_public_id TEXT,
  subtotal_bdt REAL NOT NULL,
  discount_bdt REAL NOT NULL DEFAULT 0,
  tax_bdt REAL NOT NULL DEFAULT 0,
  credit_used_bdt REAL NOT NULL DEFAULT 0,
  total_bdt REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'BDT',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'expired', 'refunded')),
  paid_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS coupons (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL CHECK (type IN ('percent', 'fixed')),
  value REAL NOT NULL,
  max_discount REAL,
  applicable_plan_ids_json TEXT NOT NULL DEFAULT '[]',
  min_amount REAL NOT NULL DEFAULT 0,
  usage_limit_total INTEGER,
  usage_limit_per_user INTEGER,
  used_count INTEGER NOT NULL DEFAULT 0,
  valid_from TEXT,
  valid_to TEXT,
  new_users_only INTEGER NOT NULL DEFAULT 0,
  stackable INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS coupon_redemptions (
  id TEXT PRIMARY KEY,
  coupon_id TEXT NOT NULL REFERENCES coupons(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  order_id TEXT REFERENCES plan_orders(id) ON DELETE SET NULL,
  discount_amount REAL NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS brands (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  logo_url TEXT,
  website_url TEXT,
  contact_number TEXT,
  webhook_url TEXT,
  webhook_secret TEXT NOT NULL,
  success_url TEXT,
  cancel_url TEXT,
  payment_timeout_minutes INTEGER NOT NULL DEFAULT 15,
  theme_color TEXT NOT NULL DEFAULT '#2563eb',
  brand_key TEXT NOT NULL UNIQUE,
  brand_key_hash TEXT NOT NULL,
  is_system INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS devices (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  device_key TEXT NOT NULL UNIQUE,
  device_secret TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  online INTEGER NOT NULL DEFAULT 0,
  last_seen_at TEXT,
  battery_pct INTEGER,
  android_version TEXT,
  app_version TEXT,
  sms_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS device_nonces (
  device_id TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  nonce TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (device_id, nonce)
);

CREATE TABLE IF NOT EXISTS wallets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  brand_id TEXT NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  method TEXT NOT NULL CHECK (method IN ('bkash', 'nagad', 'rocket', 'upay', 'binance')),
  type TEXT NOT NULL CHECK (type IN ('personal', 'agent', 'payment', 'pay_id')),
  number TEXT NOT NULL,
  min_amount REAL NOT NULL DEFAULT 10,
  max_amount REAL NOT NULL DEFAULT 25000,
  device_id TEXT NOT NULL DEFAULT 'any',
  note TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS payment_links (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  brand_id TEXT NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  note TEXT,
  amount_mode TEXT NOT NULL CHECK (amount_mode IN ('fixed', 'open')),
  fixed_amount REAL,
  min_amount REAL NOT NULL DEFAULT 10,
  max_amount REAL NOT NULL DEFAULT 50000,
  expires_at TEXT,
  redirect_url TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  total_collected REAL NOT NULL DEFAULT 0,
  payment_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY,
  public_id TEXT NOT NULL UNIQUE,
  brand_id TEXT NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'BDT',
  customer_name TEXT,
  customer_ref TEXT,
  order_id TEXT,
  method TEXT,
  wallet_id TEXT REFERENCES wallets(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'expired', 'cancelled', 'blocked')),
  trx_id TEXT,
  sender_number TEXT,
  sms_id TEXT,
  mismatch_reason TEXT,
  received_amount REAL,
  attempts INTEGER NOT NULL DEFAULT 0,
  success_url TEXT,
  cancel_url TEXT,
  webhook_url TEXT,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  source TEXT NOT NULL DEFAULT 'api' CHECK (source IN ('api', 'link', 'demo')),
  payment_link_id TEXT REFERENCES payment_links(id) ON DELETE SET NULL,
  expires_at TEXT NOT NULL,
  completed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sms_messages (
  id TEXT PRIMARY KEY,
  device_id TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sender TEXT NOT NULL,
  body TEXT NOT NULL,
  sms_hash TEXT NOT NULL,
  method TEXT,
  trx_id TEXT,
  amount REAL,
  counterparty TEXT,
  balance REAL,
  sim_slot INTEGER NOT NULL DEFAULT 0,
  received_at TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('unused', 'matched', 'ignored', 'duplicate')),
  matched_invoice_id TEXT REFERENCES invoices(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (device_id, sms_hash)
);

-- Enforce global uniqueness on trx_id per method when present
CREATE UNIQUE INDEX IF NOT EXISTS idx_sms_method_trx_unique
  ON sms_messages(method, trx_id)
  WHERE trx_id IS NOT NULL AND method IS NOT NULL;

CREATE TABLE IF NOT EXISTS parser_rules (
  id TEXT PRIMARY KEY,
  method TEXT NOT NULL,
  name TEXT NOT NULL,
  sender_whitelist_json TEXT NOT NULL,
  pattern TEXT NOT NULL,
  flags TEXT NOT NULL DEFAULT 'i',
  groups_json TEXT NOT NULL,
  sample_sms TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  active INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS blocked_trx (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  scope TEXT NOT NULL DEFAULT 'merchant' CHECK (scope IN ('merchant', 'global')),
  trx_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  added_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS webhook_deliveries (
  id TEXT PRIMARY KEY,
  invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  status_code INTEGER,
  attempt INTEGER NOT NULL DEFAULT 1,
  delivered INTEGER NOT NULL DEFAULT 0,
  next_retry_at TEXT,
  payload_json TEXT NOT NULL,
  response_snippet TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  type TEXT NOT NULL,
  read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS tickets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'answered', 'closed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS roles (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  is_system INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS permissions (
  key TEXT PRIMARY KEY,
  group_name TEXT NOT NULL,
  label TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_key TEXT NOT NULL REFERENCES permissions(key) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_key)
);

CREATE TABLE IF NOT EXISTS admin_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ip_address TEXT,
  user_agent TEXT,
  last_active_at TEXT NOT NULL DEFAULT (datetime('now')),
  revoked INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS login_history (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user',
  ip_address TEXT,
  device TEXT,
  location TEXT,
  status TEXT NOT NULL CHECK (status IN ('success', 'failed', 'blocked')),
  reason TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor TEXT NOT NULL,
  actor_id TEXT,
  actor_role TEXT,
  action TEXT NOT NULL,
  target TEXT NOT NULL,
  before_json TEXT,
  after_json TEXT,
  ip_address TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'json',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS app_releases (
  id TEXT PRIMARY KEY,
  version TEXT NOT NULL,
  min_version TEXT NOT NULL,
  size_label TEXT NOT NULL,
  released_at TEXT NOT NULL,
  changelog TEXT NOT NULL,
  mandatory INTEGER NOT NULL DEFAULT 0,
  download_url TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Indexes required by spec Section 10 + Admin v2
CREATE INDEX IF NOT EXISTS idx_invoices_trx_id ON invoices(trx_id);
CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status);
CREATE INDEX IF NOT EXISTS idx_invoices_brand_id ON invoices(brand_id);
CREATE INDEX IF NOT EXISTS idx_invoices_created_at ON invoices(created_at);
CREATE INDEX IF NOT EXISTS idx_sms_trx_id ON sms_messages(trx_id);
CREATE INDEX IF NOT EXISTS idx_sms_status ON sms_messages(status);
CREATE INDEX IF NOT EXISTS idx_blocked_trx_id ON blocked_trx(trx_id);
CREATE INDEX IF NOT EXISTS idx_webhook_invoice ON webhook_deliveries(invoice_id);
CREATE INDEX IF NOT EXISTS idx_audit_created_at ON audit_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_login_history_created_at ON login_history(created_at);
CREATE INDEX IF NOT EXISTS idx_login_history_email ON login_history(email);
CREATE INDEX IF NOT EXISTS idx_platform_invoices_user ON platform_invoices(user_id);
CREATE INDEX IF NOT EXISTS idx_coupons_code ON coupons(code);
CREATE INDEX IF NOT EXISTS idx_plan_orders_status ON plan_orders(status);

-- Phase D: Monitoring, Cron, Backups & Analytics Events
CREATE TABLE IF NOT EXISTS cron_runs (
  id TEXT PRIMARY KEY,
  job_key TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('success', 'failed', 'running')),
  duration_ms INTEGER NOT NULL DEFAULT 0,
  summary TEXT NOT NULL DEFAULT '',
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  finished_at TEXT
);

CREATE TABLE IF NOT EXISTS backups (
  id TEXT PRIMARY KEY,
  filename TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL CHECK (source IN ('manual', 'scheduled')),
  created_by TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  event_name TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS system_error_logs (
  id TEXT PRIMARY KEY,
  level TEXT NOT NULL CHECK (level IN ('error', 'warn', 'info')),
  service TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_cron_runs_job_key ON cron_runs(job_key);
CREATE INDEX IF NOT EXISTS idx_events_name ON events(event_name);
CREATE INDEX IF NOT EXISTS idx_events_created_at ON events(created_at);

-- Phase E: SEO Tools & Blogs
CREATE TABLE IF NOT EXISTS seo_settings (
  id TEXT PRIMARY KEY,
  data_json TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS seo_pages (
  id TEXT PRIMARY KEY,
  path TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  seo_title TEXT NOT NULL,
  meta_description TEXT NOT NULL,
  focus_keyword TEXT NOT NULL DEFAULT '',
  canonical_url TEXT NOT NULL DEFAULT '',
  robots TEXT NOT NULL DEFAULT 'index,follow',
  og_title TEXT NOT NULL DEFAULT '',
  og_description TEXT NOT NULL DEFAULT '',
  og_image TEXT NOT NULL DEFAULT '',
  twitter_card TEXT NOT NULL DEFAULT 'summary_large_image',
  schema_type TEXT NOT NULL DEFAULT 'WebPage',
  include_in_sitemap INTEGER NOT NULL DEFAULT 1,
  priority REAL NOT NULL DEFAULT 0.8,
  changefreq TEXT NOT NULL DEFAULT 'weekly',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS redirects (
  id TEXT PRIMARY KEY,
  source_path TEXT NOT NULL UNIQUE,
  target_url TEXT NOT NULL,
  status_code INTEGER NOT NULL DEFAULT 301 CHECK (status_code IN (301, 302)),
  hits INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS not_found_log (
  id TEXT PRIMARY KEY,
  path TEXT NOT NULL UNIQUE,
  referrer TEXT NOT NULL DEFAULT '',
  hits INTEGER NOT NULL DEFAULT 1,
  resolved INTEGER NOT NULL DEFAULT 0,
  last_seen_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS keywords (
  id TEXT PRIMARY KEY,
  keyword TEXT NOT NULL,
  target_page TEXT NOT NULL,
  current_rank INTEGER NOT NULL DEFAULT 0,
  history_json TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS media (
  id TEXT PRIMARY KEY,
  url TEXT NOT NULL,
  filename TEXT NOT NULL,
  alt_text TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  size_kb INTEGER NOT NULL DEFAULT 0,
  format TEXT NOT NULL DEFAULT 'webp',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS blog_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS blogs (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  excerpt TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  category_id TEXT REFERENCES blog_categories(id) ON DELETE SET NULL,
  tags_json TEXT NOT NULL DEFAULT '[]',
  featured_image TEXT NOT NULL DEFAULT '',
  author_name TEXT NOT NULL DEFAULT 'PayNest Team',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'scheduled', 'published')),
  scheduled_at TEXT,
  published_at TEXT,
  reading_time_min INTEGER NOT NULL DEFAULT 3,
  comments_enabled INTEGER NOT NULL DEFAULT 1,
  seo_title TEXT NOT NULL DEFAULT '',
  meta_description TEXT NOT NULL DEFAULT '',
  focus_keyword TEXT NOT NULL DEFAULT '',
  schema_type TEXT NOT NULL DEFAULT 'Article',
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_blogs_slug ON blogs(slug);
CREATE INDEX IF NOT EXISTS idx_blogs_status ON blogs(status);
CREATE INDEX IF NOT EXISTS idx_redirects_source ON redirects(source_path);

-- Phase F: Content CMS, Announcements, Campaigns, Email Templates, Tickets, Live Chat, Testimonials
CREATE TABLE IF NOT EXISTS site_content (
  id TEXT PRIMARY KEY,
  version INTEGER NOT NULL DEFAULT 1,
  data_json TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS announcements (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  placement TEXT NOT NULL DEFAULT 'topbar' CHECK (placement IN ('topbar', 'popup')),
  audience TEXT NOT NULL DEFAULT 'all',
  tone TEXT NOT NULL DEFAULT 'indigo',
  link_url TEXT NOT NULL DEFAULT '',
  dismissible INTEGER NOT NULL DEFAULT 1,
  active INTEGER NOT NULL DEFAULT 1,
  starts_at TEXT,
  ends_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS campaigns (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('email', 'in_app', 'telegram', 'sms')),
  segment TEXT NOT NULL DEFAULT 'all',
  subject TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'scheduled', 'sent')),
  recipient_count INTEGER NOT NULL DEFAULT 0,
  delivered_count INTEGER NOT NULL DEFAULT 0,
  scheduled_at TEXT,
  sent_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS email_templates (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  subject TEXT NOT NULL,
  html_body TEXT NOT NULL,
  text_body TEXT NOT NULL,
  variables_json TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ticket_messages (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  sender_name TEXT NOT NULL,
  sender_role TEXT NOT NULL CHECK (sender_role IN ('user', 'admin', 'note')),
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS testimonials (
  id TEXT PRIMARY KEY,
  author_name TEXT NOT NULL,
  role_company TEXT NOT NULL,
  quote_en TEXT NOT NULL,
  quote_bn TEXT NOT NULL DEFAULT '',
  rating INTEGER NOT NULL DEFAULT 5,
  visible INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0
);

-- Phase G: Fraud & Risk Center, Blocklist, Affiliates/Referrals, Admin 2FA & Security Policy
CREATE TABLE IF NOT EXISTS flags (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  risk_score INTEGER NOT NULL DEFAULT 50,
  reason TEXT NOT NULL,
  trx_id TEXT,
  ip_address TEXT,
  phone_number TEXT,
  brand_id TEXT,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'dismissed', 'resolved')),
  resolution_note TEXT,
  resolved_by TEXT,
  resolved_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS blocklist (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('ip', 'cidr', 'phone', 'email', 'domain', 'device')),
  value TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  expires_at TEXT,
  hits INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (type, value)
);

CREATE TABLE IF NOT EXISTS affiliate_settings (
  id TEXT PRIMARY KEY,
  enabled INTEGER NOT NULL DEFAULT 1,
  commission_type TEXT NOT NULL DEFAULT 'percent' CHECK (commission_type IN ('percent', 'fixed')),
  commission_value REAL NOT NULL DEFAULT 15,
  recurring INTEGER NOT NULL DEFAULT 0,
  min_payout_bdt REAL NOT NULL DEFAULT 500,
  payout_methods_json TEXT NOT NULL DEFAULT '["bkash","nagad","rocket","bank"]',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS affiliates (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  code TEXT NOT NULL UNIQUE,
  total_referrals INTEGER NOT NULL DEFAULT 0,
  total_earned REAL NOT NULL DEFAULT 0,
  available_balance REAL NOT NULL DEFAULT 0,
  pending_payout REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS referrals (
  id TEXT PRIMARY KEY,
  affiliate_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  referred_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  signup_ip TEXT,
  device_fingerprint TEXT,
  suspicious_flag INTEGER NOT NULL DEFAULT 0,
  flag_reason TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'converted', 'flagged')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS commissions (
  id TEXT PRIMARY KEY,
  affiliate_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  referral_id TEXT REFERENCES referrals(id) ON DELETE SET NULL,
  order_id TEXT,
  order_amount REAL NOT NULL DEFAULT 0,
  rate_label TEXT NOT NULL DEFAULT '15%',
  amount REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS payout_requests (
  id TEXT PRIMARY KEY,
  affiliate_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount REAL NOT NULL,
  method TEXT NOT NULL CHECK (method IN ('bkash', 'nagad', 'rocket', 'bank')),
  account_number TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'paid', 'rejected')),
  note TEXT,
  processed_by TEXT,
  processed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS admin_totp (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  secret TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 0,
  backup_codes_json TEXT NOT NULL DEFAULT '[]',
  verified_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS admin_security_policy (
  id TEXT PRIMARY KEY,
  enforce_2fa_admins INTEGER NOT NULL DEFAULT 0,
  ip_allowlist_json TEXT NOT NULL DEFAULT '[]',
  min_password_length INTEGER NOT NULL DEFAULT 8,
  require_symbols INTEGER NOT NULL DEFAULT 1,
  session_ttl_hours INTEGER NOT NULL DEFAULT 24,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_flags_status ON flags(status);
CREATE INDEX IF NOT EXISTS idx_blocklist_type_val ON blocklist(type, value);
CREATE INDEX IF NOT EXISTS idx_referrals_aff ON referrals(affiliate_user_id);
CREATE INDEX IF NOT EXISTS idx_commissions_aff ON commissions(affiliate_user_id);
CREATE INDEX IF NOT EXISTS idx_payouts_status ON payout_requests(status);
