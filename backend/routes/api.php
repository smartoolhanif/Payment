<?php
declare(strict_types=1);

use App\Core\Router;
use App\Http\Controllers\AdminAppReleaseController;
use App\Http\Controllers\AdminBillingController;
use App\Http\Controllers\AdminContentController;
use App\Http\Controllers\AdminCoreController;
use App\Http\Controllers\AdminDeviceApiController;
use App\Http\Controllers\AdminSecurityController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\BillingController;
use App\Http\Controllers\CronController;
use App\Http\Controllers\DeviceApiController;
use App\Http\Controllers\InvoiceController;
use App\Http\Controllers\MerchantController;
use App\Http\Controllers\PayController;
use App\Http\Controllers\PublicController;
use App\Http\Controllers\SeoController;
use App\Http\Controllers\SmsController;
use App\Http\Middleware\AuthMiddleware;
use App\Http\Middleware\BrandKeyMiddleware;
use App\Http\Middleware\CsrfMiddleware;
use App\Http\Middleware\DeviceSignedMiddleware;
use App\Http\Middleware\EntitlementMiddleware;
use App\Http\Middleware\RateLimitMiddleware;

return static function (Router $router): void {
    $prefix = '/api/v1';
    $userAuth = [AuthMiddleware::user()];
    $userCsrf = [AuthMiddleware::user(), CsrfMiddleware::verify()];
    $admin = static fn (string $perm): array => [AuthMiddleware::admin($perm)];
    $adminCsrf = static fn (string $perm): array => [AuthMiddleware::admin($perm), CsrfMiddleware::verify()];

    // ---- Dynamic SEO XML / Robots (routed via .htaccess) ----
    $router->get('/sitemap.xml', [SeoController::class, 'sitemapXml']);
    $router->get('/robots.txt', [SeoController::class, 'robotsTxt']);

    // ---- Cron HTTP Fallback ----
    $router->post($prefix . '/cron/run', [CronController::class, 'runHttp'], [RateLimitMiddleware::limit('cron_http', 5, 60)]);

    // ---- Public ----
    $router->get($prefix . '/health', [PublicController::class, 'health']);
    $router->get($prefix . '/plans', [PublicController::class, 'plans']);
    $router->get($prefix . '/settings/public', [PublicController::class, 'settings']);
    $router->get($prefix . '/app-release', [PublicController::class, 'appRelease']);
    $router->get($prefix . '/blogs', [SeoController::class, 'publicBlogs']);
    $router->get($prefix . '/blogs/{slug}', [SeoController::class, 'publicBlogBySlug']);

    // ---- Auth ----
    $router->post($prefix . '/auth/register', [AuthController::class, 'register'], [RateLimitMiddleware::limit('auth_reg', 10, 300)]);
    $router->post($prefix . '/auth/login', [AuthController::class, 'login'], [RateLimitMiddleware::limit('auth_login', 15, 300)]);
    $router->post($prefix . '/auth/refresh', [AuthController::class, 'refresh'], [RateLimitMiddleware::limit('auth_refresh', 30, 60)]);
    $router->post($prefix . '/auth/logout', [AuthController::class, 'logout']);
    $router->get($prefix . '/auth/me', [AuthController::class, 'me'], $userAuth);
    $router->post($prefix . '/auth/forgot-password', [AuthController::class, 'forgotPassword'], [RateLimitMiddleware::limit('auth_forgot', 5, 300)]);
    $router->post($prefix . '/auth/reset-password', [AuthController::class, 'resetPassword'], [RateLimitMiddleware::limit('auth_reset', 10, 300)]);
    $router->post($prefix . '/auth/verify-email', [AuthController::class, 'verifyEmail'], [RateLimitMiddleware::limit('auth_verify', 15, 300)]);
    $router->put($prefix . '/auth/profile', [AuthController::class, 'updateProfile'], $userCsrf);
    $router->put($prefix . '/auth/password', [AuthController::class, 'changePassword'], $userCsrf);

    // ---- Hosted Payment Page & Public Merchant API ----
    $router->get($prefix . '/pay/context', [PayController::class, 'context'], [RateLimitMiddleware::limit('pay_ctx', 60, 60)]);
    $router->post($prefix . '/pay/links/{id}/invoice', [PayController::class, 'createFromLink'], [RateLimitMiddleware::limit('pay_link', 20, 60)]);
    $router->post($prefix . '/invoices/{id}/verify', [PayController::class, 'verify'], [RateLimitMiddleware::limit('pay_verify', 20, 60)]);
    $router->post($prefix . '/invoices/{id}/cancel', [PayController::class, 'cancel'], [RateLimitMiddleware::limit('pay_cancel', 20, 60)]);
    $router->post($prefix . '/invoices', [InvoiceController::class, 'create'], [BrandKeyMiddleware::handle(), EntitlementMiddleware::requireQuota('monthly_payments'), RateLimitMiddleware::limit('api_inv_create', 60, 60)]);
    $router->get($prefix . '/invoices/{id}', [InvoiceController::class, 'showPublic'], [RateLimitMiddleware::limit('api_inv_get', 120, 60)]);

    // ---- Android User Device Endpoints (HMAC Signed) ----
    $router->post($prefix . '/device/register', [DeviceApiController::class, 'register'], [RateLimitMiddleware::limit('dev_reg', 10, 300)]);
    $router->get($prefix . '/device/config', [DeviceApiController::class, 'config'], [DeviceSignedMiddleware::handle('user')]);
    $router->post($prefix . '/device/heartbeat', [DeviceApiController::class, 'heartbeat'], [DeviceSignedMiddleware::handle('user')]);
    $router->post($prefix . '/device/sms', [DeviceApiController::class, 'sms'], [DeviceSignedMiddleware::handle('user')]);

    // ---- Android Admin Device Endpoints (HMAC Signed, role=admin) ----
    $router->post($prefix . '/admin-device/register', [AdminDeviceApiController::class, 'register'], [RateLimitMiddleware::limit('adev_reg', 10, 300)]);
    $router->get($prefix . '/admin-device/config', [AdminDeviceApiController::class, 'config'], [DeviceSignedMiddleware::handle('admin')]);
    $router->post($prefix . '/admin-device/heartbeat', [AdminDeviceApiController::class, 'heartbeat'], [DeviceSignedMiddleware::handle('admin')]);
    $router->post($prefix . '/admin-device/sms', [AdminDeviceApiController::class, 'sms'], [DeviceSignedMiddleware::handle('admin')]);
    $router->get($prefix . '/admin-device/summary', [AdminDeviceApiController::class, 'summary'], [DeviceSignedMiddleware::handle('admin')]);

    // ---- Billing, Coupons & Affiliates (Merchant) ----
    $router->get($prefix . '/billing/orders', [BillingController::class, 'orders'], $userAuth);
    $router->post($prefix . '/billing/orders', [BillingController::class, 'createOrder'], $userCsrf);
    $router->post($prefix . '/billing/orders/{id}/submit-trx', [BillingController::class, 'submitTrx'], $userCsrf);
    $router->get($prefix . '/billing/invoices', [BillingController::class, 'invoices'], $userAuth);
    $router->post($prefix . '/billing/coupons/validate', [BillingController::class, 'validateCoupon'], $userCsrf);
    $router->get($prefix . '/billing/affiliate', [BillingController::class, 'affiliateSummary'], $userAuth);
    $router->post($prefix . '/billing/affiliate/payout', [BillingController::class, 'requestPayout'], $userCsrf);

    // ---- Merchant Dashboard (with Entitlement quotas on create) ----
    $router->get($prefix . '/merchant/dashboard', [MerchantController::class, 'dashboard'], $userAuth);
    $router->get($prefix . '/merchant/notifications', [MerchantController::class, 'notifications'], $userAuth);
    $router->post($prefix . '/merchant/notifications/read', [MerchantController::class, 'markNotificationsRead'], $userCsrf);

    $router->get($prefix . '/merchant/invoices', [InvoiceController::class, 'index'], $userAuth);
    $router->get($prefix . '/merchant/invoices/{id}/webhooks', [InvoiceController::class, 'webhooks'], $userAuth);
    $router->post($prefix . '/merchant/invoices/{id}/webhooks/resend', [InvoiceController::class, 'resendWebhook'], $userCsrf);
    $router->post($prefix . '/merchant/invoices/{id}/approve', [InvoiceController::class, 'approve'], $userCsrf);

    $router->get($prefix . '/merchant/brands', [MerchantController::class, 'brands'], $userAuth);
    $router->post($prefix . '/merchant/brands', [MerchantController::class, 'saveBrand'], array_merge($userCsrf, [EntitlementMiddleware::requireQuota('brands')]));
    $router->put($prefix . '/merchant/brands/{id}', [MerchantController::class, 'saveBrand'], $userCsrf);
    $router->post($prefix . '/merchant/brands/{id}/regenerate-key', [MerchantController::class, 'regenerateBrandKey'], $userCsrf);
    $router->delete($prefix . '/merchant/brands/{id}', [MerchantController::class, 'deleteBrand'], $userCsrf);

    $router->get($prefix . '/merchant/devices', [MerchantController::class, 'devices'], $userAuth);
    $router->post($prefix . '/merchant/devices', [MerchantController::class, 'createDevice'], array_merge($userCsrf, [EntitlementMiddleware::requireQuota('devices')]));
    $router->put($prefix . '/merchant/devices/{id}', [MerchantController::class, 'updateDevice'], $userCsrf);
    $router->post($prefix . '/merchant/devices/{id}/regenerate-key', [MerchantController::class, 'regenerateDeviceKey'], $userCsrf);
    $router->delete($prefix . '/merchant/devices/{id}', [MerchantController::class, 'deleteDevice'], $userCsrf);

    $router->get($prefix . '/merchant/wallets', [MerchantController::class, 'wallets'], $userAuth);
    $router->post($prefix . '/merchant/wallets', [MerchantController::class, 'saveWallet'], array_merge($userCsrf, [EntitlementMiddleware::requireQuota('wallets')]));
    $router->put($prefix . '/merchant/wallets/{id}', [MerchantController::class, 'saveWallet'], $userCsrf);
    $router->delete($prefix . '/merchant/wallets/{id}', [MerchantController::class, 'deleteWallet'], $userCsrf);

    $router->get($prefix . '/merchant/links', [MerchantController::class, 'paymentLinks'], $userAuth);
    $router->post($prefix . '/merchant/links', [MerchantController::class, 'createPaymentLink'], array_merge($userCsrf, [EntitlementMiddleware::requireQuota('links')]));
    $router->patch($prefix . '/merchant/links/{id}', [MerchantController::class, 'togglePaymentLink'], $userCsrf);
    $router->delete($prefix . '/merchant/links/{id}', [MerchantController::class, 'deletePaymentLink'], $userCsrf);

    $router->get($prefix . '/merchant/sms', [SmsController::class, 'index'], $userAuth);
    $router->patch($prefix . '/merchant/sms/{id}/ignore', [SmsController::class, 'ignore'], $userCsrf);
    $router->post($prefix . '/merchant/sms/rerun-matching', [SmsController::class, 'rerunMatching'], $userCsrf);
    $router->post($prefix . '/merchant/sms/test-parse', [SmsController::class, 'testParse'], $userCsrf);
    $router->get($prefix . '/merchant/parser-rules', [SmsController::class, 'parserRules'], $userAuth);

    $router->get($prefix . '/merchant/blocked-trx', [MerchantController::class, 'blockedTrx'], $userAuth);
    $router->post($prefix . '/merchant/blocked-trx', [MerchantController::class, 'addBlockedTrx'], $userCsrf);
    $router->delete($prefix . '/merchant/blocked-trx/{id}', [MerchantController::class, 'removeBlockedTrx'], $userCsrf);

    // ---- Admin v2 Core ----
    $router->get($prefix . '/admin/dashboard', [AdminCoreController::class, 'dashboard'], $admin('dashboard.view'));
    $router->get($prefix . '/admin/analytics', [AdminCoreController::class, 'analytics'], $admin('analytics.view'));
    $router->get($prefix . '/admin/search', [AdminCoreController::class, 'search'], $admin('dashboard.view'));
    $router->get($prefix . '/admin/users', [AdminCoreController::class, 'users'], $admin('users.view'));
    $router->get($prefix . '/admin/users/{id}', [AdminCoreController::class, 'userDetail'], $admin('users.view'));
    $router->put($prefix . '/admin/users/{id}', [AdminCoreController::class, 'updateUser'], $adminCsrf('users.edit'));
    $router->delete($prefix . '/admin/users/{id}', [AdminCoreController::class, 'deleteUser'], $adminCsrf('users.delete'));
    $router->post($prefix . '/admin/users/{id}/credits', [AdminCoreController::class, 'adjustCredits'], $adminCsrf('subscriptions.manage'));
    $router->post($prefix . '/admin/users/{id}/subscription', [AdminCoreController::class, 'assignSubscription'], $adminCsrf('subscriptions.manage'));
    $router->post($prefix . '/admin/users/{id}/impersonate', [AdminCoreController::class, 'impersonate'], $adminCsrf('users.impersonate'));
    $router->get($prefix . '/admin/subscriptions', [AdminCoreController::class, 'subscriptions'], $admin('users.view'));

    // ---- Admin v2 Plans, Orders, Coupons, Gateway, Affiliates ----
    $router->get($prefix . '/admin/plans', [AdminBillingController::class, 'plans'], $admin('plans.view'));
    $router->post($prefix . '/admin/plans', [AdminBillingController::class, 'savePlan'], $adminCsrf('plans.edit'));
    $router->put($prefix . '/admin/plans/{id}', [AdminBillingController::class, 'savePlan'], $adminCsrf('plans.edit'));
    $router->get($prefix . '/admin/plan-orders', [AdminBillingController::class, 'orders'], $admin('plans.view'));
    $router->post($prefix . '/admin/plan-orders/{id}/review', [AdminBillingController::class, 'reviewOrder'], $adminCsrf('orders.review'));
    $router->get($prefix . '/admin/invoices', [AdminBillingController::class, 'platformInvoices'], $admin('plans.view'));
    $router->get($prefix . '/admin/coupons', [AdminBillingController::class, 'coupons'], $admin('coupons.manage'));
    $router->post($prefix . '/admin/coupons', [AdminBillingController::class, 'saveCoupon'], $adminCsrf('coupons.manage'));
    $router->put($prefix . '/admin/coupons/{id}', [AdminBillingController::class, 'saveCoupon'], $adminCsrf('coupons.manage'));
    $router->delete($prefix . '/admin/coupons/{id}', [AdminBillingController::class, 'deleteCoupon'], $adminCsrf('coupons.manage'));
    $router->get($prefix . '/admin/gateway/wallets', [AdminBillingController::class, 'gatewayWallets'], $admin('gateway.view'));
    $router->post($prefix . '/admin/gateway/wallets', [AdminBillingController::class, 'saveGatewayWallet'], $adminCsrf('gateway.edit'));
    $router->put($prefix . '/admin/gateway/wallets/{id}', [AdminBillingController::class, 'saveGatewayWallet'], $adminCsrf('gateway.edit'));
    $router->delete($prefix . '/admin/gateway/wallets/{id}', [AdminBillingController::class, 'deleteGatewayWallet'], $adminCsrf('gateway.edit'));
    $router->get($prefix . '/admin/gateway/devices', [AdminBillingController::class, 'gatewayDevices'], $admin('gateway.view'));
    $router->post($prefix . '/admin/gateway/devices', [AdminBillingController::class, 'createGatewayDevice'], $adminCsrf('gateway.edit'));
    $router->get($prefix . '/admin/affiliates', [AdminBillingController::class, 'affiliates'], $admin('affiliates.manage'));
    $router->put($prefix . '/admin/affiliates/settings', [AdminBillingController::class, 'updateAffiliateSettings'], $adminCsrf('affiliates.manage'));
    $router->post($prefix . '/admin/affiliates/payouts/{id}', [AdminBillingController::class, 'reviewPayout'], $adminCsrf('affiliates.manage'));

    // ---- Admin v2 Security, Global Data, Devices, RBAC, 2FA, Audit ----
    $router->get($prefix . '/admin/global-data', [AdminSecurityController::class, 'globalData'], $admin('payments.view'));
    $router->get($prefix . '/admin/parser-rules', [AdminSecurityController::class, 'parserRules'], $admin('parser.manage'));
    $router->post($prefix . '/admin/parser-rules', [AdminSecurityController::class, 'saveParserRule'], $adminCsrf('parser.manage'));
    $router->put($prefix . '/admin/parser-rules/{id}', [AdminSecurityController::class, 'saveParserRule'], $adminCsrf('parser.manage'));
    $router->delete($prefix . '/admin/parser-rules/{id}', [AdminSecurityController::class, 'deleteParserRule'], $adminCsrf('parser.manage'));
    $router->get($prefix . '/admin/blocked-trx', [AdminSecurityController::class, 'blockedTrx'], $admin('blocked.manage'));
    $router->post($prefix . '/admin/blocked-trx', [AdminSecurityController::class, 'addBlockedTrx'], $adminCsrf('blocked.manage'));
    $router->delete($prefix . '/admin/blocked-trx/{id}', [AdminSecurityController::class, 'deleteBlockedTrx'], $adminCsrf('blocked.manage'));
    $router->get($prefix . '/admin/devices', [AdminSecurityController::class, 'devices'], $admin('devices.view'));
    $router->patch($prefix . '/admin/devices/{id}', [AdminSecurityController::class, 'toggleDevice'], $adminCsrf('devices.manage'));
    $router->post($prefix . '/admin/devices/{id}/rotate', [AdminSecurityController::class, 'rotateDevice'], $adminCsrf('devices.manage'));
    $router->get($prefix . '/admin/fraud', [AdminSecurityController::class, 'fraudFlags'], $admin('fraud.manage'));
    $router->post($prefix . '/admin/fraud/{id}/resolve', [AdminSecurityController::class, 'resolveFlag'], $adminCsrf('fraud.manage'));
    $router->get($prefix . '/admin/blocklist', [AdminSecurityController::class, 'blocklist'], $admin('blocklist.manage'));
    $router->post($prefix . '/admin/blocklist', [AdminSecurityController::class, 'addBlocklist'], $adminCsrf('blocklist.manage'));
    $router->delete($prefix . '/admin/blocklist/{id}', [AdminSecurityController::class, 'deleteBlocklist'], $adminCsrf('blocklist.manage'));
    $router->get($prefix . '/admin/roles', [AdminSecurityController::class, 'roles'], $admin('roles.view'));
    $router->put($prefix . '/admin/roles/{id}/permissions', [AdminSecurityController::class, 'updateRolePermissions'], $adminCsrf('roles.manage'));
    $router->put($prefix . '/admin/security/policy', [AdminSecurityController::class, 'updateSecurityPolicy'], $adminCsrf('roles.manage'));
    $router->get($prefix . '/admin/sessions', [AdminSecurityController::class, 'sessions'], $admin('roles.view'));
    $router->post($prefix . '/admin/sessions/{id}/revoke', [AdminSecurityController::class, 'revokeSession'], $adminCsrf('roles.manage'));
    $router->post($prefix . '/admin/security/totp/setup', [AdminSecurityController::class, 'totpSetup'], $adminCsrf('roles.view'));
    $router->post($prefix . '/admin/security/totp/verify', [AdminSecurityController::class, 'totpVerify'], $adminCsrf('roles.view'));
    $router->post($prefix . '/admin/security/totp/disable', [AdminSecurityController::class, 'totpDisable'], $adminCsrf('roles.view'));
    $router->get($prefix . '/admin/audit', [AdminSecurityController::class, 'auditLogs'], $admin('audit.view'));
    $router->get($prefix . '/admin/login-history', [AdminSecurityController::class, 'loginHistory'], $admin('login_history.view'));

    // ---- Admin v2 Content, Tickets, Health, Cron, Backups, Webhooks, Settings ----
    $router->get($prefix . '/admin/content', [AdminContentController::class, 'content'], $admin('content.edit'));
    $router->post($prefix . '/admin/content', [AdminContentController::class, 'saveContent'], $adminCsrf('content.edit'));
    $router->get($prefix . '/admin/announcements', [AdminContentController::class, 'announcements'], $admin('campaigns.manage'));
    $router->post($prefix . '/admin/announcements', [AdminContentController::class, 'saveAnnouncement'], $adminCsrf('campaigns.manage'));
    $router->put($prefix . '/admin/announcements/{id}', [AdminContentController::class, 'saveAnnouncement'], $adminCsrf('campaigns.manage'));
    $router->delete($prefix . '/admin/announcements/{id}', [AdminContentController::class, 'deleteAnnouncement'], $adminCsrf('campaigns.manage'));
    $router->get($prefix . '/admin/campaigns', [AdminContentController::class, 'campaigns'], $admin('campaigns.manage'));
    $router->post($prefix . '/admin/campaigns', [AdminContentController::class, 'saveCampaign'], $adminCsrf('campaigns.manage'));
    $router->get($prefix . '/admin/templates', [AdminContentController::class, 'templates'], $admin('templates.manage'));
    $router->put($prefix . '/admin/templates/{key}', [AdminContentController::class, 'saveTemplate'], $adminCsrf('templates.manage'));
    $router->post($prefix . '/admin/templates/{key}/test', [AdminContentController::class, 'testTemplate'], $adminCsrf('templates.manage'));
    $router->post($prefix . '/admin/notifications/broadcast', [AdminContentController::class, 'broadcastNotification'], $adminCsrf('campaigns.manage'));
    $router->get($prefix . '/admin/tickets', [AdminContentController::class, 'tickets'], $admin('tickets.manage'));
    $router->post($prefix . '/admin/tickets/{id}/reply', [AdminContentController::class, 'replyTicket'], $adminCsrf('tickets.manage'));
    $router->get($prefix . '/admin/faqs-testimonials', [AdminContentController::class, 'faqsAndTestimonials'], $admin('content.edit'));
    $router->post($prefix . '/admin/faqs', [AdminContentController::class, 'saveFaq'], $adminCsrf('content.edit'));
    $router->put($prefix . '/admin/faqs/{id}', [AdminContentController::class, 'saveFaq'], $adminCsrf('content.edit'));
    $router->post($prefix . '/admin/testimonials', [AdminContentController::class, 'saveTestimonial'], $adminCsrf('content.edit'));
    $router->put($prefix . '/admin/testimonials/{id}', [AdminContentController::class, 'saveTestimonial'], $adminCsrf('content.edit'));
    $router->get($prefix . '/admin/health', [AdminContentController::class, 'health'], $admin('health.view'));
    $router->get($prefix . '/admin/cron', [AdminContentController::class, 'cronStatus'], $admin('cron.manage'));
    $router->post($prefix . '/admin/cron/{key}/run', [AdminContentController::class, 'runCronJob'], $adminCsrf('cron.manage'));
    $router->patch($prefix . '/admin/cron/{key}', [AdminContentController::class, 'toggleCronJob'], $adminCsrf('cron.manage'));
    $router->get($prefix . '/admin/backups', [AdminContentController::class, 'backups'], $admin('backups.manage'));
    $router->post($prefix . '/admin/backups', [AdminContentController::class, 'createBackup'], $adminCsrf('backups.manage'));
    $router->get($prefix . '/admin/backups/{id}/download', [AdminContentController::class, 'downloadBackup'], $admin('backups.manage'));
    $router->get($prefix . '/admin/webhooks', [AdminContentController::class, 'webhooks'], $admin('webhooks.manage'));
    $router->post($prefix . '/admin/webhooks/{id}/retry', [AdminContentController::class, 'retryWebhook'], $adminCsrf('webhooks.manage'));
    $router->get($prefix . '/admin/settings', [AdminContentController::class, 'settings'], $admin('settings.view'));
    $router->put($prefix . '/admin/settings/{key}', [AdminContentController::class, 'saveSetting'], $adminCsrf('settings.edit'));

    // ---- Admin v2 SEO & Blogs ----
    $router->get($prefix . '/admin/seo', [SeoController::class, 'adminSettings'], $admin('seo.view'));
    $router->put($prefix . '/admin/seo/settings', [SeoController::class, 'saveSettings'], $adminCsrf('seo.edit'));
    $router->post($prefix . '/admin/seo/pages', [SeoController::class, 'savePage'], $adminCsrf('seo.edit'));
    $router->put($prefix . '/admin/seo/pages/{id}', [SeoController::class, 'savePage'], $adminCsrf('seo.edit'));
    $router->post($prefix . '/admin/seo/redirects', [SeoController::class, 'saveRedirect'], $adminCsrf('seo.edit'));
    $router->delete($prefix . '/admin/seo/redirects/{id}', [SeoController::class, 'deleteRedirect'], $adminCsrf('seo.edit'));
    $router->get($prefix . '/admin/blogs', [SeoController::class, 'adminBlogs'], $admin('content.edit'));
    $router->post($prefix . '/admin/blogs', [SeoController::class, 'saveBlog'], $adminCsrf('content.edit'));
    $router->put($prefix . '/admin/blogs/{id}', [SeoController::class, 'saveBlog'], $adminCsrf('content.edit'));
    $router->delete($prefix . '/admin/blogs/{id}', [SeoController::class, 'deleteBlog'], $adminCsrf('content.edit'));

    // ---- App Releases & Private Admin APK Download ----
    $router->get($prefix . '/admin/app-releases', [AdminAppReleaseController::class, 'index'], $admin('releases.manage'));
    $router->post($prefix . '/admin/app-releases', [AdminAppReleaseController::class, 'store'], $adminCsrf('releases.manage'));
    $router->delete($prefix . '/admin/app-releases/{id}', [AdminAppReleaseController::class, 'destroy'], $adminCsrf('releases.manage'));
    $router->get($prefix . '/admin/app/download', [AdminAppReleaseController::class, 'downloadAdminApk'], $admin('app.download_admin'));
};
