<?php
/**
 * Generic PHP checkout landing page with CSRF protection.
 * Run locally with: PAYNEST_BRAND_KEY=bk_... PAYNEST_WEBHOOK_SECRET=whsec_... php -S localhost:8080
 */

declare(strict_types=1);
session_start();

if (empty($_SESSION['csrf_token'])) {
    $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
}
$csrf = $_SESSION['csrf_token'];
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>PayNest PHP Checkout Demo</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #f6f7fb; color: #0f172a; margin: 0; padding: 32px 16px; }
    .card { max-width: 440px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 24px; }
    h1 { font-size: 20px; margin: 0 0 6px; }
    p { font-size: 14px; color: #64748b; margin: 0 0 20px; }
    label { display: block; font-size: 13px; font-weight: 600; margin: 12px 0 4px; }
    input { width: 100%; box-sizing: border-box; padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 10px; font-size: 14px; }
    button { margin-top: 20px; width: 100%; padding: 12px; border: 0; border-radius: 10px; background: #2563eb; color: #fff; font-size: 15px; font-weight: 600; cursor: pointer; }
    button:hover { background: #1d4ed8; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Pay with PayNest</h1>
    <p>Accept bKash, Nagad, Rocket, Upay &amp; Binance Pay automatically.</p>
    <form method="post" action="create_payment.php">
      <input type="hidden" name="csrf_token" value="<?= htmlspecialchars($csrf, ENT_QUOTES, 'UTF-8') ?>" />
      <label for="customer_name">Customer Name</label>
      <input id="customer_name" name="customer_name" type="text" required maxlength="120" value="Tanvir Ahmed" />

      <label for="customer_ref">Customer Email or Ref</label>
      <input id="customer_ref" name="customer_ref" type="text" required maxlength="120" value="cust_101" />

      <label for="amount">Amount (BDT)</label>
      <input id="amount" name="amount" type="number" step="0.01" min="1" required value="500" />

      <button type="submit">Proceed to Pay</button>
    </form>
  </div>
</body>
</html>
