<?php
/**
 * Customer return page after payment.
 * Always confirms invoice status directly from PayNest API (never trust query params alone).
 */

declare(strict_types=1);

$config = require __DIR__ . '/config.php';
$orderId = preg_replace('/[^A-Za-z0-9\-_]/', '', (string)($_GET['order_id'] ?? ''));

$orders = file_exists($config['orders_file'])
    ? (json_decode((string)file_get_contents($config['orders_file']), true) ?: [])
    : [];

$order = $orders[$orderId] ?? null;
$invoiceStatus = 'unknown';
$trxId = '';

if ($order && !empty($order['invoice_id'])) {
    $ch = curl_init($config['api_base_url'] . '/invoices/' . urlencode((string)$order['invoice_id']));
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 10,
    ]);
    $raw = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($raw !== false && $code === 200) {
        $inv = json_decode($raw, true);
        if (is_array($inv)) {
            $invoiceStatus = (string)($inv['status'] ?? 'unknown');
            $trxId = (string)($inv['trx_id'] ?? '');
        }
    }
}
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Payment Status</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #f6f7fb; color: #0f172a; margin: 0; padding: 32px 16px; }
    .card { max-width: 440px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 24px; text-align: center; }
    .status { display: inline-block; padding: 4px 12px; border-radius: 999px; font-size: 13px; font-weight: 700; margin-bottom: 12px; }
    .ok { background: #ecfdf5; color: #047857; }
    .pending { background: #fef3c7; color: #b45309; }
    code { font-family: ui-monospace, monospace; background: #f1f5f9; padding: 2px 6px; border-radius: 6px; }
    a { display: inline-block; margin-top: 20px; color: #2563eb; text-decoration: none; font-weight: 600; }
  </style>
</head>
<body>
  <div class="card">
    <div class="status <?= $invoiceStatus === 'completed' ? 'ok' : 'pending' ?>">
      <?= htmlspecialchars(strtoupper($invoiceStatus), ENT_QUOTES, 'UTF-8') ?>
    </div>
    <h1><?= $invoiceStatus === 'completed' ? 'Payment Verified!' : 'Payment Pending' ?></h1>
    <p>Order: <code><?= htmlspecialchars($orderId ?: 'N/A', ENT_QUOTES, 'UTF-8') ?></code></p>
    <?php if ($trxId !== ''): ?>
      <p>TrxID: <code><?= htmlspecialchars($trxId, ENT_QUOTES, 'UTF-8') ?></code></p>
    <?php endif; ?>
    <a href="index.php">Start another payment</a>
  </div>
</body>
</html>
