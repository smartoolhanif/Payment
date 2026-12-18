<?php
/**
 * Plugin Name: PayNest MFS Payment Gateway for WooCommerce
 * Description: Accept bKash, Nagad, Rocket, Upay, and Binance Pay via PayNest SMS auto-verification.
 * Version: 1.0.0
 * Author: PayNest
 * Requires at least: 6.0
 * Requires PHP: 7.4
 * WC requires at least: 7.0
 * License: GPL-2.0-or-later
 */

if (!defined('ABSPATH')) {
    exit;
}

// Declare WooCommerce HPOS compatibility
add_action('before_woocommerce_init', function () {
    if (class_exists(\Automattic\WooCommerce\Utilities\FeaturesUtil::class)) {
        \Automattic\WooCommerce\Utilities\FeaturesUtil::declare_compatibility('custom_order_tables', __FILE__, true);
    }
});

add_action('plugins_loaded', 'paynest_wc_init_gateway', 11);

function paynest_wc_init_gateway() {
    if (!class_exists('WC_Payment_Gateway')) {
        return;
    }

    class WC_Gateway_PayNest extends WC_Payment_Gateway {
        private string $api_base_url;
        private string $brand_key;
        private string $webhook_secret;

        public function __construct() {
            $this->id                 = 'paynest';
            $this->method_title       = __('PayNest (bKash / Nagad / Rocket / Upay)', 'paynest-wc');
            $this->method_description = __('Automated SMS-verified mobile financial service payments via PayNest.', 'paynest-wc');
            $this->has_fields         = false;
            $this->supports           = ['products'];

            $this->init_form_fields();
            $this->init_settings();

            $this->title          = $this->get_option('title', 'bKash / Nagad / Rocket / Upay');
            $this->description    = $this->get_option('description', 'Pay securely using bKash, Nagad, Rocket, Upay, or Binance Pay.');
            $this->enabled        = $this->get_option('enabled', 'no');
            $this->api_base_url   = rtrim((string)$this->get_option('api_base_url', 'https://api.paynest.example/api/v1'), '/');
            $this->brand_key      = (string)$this->get_option('brand_key', '');
            $this->webhook_secret = (string)$this->get_option('webhook_secret', '');

            add_action('woocommerce_update_options_payment_gateways_' . $this->id, [$this, 'process_admin_options']);
            add_action('woocommerce_api_paynest_webhook', [$this, 'handle_webhook']);
        }

        public function init_form_fields() {
            $webhook_url = WC()->api_request_url('paynest_webhook');
            $this->form_fields = [
                'enabled' => [
                    'title'   => __('Enable/Disable', 'paynest-wc'),
                    'type'    => 'checkbox',
                    'label'   => __('Enable PayNest Payments', 'paynest-wc'),
                    'default' => 'no',
                ],
                'title' => [
                    'title'       => __('Title', 'paynest-wc'),
                    'type'        => 'text',
                    'description' => __('Shown to customers at checkout.', 'paynest-wc'),
                    'default'     => __('bKash / Nagad / Rocket / Upay', 'paynest-wc'),
                    'desc_tip'    => true,
                ],
                'description' => [
                    'title'   => __('Description', 'paynest-wc'),
                    'type'    => 'textarea',
                    'default' => __('Pay securely with instant SMS verification.', 'paynest-wc'),
                ],
                'api_base_url' => [
                    'title'       => __('API Base URL', 'paynest-wc'),
                    'type'        => 'text',
                    'description' => __('Example: https://api.yourdomain.com/api/v1', 'paynest-wc'),
                    'default'     => 'https://api.paynest.example/api/v1',
                ],
                'brand_key' => [
                    'title'       => __('Brand Key (X-Brand-Key)', 'paynest-wc'),
                    'type'        => 'password',
                    'description' => __('Copy from PayNest Dashboard → Brands.', 'paynest-wc'),
                    'default'     => '',
                ],
                'webhook_secret' => [
                    'title'       => __('Webhook Secret', 'paynest-wc'),
                    'type'        => 'password',
                    'description' => sprintf(__('Set this URL as your Brand webhook: %s', 'paynest-wc'), esc_html($webhook_url)),
                    'default'     => '',
                ],
            ];
        }

        public function process_payment($order_id) {
            $order = wc_get_order($order_id);
            if (!$order) {
                wc_add_notice(__('Order not found.', 'paynest-wc'), 'error');
                return ['result' => 'failure'];
            }

            if (empty($this->brand_key)) {
                wc_add_notice(__('Payment gateway is not configured yet.', 'paynest-wc'), 'error');
                return ['result' => 'failure'];
            }

            $currency = strtoupper($order->get_currency());
            if (!in_array($currency, ['BDT', 'USD'], true)) {
                $currency = 'BDT';
            }

            $payload = [
                'amount'        => (float)$order->get_total(),
                'currency'      => $currency,
                'customer_name' => trim($order->get_billing_first_name() . ' ' . $order->get_billing_last_name()),
                'customer_ref'  => (string)$order->get_billing_email(),
                'order_id'      => (string)$order->get_id(),
                'success_url'   => $this->get_return_url($order),
                'cancel_url'    => $order->get_cancel_order_url_raw(),
                'webhook_url'   => WC()->api_request_url('paynest_webhook'),
                'metadata'      => ['order_key' => $order->get_order_key()],
            ];

            $response = wp_remote_post($this->api_base_url . '/invoices', [
                'timeout' => 15,
                'headers' => [
                    'Content-Type' => 'application/json',
                    'X-Brand-Key'  => $this->brand_key,
                ],
                'body' => wp_json_encode($payload),
            ]);

            if (is_wp_error($response)) {
                wc_add_notice(__('Could not connect to PayNest: ', 'paynest-wc') . $response->get_error_message(), 'error');
                return ['result' => 'failure'];
            }

            $code = (int)wp_remote_retrieve_response_code($response);
            $body = json_decode((string)wp_remote_retrieve_body($response), true);

            if ($code < 200 || $code >= 300 || empty($body['payment_url']) || empty($body['invoice_id'])) {
                wc_add_notice(__('Unable to create payment invoice. Please try again.', 'paynest-wc'), 'error');
                return ['result' => 'failure'];
            }

            $order->update_meta_data('_paynest_invoice_id', sanitize_text_field($body['invoice_id']));
            $order->update_status('pending', __('Awaiting PayNest SMS payment verification.', 'paynest-wc'));
            $order->save();

            return [
                'result'   => 'success',
                'redirect' => esc_url_raw($body['payment_url']),
            ];
        }

        public function handle_webhook() {
            $raw_body = (string)file_get_contents('php://input');
            $supplied = isset($_SERVER['HTTP_X_SIGNATURE']) ? (string)wp_unslash($_SERVER['HTTP_X_SIGNATURE']) : '';

            if (empty($this->webhook_secret)) {
                status_header(500);
                wp_send_json(['error' => 'missing_secret']);
            }

            $expected = 'sha256=' . hash_hmac('sha256', $raw_body, $this->webhook_secret);
            if ($supplied === '' || !hash_equals($expected, $supplied)) {
                status_header(401);
                wp_send_json(['error' => 'invalid_signature']);
            }

            $event = json_decode($raw_body, true);
            if (!is_array($event) || ($event['event'] ?? '') !== 'payment.completed') {
                status_header(200);
                wp_send_json(['ok' => true]);
            }

            $order_id   = absint($event['order_id'] ?? 0);
            $invoice_id = sanitize_text_field((string)($event['invoice_id'] ?? ''));
            $trx_id     = sanitize_text_field((string)($event['trx_id'] ?? ''));
            $method     = sanitize_text_field((string)($event['method'] ?? ''));
            $amount     = (float)($event['amount'] ?? 0);

            $order = wc_get_order($order_id);
            if (!$order) {
                status_header(404);
                wp_send_json(['error' => 'order_not_found']);
            }

            // Idempotency guard
            if ($order->is_paid()) {
                status_header(200);
                wp_send_json(['ok' => true, 'already_paid' => true]);
            }

            $saved_invoice = (string)$order->get_meta('_paynest_invoice_id');
            if ($saved_invoice !== '' && $saved_invoice !== $invoice_id) {
                status_header(422);
                wp_send_json(['error' => 'invoice_mismatch']);
            }

            if (abs((float)$order->get_total() - $amount) >= 0.01) {
                $order->add_order_note(sprintf(
                    __('PayNest amount mismatch: expected %s, received %s (TrxID: %s).', 'paynest-wc'),
                    $order->get_total(),
                    $amount,
                    $trx_id
                ));
                status_header(422);
                wp_send_json(['error' => 'amount_mismatch']);
            }

            $order->update_meta_data('_paynest_trx_id', $trx_id);
            $order->update_meta_data('_paynest_method', $method);
            $order->payment_complete($trx_id);
            $order->add_order_note(sprintf(
                __('PayNest verified %s payment. TrxID: %s (Invoice: %s)', 'paynest-wc'),
                strtoupper($method),
                $trx_id,
                $invoice_id
            ));

            status_header(200);
            wp_send_json(['ok' => true]);
        }
    }

    add_filter('woocommerce_payment_gateways', function (array $gateways) {
        $gateways[] = 'WC_Gateway_PayNest';
        return $gateways;
    });
}
