-- PayNest default production seeds (NO default admin passwords — installer creates super admin interactively)
INSERT IGNORE INTO roles (id, slug, name, description, is_system) VALUES
('role_super_admin', 'super_admin', 'Super Admin', 'Unrestricted access to every PayNest module.', 1),
('role_support', 'support', 'Support Staff', 'View users, handle tickets, live chat, and monitor devices.', 1),
('role_finance', 'finance', 'Finance Lead', 'Review plan orders, invoices, coupons, and affiliate payouts.', 1),
('role_seo', 'seo_editor', 'SEO & Content Editor', 'Manage SEO metadata, redirects, blogs, CMS pages, and FAQs.', 1);

INSERT IGNORE INTO permissions (perm_key, group_name, label) VALUES
('dashboard.view', 'Overview', 'View admin dashboard'),
('analytics.view', 'Overview', 'View analytics & reports'),
('health.view', 'Overview', 'View system health & logs'),
('users.view', 'Users & Plans', 'View users & plans'),
('users.edit', 'Users & Plans', 'Edit user profiles & tags'),
('users.suspend', 'Users & Plans', 'Suspend or ban users'),
('users.impersonate', 'Users & Plans', 'Impersonate merchant accounts'),
('users.delete', 'Users & Plans', 'Soft-delete user accounts'),
('subscriptions.manage', 'Users & Plans', 'Assign, extend, or revoke subscriptions'),
('plans.view', 'Users & Plans', 'View plans & orders'),
('plans.edit', 'Users & Plans', 'Create, edit, and archive plans'),
('orders.review', 'Users & Plans', 'Approve, reject, or refund plan orders'),
('coupons.manage', 'Users & Plans', 'Manage discount coupons'),
('affiliates.manage', 'Users & Plans', 'Manage affiliates & payouts'),
('gateway.view', 'Payments', 'View platform gateway'),
('gateway.edit', 'Payments', 'Configure platform wallets, devices & modes'),
('payments.view', 'Payments', 'View merchant payments & SMS'),
('blocked.manage', 'Payments', 'Manage blocked TrxIDs'),
('devices.view', 'Devices', 'Monitor merchant devices'),
('devices.manage', 'Devices', 'Disable devices & rotate keys'),
('releases.manage', 'Devices', 'Publish Android app releases'),
('app.download_admin', 'Devices', 'Download private Admin APK'),
('fraud.manage', 'Security', 'Manage fraud & risk flags'),
('blocklist.manage', 'Security', 'Manage IP/number blocklist'),
('roles.view', 'Security', 'View admin users & roles'),
('roles.manage', 'Security', 'Manage admin users, roles & permissions'),
('audit.view', 'Security', 'View & export audit logs'),
('login_history.view', 'Security', 'View login history'),
('seo.view', 'Marketing', 'View SEO tools'),
('seo.edit', 'Marketing', 'Edit SEO, sitemaps, robots & redirects'),
('content.edit', 'Marketing', 'Edit blogs, CMS pages, FAQ & testimonials'),
('campaigns.manage', 'Marketing', 'Send announcements & campaigns'),
('tickets.manage', 'Support', 'Manage support tickets & live chat'),
('settings.view', 'System', 'View site settings'),
('settings.edit', 'System', 'Edit site settings & feature flags'),
('parser.manage', 'System', 'Manage SMS parser rules & senders'),
('templates.manage', 'System', 'Edit email templates'),
('cron.manage', 'System', 'Run cron jobs & manage retention'),
('backups.manage', 'System', 'Create & download DB backups'),
('webhooks.manage', 'System', 'Monitor & retry webhooks');

INSERT IGNORE INTO role_permissions (role_id, perm_key)
SELECT 'role_super_admin', perm_key FROM permissions;

INSERT IGNORE INTO role_permissions (role_id, perm_key) VALUES
('role_support', 'dashboard.view'), ('role_support', 'users.view'), ('role_support', 'tickets.manage'),
('role_support', 'devices.view'), ('role_support', 'payments.view'), ('role_support', 'fraud.manage'),
('role_finance', 'dashboard.view'), ('role_finance', 'analytics.view'), ('role_finance', 'users.view'),
('role_finance', 'plans.view'), ('role_finance', 'orders.review'), ('role_finance', 'coupons.manage'),
('role_finance', 'affiliates.manage'), ('role_finance', 'gateway.view'),
('role_seo', 'dashboard.view'), ('role_seo', 'seo.view'), ('role_seo', 'seo.edit'), ('role_seo', 'content.edit');

INSERT IGNORE INTO plans (id, slug, name_bn, name_en, description, price_bdt, price_usd, billing_cycle, duration_days, trial_days, grace_period_days, max_brands, max_devices, max_wallets, max_monthly_payments, max_payment_links, api_rpm, webhook_retries, sms_retention_days, remove_branding, custom_logo, priority_support, binance_tab, popular, active, features_json, sort_order) VALUES
('plan_trial', 'free-trial', 'ফ্রি ট্রায়াল', 'Free Trial', '14-day free trial for automated MFS SMS verification.', 0.00, 0.00, 'trial', 14, 14, 1, 1, 1, 2, 100, 3, 30, 2, 30, 0, 0, 0, 0, 0, 1, '["1 Brand","1 Android Device","2 Wallets","100 Invoices/month"]', 1),
('plan_pro', 'pro-monthly', 'প্রো মাসিক', 'Pro Monthly', 'For growing e-commerce stores and digital sellers.', 499.00, 4.50, 'monthly', 30, 0, 3, 3, 3, 8, 5000, 50, 120, 5, 180, 1, 1, 0, 1, 1, 1, '["3 Brands","3 Android Devices","8 Wallets","5,000 Invoices/month","Remove PayNest Branding","Binance Pay Tab"]', 2),
('plan_business', 'business-yearly', 'বিজনেস বার্ষিক', 'Business Yearly', 'High-volume automation with priority support.', 4990.00, 45.00, 'yearly', 365, 0, 7, 10, 10, 25, 100000, 500, 300, 5, 365, 1, 1, 1, 1, 0, 1, '["10 Brands","10 Android Devices","25 Wallets","100,000 Invoices/month","Priority Support","Multi-Device Failover"]', 3);

INSERT IGNORE INTO parser_rules (id, method, name, sender_whitelist_json, pattern, flags, groups_json, sample_sms, version, active) VALUES
('pr_bkash_recv', 'bkash', 'bKash Received Money', '["bKash","16247"]', 'You have received Tk\\s*([0-9,]+(?:\\.\\d{1,2})?)\\s*from\\s*(01\\d{9}).*?Balance Tk\\s*([0-9,]+(?:\\.\\d{1,2})?).*?TrxID\\s*([A-Z0-9]{8,12})', 'i', '{"amount":1,"counterparty":2,"balance":3,"trx_id":4}', 'You have received Tk 1,250.00 from 01712345678. Fee Tk 0.00. Balance Tk 15,430.00. TrxID DK49X8P2Q1 at 12/05/2026 14:22', 1, 1),
('pr_bkash_pay', 'bkash', 'bKash Merchant Payment', '["bKash","16247"]', 'Payment of Tk\\s*([0-9,]+(?:\\.\\d{1,2})?)\\s*from\\s*(01\\d{9}).*?TrxID\\s*([A-Z0-9]{8,12})', 'i', '{"amount":1,"counterparty":2,"trx_id":3}', 'Payment of Tk 500.00 from 01812345678 successful. TrxID BK77AB89CD', 1, 1),
('pr_nagad_recv', 'nagad', 'Nagad Money Received', '["NAGAD","16167"]', 'Money Received\\.\\s*Amount:\\s*Tk\\s*([0-9,]+(?:\\.\\d{1,2})?).*?Sender:\\s*(01\\d{9}).*?TxnID:\\s*([A-Z0-9]{8,12}).*?Balance:\\s*Tk\\s*([0-9,]+(?:\\.\\d{1,2})?)', 'i', '{"amount":1,"counterparty":2,"trx_id":3,"balance":4}', 'Money Received. Amount: Tk 990.00 Sender: 01911223344 Ref: 1 TxnID: NG8844K2 Balance: Tk 6,210.00', 1, 1),
('pr_rocket_recv', 'rocket', 'Rocket Send Money / Payment', '["16216","ROCKET"]', 'Tk\\s*([0-9,]+(?:\\.\\d{1,2})?)\\s*received from A\\/C:?\\s*([0-9*]+).*?TxnId:?\\s*([A-Z0-9]{8,12}).*?Balance:?\\s*Tk\\s*([0-9,]+(?:\\.\\d{1,2})?)', 'i', '{"amount":1,"counterparty":2,"trx_id":3,"balance":4}', 'Tk 750.00 received from A/C:017556677889 TxnId: RK99881122 Balance: Tk 4,300.00', 1, 1),
('pr_upay_recv', 'upay', 'Upay Received Money', '["Upay","16268"]', 'You have received Tk\\.\\s*([0-9,]+(?:\\.\\d{1,2})?)\\s*from\\s*(01\\d{9}).*?TrxID\\s*([A-Z0-9]{8,12}).*?Balance Tk\\.\\s*([0-9,]+(?:\\.\\d{1,2})?)', 'i', '{"amount":1,"counterparty":2,"trx_id":3,"balance":4}', 'You have received Tk. 450.00 from 01611223344. TrxID UP12AB3456. Balance Tk. 2,100.00', 1, 1),
('pr_binance_pay', 'binance', 'Binance Pay Deposit', '["BINANCE"]', 'Received\\s*([0-9,]+(?:\\.\\d{1,4})?)\\s*USDT.*?Order\\s*ID:?\\s*([A-Z0-9]{8,16})', 'i', '{"amount":1,"trx_id":2}', 'Received 10.00 USDT via Binance Pay. Order ID: BP9988776655', 1, 1);

INSERT IGNORE INTO affiliate_settings (id, enabled, commission_type, commission_value, recurring, min_payout_bdt, payout_methods_json) VALUES
('default', 1, 'percent', 15.00, 0, 500.00, '["bkash","nagad","rocket","bank"]');

INSERT IGNORE INTO admin_security_policy (id, enforce_2fa_admins, ip_allowlist_json, min_password_length, require_symbols, session_ttl_hours) VALUES
('default', 0, '[]', 8, 1, 24);

INSERT IGNORE INTO seo_settings (id, data_json) VALUES
('default', '{"siteName":"PayNest","titleTemplate":"%title% | PayNest","defaultMetaDescription":"Automated bKash, Nagad, Rocket & Upay SMS payment verification gateway for Bangladesh merchants.","canonicalBase":"https://payment.hanifyt.shop","robotsTxt":"User-agent: *\\nAllow: /\\nDisallow: /admin\\nDisallow: /app\\nDisallow: /api/\\nSitemap: https://payment.hanifyt.shop/sitemap.xml","ogImage":"","twitterHandle":"@paynestbd"}');

INSERT IGNORE INTO email_templates (tpl_key, name, subject, html_body, text_body, variables_json) VALUES
('welcome', 'Welcome Email', 'Welcome to PayNest, {{name}}', '<h2>Welcome, {{name}}</h2><p>Your merchant account is ready. Create a brand and connect your Android phone to start verifying MFS payments automatically.</p>', 'Welcome {{name}}! Your PayNest account is ready.', '["name"]'),
('verify_email', 'Verify Email', 'Verify your PayNest email', '<h2>Confirm your email</h2><p>Hi {{name}}, click the link below to verify your email address:</p><p><a href="{{verify_url}}">Verify Email</a></p>', 'Verify your email: {{verify_url}}', '["name","verify_url"]'),
('password_reset', 'Password Reset', 'Reset your PayNest password', '<h2>Password Reset</h2><p>Hi {{name}}, use this link to reset your password (valid for 1 hour):</p><p><a href="{{reset_url}}">Reset Password</a></p>', 'Reset password: {{reset_url}}', '["name","reset_url"]'),
('plan_purchased', 'Plan Purchased', 'Your {{plan}} plan is active', '<h2>Thank you, {{name}}</h2><p>Invoice {{invoice_id}} ({{amount}}) is paid. Your {{plan}} plan is active until {{expiry}}.</p>', 'Your {{plan}} plan is active until {{expiry}}.', '["name","plan","amount","invoice_id","expiry"]'),
('plan_expiring', 'Plan Expiring Soon', 'Your {{plan}} plan expires soon', '<h2>Renewal Reminder</h2><p>Hi {{name}}, your {{plan}} plan expires on {{expiry}}. Renew now to keep automated verification running.</p>', 'Your {{plan}} plan expires on {{expiry}}.', '["name","plan","expiry"]'),
('plan_expired', 'Plan Expired', 'Your {{plan}} plan has expired', '<h2>Plan Expired</h2><p>Hi {{name}}, your {{plan}} plan expired on {{expiry}}. Extra devices/brands may be paused until renewed.</p>', 'Your {{plan}} plan expired on {{expiry}}.', '["name","plan","expiry"]'),
('payment_received', 'Payment Received', 'Payment verified: {{amount}} ({{trx_id}})', '<h2>Payment Verified</h2><p>Amount {{amount}} verified via TrxID {{trx_id}} on invoice {{invoice_id}}.</p>', 'Payment {{amount}} verified ({{trx_id}}).', '["name","amount","trx_id","invoice_id"]'),
('ticket_reply', 'Ticket Reply', 'New reply on ticket {{ticket_id}}', '<h2>Support Reply</h2><p>Hi {{name}}, our team replied to ticket {{ticket_id}}.</p>', 'Reply added to ticket {{ticket_id}}.', '["name","ticket_id"]'),
('device_offline', 'Device Offline Alert', 'Device {{device}} is offline', '<h2>Device Offline</h2><p>Hi {{name}}, your Android forwarder {{device}} has not sent a heartbeat for over 30 minutes.</p>', 'Device {{device}} is offline.', '["name","device"]');

INSERT IGNORE INTO cron_jobs (job_key, label, cadence_minutes, enabled) VALUES
('expire_invoices', 'Expire pending invoices', 1, 1),
('process_webhooks', 'Process webhook retry queue', 1, 1),
('process_emails', 'Process outgoing email queue', 1, 1),
('cleanup_security', 'Cleanup expired nonces & rate limits', 1, 1),
('device_offline_check', 'Check offline devices (>30m)', 5, 1),
('process_campaigns', 'Process scheduled campaign batches', 5, 1),
('expire_subscriptions', 'Expire subscriptions & enforce limits', 60, 1),
('expiry_reminders', 'Send 7/3/1 day expiry reminders', 1440, 1),
('retention_cleanup', 'SMS & log retention cleanup', 1440, 1),
('regenerate_sitemap', 'Regenerate XML sitemap', 1440, 1),
('daily_backup', 'Automated MySQL SQL backup', 1440, 1);

INSERT IGNORE INTO settings (setting_key, value_json, value_type) VALUES
('site', '{"brandName":"PayNest","timezone":"Asia/Dhaka","defaultLanguage":"bn","currency":"BDT","maintenanceMode":false,"registrationOpen":true,"defaultPlanId":"plan_trial","trialDays":14,"paymentTimeoutMinutes":15}', 'json');
