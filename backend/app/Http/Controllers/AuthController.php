<?php
declare(strict_types=1);

namespace App\Http\Controllers;

use App\Core\Crypto;
use App\Core\Csrf;
use App\Core\Db;
use App\Core\Env;
use App\Core\Jwt;
use App\Core\Mailer;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;
use App\Http\Middleware\AuthMiddleware;
use App\Services\AuditService;

final class AuthController
{
    public static function register(Request $req): void
    {
        $siteRow = Db::fetchOne('SELECT value_json FROM settings WHERE setting_key = ?', ['site']);
        $site = $siteRow !== null ? Db::decodeJson((string) $siteRow['value_json']) : [];
        if (array_key_exists('registrationOpen', $site) && !$site['registrationOpen']) {
            Response::error('REGISTRATION_CLOSED', 'New registrations are currently closed.', 403);
            return;
        }

        $name = Validator::string($req->input('name'), 2, 120);
        $email = Validator::email((string) $req->input('email', ''));
        $phone = Validator::phone($req->input('phone', ''));
        $password = (string) $req->input('password', '');
        $refCode = strtoupper(trim((string) $req->input('referral_code', '')));

        if ($name === null || $email === null || $phone === null || !Validator::passwordStrong($password, 8)) {
            Response::error('VALIDATION_ERROR', 'Valid name, email, phone, and password (min 8 chars) are required.', 422);
            return;
        }

        $block = AuditService::checkBlocklist($req->ip(), $email, $phone);
        if ($block['blocked']) {
            AuditService::loginHistory(null, $email, 'user', 'blocked', $block['reason'], $req);
            Response::error('BLOCKED', 'Registration blocked: ' . $block['reason'], 403);
            return;
        }

        if (Db::fetchOne('SELECT id FROM users WHERE email = ?', [$email]) !== null) {
            Response::error('EMAIL_EXISTS', 'An account with this email already exists.', 409);
            return;
        }

        $defaultPlanId = (string) ($site['defaultPlanId'] ?? 'plan_trial');
        $plan = Db::fetchOne('SELECT id, duration_days, trial_days FROM plans WHERE id = ?', [$defaultPlanId]);
        $days = $plan !== null ? max(1, (int) ($plan['trial_days'] > 0 ? $plan['trial_days'] : $plan['duration_days'])) : 14;
        $now = Db::nowUtc();
        $expiresAt = gmdate('Y-m-d H:i:s', time() + ($days * 86400));

        $userId = Crypto::id('usr');
        $passwordHash = Crypto::hashPassword($password);
        $verifyToken = Crypto::randomToken(32);

        Db::transaction(static function () use ($userId, $name, $email, $phone, $passwordHash, $plan, $now, $expiresAt, $verifyToken, $refCode, $req): void {
            Db::execute(
                'INSERT INTO users (id, name, email, phone, password_hash, role, status, plan_id, plan_expires_at,
                                    api_ip_allow_list_json, limits_override_json, tags_json, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [$userId, $name, $email, $phone, $passwordHash, 'user', 'active', $plan['id'] ?? null, $expiresAt, '[]', '{}', '[]', $now]
            );
            if ($plan !== null) {
                Db::execute(
                    'INSERT INTO subscriptions (id, user_id, plan_id, starts_at, expires_at, amount_paid, source, status, created_at)
                     VALUES (?, ?, ?, ?, ?, 0.00, ?, ?, ?)',
                    [Crypto::id('sub'), $userId, (string) $plan['id'], $now, $expiresAt, 'trial', 'trial', $now]
                );
            }
            Db::execute(
                'INSERT INTO email_verifications (id, user_id, token_hash, expires_at, created_at)
                 VALUES (?, ?, ?, ?, ?)',
                [Crypto::id('ev'), $userId, Crypto::sha256($verifyToken), gmdate('Y-m-d H:i:s', time() + 86400), $now]
            );
            if ($refCode !== '') {
                $aff = Db::fetchOne('SELECT user_id FROM affiliates WHERE code = ? AND status = ?', [$refCode, 'active']);
                if ($aff !== null && (string) $aff['user_id'] !== $userId) {
                    Db::execute(
                        'INSERT INTO referrals (id, affiliate_user_id, referred_user_id, signup_ip, status, created_at)
                         VALUES (?, ?, ?, ?, ?, ?)',
                        [Crypto::id('ref'), (string) $aff['user_id'], $userId, $req->ip(), 'pending', $now]
                    );
                    Db::execute('UPDATE affiliates SET total_referrals = total_referrals + 1 WHERE user_id = ?', [(string) $aff['user_id']]);
                }
            }
        });

        $appUrl = rtrim(Env::get('APP_URL', 'https://payment.hanifyt.shop'), '/');
        Mailer::queueTemplate($email, 'welcome', ['name' => $name]);
        Mailer::queueTemplate($email, 'verify_email', [
            'name' => $name,
            'verify_url' => $appUrl . '/verify-email?token=' . urlencode($verifyToken),
        ]);

        AuditService::loginHistory($userId, $email, 'user', 'success', 'Registered', $req);
        $user = self::publicUser($userId);
        $csrf = self::issueSession($user, $req);
        Response::json(['user' => $user, 'csrf_token' => $csrf], 201);
    }

    public static function login(Request $req): void
    {
        $email = Validator::email((string) $req->input('email', ''));
        $password = (string) $req->input('password', '');
        if ($email === null || $password === '') {
            Response::error('VALIDATION_ERROR', 'Email and password are required.', 422);
            return;
        }

        $block = AuditService::checkBlocklist($req->ip(), $email);
        if ($block['blocked']) {
            AuditService::loginHistory(null, $email, 'user', 'blocked', $block['reason'], $req);
            Response::error('BLOCKED', 'Login blocked by security policy.', 403);
            return;
        }

        $row = Db::fetchOne('SELECT * FROM users WHERE email = ? AND deleted_at IS NULL', [$email]);
        if ($row === null || !Crypto::verifyPassword($password, (string) $row['password_hash'])) {
            AuditService::loginHistory($row['id'] ?? null, $email, (string) ($row['role'] ?? 'user'), 'failed', 'Invalid credentials', $req);
            Response::error('INVALID_CREDENTIALS', 'Invalid email or password.', 401);
            return;
        }

        if (($row['status'] ?? '') !== 'active') {
            AuditService::loginHistory((string) $row['id'], $email, (string) $row['role'], 'blocked', 'Account ' . $row['status'], $req);
            Response::error('ACCOUNT_DISABLED', 'Your account is suspended or banned.', 403);
            return;
        }

        // Rehash password transparently if algorithm upgraded
        if (defined('PASSWORD_ARGON2ID') && password_needs_rehash((string) $row['password_hash'], PASSWORD_ARGON2ID)) {
            Db::execute('UPDATE users SET password_hash = ? WHERE id = ?', [Crypto::hashPassword($password), (string) $row['id']]);
        }

        $now = Db::nowUtc();
        Db::execute('UPDATE users SET last_login_at = ? WHERE id = ?', [$now, (string) $row['id']]);
        if (in_array((string) $row['role'], ['admin', 'super_admin'], true)) {
            Db::execute(
                'INSERT INTO admin_sessions (id, user_id, ip_address, user_agent, last_active_at, created_at)
                 VALUES (?, ?, ?, ?, ?, ?)',
                [Crypto::id('ads'), (string) $row['id'], $req->ip(), $req->userAgent(), $now, $now]
            );
        }

        AuditService::loginHistory((string) $row['id'], $email, (string) $row['role'], 'success', 'Password login', $req);
        $user = self::publicUser((string) $row['id']);
        $csrf = self::issueSession($user, $req);
        Response::json(['user' => $user, 'csrf_token' => $csrf]);
    }

    public static function refresh(Request $req): void
    {
        $raw = $req->cookie(AuthMiddleware::REFRESH_COOKIE);
        if ($raw === '') {
            Response::error('REFRESH_MISSING', 'Refresh token missing.', 401);
            return;
        }
        $hash = Crypto::sha256($raw);
        $now = Db::nowUtc();
        $row = Db::fetchOne(
            'SELECT * FROM refresh_tokens WHERE token_hash = ? AND revoked_at IS NULL AND expires_at > ?',
            [$hash, $now]
        );
        if ($row === null) {
            Response::error('REFRESH_INVALID', 'Invalid or expired refresh token.', 401);
            return;
        }
        // Rotate refresh token
        Db::execute('UPDATE refresh_tokens SET revoked_at = ? WHERE id = ?', [$now, (string) $row['id']]);
        $user = self::publicUser((string) $row['user_id']);
        if ($user === null || ($user['status'] ?? '') !== 'active') {
            Response::error('ACCOUNT_DISABLED', 'Account is disabled.', 403);
            return;
        }
        $csrf = self::issueSession($user, $req);
        Response::json(['user' => $user, 'csrf_token' => $csrf]);
    }

    public static function logout(Request $req): void
    {
        $raw = $req->cookie(AuthMiddleware::REFRESH_COOKIE);
        if ($raw !== '') {
            Db::execute('UPDATE refresh_tokens SET revoked_at = ? WHERE token_hash = ?', [Db::nowUtc(), Crypto::sha256($raw)]);
        }
        $cfg = Env::config('app');
        $secure = $req->isHttps() || ($cfg['env'] ?? 'production') === 'production';
        $domain = (string) ($cfg['cookie_domain'] ?? '');
        Response::clearCookie(AuthMiddleware::ACCESS_COOKIE, $secure, $domain);
        Response::clearCookie(AuthMiddleware::REFRESH_COOKIE, $secure, $domain);
        Response::json(['ok' => true]);
    }

    public static function me(Request $req): void
    {
        $authUser = $req->attributes['user'];
        $user = self::publicUser((string) $authUser['id']);
        $csrf = Csrf::ensure($req);
        Response::json(['user' => $user, 'csrf_token' => $csrf]);
    }

    public static function forgotPassword(Request $req): void
    {
        $email = Validator::email((string) $req->input('email', ''));
        if ($email === null) {
            Response::error('VALIDATION_ERROR', 'Valid email is required.', 422);
            return;
        }
        $user = Db::fetchOne('SELECT id, name, email FROM users WHERE email = ? AND deleted_at IS NULL', [$email]);
        if ($user !== null) {
            $token = Crypto::randomToken(32);
            $now = Db::nowUtc();
            Db::execute(
                'INSERT INTO password_resets (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)',
                [Crypto::id('pwr'), (string) $user['id'], Crypto::sha256($token), gmdate('Y-m-d H:i:s', time() + 3600), $now]
            );
            $appUrl = rtrim(Env::get('APP_URL', 'https://payment.hanifyt.shop'), '/');
            Mailer::queueTemplate((string) $user['email'], 'password_reset', [
                'name' => (string) $user['name'],
                'reset_url' => $appUrl . '/reset-password?token=' . urlencode($token),
            ]);
        }
        // Always return generic OK to avoid email enumeration.
        Response::json(['ok' => true, 'message' => 'If the email exists, a reset link has been sent.']);
    }

    public static function resetPassword(Request $req): void
    {
        $token = trim((string) $req->input('token', ''));
        $password = (string) $req->input('password', '');
        if ($token === '' || !Validator::passwordStrong($password, 8)) {
            Response::error('VALIDATION_ERROR', 'Valid reset token and password (min 8 chars) are required.', 422);
            return;
        }
        $now = Db::nowUtc();
        $row = Db::fetchOne(
            'SELECT * FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?',
            [Crypto::sha256($token), $now]
        );
        if ($row === null) {
            Response::error('TOKEN_INVALID', 'Reset token is invalid or expired.', 400);
            return;
        }
        Db::transaction(static function () use ($row, $password, $now): void {
            Db::execute('UPDATE users SET password_hash = ? WHERE id = ?', [Crypto::hashPassword($password), (string) $row['user_id']]);
            Db::execute('UPDATE password_resets SET used_at = ? WHERE id = ?', [$now, (string) $row['id']]);
            Db::execute('UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL', [$now, (string) $row['user_id']]);
        });
        Response::json(['ok' => true]);
    }

    public static function verifyEmail(Request $req): void
    {
        $token = trim((string) $req->input('token', ''));
        if ($token === '') {
            Response::error('VALIDATION_ERROR', 'Verification token is required.', 422);
            return;
        }
        $now = Db::nowUtc();
        $row = Db::fetchOne(
            'SELECT * FROM email_verifications WHERE token_hash = ? AND verified_at IS NULL AND expires_at > ?',
            [Crypto::sha256($token), $now]
        );
        if ($row === null) {
            Response::error('TOKEN_INVALID', 'Verification link is invalid or expired.', 400);
            return;
        }
        Db::transaction(static function () use ($row, $now): void {
            Db::execute('UPDATE users SET email_verified_at = ? WHERE id = ?', [$now, (string) $row['user_id']]);
            Db::execute('UPDATE email_verifications SET verified_at = ? WHERE id = ?', [$now, (string) $row['id']]);
        });
        Response::json(['ok' => true]);
    }

    public static function updateProfile(Request $req): void
    {
        $auth = $req->attributes['user'];
        $name = Validator::string($req->input('name', $auth['name']), 2, 120);
        $phone = Validator::phone($req->input('phone', $auth['phone']));
        $notifyEmail = (int) ((bool) $req->input('notify_email', (bool) $auth['notify_email']));
        $notifyTelegram = (int) ((bool) $req->input('notify_telegram', (bool) $auth['notify_telegram']));
        $tgChat = trim((string) $req->input('telegram_chat_id', (string) ($auth['telegram_chat_id'] ?? '')));
        $timeout = max(5, min(120, (int) $req->input('default_timeout_minutes', (int) $auth['default_timeout_minutes'])));

        if ($name === null || $phone === null) {
            Response::error('VALIDATION_ERROR', 'Valid name and phone are required.', 422);
            return;
        }
        Db::execute(
            'UPDATE users SET name = ?, phone = ?, notify_email = ?, notify_telegram = ?, telegram_chat_id = ?, default_timeout_minutes = ? WHERE id = ?',
            [$name, $phone, $notifyEmail, $notifyTelegram, $tgChat !== '' ? $tgChat : null, $timeout, (string) $auth['id']]
        );
        Response::json(['user' => self::publicUser((string) $auth['id'])]);
    }

    public static function changePassword(Request $req): void
    {
        $auth = $req->attributes['user'];
        $current = (string) $req->input('current_password', '');
        $next = (string) $req->input('new_password', '');
        if ($current === '' || !Validator::passwordStrong($next, 8)) {
            Response::error('VALIDATION_ERROR', 'Current password and new password (min 8 chars) are required.', 422);
            return;
        }
        $row = Db::fetchOne('SELECT password_hash FROM users WHERE id = ?', [(string) $auth['id']]);
        if ($row === null || !Crypto::verifyPassword($current, (string) $row['password_hash'])) {
            Response::error('INVALID_PASSWORD', 'Current password is incorrect.', 401);
            return;
        }
        $now = Db::nowUtc();
        Db::execute('UPDATE users SET password_hash = ? WHERE id = ?', [Crypto::hashPassword($next), (string) $auth['id']]);
        Db::execute('UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL', [$now, (string) $auth['id']]);
        Response::json(['ok' => true]);
    }

    /** @param array<string, mixed>|null $user */
    private static function issueSession(?array $user, Request $req): string
    {
        if ($user === null) {
            return '';
        }
        $cfg = Env::config('app');
        $secure = $req->isHttps() || ($cfg['env'] ?? 'production') === 'production';
        $domain = (string) ($cfg['cookie_domain'] ?? '');
        $accessTtl = (int) ($cfg['access_ttl'] ?? 900);
        $refreshTtl = (int) ($cfg['refresh_ttl'] ?? 604800);

        $jwt = Jwt::encode([
            'sub' => (string) $user['id'],
            'role' => (string) $user['role'],
            'email' => (string) $user['email'],
        ], Env::get('JWT_SECRET', ''), $accessTtl);

        $refresh = Crypto::randomToken(32);
        Db::execute(
            'INSERT INTO refresh_tokens (id, user_id, token_hash, ip_address, user_agent, expires_at, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)',
            [
                Crypto::id('rtk'),
                (string) $user['id'],
                Crypto::sha256($refresh),
                $req->ip(),
                $req->userAgent(),
                gmdate('Y-m-d H:i:s', time() + $refreshTtl),
                Db::nowUtc(),
            ]
        );

        Response::setCookie(AuthMiddleware::ACCESS_COOKIE, $jwt, time() + $accessTtl, true, $secure, 'Lax', $domain);
        Response::setCookie(AuthMiddleware::REFRESH_COOKIE, $refresh, time() + $refreshTtl, true, $secure, 'Lax', $domain);
        return Csrf::issue($secure, $domain);
    }

    /** @return array<string, mixed>|null */
    public static function publicUser(string $userId): ?array
    {
        $u = Db::fetchOne(
            'SELECT u.id, u.name, u.email, u.phone, u.role, u.role_id, u.status, u.email_verified_at,
                    u.plan_id, u.plan_expires_at, u.wallet_balance, u.two_factor_enabled,
                    u.notify_email, u.notify_telegram, u.telegram_chat_id, u.default_timeout_minutes,
                    u.last_login_at, u.created_at, p.name_en AS plan_name_en, p.name_bn AS plan_name_bn
             FROM users u
             LEFT JOIN plans p ON p.id = u.plan_id
             WHERE u.id = ? AND u.deleted_at IS NULL',
            [$userId]
        );
        if ($u === null) {
            return null;
        }
        $u['wallet_balance'] = (float) $u['wallet_balance'];
        $u['two_factor_enabled'] = (bool) $u['two_factor_enabled'];
        $u['notify_email'] = (bool) $u['notify_email'];
        $u['notify_telegram'] = (bool) $u['notify_telegram'];
        $u['plan_expires_at'] = Db::toIso($u['plan_expires_at']);
        $u['email_verified_at'] = Db::toIso($u['email_verified_at']);
        $u['last_login_at'] = Db::toIso($u['last_login_at']);
        $u['created_at'] = Db::toIso($u['created_at']);
        if (in_array((string) $u['role'], ['admin', 'super_admin'], true)) {
            $u['permissions'] = AuthMiddleware::loadPermissions($u);
        }
        return $u;
    }
}
