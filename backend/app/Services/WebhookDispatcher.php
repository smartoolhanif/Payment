<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\Crypto;
use App\Core\Db;
use App\Core\Logger;
use App\Core\Validator;

final class WebhookDispatcher
{
    /** Backoff schedule in seconds: 1m, 5m, 30m, 2h, 12h */
    public const BACKOFF_SECONDS = [60, 300, 1800, 7200, 43200];

    /**
     * Build signed webhook payload and perform attempt #1 synchronously.
     * Failed deliveries remain in webhook_deliveries with status=pending for cron retry.
     *
     * @param array<string, mixed> $invoice
     * @param array<string, mixed> $brand
     * @return array<string, mixed>|null
     */
    public static function dispatchForInvoice(array $invoice, array $brand, string $event = 'payment.completed'): ?array
    {
        $url = trim((string) ($invoice['webhook_url'] ?: ($brand['webhook_url'] ?? '')));
        if ($url === '') {
            return null;
        }

        $payload = [
            'event' => $event,
            'invoice_id' => (string) $invoice['public_id'],
            'order_id' => $invoice['order_id'] ?? null,
            'status' => (string) $invoice['status'],
            'amount' => (float) $invoice['amount'],
            'currency' => (string) ($invoice['currency'] ?? 'BDT'),
            'method' => $invoice['method'] ?? null,
            'trx_id' => $invoice['trx_id'] ?? null,
            'sender_number' => $invoice['sender_number'] ?? null,
            'metadata' => Db::decodeJson((string) ($invoice['metadata_json'] ?? '{}')),
            'completed_at' => Db::toIso($invoice['completed_at'] ?? Db::nowUtc()),
            'created_at' => Db::toIso($invoice['created_at'] ?? null),
        ];

        $deliveryId = Crypto::id('whd');
        $payloadJson = Db::encodeJson($payload);
        Db::execute(
            'INSERT INTO webhook_deliveries (id, invoice_id, url, attempt, delivered, status, payload_json, next_attempt_at, created_at)
             VALUES (?, ?, ?, 0, 0, ?, ?, ?, ?)',
            [$deliveryId, (string) $invoice['id'], substr($url, 0, 500), 'pending', $payloadJson, Db::nowUtc(), Db::nowUtc()]
        );

        return self::attempt($deliveryId, (string) ($brand['webhook_secret'] ?? ''));
    }

    /**
     * Sign a webhook JSON string using HMAC-SHA256.
     */
    public static function signPayload(string $payloadJson, string $timestamp, string $secret): string
    {
        return 'sha256=' . Crypto::hmacSha256($timestamp . '.' . $payloadJson, $secret);
    }

    /**
     * Attempt delivery for a stored webhook_deliveries row.
     *
     * @return array<string, mixed>
     */
    public static function attempt(string $deliveryId, ?string $secretOverride = null): array
    {
        $row = Db::fetchOne(
            'SELECT wd.*, b.webhook_secret, u.plan_id, p.webhook_retries
             FROM webhook_deliveries wd
             JOIN invoices i ON i.id = wd.invoice_id
             JOIN brands b ON b.id = i.brand_id
             JOIN users u ON u.id = i.user_id
             LEFT JOIN plans p ON p.id = u.plan_id
             WHERE wd.id = ?',
            [$deliveryId]
        );
        if ($row === null) {
            return ['ok' => false, 'status' => 'not_found'];
        }

        $url = (string) $row['url'];
        $payloadJson = (string) $row['payload_json'];
        $secret = $secretOverride ?? (string) ($row['webhook_secret'] ?? '');
        $attemptNum = (int) $row['attempt'] + 1;
        $maxRetries = max(1, (int) ($row['webhook_retries'] ?? 5));

        if (!Validator::isSafeExternalUrl($url)) {
            Db::execute(
                'UPDATE webhook_deliveries
                 SET attempt = ?, status = ?, delivered = 0, next_attempt_at = NULL, response_snippet = ?
                 WHERE id = ?',
                [$attemptNum, 'failed', 'Blocked unsafe webhook URL (SSRF guard)', $deliveryId]
            );
            return ['id' => $deliveryId, 'ok' => false, 'status_code' => null, 'status' => 'failed'];
        }

        $timestamp = (string) time();
        $signature = self::signPayload($payloadJson, $timestamp, $secret);
        $result = self::httpPost($url, $payloadJson, [
            'Content-Type: application/json',
            'User-Agent: PayNest-Webhook/1.0',
            'X-Timestamp: ' . $timestamp,
            'X-Signature: ' . $signature,
            'X-Webhook-Delivery: ' . $deliveryId,
            'X-Webhook-Attempt: ' . $attemptNum,
        ]);

        $code = $result['status_code'];
        $snippet = substr($result['body'], 0, 500);
        $delivered = $code !== null && $code >= 200 && $code < 300;

        if ($delivered) {
            Db::execute(
                'UPDATE webhook_deliveries
                 SET attempt = ?, status_code = ?, delivered = 1, status = ?, next_attempt_at = NULL, response_snippet = ?
                 WHERE id = ?',
                [$attemptNum, $code, 'delivered', $snippet, $deliveryId]
            );
            return ['id' => $deliveryId, 'ok' => true, 'status_code' => $code, 'status' => 'delivered'];
        }

        if ($attemptNum >= $maxRetries) {
            Db::execute(
                'UPDATE webhook_deliveries
                 SET attempt = ?, status_code = ?, delivered = 0, status = ?, next_attempt_at = NULL, response_snippet = ?
                 WHERE id = ?',
                [$attemptNum, $code, 'failed', $snippet !== '' ? $snippet : $result['error'], $deliveryId]
            );
            return ['id' => $deliveryId, 'ok' => false, 'status_code' => $code, 'status' => 'failed'];
        }

        $backoffIdx = min($attemptNum - 1, count(self::BACKOFF_SECONDS) - 1);
        $nextAt = gmdate('Y-m-d H:i:s', time() + self::BACKOFF_SECONDS[$backoffIdx]);
        Db::execute(
            'UPDATE webhook_deliveries
             SET attempt = ?, status_code = ?, delivered = 0, status = ?, next_attempt_at = ?, response_snippet = ?
             WHERE id = ?',
            [$attemptNum, $code, 'pending', $nextAt, $snippet !== '' ? $snippet : $result['error'], $deliveryId]
        );
        return ['id' => $deliveryId, 'ok' => false, 'status_code' => $code, 'status' => 'pending', 'next_attempt_at' => Db::toIso($nextAt)];
    }

    /**
     * @param array<int, string> $headers
     * @return array{status_code:?int, body:string, error:string}
     */
    private static function httpPost(string $url, string $body, array $headers): array
    {
        if (!function_exists('curl_init')) {
            return ['status_code' => null, 'body' => '', 'error' => 'cURL extension unavailable'];
        }
        $ch = curl_init($url);
        if ($ch === false) {
            return ['status_code' => null, 'body' => '', 'error' => 'cURL init failed'];
        }
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $body,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 10,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_SSL_VERIFYHOST => 2,
        ]);
        $resp = curl_exec($ch);
        $err = curl_error($ch);
        $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if ($resp === false) {
            Logger::warning('webhook', 'Delivery HTTP failure', ['error' => $err]);
            return ['status_code' => null, 'body' => '', 'error' => $err ?: 'Request failed'];
        }
        return ['status_code' => $code > 0 ? (int) $code : null, 'body' => (string) $resp, 'error' => ''];
    }
}
