<?php
declare(strict_types=1);

/**
 * PayNest Session 1 Test Suite (PHPUnit-free, runs anywhere on PHP 8.1+).
 * Usage: php backend/tests/run.php
 */

define('PAYNEST_BASE_PATH', dirname(__DIR__));
require_once PAYNEST_BASE_PATH . '/bootstrap.php';

use App\Core\Crypto;
use App\Core\Jwt;
use App\Core\Validator;
use App\Http\Controllers\BillingController;
use App\Http\Controllers\SeoController;
use App\Http\Middleware\EntitlementMiddleware;
use App\Services\CronService;
use App\Services\MatchingEngine;
use App\Services\SmsParser;
use App\Services\TotpService;
use App\Services\WebhookDispatcher;

$passed = 0;
$failed = 0;

function assertTrue(bool $cond, string $label): void
{
    global $passed, $failed;
    if ($cond) {
        $passed++;
        echo "[PASS] {$label}\n";
    } else {
        $failed++;
        echo "[FAIL] {$label}\n";
    }
}

function assertSame(mixed $expected, mixed $actual, string $label): void
{
    global $passed, $failed;
    if ($expected === $actual) {
        $passed++;
        echo "[PASS] {$label}\n";
    } else {
        $failed++;
        echo sprintf("[FAIL] %s (expected=%s actual=%s)\n", $label, var_export($expected, true), var_export($actual, true));
    }
}

// Mirror of seeded parser_rules from 001_defaults.sql
$rules = [
    [
        'id' => 'pr_bkash_recv',
        'method' => 'bkash',
        'name' => 'bKash Received Money',
        'sender_whitelist' => ['bKash', '16247'],
        'pattern' => 'You have received Tk\\s*([0-9,]+(?:\\.\\d{1,2})?)\\s*from\\s*(01\\d{9}).*?Balance Tk\\s*([0-9,]+(?:\\.\\d{1,2})?).*?TrxID\\s*([A-Z0-9]{8,12})',
        'flags' => 'i',
        'groups' => ['amount' => 1, 'counterparty' => 2, 'balance' => 3, 'trx_id' => 4],
    ],
    [
        'id' => 'pr_bkash_pay',
        'method' => 'bkash',
        'name' => 'bKash Merchant Payment',
        'sender_whitelist' => ['bKash', '16247'],
        'pattern' => 'Payment of Tk\\s*([0-9,]+(?:\\.\\d{1,2})?)\\s*from\\s*(01\\d{9}).*?TrxID\\s*([A-Z0-9]{8,12})',
        'flags' => 'i',
        'groups' => ['amount' => 1, 'counterparty' => 2, 'trx_id' => 3],
    ],
    [
        'id' => 'pr_nagad_recv',
        'method' => 'nagad',
        'name' => 'Nagad Money Received',
        'sender_whitelist' => ['NAGAD', '16167'],
        'pattern' => 'Money Received\\.\\s*Amount:\\s*Tk\\s*([0-9,]+(?:\\.\\d{1,2})?).*?Sender:\\s*(01\\d{9}).*?TxnID:\\s*([A-Z0-9]{8,12}).*?Balance:\\s*Tk\\s*([0-9,]+(?:\\.\\d{1,2})?)',
        'flags' => 'i',
        'groups' => ['amount' => 1, 'counterparty' => 2, 'trx_id' => 3, 'balance' => 4],
    ],
    [
        'id' => 'pr_rocket_recv',
        'method' => 'rocket',
        'name' => 'Rocket Send Money / Payment',
        'sender_whitelist' => ['16216', 'ROCKET'],
        'pattern' => 'Tk\\s*([0-9,]+(?:\\.\\d{1,2})?)\\s*received from A\\/C:?\\s*([0-9*]+).*?TxnId:?\\s*([A-Z0-9]{8,12}).*?Balance:?\\s*Tk\\s*([0-9,]+(?:\\.\\d{1,2})?)',
        'flags' => 'i',
        'groups' => ['amount' => 1, 'counterparty' => 2, 'trx_id' => 3, 'balance' => 4],
    ],
    [
        'id' => 'pr_upay_recv',
        'method' => 'upay',
        'name' => 'Upay Received Money',
        'sender_whitelist' => ['Upay', '16268'],
        'pattern' => 'You have received Tk\\.\\s*([0-9,]+(?:\\.\\d{1,2})?)\\s*from\\s*(01\\d{9}).*?TrxID\\s*([A-Z0-9]{8,12}).*?Balance Tk\\.\\s*([0-9,]+(?:\\.\\d{1,2})?)',
        'flags' => 'i',
        'groups' => ['amount' => 1, 'counterparty' => 2, 'trx_id' => 3, 'balance' => 4],
    ],
    [
        'id' => 'pr_binance_pay',
        'method' => 'binance',
        'name' => 'Binance Pay Deposit',
        'sender_whitelist' => ['BINANCE'],
        'pattern' => 'Received\\s*([0-9,]+(?:\\.\\d{1,4})?)\\s*USDT.*?Order\\s*ID:?\\s*([A-Z0-9]{8,16})',
        'flags' => 'i',
        'groups' => ['amount' => 1, 'trx_id' => 2],
    ],
];

// ---- 1. SMS Parser Tests (16 cases) ----
$p1 = SmsParser::parse('bKash', 'You have received Tk 1,250.00 from 01712345678. Fee Tk 0.00. Balance Tk 15,430.00. TrxID DK49X8P2Q1 at 12/05/2026 14:22', $rules);
assertTrue($p1['matched'] && $p1['method'] === 'bkash' && $p1['trx_id'] === 'DK49X8P2Q1' && $p1['amount'] === 1250.0, 'Parser #1: bKash received with comma amount');

$p2 = SmsParser::parse('16247', 'You have received Tk 499.50 from 01812345678. Balance Tk 500.50. TrxID AB12CD34EF', $rules);
assertTrue($p2['matched'] && $p2['amount'] === 499.5 && $p2['balance'] === 500.5, 'Parser #2: bKash short code 16247 with decimal');

$p3 = SmsParser::parse('bKash', 'Payment of Tk 2,500.00 from 01912345678 successful. TrxID BK77AB89CD', $rules);
assertTrue($p3['matched'] && $p3['trx_id'] === 'BK77AB89CD' && $p3['amount'] === 2500.0, 'Parser #3: bKash merchant payment');

$p4 = SmsParser::parse('NAGAD', 'Money Received. Amount: Tk 990.00 Sender: 01911223344 Ref: 1 TxnID: NG8844K2 Balance: Tk 6,210.00', $rules);
assertTrue($p4['matched'] && $p4['method'] === 'nagad' && $p4['trx_id'] === 'NG8844K2' && $p4['amount'] === 990.0, 'Parser #4: Nagad received');

$p5 = SmsParser::parse('16167', 'Money Received. Amount: Tk 12,000 Sender: 01799887766 TxnID: NG12345678 Balance: Tk 25,000.00', $rules);
assertTrue($p5['matched'] && $p5['amount'] === 12000.0 && $p5['counterparty'] === '01799887766', 'Parser #5: Nagad integer comma amount');

$p6 = SmsParser::parse('16216', 'Tk 750.00 received from A/C:017556677889 TxnId: RK99881122 Balance: Tk 4,300.00', $rules);
assertTrue($p6['matched'] && $p6['method'] === 'rocket' && $p6['trx_id'] === 'RK99881122' && $p6['amount'] === 750.0, 'Parser #6: Rocket 16216');

$p7 = SmsParser::parse('ROCKET', 'Tk 1,500.25 received from A/C:01711****89 TxnId: RK55443322 Balance: Tk 9,100.00', $rules);
assertTrue($p7['matched'] && $p7['amount'] === 1500.25, 'Parser #7: Rocket masked account');

$p8 = SmsParser::parse('Upay', 'You have received Tk. 450.00 from 01611223344. TrxID UP12AB3456. Balance Tk. 2,100.00', $rules);
assertTrue($p8['matched'] && $p8['method'] === 'upay' && $p8['trx_id'] === 'UP12AB3456' && $p8['amount'] === 450.0, 'Parser #8: Upay received');

$p9 = SmsParser::parse('16268', 'You have received Tk. 3,000.00 from 01511223344. TrxID UP99XY8877. Balance Tk. 7,000.00', $rules);
assertTrue($p9['matched'] && $p9['amount'] === 3000.0, 'Parser #9: Upay short code 16268');

$p10 = SmsParser::parse('BINANCE', 'Received 10.50 USDT via Binance Pay. Order ID: BP9988776655', $rules);
assertTrue($p10['matched'] && $p10['method'] === 'binance' && $p10['amount'] === 10.5 && $p10['trx_id'] === 'BP9988776655', 'Parser #10: Binance Pay USDT');

$p11 = SmsParser::parse('01700000000', 'You have received Tk 1,250.00 from 01712345678. Balance Tk 15,430.00. TrxID SP00F12345', $rules);
assertTrue(!$p11['matched'] && $p11['spoofed_sender'] === true, 'Parser #11: Spoofed bKash sender rejected');

$p12 = SmsParser::parse('01899999999', 'Money Received. Amount: Tk 990.00 Sender: 01911223344 TxnID: NGSP00F1 Balance: Tk 6,210.00', $rules);
assertTrue(!$p12['matched'] && $p12['spoofed_sender'] === true, 'Parser #12: Spoofed Nagad sender rejected');

$p13 = SmsParser::parse('bKash', 'Your OTP code is 123456. Do not share.', $rules);
assertTrue(!$p13['matched'] && !$p13['spoofed_sender'], 'Parser #13: Non-payment OTP SMS ignored');

$p14 = SmsParser::parse('', 'You have received Tk 100.00 from 01712345678. TrxID AB12345678', $rules);
assertTrue(!$p14['matched'], 'Parser #14: Empty sender rejected');

$p15 = SmsParser::parse('bKash', '   ', $rules);
assertTrue(!$p15['matched'], 'Parser #15: Empty body rejected');

$p16 = SmsParser::parse('bkash', "You have received Tk 100.00\nfrom 01712345678.\nBalance Tk 900.00. TrxID ml12ab34cd", $rules);
assertTrue($p16['matched'] && $p16['trx_id'] === 'ML12AB34CD', 'Parser #16: Multiline SMS normalized & TrxID uppercased');

// ---- 2. Matching Engine Pure Evaluation Tests ----
$now = '2026-12-19 10:10:00';
$baseInv = [
    'status' => 'pending',
    'method' => 'bkash',
    'amount' => 500.00,
    'locked' => 0,
    'attempts' => 0,
    'created_at' => '2026-12-19 10:00:00',
    'expires_at' => '2026-12-19 10:15:00',
];
$baseSms = [
    'status' => 'unused',
    'method' => 'bkash',
    'amount' => 500.00,
    'received_at' => '2026-12-19 10:02:00',
];

assertSame('MATCHED', MatchingEngine::evaluateCandidate($baseInv, $baseSms, $now)['code'], 'Matcher: Exact valid match');
assertSame('AMOUNT_MISMATCH', MatchingEngine::evaluateCandidate($baseInv, array_merge($baseSms, ['amount' => 499.00]), $now)['code'], 'Matcher: Wrong amount rejected');
assertSame('TRX_ALREADY_USED', MatchingEngine::evaluateCandidate($baseInv, array_merge($baseSms, ['status' => 'matched']), $now)['code'], 'Matcher: Duplicate/already-used TrxID rejected');
assertSame('TRX_BLOCKED', MatchingEngine::evaluateCandidate($baseInv, array_merge($baseSms, ['status' => 'blocked']), $now)['code'], 'Matcher: Blocked TrxID rejected');
assertSame('INVOICE_EXPIRED', MatchingEngine::evaluateCandidate(array_merge($baseInv, ['expires_at' => '2026-12-19 10:05:00']), $baseSms, $now)['code'], 'Matcher: Expired invoice rejected');
assertSame('SMS_BEFORE_INVOICE', MatchingEngine::evaluateCandidate($baseInv, array_merge($baseSms, ['received_at' => '2026-12-19 09:59:59']), $now)['code'], 'Matcher: Out-of-order SMS before invoice rejected');
assertSame('METHOD_MISMATCH', MatchingEngine::evaluateCandidate($baseInv, array_merge($baseSms, ['method' => 'nagad']), $now)['code'], 'Matcher: Wrong method rejected');
assertSame('INVOICE_LOCKED', MatchingEngine::evaluateCandidate(array_merge($baseInv, ['attempts' => 5]), $baseSms, $now)['code'], 'Matcher: Locked after 5 attempts');

// ---- 3. Crypto, Device HMAC, Webhook HMAC, JWT & SSRF Guard ----
$sig1 = Crypto::deviceSignature('POST', '/api/v1/device/sms', '1734600000', 'nonce123456', '{"body":"hi"}', 'secret_abc');
$sig2 = Crypto::deviceSignature('POST', '/api/v1/device/sms', '1734600000', 'nonce123456', '{"body":"hi"}', 'secret_abc');
$sigTampered = Crypto::deviceSignature('POST', '/api/v1/device/sms', '1734600000', 'nonce123456', '{"body":"tampered"}', 'secret_abc');
assertTrue(Crypto::equals($sig1, $sig2) && !Crypto::equals($sig1, $sigTampered), 'Device HMAC: Matches exact body and rejects tampering');

$whSig = WebhookDispatcher::signPayload('{"event":"payment.completed"}', '1734600000', 'whsec_test');
assertTrue(str_starts_with($whSig, 'sha256=') && strlen($whSig) === 71, 'Webhook HMAC: Produces sha256=<64 hex> signature');

$jwt = Jwt::encode(['sub' => 'usr_1', 'role' => 'user'], 'test_secret_1234567890', 60);
$claims = Jwt::decode($jwt, 'test_secret_1234567890');
assertTrue($claims !== null && $claims['sub'] === 'usr_1', 'JWT: Roundtrip encode/decode succeeds');
assertSame(null, Jwt::decode($jwt, 'wrong_secret'), 'JWT: Rejects invalid secret');

assertTrue(!Validator::isSafeExternalUrl('http://127.0.0.1/hook'), 'SSRF Guard: Blocks loopback IP');
assertTrue(!Validator::isSafeExternalUrl('http://192.168.1.10/hook'), 'SSRF Guard: Blocks private LAN IP');
assertTrue(!Validator::isSafeExternalUrl('file:///etc/passwd'), 'SSRF Guard: Blocks non-HTTP scheme');

// ---- 4. Session 2 Tests: Entitlements, Coupons, TOTP, Backup Escaping, Bot UA ----

$planSample = ['max_brands' => 3, 'max_devices' => 3, 'max_wallets' => 8, 'max_monthly_payments' => 5000, 'max_payment_links' => 50];
assertSame(3, EntitlementMiddleware::limitFor($planSample, [], 'brands'), 'Entitlement: Default plan brand limit');
assertSame(10, EntitlementMiddleware::limitFor($planSample, ['max_brands' => 10], 'brands'), 'Entitlement: Override max_brands applied');
assertSame(5000, EntitlementMiddleware::limitFor($planSample, [], 'monthly_payments'), 'Entitlement: Default monthly payment limit');

assertSame(100.0, BillingController::calculateDiscount(['type' => 'percent', 'value' => 20], 500.0), 'Coupon: 20% off 500 = 100');
assertSame(75.0, BillingController::calculateDiscount(['type' => 'percent', 'value' => 50, 'max_discount' => 75], 500.0), 'Coupon: Max discount cap enforced');
assertSame(500.0, BillingController::calculateDiscount(['type' => 'fixed', 'value' => 999], 500.0), 'Coupon: Fixed discount capped at subtotal');

$secret = TotpService::generateSecret();
$fixedTs = 1734600000;
$code = TotpService::codeForTimestamp($secret, $fixedTs);
assertTrue(strlen($code) === 6 && TotpService::verify($secret, $code, 1, $fixedTs), 'TOTP: Valid 6-digit code verifies');
assertTrue(!TotpService::verify($secret, '000000', 0, $fixedTs) || $code === '000000', 'TOTP: Rejects wrong code');
assertTrue(str_starts_with(TotpService::otpauthUri('PayNest', 'admin@example.com', $secret), 'otpauth://totp/'), 'TOTP: Generates valid otpauth URI');

$insertSql = CronService::buildInsertSql('`users`', ['id' => 'u1', 'name' => "O'Brien", 'note' => null], static fn (mixed $v): string => $v === null ? 'NULL' : "'" . addslashes((string) $v) . "'");
assertSame("INSERT INTO `users` (`id`, `name`, `note`) VALUES ('u1', 'O\\'Brien', NULL);", $insertSql, 'Backup SQL: Safely quotes strings and NULLs');

assertTrue(SeoController::isBotUserAgent('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'), 'SEO Bot: Detects Googlebot');
assertTrue(SeoController::isBotUserAgent('WhatsApp/2.23.20 A'), 'SEO Bot: Detects WhatsApp preview bot');
assertTrue(!SeoController::isBotUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0'), 'SEO Bot: Does not treat Chrome as bot');

echo "\nResults: {$passed} passed, {$failed} failed.\n";
exit($failed > 0 ? 1 : 0);
