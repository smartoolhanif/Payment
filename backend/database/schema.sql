-- PayNest MySQL 5.7+ / MariaDB 10.4+ Schema (InnoDB, utf8mb4_unicode_ci, UTC DATETIME)
SET NAMES utf8mb4;
SET time_zone = '+00:00';
SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE IF NOT EXISTS migrations (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  filename VARCHAR(191) NOT NULL UNIQUE,
  applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS roles (
  id VARCHAR(64) PRIMARY KEY,
  slug VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  description VARCHAR(255) NOT NULL DEFAULT '',
  is_system TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS permissions (
  perm_key VARCHAR(100) PRIMARY KEY,
  group_name VARCHAR(80) NOT NULL,
  label VARCHAR(160) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id VARCHAR(64) NOT NULL,
  perm_key VARCHAR(100) NOT NULL,
  PRIMARY KEY (role_id, perm_key),
  CONSTRAINT fk_rp_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
  CONSTRAINT fk_rp_perm FOREIGN KEY (perm_key) REFERENCES permissions(perm_key) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS plans (
  id VARCHAR(64) PRIMARY KEY,
  slug VARCHAR(80) NOT NULL UNIQUE,
  name_bn VARCHAR(120) NOT NULL,
  name_en VARCHAR(120) NOT NULL,
  description TEXT NOT NULL,
  price_bdt DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  price_usd DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  billing_cycle ENUM('trial','daily','weekly','monthly','quarterly','half_yearly','yearly','lifetime','custom') NOT NULL,
  duration_days INT NOT NULL,
  trial_days INT NOT NULL DEFAULT 0,
  grace_period_days INT NOT NULL DEFAULT 3,
  max_brands INT NOT NULL DEFAULT 1,
  max_devices INT NOT NULL DEFAULT 1,
  max_wallets INT NOT NULL DEFAULT 2,
  max_monthly_payments INT NOT NULL DEFAULT 100,
  max_payment_links INT NOT NULL DEFAULT 5,
  api_rpm INT NOT NULL DEFAULT 60,
  webhook_retries INT NOT NULL DEFAULT 5,
  sms_retention_days INT NOT NULL DEFAULT 90,
  remove_branding TINYINT(1) NOT NULL DEFAULT 0,
  custom_logo TINYINT(1) NOT NULL DEFAULT 0,
  priority_support TINYINT(1) NOT NULL DEFAULT 0,
  binance_tab TINYINT(1) NOT NULL DEFAULT 0,
  multi_device_failover TINYINT(1) NOT NULL DEFAULT 0,
  custom_domain TINYINT(1) NOT NULL DEFAULT 0,
  advanced_analytics TINYINT(1) NOT NULL DEFAULT 0,
  badge_text VARCHAR(60) NULL,
  color VARCHAR(20) NOT NULL DEFAULT '#2563eb',
  visibility ENUM('public','hidden','private_link') NOT NULL DEFAULT 'public',
  popular TINYINT(1) NOT NULL DEFAULT 0,
  active TINYINT(1) NOT NULL DEFAULT 1,
  archived TINYINT(1) NOT NULL DEFAULT 0,
  features_json LONGTEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(191) NOT NULL UNIQUE,
  phone VARCHAR(32) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('user','admin','super_admin') NOT NULL DEFAULT 'user',
  role_id VARCHAR(64) NULL,
  status ENUM('active','suspended','banned') NOT NULL DEFAULT 'active',
  email_verified_at DATETIME NULL,
  plan_id VARCHAR(64) NULL,
  plan_expires_at DATETIME NULL,
  wallet_balance DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  two_factor_enabled TINYINT(1) NOT NULL DEFAULT 0,
  notify_email TINYINT(1) NOT NULL DEFAULT 1,
  notify_telegram TINYINT(1) NOT NULL DEFAULT 0,
  telegram_chat_id VARCHAR(64) NULL,
  default_timeout_minutes INT NOT NULL DEFAULT 15,
  api_ip_allow_list_json LONGTEXT NOT NULL,
  limits_override_json LONGTEXT NOT NULL,
  tags_json LONGTEXT NOT NULL,
  internal_notes TEXT NULL,
  last_login_at DATETIME NULL,
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_users_role (role),
  INDEX idx_users_plan (plan_id),
  INDEX idx_users_status (status),
  CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE SET NULL,
  CONSTRAINT fk_users_plan FOREIGN KEY (plan_id) REFERENCES plans(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  token_hash CHAR(64) NOT NULL UNIQUE,
  ip_address VARCHAR(64) NULL,
  user_agent VARCHAR(255) NULL,
  expires_at DATETIME NOT NULL,
  revoked_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_rt_user (user_id),
  INDEX idx_rt_expires (expires_at),
  CONSTRAINT fk_rt_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS password_resets (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pr_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS email_verifications (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at DATETIME NOT NULL,
  verified_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_ev_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS subscriptions (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  plan_id VARCHAR(64) NOT NULL,
  starts_at DATETIME NOT NULL,
  expires_at DATETIME NOT NULL,
  amount_paid DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  source ENUM('self_purchase','admin_assigned','coupon','trial','affiliate_reward') NOT NULL DEFAULT 'self_purchase',
  auto_renew TINYINT(1) NOT NULL DEFAULT 0,
  reason VARCHAR(255) NULL,
  status ENUM('active','trial','expired','cancelled') NOT NULL DEFAULT 'active',
  cancelled_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_subs_user (user_id),
  INDEX idx_subs_status (status),
  INDEX idx_subs_expires (expires_at),
  CONSTRAINT fk_subs_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_subs_plan FOREIGN KEY (plan_id) REFERENCES plans(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS plan_history (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  action ENUM('assigned','changed','extended','revoked','expired','renewed') NOT NULL,
  from_plan_id VARCHAR(64) NULL,
  to_plan_id VARCHAR(64) NULL,
  days_delta INT NULL,
  reason VARCHAR(255) NULL,
  actor VARCHAR(191) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_ph_user (user_id),
  CONSTRAINT fk_ph_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS credits_ledger (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  balance_after DECIMAL(12,2) NOT NULL,
  type ENUM('credit','debit','refund','proration') NOT NULL,
  reason VARCHAR(255) NOT NULL,
  actor VARCHAR(191) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_cl_user (user_id),
  CONSTRAINT fk_cl_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS brands (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  name VARCHAR(120) NOT NULL,
  logo_url VARCHAR(500) NULL,
  website_url VARCHAR(500) NULL,
  contact_number VARCHAR(40) NULL,
  webhook_url VARCHAR(500) NULL,
  webhook_secret VARCHAR(128) NOT NULL,
  success_url VARCHAR(500) NULL,
  cancel_url VARCHAR(500) NULL,
  payment_timeout_minutes INT NOT NULL DEFAULT 15,
  theme_color VARCHAR(20) NOT NULL DEFAULT '#2563eb',
  brand_key VARCHAR(128) NOT NULL UNIQUE,
  brand_key_hash CHAR(64) NOT NULL,
  is_system TINYINT(1) NOT NULL DEFAULT 0,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_brands_user (user_id),
  INDEX idx_brands_system (is_system),
  CONSTRAINT fk_brands_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS devices (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  brand_id VARCHAR(64) NULL,
  role ENUM('user','admin') NOT NULL DEFAULT 'user',
  name VARCHAR(120) NOT NULL,
  device_key VARCHAR(128) NOT NULL UNIQUE,
  device_secret VARCHAR(128) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  online TINYINT(1) NOT NULL DEFAULT 0,
  last_seen_at DATETIME NULL,
  battery_pct TINYINT UNSIGNED NULL,
  queue_size INT UNSIGNED NOT NULL DEFAULT 0,
  android_version VARCHAR(40) NULL,
  app_version VARCHAR(40) NULL,
  sms_count INT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_devices_user (user_id),
  INDEX idx_devices_role (role),
  INDEX idx_devices_online (online),
  CONSTRAINT fk_devices_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_devices_brand FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS request_nonces (
  device_id VARCHAR(64) NOT NULL,
  nonce VARCHAR(128) NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (device_id, nonce),
  INDEX idx_nonces_expires (expires_at),
  CONSTRAINT fk_rn_device FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS wallets (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  brand_id VARCHAR(64) NOT NULL,
  method ENUM('bkash','nagad','rocket','upay','binance') NOT NULL,
  type ENUM('personal','agent','payment','pay_id') NOT NULL,
  number VARCHAR(80) NOT NULL,
  min_amount DECIMAL(12,2) NOT NULL DEFAULT 10.00,
  max_amount DECIMAL(12,2) NOT NULL DEFAULT 25000.00,
  device_id VARCHAR(64) NOT NULL DEFAULT 'any',
  note VARCHAR(255) NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_wallets_brand (brand_id),
  INDEX idx_wallets_method (method),
  CONSTRAINT fk_wallets_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_wallets_brand FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS platform_wallets (
  id VARCHAR(64) PRIMARY KEY,
  method VARCHAR(32) NOT NULL,
  type VARCHAR(32) NOT NULL DEFAULT 'personal',
  number VARCHAR(80) NOT NULL,
  label VARCHAR(120) NOT NULL,
  min_amount DECIMAL(12,2) NOT NULL DEFAULT 10.00,
  max_amount DECIMAL(12,2) NOT NULL DEFAULT 50000.00,
  device_id VARCHAR(64) NULL,
  priority INT NOT NULL DEFAULT 1,
  daily_limit DECIMAL(12,2) NOT NULL DEFAULT 500000.00,
  bank_details TEXT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payment_links (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  brand_id VARCHAR(64) NOT NULL,
  slug VARCHAR(120) NOT NULL UNIQUE,
  title VARCHAR(160) NOT NULL,
  note TEXT NULL,
  amount_mode ENUM('fixed','open') NOT NULL,
  fixed_amount DECIMAL(12,2) NULL,
  min_amount DECIMAL(12,2) NOT NULL DEFAULT 10.00,
  max_amount DECIMAL(12,2) NOT NULL DEFAULT 50000.00,
  expires_at DATETIME NULL,
  redirect_url VARCHAR(500) NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  total_collected DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  payment_count INT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_pl_user (user_id),
  CONSTRAINT fk_pl_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_pl_brand FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS invoices (
  id VARCHAR(64) PRIMARY KEY,
  public_id VARCHAR(64) NOT NULL UNIQUE,
  brand_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  currency VARCHAR(10) NOT NULL DEFAULT 'BDT',
  customer_name VARCHAR(120) NULL,
  customer_ref VARCHAR(120) NULL,
  order_id VARCHAR(120) NULL,
  method ENUM('bkash','nagad','rocket','upay','binance') NULL,
  wallet_id VARCHAR(64) NULL,
  status ENUM('pending','completed','expired','cancelled','blocked') NOT NULL DEFAULT 'pending',
  trx_id VARCHAR(64) NULL,
  sender_number VARCHAR(40) NULL,
  sms_id VARCHAR(64) NULL,
  mismatch_reason VARCHAR(255) NULL,
  received_amount DECIMAL(12,2) NULL,
  attempts INT UNSIGNED NOT NULL DEFAULT 0,
  locked TINYINT(1) NOT NULL DEFAULT 0,
  success_url VARCHAR(500) NULL,
  cancel_url VARCHAR(500) NULL,
  webhook_url VARCHAR(500) NULL,
  metadata_json LONGTEXT NOT NULL,
  source ENUM('api','link','platform','demo') NOT NULL DEFAULT 'api',
  payment_link_id VARCHAR(64) NULL,
  expires_at DATETIME NOT NULL,
  completed_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_inv_brand (brand_id),
  INDEX idx_inv_user (user_id),
  INDEX idx_inv_status (status),
  INDEX idx_inv_trx (trx_id),
  INDEX idx_inv_expires (expires_at),
  INDEX idx_inv_created (created_at),
  CONSTRAINT fk_inv_brand FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE,
  CONSTRAINT fk_inv_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_inv_wallet FOREIGN KEY (wallet_id) REFERENCES wallets(id) ON DELETE SET NULL,
  CONSTRAINT fk_inv_link FOREIGN KEY (payment_link_id) REFERENCES payment_links(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sms_messages (
  id VARCHAR(64) PRIMARY KEY,
  device_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  sender VARCHAR(64) NOT NULL,
  body TEXT NOT NULL,
  sms_hash VARCHAR(128) NOT NULL,
  method ENUM('bkash','nagad','rocket','upay','binance') NULL,
  trx_id VARCHAR(64) NULL,
  amount DECIMAL(12,2) NULL,
  counterparty VARCHAR(64) NULL,
  balance DECIMAL(12,2) NULL,
  sim_slot TINYINT UNSIGNED NOT NULL DEFAULT 0,
  received_at DATETIME NOT NULL,
  status ENUM('unused','matched','ignored','duplicate','blocked') NOT NULL DEFAULT 'unused',
  matched_invoice_id VARCHAR(64) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_sms_device_hash (device_id, sms_hash),
  UNIQUE KEY uq_sms_method_trx (method, trx_id),
  INDEX idx_sms_trx (trx_id),
  INDEX idx_sms_status (status),
  INDEX idx_sms_user (user_id),
  INDEX idx_sms_created (created_at),
  CONSTRAINT fk_sms_device FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE,
  CONSTRAINT fk_sms_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_sms_inv FOREIGN KEY (matched_invoice_id) REFERENCES invoices(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS parser_rules (
  id VARCHAR(64) PRIMARY KEY,
  method ENUM('bkash','nagad','rocket','upay','binance') NOT NULL,
  name VARCHAR(120) NOT NULL,
  sender_whitelist_json LONGTEXT NOT NULL,
  pattern TEXT NOT NULL,
  flags VARCHAR(16) NOT NULL DEFAULT 'i',
  groups_json LONGTEXT NOT NULL,
  sample_sms TEXT NULL,
  version INT NOT NULL DEFAULT 1,
  active TINYINT(1) NOT NULL DEFAULT 1,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_pr_method (method, active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS blocked_trx (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NULL,
  scope ENUM('merchant','global') NOT NULL DEFAULT 'merchant',
  trx_id VARCHAR(64) NOT NULL,
  reason VARCHAR(255) NOT NULL,
  added_by VARCHAR(191) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_btrx_trx (trx_id),
  CONSTRAINT fk_btrx_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS webhook_deliveries (
  id VARCHAR(64) PRIMARY KEY,
  invoice_id VARCHAR(64) NOT NULL,
  url VARCHAR(500) NOT NULL,
  status_code INT NULL,
  attempt INT UNSIGNED NOT NULL DEFAULT 0,
  delivered TINYINT(1) NOT NULL DEFAULT 0,
  status ENUM('pending','delivered','failed') NOT NULL DEFAULT 'pending',
  next_attempt_at DATETIME NULL,
  payload_json LONGTEXT NOT NULL,
  response_snippet TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_wh_inv (invoice_id),
  INDEX idx_wh_next (status, next_attempt_at),
  CONSTRAINT fk_wh_inv FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS plan_orders (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  plan_id VARCHAR(64) NOT NULL,
  subtotal_bdt DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  discount_bdt DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  tax_bdt DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  credit_used_bdt DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  amount_bdt DECIMAL(12,2) NOT NULL,
  coupon_code VARCHAR(64) NULL,
  method VARCHAR(32) NOT NULL,
  trx_id VARCHAR(64) NOT NULL DEFAULT '',
  invoice_public_id VARCHAR(64) NULL,
  proof_note TEXT NULL,
  reject_reason VARCHAR(255) NULL,
  matched_sms_id VARCHAR(64) NULL,
  status ENUM('pending','awaiting_verification','paid','approved','failed','expired','refunded','rejected') NOT NULL DEFAULT 'pending',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_po_user (user_id),
  INDEX idx_po_status (status),
  CONSTRAINT fk_po_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_po_plan FOREIGN KEY (plan_id) REFERENCES plans(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS platform_invoices (
  id VARCHAR(64) PRIMARY KEY,
  invoice_number VARCHAR(64) NOT NULL UNIQUE,
  user_id VARCHAR(64) NOT NULL,
  plan_id VARCHAR(64) NOT NULL,
  order_id VARCHAR(64) NULL,
  system_invoice_public_id VARCHAR(64) NULL,
  subtotal_bdt DECIMAL(12,2) NOT NULL,
  discount_bdt DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  tax_bdt DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  credit_used_bdt DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  total_bdt DECIMAL(12,2) NOT NULL,
  currency VARCHAR(10) NOT NULL DEFAULT 'BDT',
  status ENUM('pending','paid','failed','expired','refunded') NOT NULL DEFAULT 'pending',
  paid_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_pi_user (user_id),
  CONSTRAINT fk_pi_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_pi_plan FOREIGN KEY (plan_id) REFERENCES plans(id) ON DELETE RESTRICT,
  CONSTRAINT fk_pi_order FOREIGN KEY (order_id) REFERENCES plan_orders(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS coupons (
  id VARCHAR(64) PRIMARY KEY,
  code VARCHAR(64) NOT NULL UNIQUE,
  type ENUM('percent','fixed') NOT NULL,
  value DECIMAL(12,2) NOT NULL,
  max_discount DECIMAL(12,2) NULL,
  applicable_plan_ids_json LONGTEXT NOT NULL,
  min_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  usage_limit_total INT NULL,
  usage_limit_per_user INT NULL,
  used_count INT UNSIGNED NOT NULL DEFAULT 0,
  valid_from DATETIME NULL,
  valid_to DATETIME NULL,
  new_users_only TINYINT(1) NOT NULL DEFAULT 0,
  stackable TINYINT(1) NOT NULL DEFAULT 0,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS coupon_redemptions (
  id VARCHAR(64) PRIMARY KEY,
  coupon_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  order_id VARCHAR(64) NULL,
  discount_amount DECIMAL(12,2) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_cr_coupon FOREIGN KEY (coupon_id) REFERENCES coupons(id) ON DELETE CASCADE,
  CONSTRAINT fk_cr_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_cr_order FOREIGN KEY (order_id) REFERENCES plan_orders(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS affiliate_settings (
  id VARCHAR(32) PRIMARY KEY,
  enabled TINYINT(1) NOT NULL DEFAULT 1,
  commission_type ENUM('percent','fixed') NOT NULL DEFAULT 'percent',
  commission_value DECIMAL(12,2) NOT NULL DEFAULT 15.00,
  recurring TINYINT(1) NOT NULL DEFAULT 0,
  min_payout_bdt DECIMAL(12,2) NOT NULL DEFAULT 500.00,
  payout_methods_json LONGTEXT NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS affiliates (
  user_id VARCHAR(64) PRIMARY KEY,
  code VARCHAR(40) NOT NULL UNIQUE,
  total_referrals INT UNSIGNED NOT NULL DEFAULT 0,
  total_earned DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  available_balance DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  pending_payout DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  status ENUM('active','suspended') NOT NULL DEFAULT 'active',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_aff_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS referrals (
  id VARCHAR(64) PRIMARY KEY,
  affiliate_user_id VARCHAR(64) NOT NULL,
  referred_user_id VARCHAR(64) NOT NULL,
  signup_ip VARCHAR(64) NULL,
  device_fingerprint VARCHAR(128) NULL,
  suspicious_flag TINYINT(1) NOT NULL DEFAULT 0,
  flag_reason VARCHAR(255) NULL,
  status ENUM('pending','converted','flagged') NOT NULL DEFAULT 'pending',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_ref_aff (affiliate_user_id),
  CONSTRAINT fk_ref_aff FOREIGN KEY (affiliate_user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_ref_user FOREIGN KEY (referred_user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS commissions (
  id VARCHAR(64) PRIMARY KEY,
  affiliate_user_id VARCHAR(64) NOT NULL,
  referral_id VARCHAR(64) NULL,
  order_id VARCHAR(64) NULL,
  order_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  rate_label VARCHAR(32) NOT NULL DEFAULT '15%',
  amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_com_aff (affiliate_user_id),
  CONSTRAINT fk_com_aff FOREIGN KEY (affiliate_user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_com_ref FOREIGN KEY (referral_id) REFERENCES referrals(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payout_requests (
  id VARCHAR(64) PRIMARY KEY,
  affiliate_user_id VARCHAR(64) NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  method ENUM('bkash','nagad','rocket','bank') NOT NULL,
  account_number VARCHAR(80) NOT NULL,
  status ENUM('pending','approved','paid','rejected') NOT NULL DEFAULT 'pending',
  note VARCHAR(255) NULL,
  processed_by VARCHAR(191) NULL,
  processed_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_payr_status (status),
  CONSTRAINT fk_payr_aff FOREIGN KEY (affiliate_user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  title VARCHAR(180) NOT NULL,
  body TEXT NOT NULL,
  type ENUM('payment','device','plan','security') NOT NULL DEFAULT 'plan',
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_ntf_user (user_id, is_read),
  CONSTRAINT fk_ntf_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tickets (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  subject VARCHAR(200) NOT NULL,
  category ENUM('billing','technical','device','general') NOT NULL DEFAULT 'general',
  priority ENUM('low','normal','high','urgent') NOT NULL DEFAULT 'normal',
  status ENUM('open','pending','solved','closed') NOT NULL DEFAULT 'open',
  assigned_to VARCHAR(120) NOT NULL DEFAULT 'Unassigned',
  sla_due_at DATETIME NULL,
  rating TINYINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_tkt_user (user_id),
  INDEX idx_tkt_status (status),
  CONSTRAINT fk_tkt_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ticket_messages (
  id VARCHAR(64) PRIMARY KEY,
  ticket_id VARCHAR(64) NOT NULL,
  sender_name VARCHAR(120) NOT NULL,
  sender_role ENUM('user','admin','note') NOT NULL,
  body TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_tm_tkt (ticket_id),
  CONSTRAINT fk_tm_tkt FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS site_content (
  id VARCHAR(64) PRIMARY KEY,
  version INT NOT NULL DEFAULT 1,
  data_json LONGTEXT NOT NULL,
  note VARCHAR(255) NOT NULL DEFAULT '',
  updated_by VARCHAR(191) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS announcements (
  id VARCHAR(64) PRIMARY KEY,
  title VARCHAR(180) NOT NULL,
  message TEXT NOT NULL,
  placement ENUM('topbar','popup') NOT NULL DEFAULT 'topbar',
  audience VARCHAR(64) NOT NULL DEFAULT 'all',
  tone VARCHAR(32) NOT NULL DEFAULT 'indigo',
  link_url VARCHAR(500) NOT NULL DEFAULT '',
  dismissible TINYINT(1) NOT NULL DEFAULT 1,
  active TINYINT(1) NOT NULL DEFAULT 1,
  starts_at DATETIME NULL,
  ends_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS campaigns (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  channel ENUM('email','in_app','telegram','sms') NOT NULL,
  segment VARCHAR(64) NOT NULL DEFAULT 'all',
  subject VARCHAR(200) NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  status ENUM('draft','scheduled','sent') NOT NULL DEFAULT 'draft',
  recipient_count INT UNSIGNED NOT NULL DEFAULT 0,
  delivered_count INT UNSIGNED NOT NULL DEFAULT 0,
  scheduled_at DATETIME NULL,
  sent_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS campaign_logs (
  id VARCHAR(64) PRIMARY KEY,
  campaign_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NULL,
  recipient VARCHAR(191) NOT NULL,
  status ENUM('queued','sent','failed') NOT NULL DEFAULT 'queued',
  error_text VARCHAR(255) NULL,
  sent_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_cmpl_cmp (campaign_id, status),
  CONSTRAINT fk_cmpl_cmp FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS email_templates (
  tpl_key VARCHAR(80) PRIMARY KEY,
  name VARCHAR(140) NOT NULL,
  subject VARCHAR(200) NOT NULL,
  html_body LONGTEXT NOT NULL,
  text_body TEXT NOT NULL,
  variables_json LONGTEXT NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS email_queue (
  id VARCHAR(64) PRIMARY KEY,
  to_email VARCHAR(191) NOT NULL,
  subject VARCHAR(255) NOT NULL,
  html_body LONGTEXT NOT NULL,
  text_body TEXT NULL,
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  status ENUM('pending','sent','failed') NOT NULL DEFAULT 'pending',
  next_attempt_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_error VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_eq_next (status, next_attempt_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS testimonials (
  id VARCHAR(64) PRIMARY KEY,
  author_name VARCHAR(120) NOT NULL,
  role_company VARCHAR(160) NOT NULL,
  quote_en TEXT NOT NULL,
  quote_bn TEXT NOT NULL,
  rating TINYINT UNSIGNED NOT NULL DEFAULT 5,
  visible TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS faqs (
  id VARCHAR(64) PRIMARY KEY,
  question_bn TEXT NOT NULL,
  question_en TEXT NOT NULL,
  answer_bn TEXT NOT NULL,
  answer_en TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS seo_settings (
  id VARCHAR(32) PRIMARY KEY,
  data_json LONGTEXT NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS seo_pages (
  id VARCHAR(64) PRIMARY KEY,
  path VARCHAR(191) NOT NULL UNIQUE,
  label VARCHAR(120) NOT NULL,
  seo_title VARCHAR(200) NOT NULL,
  meta_description TEXT NOT NULL,
  focus_keyword VARCHAR(120) NOT NULL DEFAULT '',
  canonical_url VARCHAR(500) NOT NULL DEFAULT '',
  robots VARCHAR(64) NOT NULL DEFAULT 'index,follow',
  og_title VARCHAR(200) NOT NULL DEFAULT '',
  og_description TEXT NOT NULL,
  og_image VARCHAR(500) NOT NULL DEFAULT '',
  twitter_card VARCHAR(64) NOT NULL DEFAULT 'summary_large_image',
  schema_type VARCHAR(64) NOT NULL DEFAULT 'WebPage',
  include_in_sitemap TINYINT(1) NOT NULL DEFAULT 1,
  priority DECIMAL(3,2) NOT NULL DEFAULT 0.80,
  changefreq VARCHAR(32) NOT NULL DEFAULT 'weekly',
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS redirects (
  id VARCHAR(64) PRIMARY KEY,
  source_path VARCHAR(191) NOT NULL UNIQUE,
  target_url VARCHAR(500) NOT NULL,
  status_code SMALLINT NOT NULL DEFAULT 301,
  hits INT UNSIGNED NOT NULL DEFAULT 0,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS not_found_log (
  id VARCHAR(64) PRIMARY KEY,
  path VARCHAR(191) NOT NULL UNIQUE,
  referrer VARCHAR(500) NOT NULL DEFAULT '',
  hits INT UNSIGNED NOT NULL DEFAULT 1,
  resolved TINYINT(1) NOT NULL DEFAULT 0,
  last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS keywords (
  id VARCHAR(64) PRIMARY KEY,
  keyword VARCHAR(160) NOT NULL,
  target_page VARCHAR(191) NOT NULL,
  current_rank INT NOT NULL DEFAULT 0,
  history_json LONGTEXT NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS media (
  id VARCHAR(64) PRIMARY KEY,
  url VARCHAR(500) NOT NULL,
  filename VARCHAR(200) NOT NULL,
  alt_text VARCHAR(255) NOT NULL DEFAULT '',
  title VARCHAR(200) NOT NULL DEFAULT '',
  size_kb INT UNSIGNED NOT NULL DEFAULT 0,
  format VARCHAR(20) NOT NULL DEFAULT 'webp',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS blog_categories (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  slug VARCHAR(120) NOT NULL UNIQUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS blogs (
  id VARCHAR(64) PRIMARY KEY,
  title VARCHAR(220) NOT NULL,
  slug VARCHAR(191) NOT NULL UNIQUE,
  excerpt TEXT NOT NULL,
  content LONGTEXT NOT NULL,
  category_id VARCHAR(64) NULL,
  tags_json LONGTEXT NOT NULL,
  featured_image VARCHAR(500) NOT NULL DEFAULT '',
  author_name VARCHAR(120) NOT NULL DEFAULT 'PayNest Team',
  status ENUM('draft','scheduled','published') NOT NULL DEFAULT 'draft',
  scheduled_at DATETIME NULL,
  published_at DATETIME NULL,
  reading_time_min INT UNSIGNED NOT NULL DEFAULT 3,
  comments_enabled TINYINT(1) NOT NULL DEFAULT 1,
  seo_title VARCHAR(200) NOT NULL DEFAULT '',
  meta_description TEXT NOT NULL,
  focus_keyword VARCHAR(120) NOT NULL DEFAULT '',
  schema_type VARCHAR(64) NOT NULL DEFAULT 'Article',
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_blogs_status (status),
  CONSTRAINT fk_blogs_cat FOREIGN KEY (category_id) REFERENCES blog_categories(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS flags (
  id VARCHAR(64) PRIMARY KEY,
  type VARCHAR(64) NOT NULL,
  risk_score TINYINT UNSIGNED NOT NULL DEFAULT 50,
  reason TEXT NOT NULL,
  trx_id VARCHAR(64) NULL,
  ip_address VARCHAR(64) NULL,
  phone_number VARCHAR(40) NULL,
  brand_id VARCHAR(64) NULL,
  user_id VARCHAR(64) NULL,
  metadata_json LONGTEXT NOT NULL,
  status ENUM('open','dismissed','resolved') NOT NULL DEFAULT 'open',
  resolution_note VARCHAR(255) NULL,
  resolved_by VARCHAR(191) NULL,
  resolved_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_flags_status (status),
  CONSTRAINT fk_flags_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS blocklist (
  id VARCHAR(64) PRIMARY KEY,
  type ENUM('ip','cidr','phone','email','domain','device') NOT NULL,
  value VARCHAR(160) NOT NULL,
  reason VARCHAR(255) NOT NULL DEFAULT '',
  expires_at DATETIME NULL,
  hits INT UNSIGNED NOT NULL DEFAULT 0,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_by VARCHAR(191) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_blocklist_tv (type, value)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS admin_sessions (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  ip_address VARCHAR(64) NULL,
  user_agent VARCHAR(255) NULL,
  last_active_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  revoked TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_as_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS admin_totp (
  user_id VARCHAR(64) PRIMARY KEY,
  secret VARCHAR(128) NOT NULL,
  enabled TINYINT(1) NOT NULL DEFAULT 0,
  backup_codes_json LONGTEXT NOT NULL,
  verified_at DATETIME NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_at_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS admin_security_policy (
  id VARCHAR(32) PRIMARY KEY,
  enforce_2fa_admins TINYINT(1) NOT NULL DEFAULT 0,
  ip_allowlist_json LONGTEXT NOT NULL,
  min_password_length INT NOT NULL DEFAULT 8,
  require_symbols TINYINT(1) NOT NULL DEFAULT 1,
  session_ttl_hours INT NOT NULL DEFAULT 24,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS login_history (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NULL,
  email VARCHAR(191) NOT NULL,
  role VARCHAR(32) NOT NULL DEFAULT 'user',
  ip_address VARCHAR(64) NULL,
  device VARCHAR(255) NULL,
  location VARCHAR(120) NULL,
  status ENUM('success','failed','blocked') NOT NULL,
  reason VARCHAR(120) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_lh_created (created_at),
  INDEX idx_lh_email (email),
  CONSTRAINT fk_lh_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
  id VARCHAR(64) PRIMARY KEY,
  actor VARCHAR(191) NOT NULL,
  actor_id VARCHAR(64) NULL,
  actor_role VARCHAR(32) NULL,
  action VARCHAR(100) NOT NULL,
  target VARCHAR(191) NOT NULL,
  before_json LONGTEXT NULL,
  after_json LONGTEXT NULL,
  ip_address VARCHAR(64) NULL,
  user_agent VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_created (created_at),
  INDEX idx_audit_action (action)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS app_releases (
  id VARCHAR(64) PRIMARY KEY,
  track ENUM('user','admin') NOT NULL DEFAULT 'user',
  version VARCHAR(32) NOT NULL,
  version_code INT UNSIGNED NOT NULL DEFAULT 1,
  min_version VARCHAR(32) NOT NULL DEFAULT '1.0.0',
  min_supported_version_code INT UNSIGNED NOT NULL DEFAULT 1,
  size_bytes INT UNSIGNED NOT NULL DEFAULT 0,
  size_label VARCHAR(32) NOT NULL DEFAULT '',
  sha256 CHAR(64) NOT NULL DEFAULT '',
  filename VARCHAR(191) NOT NULL DEFAULT '',
  released_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  changelog TEXT NOT NULL,
  mandatory TINYINT(1) NOT NULL DEFAULT 0,
  download_url VARCHAR(500) NOT NULL DEFAULT '',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_ar_track (track, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS events (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NULL,
  event_name VARCHAR(100) NOT NULL,
  metadata_json LONGTEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_ev_name (event_name),
  INDEX idx_ev_created (created_at),
  CONSTRAINT fk_ev_user_tbl FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rate_limits (
  bucket_key VARCHAR(191) PRIMARY KEY,
  hits INT UNSIGNED NOT NULL DEFAULT 0,
  reset_at DATETIME NOT NULL,
  INDEX idx_rl_reset (reset_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cron_jobs (
  job_key VARCHAR(64) PRIMARY KEY,
  label VARCHAR(120) NOT NULL,
  cadence_minutes INT UNSIGNED NOT NULL DEFAULT 1,
  enabled TINYINT(1) NOT NULL DEFAULT 1,
  last_run_at DATETIME NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cron_runs (
  id VARCHAR(64) PRIMARY KEY,
  job_key VARCHAR(64) NOT NULL,
  status ENUM('running','success','failed') NOT NULL DEFAULT 'running',
  items_processed INT UNSIGNED NOT NULL DEFAULT 0,
  duration_ms INT UNSIGNED NOT NULL DEFAULT 0,
  summary VARCHAR(255) NOT NULL DEFAULT '',
  error_text TEXT NULL,
  started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  finished_at DATETIME NULL,
  INDEX idx_cron_job (job_key, started_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS jobs_failed (
  id VARCHAR(64) PRIMARY KEY,
  queue_name VARCHAR(64) NOT NULL,
  payload_json LONGTEXT NOT NULL,
  error_text TEXT NOT NULL,
  failed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS backups (
  id VARCHAR(64) PRIMARY KEY,
  filename VARCHAR(191) NOT NULL,
  size_bytes INT UNSIGNED NOT NULL DEFAULT 0,
  source ENUM('manual','scheduled') NOT NULL DEFAULT 'manual',
  created_by VARCHAR(191) NOT NULL,
  note VARCHAR(255) NOT NULL DEFAULT '',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS system_error_logs (
  id VARCHAR(64) PRIMARY KEY,
  level ENUM('error','warn','info') NOT NULL DEFAULT 'error',
  service VARCHAR(64) NOT NULL,
  message TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_sel_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS settings (
  setting_key VARCHAR(120) PRIMARY KEY,
  value_json LONGTEXT NOT NULL,
  value_type VARCHAR(32) NOT NULL DEFAULT 'json',
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;
