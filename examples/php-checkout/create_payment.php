<?php
/**
 * Creates a PayNest invoice server-side and redirects buyer to hosted payment_url.
 */

declare(strict_types=1);
session_start();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    exit('Method Not Allowed');
}

$suppliedCsrf = (string)($_POST['csrf_token'] ?? '');
$sessionCsrf = (string)($_SESSION['csrf_token'] ?? '');
if ($sessionCsrf === '' || !hash_equals($sessionCsrf, $suppliedCsrf)) {
    http_response_code(403);
    exit('Invalid CSRF token');
}

$config = require __DIR__ . '/config.php';
if ($config['brand_key'] === '') {
    http_response_code(500);
    exit('PAYNEST_BRAND_KEY environment variable is not configured.');
}

$amount = filter_var($_POST['amount'] ?? null, FILTER_VALIDATE_FLOAT);
$customerName = trim((string)($_POST['customer_name'] ?? 'Customer'));
$customerRef = trim((string)($_POST['customer_ref'] ?? ''));

if ($amount === false || $amount <= 0) {
    http_response_code(400);
    exit('Amount must be a positive number.');
}

$orderId = 'ORD-' . strtoupper(bin2hex(random_bytes(4)));

$payload = [
    'amount' => round($amount, 2),
    'currency' => 'BDT',
    'customer_name' => mb_substr($customerName, 0, 120),
    'customer_ref' => mb_substr($customerRef, 0, 120),
    'order_id' => $orderId,
    'success_url' => $config['site_url'] . '/success.php?order_id=' . urlencode($orderId),
    'cancel_url' => $config['site_url'] . '/cancel.php?order_id=' . urlencode($orderId),
    'webhook_url' => $config['site_url'] . '/webhook.php',
];

$ch = curl_init($config['api_base_url'] . '/invoices');
curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 15,
    CURLOPT_HTTPHEADER => [
        'Content-Type: application/json',
        'X-Brand-Key: ' . $config['brand_key'],
    ],
    CURLOPT_POSTFIELDS => json_encode($payload, JSON_THROW_ON_ERROR),
]);

$raw = curl_exec($ch);
$httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
$curlError = curl_error($ch);
curl_close($ch);

if ($raw === false || $httpCode < 200 || $httpCode >= 300) {
    http_response_code(502);
    $detail = $curlError !== '' ? $curlError : (string)$raw;
    error_log('PayNest create_payment failed: ' . $detail);
    exit('Could not create payment invoice. Please try again.');
}

$data = json_decode($raw, true, 512, JSON_THROW_ON_ERROR);
$invoiceId = (string)($data['invoice_id'] ?? '');
$paymentUrl = (string)($data['payment_url'] ?? '');

if ($invoiceId === '' || !filter_var($paymentUrl, FILTER_VALIDATE_URL)) {
    http_response_code(502);
    exit('Invalid response from payment gateway.');
}

// Save local pending order record (use MySQL/PostgreSQL in production)
$orders = file_exists($config['orders_file'])
    ? (json_decode((string)file_get_contents($config['orders_file']), true) ?: [])
    : [];

$orders[$orderId] = [
    'order_id' => $orderId,
    'invoice_id' => $invoiceId,
    'amount' => $payload['amount'],
    'currency' => 'BDT',
    'status' => 'pending',
    'trx_id' => null,
    'method' => null,
    'created_at' => gmdate('c'),
];
file_put_contents($config['orders_file'], json_encode($orders, JSON_PRETTY_PRINT), LOCK_EX);

header('Location: ' . $paymentUrl, true, 302);
exit;
