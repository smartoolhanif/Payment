import type { DbInstance } from '../../db/index.js';
import { hmacSha256Hex, isSafeWebhookUrl } from '../utils/crypto.js';

// Exponential retry delays in minutes: 1m, 5m, 30m, 2h, 12h
export const WEBHOOK_BACKOFF_MINUTES = [1, 5, 30, 120, 720];

export function signWebhookPayload(rawBody: string, secret: string): string {
  return `sha256=${hmacSha256Hex(rawBody, secret)}`;
}

export async function dispatchWebhook(
  db: DbInstance,
  invoiceId: string,
  overrideAttempt?: number,
): Promise<{ delivered: boolean; statusCode: number | null; deliveryId: string }> {
  const row = db
    .prepare(
      `SELECT i.*, b.webhook_secret, b.webhook_url as brand_webhook_url
       FROM invoices i
       JOIN brands b ON b.id = i.brand_id
       WHERE i.id = ? LIMIT 1`,
    )
    .get(invoiceId) as
    | {
        id: string;
        public_id: string;
        order_id: string | null;
        amount: number;
        currency: string;
        method: string | null;
        trx_id: string | null;
        customer_ref: string | null;
        completed_at: string | null;
        webhook_url: string | null;
        brand_webhook_url: string | null;
        webhook_secret: string;
      }
    | undefined;

  const targetUrl = row?.webhook_url || row?.brand_webhook_url;
  if (!row || !targetUrl) {
    return { delivered: false, statusCode: null, deliveryId: '' };
  }

  const prev = db
    .prepare('SELECT COUNT(*) as cnt FROM webhook_deliveries WHERE invoice_id = ?')
    .get(invoiceId) as { cnt: number };
  const attempt = overrideAttempt ?? prev.cnt + 1;

  const payload = {
    event: 'payment.completed',
    invoice_id: row.public_id,
    order_id: row.order_id,
    amount: row.amount,
    currency: row.currency,
    method: row.method,
    trx_id: row.trx_id,
    customer_ref: row.customer_ref,
    completed_at: row.completed_at,
  };
  const rawBody = JSON.stringify(payload);
  const signature = signWebhookPayload(rawBody, row.webhook_secret);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const deliveryId = `wh_${Date.now()}_${attempt}`;

  if (!isSafeWebhookUrl(targetUrl)) {
    db.prepare(
      `INSERT INTO webhook_deliveries (id, invoice_id, url, status_code, attempt, delivered, payload_json, response_snippet)
       VALUES (?, ?, ?, NULL, ?, 0, ?, 'Blocked unsafe webhook URL')`,
    ).run(deliveryId, invoiceId, targetUrl, attempt, rawBody);
    return { delivered: false, statusCode: null, deliveryId };
  }

  let statusCode: number | null = null;
  let delivered = false;
  let responseSnippet = '';
  let nextRetryAt: string | null = null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Signature': signature,
        'X-Timestamp': timestamp,
      },
      body: rawBody,
      signal: controller.signal,
    });
    clearTimeout(timer);
    statusCode = res.status;
    delivered = res.ok;
    responseSnippet = (await res.text()).slice(0, 240);
  } catch (err) {
    responseSnippet = err instanceof Error ? err.message.slice(0, 200) : 'Network error';
  }

  if (!delivered && attempt <= WEBHOOK_BACKOFF_MINUTES.length) {
    const mins = WEBHOOK_BACKOFF_MINUTES[attempt - 1];
    nextRetryAt = new Date(Date.now() + mins * 60000).toISOString();
  }

  db.prepare(
    `INSERT INTO webhook_deliveries (id, invoice_id, url, status_code, attempt, delivered, next_retry_at, payload_json, response_snippet)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(deliveryId, invoiceId, targetUrl, statusCode, attempt, delivered ? 1 : 0, nextRetryAt, rawBody, responseSnippet);

  return { delivered, statusCode, deliveryId };
}
