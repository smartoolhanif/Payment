# PayNest WooCommerce Payment Gateway Plugin

Ready-to-use WooCommerce gateway skeleton (`WC_Gateway_PayNest`) with:

- HPOS (High-Performance Order Storage) compatibility declaration
- Server-side invoice creation via `POST /api/v1/invoices`
- Constant-time HMAC-SHA256 webhook verification (`hash_equals`)
- Idempotent order completion & exact amount check
- Order notes recording method, `TrxID`, and `invoice_id`

## Installation

1. Copy the `woocommerce-paynest` folder into your WordPress installation at:
   `wp-content/plugins/woocommerce-paynest/`
2. Or zip the folder and upload via **WP Admin → Plugins → Add New → Upload Plugin**.
3. Activate **PayNest MFS Payment Gateway for WooCommerce**.
4. Open **WooCommerce → Settings → Payments → PayNest** and fill in:
   - **API Base URL** (e.g., `https://api.yourdomain.com/api/v1`)
   - **Brand Key (`X-Brand-Key`)** from PayNest Dashboard → Brands
   - **Webhook Secret** from PayNest Dashboard → Brands
5. Copy the displayed webhook endpoint (`https://yourstore.com/?wc-api=paynest_webhook`) into your PayNest Brand settings (or rely on the per-invoice `webhook_url` sent automatically).
