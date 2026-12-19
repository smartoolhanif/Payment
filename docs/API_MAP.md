# API Map (`src/services/api.ts` -> PHP `/api/v1`)

Base URL: `https://payment.hanifyt.shop/api/v1` (cookie auth + `X-CSRF-Token` for state changes). Error envelope: `{ "error": { "code": "...", "message": "..." } }`.

## Auth & Public
| Frontend Method | HTTP & Route | Controller::Method | Auth / Perm | MySQL Tables |
| --- | --- | --- | --- | --- |
| `login` | `POST /auth/login` | `AuthController::login` | Public (rate-limit, blocklist) | `users`, `refresh_tokens`, `login_history`, `admin_sessions`, `blocklist` |
| `register` | `POST /auth/register` | `AuthController::register` | Public (rate-limit, blocklist) | `users`, `subscriptions`, `email_verifications`, `referrals`, `blocklist` |
| `logout` | `POST /auth/logout` | `AuthController::logout` | Cookie | `refresh_tokens`, `admin_sessions` |
| `refresh` | `POST /auth/refresh` | `AuthController::refresh` | Refresh Cookie | `refresh_tokens`, `users` |
| `me` | `GET /auth/me` | `AuthController::me` | `authUser` | `users`, `plans`, `role_permissions` |
| `forgotPassword` | `POST /auth/forgot-password` | `AuthController::forgotPassword` | Public (rate-limit) | `users`, `password_resets`, `email_queue` |
| `resetPassword` | `POST /auth/reset-password` | `AuthController::resetPassword` | Public (rate-limit) | `users`, `password_resets`, `refresh_tokens` |
| `verifyEmail` | `POST /auth/verify-email` | `AuthController::verifyEmail` | Public | `users`, `email_verifications` |
| `updateProfile` | `PUT /auth/profile` | `AuthController::updateProfile` | `authUser`, `csrf` | `users` |
| `changePassword` | `PUT /auth/password` | `AuthController::changePassword` | `authUser`, `csrf` | `users`, `refresh_tokens` |
| `getPublicPlans` | `GET /plans` | `PublicController::plans` | Public | `plans` |
| `getSiteSettings` | `GET /settings/public` | `PublicController::settings` | Public | `settings`, `announcements` |
| `getAppRelease` | `GET /app-release` | `PublicController::appRelease` | Public | `app_releases` |
| `getPublicBlogs` | `GET /blogs` | `SeoController::publicBlogs` | Public | `blogs`, `blog_categories` |
| `getPublicBlogBySlug` | `GET /blogs/{slug}` | `SeoController::publicBlogBySlug` | Public | `blogs`, `blog_categories` |

## Hosted Payment Page & Public Merchant API
| Frontend Method | HTTP & Route | Controller::Method | Auth / Perm | MySQL Tables |
| --- | --- | --- | --- | --- |
| `getHostedPaymentContext` | `GET /pay/context` | `PayController::context` | Public | `invoices`, `payment_links`, `brands`, `wallets`, `platform_wallets`, `settings` |
| `createInvoiceFromHostedLink` | `POST /pay/links/{id}/invoice` | `PayController::createFromLink` | Public (rate-limit, blocklist) | `payment_links`, `invoices`, `brands`, `blocklist` |
| `verifyHostedPayment` | `POST /invoices/{id}/verify` | `PayController::verify` | Public (rate-limit, blocklist) | `invoices`, `sms_messages`, `blocked_trx`, `brands`, `webhook_deliveries`, `plan_orders`, `platform_invoices`, `subscriptions`, `users`, `flags` |
| `cancelInvoice` | `POST /invoices/{id}/cancel` | `PayController::cancel` | Public or `authUser` | `invoices` |
| Server API create invoice | `POST /invoices` | `MerchantApiController::createInvoice` | `brandKey`, entitlement | `brands`, `invoices`, `users`, `plans` |
| Server API get invoice | `GET /invoices/{id}` | `MerchantApiController::getInvoice` | Public or `brandKey` | `invoices` |

## Android Device Endpoints (HMAC Signed)
| Caller | HTTP & Route | Controller::Method | Auth | MySQL Tables |
| --- | --- | --- | --- | --- |
| User APK register | `POST /device/register` | `DeviceApiController::register` | `X-Device-Key` (one-time/active) | `devices` |
| User APK config | `GET /device/config` | `DeviceApiController::config` | `deviceSigned` | `devices`, `parser_rules`, `app_releases` |
| User APK heartbeat | `POST /device/heartbeat` | `DeviceApiController::heartbeat` | `deviceSigned` | `devices`, `request_nonces` |
| User APK SMS upload | `POST /device/sms` | `DeviceApiController::sms` | `deviceSigned` | `devices`, `sms_messages`, `parser_rules`, `blocked_trx`, `invoices`, `webhook_deliveries`, `flags`, `plan_orders`, `subscriptions` |
| Admin APK endpoints | `/admin-device/{register,config,heartbeat,sms,summary}` | `AdminDeviceApiController::*` | `deviceSigned` (system brand) | `devices`, `brands`, `sms_messages`, `platform_invoices`, `plan_orders` |

## Merchant Dashboard (`/app/*`)
| Frontend Method | HTTP & Route | Controller::Method | Auth / Perm | MySQL Tables |
| --- | --- | --- | --- | --- |
| `getDashboardSummary` | `GET /merchant/dashboard` | `MerchantController::dashboard` | `authUser` | `invoices`, `devices`, `wallets`, `brands`, `sms_messages` |
| `getNotifications` | `GET /merchant/notifications` | `MerchantController::notifications` | `authUser` | `notifications` |
| `getInvoices` | `GET /merchant/invoices` | `InvoiceController::index` | `authUser` | `invoices`, `brands` |
| `getWebhookDeliveries` | `GET /merchant/invoices/{id}/webhooks` | `InvoiceController::webhooks` | `authUser` | `webhook_deliveries`, `invoices` |
| `resendWebhook` | `POST /merchant/invoices/{id}/webhooks/resend` | `InvoiceController::resendWebhook` | `authUser`, `csrf` | `webhook_deliveries`, `invoices`, `brands` |
| `approveInvoiceManually` | `POST /merchant/invoices/{id}/approve` | `InvoiceController::approve` | `authUser`, `csrf` | `invoices`, `webhook_deliveries`, `audit_logs` |
| `getPaymentLinks` | `GET /merchant/links` | `PaymentLinkController::index` | `authUser` | `payment_links` |
| `createPaymentLink` | `POST /merchant/links` | `PaymentLinkController::store` | `authUser`, `csrf`, limit | `payment_links` |
| `togglePaymentLink` | `PATCH /merchant/links/{id}` | `PaymentLinkController::toggle` | `authUser`, `csrf` | `payment_links` |
| `deletePaymentLink` | `DELETE /merchant/links/{id}` | `PaymentLinkController::destroy` | `authUser`, `csrf` | `payment_links` |
| `getSmsMessages` | `GET /merchant/sms` | `SmsController::index` | `authUser` | `sms_messages`, `devices` |
| `markSmsIgnored` | `PATCH /merchant/sms/{id}/ignore` | `SmsController::ignore` | `authUser`, `csrf` | `sms_messages` |
| `rerunSmsMatching` | `POST /merchant/sms/rerun-matching` | `SmsController::rerunMatching` | `authUser`, `csrf` | `sms_messages`, `invoices`, `webhook_deliveries` |
| `testSmsParser` | `POST /merchant/sms/test-parse` | `SmsController::testParse` | `authUser`, `csrf` | `parser_rules` |
| `getBrands` / `saveBrand` / `regenerateBrandKey` / `deleteBrand` | `GET/POST/PUT/DELETE /merchant/brands` | `BrandController::*` | `authUser`, `csrf`, limit | `brands` |
| `getDevices` / `createDevice` / `updateDevice` / `regenerateDeviceKey` / `deleteDevice` | `GET/POST/PUT/DELETE /merchant/devices` | `DeviceController::*` | `authUser`, `csrf`, limit | `devices` |
| `getWallets` / `saveWallet` / `deleteWallet` | `GET/POST/PUT/DELETE /merchant/wallets` | `WalletController::*` | `authUser`, `csrf`, limit | `wallets`, `brands` |
| `getParserRules` | `GET /merchant/parser-rules` | `SmsController::parserRules` | `authUser` | `parser_rules` |
| `getBlockedTrx` / `addBlockedTrx` / `removeBlockedTrx` | `GET/POST/DELETE /merchant/blocked-trx` | `BlockedTrxController::*` | `authUser`, `csrf` | `blocked_trx` |
| `getPlanOrders` / `submitPlanOrder` / `createBillingOrder` / `validateCoupon` | `/billing/*` | `BillingController::*` | `authUser`, `csrf` | `plan_orders`, `platform_invoices`, `coupons`, `coupon_redemptions`, `credits_ledger`, `invoices` |

## Admin Panel (`/api/v1/admin/*`, Session 2)
| Module | Base Route | Permission Key | Tables |
| --- | --- | --- | --- |
| Dashboard & Analytics | `/admin/dashboard`, `/admin/analytics`, `/admin/overview`, `/admin/search` | `dashboard.view`, `analytics.view` | `users`, `invoices`, `plan_orders`, `devices`, `sms_messages`, `events` |
| Users & Subscriptions | `/admin/users`, `/admin/users/{id}`, `/admin/subscriptions`, `/admin/bulk/*` | `users.*`, `subscriptions.manage` | `users`, `subscriptions`, `plan_history`, `credits_ledger` |
| Plans, Orders, Coupons | `/admin/plans`, `/admin/plan-orders`, `/admin/invoices`, `/admin/coupons` | `plans.*`, `orders.review`, `coupons.manage` | `plans`, `plan_orders`, `platform_invoices`, `coupons`, `coupon_redemptions` |
| Platform Gateway | `/admin/gateway/wallets`, `/admin/gateway/settings`, `/admin/gateway/devices` | `gateway.view`, `gateway.edit` | `platform_wallets`, `brands`, `devices`, `settings` |
| Affiliates | `/admin/affiliates`, `/admin/affiliates/settings`, `/admin/affiliates/payouts/*`, `/admin/affiliates/commissions/*` | `affiliates.manage` | `affiliate_settings`, `affiliates`, `referrals`, `commissions`, `payout_requests` |
| Global Payments, SMS, Parser, Blocked | `/admin/global-data`, `/admin/parser-rules`, `/admin/blocked-trx` | `payments.view`, `parser.manage`, `blocked.manage` | `invoices`, `sms_messages`, `parser_rules`, `blocked_trx` |
| Devices & Releases | `/admin/devices`, `/admin/app-releases`, `/admin/app/download` | `devices.*`, `releases.manage`, `app.download_admin` | `devices`, `app_releases` |
| Fraud, Blocklist, RBAC, 2FA, Audit, Login History | `/admin/fraud`, `/admin/blocklist`, `/admin/roles`, `/admin/admins`, `/admin/sessions`, `/admin/audit`, `/admin/login-history`, `/admin/security/*` | `fraud.manage`, `blocklist.manage`, `roles.*`, `audit.view`, `login_history.view` | `flags`, `blocklist`, `roles`, `permissions`, `role_permissions`, `admin_sessions`, `admin_totp`, `admin_security_policy`, `audit_logs`, `login_history` |
| SEO & Blogs | `/admin/seo/*`, `/admin/blogs/*` | `seo.view`, `seo.edit`, `content.edit` | `seo_settings`, `seo_pages`, `redirects`, `not_found_log`, `keywords`, `media`, `blog_categories`, `blogs` |
| CMS, Announcements, Campaigns, Templates, Notifications, Tickets, Live Chat, FAQ | `/admin/content`, `/admin/announcements`, `/admin/campaigns`, `/admin/templates`, `/admin/notifications`, `/admin/tickets`, `/admin/live-chat`, `/admin/faqs`, `/admin/testimonials` | `content.edit`, `campaigns.manage`, `templates.manage`, `tickets.manage` | `site_content`, `announcements`, `campaigns`, `campaign_logs`, `email_templates`, `notifications`, `tickets`, `ticket_messages`, `testimonials` |
| Health, Cron, Backups, Webhooks, Settings | `/admin/health`, `/admin/cron`, `/admin/backups`, `/admin/webhooks`, `/admin/settings` | `health.view`, `cron.manage`, `backups.manage`, `webhooks.manage`, `settings.*` | `cron_runs`, `jobs_failed`, `backups`, `system_error_logs`, `webhook_deliveries`, `settings` |
