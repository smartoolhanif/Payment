<?php
/**
 * PayNest Webhook Receiver (HMAC-SHA256 verified, idempotent)
 * Expects headers: X-Signature (sha256=<hex>) and X-Timestamp (<unix_seconds>)
 */

declare(strict_types=1);

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    exit('Method Not Allowed');
}

$config = require __DIR__ . '/config.php';
if ($config['webhook_secret'] === '') {
    http_response_code(500);
    exit('PAYNEST_WEBHOOK_SECRET environment variable is not configured.');
}

$rawBody = (string)file_get_contents('php://input');
$suppliedSig = (string)($_SERVER['HTTP_X_SIGNATURE'] ?? '');
$expectedSig = 'sha256=' . hash_hmac('sha256', $rawBody, $config['webhook_secret']);

if ($suppliedSig === '' || !hash_equals($expectedSig, $suppliedSig)) {
    http_response_code(401);
    header('Content-Type: application/json');
    echo json_encode(['error' => 'invalid_signature']);
    exit;
}

$event = json_decode($rawBody, true);
if (!is_array($event)) {
    http_response_code(400);
    header('Content-Type: application/json');
    echo json_encode(['error' => 'invalid_json']);
    exit;
}

if (($event['event'] ?? '') === 'payment.completed') {
    $orderId = (string)($event['order_id'] ?? '');
    $invoiceId = (string)($event['invoice_id'] ?? '');
    $amount = (float)($event['amount'] ?? 0);
    $trxId = (string)($event['trx_id'] ?? '');
    $method = (string)($event['method'] ?? '');

    $fp = fopen($config['orders_file'], 'c+');
    if ($fp !== false) {
        flock($fp, LOCK_EX);
        $content = stream_get_contents($fp);
        $orders = $content ? (json_decode($content, true) ?: []) : [];

        if (isset($orders[$orderId])) {
            $order = $orders[$orderId];
            // Idempotency guard + amount verification
            if ($order['status'] !== 'paid'
                && $order['invoice_id'] === $invoiceId
                && abs((float)$order['amount'] - $amount) < 0.01
            ) {
                $orders[$orderId]['status'] = 'paid';
                $orders[$orderId]['trx_id'] = $trxId;
                $orders[$orderId]['method'] = $method;
                $orders[$orderId]['paid_at'] = (string)($event['completed_at'] ?? gmdate('c'));

                ftruncate($fp, 0);
                rewind($fp);
                fwrite($fp, (string)json_encode($orders, JSON_PRETTY_PRINT));
            }
        }

        flock($fp, LOCK_UN);
        fclose($fp);
    }
}

http_response_code(200);
header('Content-Type: application/json');
echo json_encode(['ok' => true]);
