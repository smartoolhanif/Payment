<?php
declare(strict_types=1);
$orderId = preg_replace('/[^A-Za-z0-9\-_]/', '', (string)($_GET['order_id'] ?? ''));
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Payment Cancelled</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #f6f7fb; color: #0f172a; margin: 0; padding: 32px 16px; }
    .card { max-width: 440px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 24px; text-align: center; }
    a { display: inline-block; margin-top: 16px; color: #2563eb; text-decoration: none; font-weight: 600; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Payment Cancelled</h1>
    <p>Order <strong><?= htmlspecialchars($orderId ?: 'N/A', ENT_QUOTES, 'UTF-8') ?></strong> was not charged.</p>
    <a href="index.php">Return to checkout</a>
  </div>
</body>
</html>
