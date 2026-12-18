<?php
/**
 * PayNest PHP Checkout Example — Configuration
 * Set real values via environment variables on your server.
 */

declare(strict_types=1);

return [
    'api_base_url' => rtrim((string)(getenv('PAYNEST_API_URL') ?: 'https://api.paynest.example/api/v1'), '/'),
    'brand_key' => (string)(getenv('PAYNEST_BRAND_KEY') ?: ''),
    'webhook_secret' => (string)(getenv('PAYNEST_WEBHOOK_SECRET') ?: ''),
    'site_url' => rtrim((string)(getenv('SITE_URL') ?: 'https://yoursite.example'), '/'),
    'orders_file' => __DIR__ . '/orders.json',
];
