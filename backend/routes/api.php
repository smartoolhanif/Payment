<?php
declare(strict_types=1);

use App\Core\Router;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\DeviceApiController;
use App\Http\Controllers\InvoiceController;
use App\Http\Controllers\MerchantController;
use App\Http\Controllers\PayController;
use App\Http\Controllers\PublicController;
use App\Http\Controllers\SmsController;
use App\Http\Middleware\AuthMiddleware;
use App\Http\Middleware\BrandKeyMiddleware;
use App\Http\Middleware\CsrfMiddleware;
use App\Http\Middleware\DeviceSignedMiddleware;
use App\Http\Middleware\RateLimitMiddleware;

return static function (Router $router): void {
    $prefix = '/api/v1';
    $userAuth = [AuthMiddleware::user()];
    $userCsrf = [AuthMiddleware::user(), CsrfMiddleware::verify()];

    // ---- Public ----
    $router->get($prefix . '/health', [PublicController::class, 'health']);
    $router->get($prefix . '/plans', [PublicController::class, 'plans']);
    $router->get($prefix . '/settings/public', [PublicController::class, 'settings']);
    $router->get($prefix . '/app-release', [PublicController::class, 'appRelease']);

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
    $router->post($prefix . '/invoices', [InvoiceController::class, 'create'], [BrandKeyMiddleware::handle(), RateLimitMiddleware::limit('api_inv_create', 60, 60)]);
    $router->get($prefix . '/invoices/{id}', [InvoiceController::class, 'showPublic'], [RateLimitMiddleware::limit('api_inv_get', 120, 60)]);

    // ---- Android User Device Endpoints (HMAC Signed) ----
    $router->post($prefix . '/device/register', [DeviceApiController::class, 'register'], [RateLimitMiddleware::limit('dev_reg', 10, 300)]);
    $router->get($prefix . '/device/config', [DeviceApiController::class, 'config'], [DeviceSignedMiddleware::handle('user')]);
    $router->post($prefix . '/device/heartbeat', [DeviceApiController::class, 'heartbeat'], [DeviceSignedMiddleware::handle('user')]);
    $router->post($prefix . '/device/sms', [DeviceApiController::class, 'sms'], [DeviceSignedMiddleware::handle('user')]);

    // ---- Merchant Dashboard ----
    $router->get($prefix . '/merchant/dashboard', [MerchantController::class, 'dashboard'], $userAuth);
    $router->get($prefix . '/merchant/notifications', [MerchantController::class, 'notifications'], $userAuth);
    $router->post($prefix . '/merchant/notifications/read', [MerchantController::class, 'markNotificationsRead'], $userCsrf);

    $router->get($prefix . '/merchant/invoices', [InvoiceController::class, 'index'], $userAuth);
    $router->get($prefix . '/merchant/invoices/{id}/webhooks', [InvoiceController::class, 'webhooks'], $userAuth);
    $router->post($prefix . '/merchant/invoices/{id}/webhooks/resend', [InvoiceController::class, 'resendWebhook'], $userCsrf);
    $router->post($prefix . '/merchant/invoices/{id}/approve', [InvoiceController::class, 'approve'], $userCsrf);

    $router->get($prefix . '/merchant/brands', [MerchantController::class, 'brands'], $userAuth);
    $router->post($prefix . '/merchant/brands', [MerchantController::class, 'saveBrand'], $userCsrf);
    $router->put($prefix . '/merchant/brands/{id}', [MerchantController::class, 'saveBrand'], $userCsrf);
    $router->post($prefix . '/merchant/brands/{id}/regenerate-key', [MerchantController::class, 'regenerateBrandKey'], $userCsrf);
    $router->delete($prefix . '/merchant/brands/{id}', [MerchantController::class, 'deleteBrand'], $userCsrf);

    $router->get($prefix . '/merchant/devices', [MerchantController::class, 'devices'], $userAuth);
    $router->post($prefix . '/merchant/devices', [MerchantController::class, 'createDevice'], $userCsrf);
    $router->put($prefix . '/merchant/devices/{id}', [MerchantController::class, 'updateDevice'], $userCsrf);
    $router->post($prefix . '/merchant/devices/{id}/regenerate-key', [MerchantController::class, 'regenerateDeviceKey'], $userCsrf);
    $router->delete($prefix . '/merchant/devices/{id}', [MerchantController::class, 'deleteDevice'], $userCsrf);

    $router->get($prefix . '/merchant/wallets', [MerchantController::class, 'wallets'], $userAuth);
    $router->post($prefix . '/merchant/wallets', [MerchantController::class, 'saveWallet'], $userCsrf);
    $router->put($prefix . '/merchant/wallets/{id}', [MerchantController::class, 'saveWallet'], $userCsrf);
    $router->delete($prefix . '/merchant/wallets/{id}', [MerchantController::class, 'deleteWallet'], $userCsrf);

    $router->get($prefix . '/merchant/links', [MerchantController::class, 'paymentLinks'], $userAuth);
    $router->post($prefix . '/merchant/links', [MerchantController::class, 'createPaymentLink'], $userCsrf);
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
};
