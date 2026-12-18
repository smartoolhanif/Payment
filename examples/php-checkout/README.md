# PayNest — Generic PHP Checkout Example

Minimal PHP 8+ checkout demonstrating server-side invoice creation, CSRF protection, HMAC-SHA256 webhook verification, and idempotent order fulfillment.

## Files

- `config.php` — Reads API URL, Brand Key, Webhook Secret, and Site URL from environment variables.
- `index.php` — Checkout form with session CSRF token.
- `create_payment.php` — Calls `POST /api/v1/invoices` with `X-Brand-Key` and redirects to `payment_url`.
- `webhook.php` — Verifies `X-Signature` (`sha256=HMAC_SHA256(raw_body, webhook_secret)`) via `hash_equals` and updates order status once.
- `success.php` — Re-checks invoice status directly via `GET /api/v1/invoices/{id}`.
- `cancel.php` — Cancelled checkout return page.

## Run Locally

```bash
export PAYNEST_API_URL="https://api.yourdomain.com/api/v1"
export PAYNEST_BRAND_KEY="bk_your_brand_key"
export PAYNEST_WEBHOOK_SECRET="whsec_your_webhook_secret"
export SITE_URL="http://localhost:8080"

php -S localhost:8080 -t examples/php-checkout
```

For production, replace `orders.json` with prepared SQL queries against your application database (MySQL / PostgreSQL).
