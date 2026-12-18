import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Code2, ShieldCheck, Smartphone, Webhook, AlertTriangle } from 'lucide-react';
import { Badge, Card, CopyBox, Tabs, TableWrap, Td, Th } from '../components/ui';
import { BRAND_CONFIG } from '../config/brand';
import { useT } from '../i18n';

const INVOICE_SNIPPETS: Record<string, string> = {
  curl: `curl -X POST https://api.paynest.example/api/v1/invoices \\
  -H "Content-Type: application/json" \\
  -H "X-Brand-Key: bk_your_brand_key" \\
  -d '{
    "amount": 500,
    "currency": "BDT",
    "customer_name": "Tanvir Ahmed",
    "customer_ref": "cust_101",
    "order_id": "ORD-5042",
    "success_url": "https://yoursite.example/success",
    "cancel_url": "https://yoursite.example/cancel",
    "webhook_url": "https://yoursite.example/webhook.php",
    "metadata": { "plan": "pro" }
  }'`,
  node: `const res = await fetch('https://api.paynest.example/api/v1/invoices', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-Brand-Key': process.env.PAYNEST_BRAND_KEY,
  },
  body: JSON.stringify({
    amount: 500,
    currency: 'BDT',
    customer_name: 'Tanvir Ahmed',
    customer_ref: 'cust_101',
    order_id: 'ORD-5042',
    success_url: 'https://yoursite.example/success',
    cancel_url: 'https://yoursite.example/cancel',
    webhook_url: 'https://yoursite.example/webhook',
  }),
});
const { invoice_id, payment_url, expires_at } = await res.json();
// Redirect customer to payment_url`,
  php: `<?php
$ch = curl_init('https://api.paynest.example/api/v1/invoices');
curl_setopt_array($ch, [
  CURLOPT_POST => true,
  CURLOPT_RETURNTRANSFER => true,
  CURLOPT_HTTPHEADER => [
    'Content-Type: application/json',
    'X-Brand-Key: ' . getenv('PAYNEST_BRAND_KEY'),
  ],
  CURLOPT_POSTFIELDS => json_encode([
    'amount' => 500,
    'currency' => 'BDT',
    'customer_name' => 'Tanvir Ahmed',
    'customer_ref' => 'cust_101',
    'order_id' => 'ORD-5042',
    'success_url' => 'https://yoursite.example/success.php',
    'cancel_url' => 'https://yoursite.example/cancel.php',
    'webhook_url' => 'https://yoursite.example/webhook.php',
  ]),
]);
$raw = curl_exec($ch);
curl_close($ch);
$response = json_decode($raw, true);
header('Location: ' . $response['payment_url']);`,
  python: `import os
import requests

res = requests.post(
    "https://api.paynest.example/api/v1/invoices",
    headers={"X-Brand-Key": os.environ["PAYNEST_BRAND_KEY"]},
    json={
        "amount": 500,
        "currency": "BDT",
        "customer_name": "Tanvir Ahmed",
        "customer_ref": "cust_101",
        "order_id": "ORD-5042",
        "success_url": "https://yoursite.example/success",
        "cancel_url": "https://yoursite.example/cancel",
        "webhook_url": "https://yoursite.example/webhook",
    },
    timeout=10,
)
res.raise_for_status()
data = res.json()
print(data["invoice_id"], data["payment_url"])`,
};

const WEBHOOK_SNIPPETS: Record<string, string> = {
  php: `<?php
// webhook.php — Always verify the signature on the raw request body
$secret = getenv('PAYNEST_WEBHOOK_SECRET');
$rawBody = file_get_contents('php://input');
$supplied = $_SERVER['HTTP_X_SIGNATURE'] ?? '';
$expected = 'sha256=' . hash_hmac('sha256', $rawBody, $secret);

if (!hash_equals($expected, $supplied)) {
    http_response_code(401);
    exit('Invalid signature');
}

$event = json_decode($rawBody, true);
if (($event['event'] ?? '') === 'payment.completed') {
    $orderId = $event['order_id'];
    $trxId = $event['trx_id'];
    $amount = (float) $event['amount'];
    // Mark order as paid (idempotently by invoice_id / trx_id)
}

http_response_code(200);
echo json_encode(['ok' => true]);`,
  node: `import crypto from 'node:crypto';
import express from 'express';

const app = express();

// Capture raw bytes BEFORE JSON parsing
app.post('/webhook', express.raw({ type: 'application/json' }), (req, res) => {
  const secret = process.env.PAYNEST_WEBHOOK_SECRET;
  const supplied = String(req.headers['x-signature'] || '');
  const expected =
    'sha256=' + crypto.createHmac('sha256', secret).update(req.body).digest('hex');

  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(supplied, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).send('Invalid signature');
  }

  const payload = JSON.parse(req.body.toString('utf8'));
  if (payload.event === 'payment.completed') {
    // Fulfill payload.order_id idempotently using payload.invoice_id
    console.log('Paid:', payload.order_id, payload.trx_id, payload.amount);
  }
  return res.status(200).json({ ok: true });
});`,
  python: `import hmac
import hashlib
import os
from flask import Flask, request, jsonify

app = Flask(__name__)

@app.post("/webhook")
def webhook():
    secret = os.environ["PAYNEST_WEBHOOK_SECRET"].encode("utf-8")
    raw_body = request.get_data()
    supplied = request.headers.get("X-Signature", "")
    expected = "sha256=" + hmac.new(secret, raw_body, hashlib.sha256).hexdigest()

    if not hmac.compare_digest(expected, supplied):
        return jsonify({"error": "invalid_signature"}), 401

    payload = request.get_json(silent=True) or {}
    if payload.get("event") == "payment.completed":
        # Fulfill order idempotently using payload["invoice_id"]
        print("Paid:", payload.get("order_id"), payload.get("trx_id"))

    return jsonify({"ok": True}), 200`,
};

const INVOICE_RESPONSE_SAMPLE = `{
  "invoice_id": "INV-492018",
  "payment_url": "https://paynest.example/pay/?id=INV-492018",
  "expires_at": "2026-12-18T10:05:00.000Z"
}`;

const WEBHOOK_PAYLOAD_SAMPLE = `{
  "event": "payment.completed",
  "invoice_id": "INV-492018",
  "order_id": "ORD-5042",
  "amount": 500,
  "currency": "BDT",
  "method": "bkash",
  "trx_id": "DK49X8P2Q1",
  "customer_ref": "cust_101",
  "completed_at": "2026-12-18T09:53:14.000Z"
}`;

const DEVICE_SMS_SAMPLE = `{
  "sender": "bKash",
  "body": "You have received Tk 500.00 from 01711223344. TrxID DK49X8P2Q1",
  "received_at": "2026-12-18T09:52:50.000Z",
  "sim_slot": 0,
  "sms_hash": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
}`;

const ENDPOINTS = [
  { method: 'POST', path: '/api/v1/invoices', auth: 'X-Brand-Key', desc: 'Create a payment invoice & get hosted payment_url' },
  { method: 'GET', path: '/api/v1/invoices/{id}', auth: 'Public / Brand', desc: 'Fetch status, amount, method, trx_id, mismatch_reason, completed_at' },
  { method: 'POST', path: '/api/v1/invoices/{id}/verify', auth: 'Hosted / Public', desc: 'Verify a customer-submitted TrxID against ingested SMS' },
  { method: 'POST', path: '/api/v1/invoices/{id}/cancel', auth: 'Hosted / Public', desc: 'Cancel an open pending invoice' },
  { method: 'GET', path: '/api/v1/plans', auth: 'Public', desc: 'List active merchant subscription plans' },
  { method: 'GET', path: '/api/v1/device/config', auth: 'HMAC Device', desc: 'Fetch SMS sender whitelist & minimum app version' },
  { method: 'POST', path: '/api/v1/device/heartbeat', auth: 'HMAC Device', desc: 'Report battery %, Android version, and app version' },
  { method: 'POST', path: '/api/v1/device/sms', auth: 'HMAC Device', desc: 'Upload a whitelisted payment SMS for parsing & auto-match' },
  { method: 'GET', path: '/api/v1/brands', auth: 'Cookie Auth', desc: 'List brands owned by the logged-in merchant' },
  { method: 'POST', path: '/api/v1/brands', auth: 'Cookie + CSRF', desc: 'Create a brand and return its one-time key & webhook secret' },
  { method: 'GET', path: '/api/v1/health', auth: 'Public', desc: 'Server liveness check returning { ok, time }' },
];

const ERROR_CODES = [
  { http: '400', code: 'VALIDATION_ERROR', cause: 'Missing or malformed request field (amount, email, phone, etc.)' },
  { http: '400', code: 'INVALID_TRX', cause: 'TrxID is not 8–12 alphanumeric characters' },
  { http: '401', code: 'MISSING_BRAND_KEY', cause: 'X-Brand-Key header omitted on a merchant API call' },
  { http: '401', code: 'INVALID_BRAND_KEY', cause: 'Brand key does not match any active brand' },
  { http: '401', code: 'MISSING_DEVICE_HEADERS', cause: 'One of X-Device-Key, X-Timestamp, X-Nonce, X-Signature is missing' },
  { http: '401', code: 'INVALID_DEVICE', cause: 'Device key unknown or disabled in dashboard' },
  { http: '401', code: 'INVALID_SIGNATURE', cause: 'HMAC mismatch or timestamp skew exceeds ±5 minutes' },
  { http: '401', code: 'INVALID_CREDENTIALS', cause: 'Login email or password did not match' },
  { http: '401', code: 'UNAUTHORIZED', cause: 'Missing or expired session cookie' },
  { http: '403', code: 'FORBIDDEN', cause: 'Admin route requested by a non-admin account' },
  { http: '403', code: 'CSRF_BLOCKED', cause: 'Cookie-authenticated write came from a disallowed Origin' },
  { http: '403', code: 'ACCOUNT_SUSPENDED', cause: 'Merchant account is suspended by admin' },
  { http: '404', code: 'NOT_FOUND', cause: 'Invoice ID does not exist' },
  { http: '409', code: 'EMAIL_EXISTS', cause: 'An account with this email is already registered' },
  { http: '409', code: 'REPLAY_DETECTED', cause: 'Device request reused a previously accepted X-Nonce' },
  { http: '422', code: 'amount_mismatch', cause: 'SMS matched TrxID but received amount differs from invoice' },
  { http: '422', code: 'duplicate_trx', cause: 'TrxID was already consumed by a completed invoice' },
  { http: '422', code: 'blocked_trx', cause: 'TrxID is listed in the blocked fraud table' },
];

export function DocsPage() {
  const { lang } = useT();
  const [invoiceTab, setInvoiceTab] = useState('curl');
  const [webhookTab, setWebhookTab] = useState('php');

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-18 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <Badge tone="blue" className="mb-3">API v1 Reference</Badge>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            {lang === 'bn' ? 'ডেভেলপার API ডকুমেন্টেশন' : 'Developer API Documentation'}
          </h1>
          <p className="mt-2 text-base text-slate-600 dark:text-slate-400 max-w-2xl">
            {lang === 'bn'
              ? `${BRAND_CONFIG.name} REST API দিয়ে আপনার ওয়েবসাইট, PHP সাইট বা WooCommerce স্টোরে স্বয়ংক্রিয় MFS পেমেন্ট ভেরিফিকেশন যুক্ত করুন।`
              : `Integrate automatic MFS payment verification into any website, PHP app, or WooCommerce store using the ${BRAND_CONFIG.name} REST API.`}
          </p>
        </div>
        <Link
          to="/pay/demo"
          className="inline-flex items-center gap-2 text-sm font-semibold text-blue-600 dark:text-blue-400 hover:underline shrink-0"
        >
          {lang === 'bn' ? 'লাইভ ডেমো চেকআউট' : 'Try live demo checkout'}
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      {/* Quick Start / Auth */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <Card padding="lg" className="space-y-3">
          <div className="flex items-center gap-2.5 text-slate-900 dark:text-white font-bold">
            <ShieldCheck className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <span>Merchant Authentication</span>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Keep your Brand Key server-side only. Send it on invoice creation calls using the header below.
            Never expose your Brand Key or Webhook Secret in browser JavaScript.
          </p>
          <CopyBox label="Header format" value="X-Brand-Key: bk_your_brand_key" />
        </Card>

        <Card padding="lg" className="space-y-3">
          <div className="flex items-center gap-2.5 text-slate-900 dark:text-white font-bold">
            <Code2 className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <span>Base URL & Flow</span>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            1) Create an invoice → 2) Redirect buyer to <code className="font-mono text-xs">payment_url</code> →
            3) Verify our signed <code className="font-mono text-xs">payment.completed</code> webhook (or poll{' '}
            <code className="font-mono text-xs">GET /invoices/{'{id}'}</code>).
          </p>
          <CopyBox label="Base URL (replace with your deployment domain)" value="https://api.paynest.example/api/v1" />
        </Card>
      </div>

      {/* Endpoint Map */}
      <Card padding="lg">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">Endpoints Overview</h2>
        <TableWrap>
          <thead>
            <tr>
              <Th>Method</Th>
              <Th>Path</Th>
              <Th>Auth</Th>
              <Th>Description</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {ENDPOINTS.map((ep) => (
              <tr key={`${ep.method}-${ep.path}`}>
                <Td>
                  <span
                    className={`px-2 py-0.5 rounded-lg text-[11px] font-bold font-mono ${
                      ep.method === 'GET'
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                    }`}
                  >
                    {ep.method}
                  </span>
                </Td>
                <Td className="font-mono text-xs text-slate-900 dark:text-slate-100 whitespace-nowrap">{ep.path}</Td>
                <Td className="text-xs whitespace-nowrap text-slate-600 dark:text-slate-400">{ep.auth}</Td>
                <Td className="text-xs text-slate-600 dark:text-slate-400">{ep.desc}</Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      </Card>

      {/* Create Invoice */}
      <Card padding="lg" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Create Invoice</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Creates a pending invoice with a server-side expiry and returns the hosted checkout URL.
            </p>
          </div>
          <Tabs
            tabs={[
              { id: 'curl', label: 'cURL' },
              { id: 'node', label: 'Node.js' },
              { id: 'php', label: 'PHP' },
              { id: 'python', label: 'Python' },
            ]}
            activeId={invoiceTab}
            onChange={setInvoiceTab}
          />
        </div>
        <pre className="p-4 rounded-2xl bg-slate-900 text-slate-100 text-xs sm:text-sm font-mono overflow-x-auto leading-relaxed">
          <code>{INVOICE_SNIPPETS[invoiceTab]}</code>
        </pre>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-2">
            201 Created Response
          </p>
          <pre className="p-4 rounded-2xl bg-slate-950 text-emerald-300 text-xs font-mono overflow-x-auto leading-relaxed">
            <code>{INVOICE_RESPONSE_SAMPLE}</code>
          </pre>
        </div>
      </Card>

      {/* Webhooks */}
      <Card padding="lg" className="space-y-4">
        <div className="flex items-center gap-2.5">
          <Webhook className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Webhook Verification</h2>
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          When an invoice completes, we send an HTTPS <code className="font-mono text-xs">POST</code> to your
          webhook URL with headers <code className="font-mono text-xs">X-Signature</code> and{' '}
          <code className="font-mono text-xs">X-Timestamp</code>. Compute the HMAC-SHA256 digest over the{' '}
          <strong>exact raw request body</strong> using your Brand&apos;s Webhook Secret and compare in constant time.
          Non-2xx responses retry automatically after <strong>1m, 5m, 30m, 2h, and 12h</strong>.
        </p>

        <CopyBox label="Signature format" value="X-Signature: sha256=HMAC_SHA256(raw_body, webhook_secret)" />

        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-2">
            Sample Event Payload
          </p>
          <pre className="p-4 rounded-2xl bg-slate-950 text-sky-300 text-xs font-mono overflow-x-auto leading-relaxed">
            <code>{WEBHOOK_PAYLOAD_SAMPLE}</code>
          </pre>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Verify Signature Examples</h3>
          <Tabs
            tabs={[
              { id: 'php', label: 'PHP' },
              { id: 'node', label: 'Node.js' },
              { id: 'python', label: 'Python' },
            ]}
            activeId={webhookTab}
            onChange={setWebhookTab}
          />
        </div>
        <pre className="p-4 rounded-2xl bg-slate-900 text-slate-100 text-xs sm:text-sm font-mono overflow-x-auto leading-relaxed">
          <code>{WEBHOOK_SNIPPETS[webhookTab]}</code>
        </pre>
      </Card>

      {/* Android Device API */}
      <Card padding="lg" className="space-y-4">
        <div className="flex items-center gap-2.5">
          <Smartphone className="w-5 h-5 text-violet-600 dark:text-violet-400" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Android Device Endpoints (HMAC-SHA256)</h2>
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          The companion Android app authenticates every call with four headers and enforces a ±5-minute timestamp window
          plus unique nonce replay protection.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <CopyBox label="Device key header" value="X-Device-Key: dev_..." />
          <CopyBox label="Unix seconds timestamp" value="X-Timestamp: 1766080370" />
          <CopyBox label="Unique UUID per request" value="X-Nonce: 550e8400-e29b-41d4-a716-446655440000" />
          <CopyBox label="HMAC formula" value="X-Signature: HMAC_SHA256(raw_body + timestamp, device_secret)" />
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-2">
            POST /api/v1/device/sms Payload
          </p>
          <pre className="p-4 rounded-2xl bg-slate-950 text-amber-200 text-xs font-mono overflow-x-auto leading-relaxed">
            <code>{DEVICE_SMS_SAMPLE}</code>
          </pre>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Returns <code className="font-mono">201</code> on new SMS ingestion or <code className="font-mono">200</code> with{' '}
            <code className="font-mono">{`{ "status": "duplicate" }`}</code> if <code className="font-mono">sms_hash</code> was already processed.
          </p>
        </div>
      </Card>

      {/* Error Codes */}
      <Card padding="lg" className="space-y-4">
        <div className="flex items-center gap-2.5">
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Error & Verification Codes</h2>
        </div>
        <TableWrap>
          <thead>
            <tr>
              <Th>HTTP</Th>
              <Th>Code / Status</Th>
              <Th>Meaning</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {ERROR_CODES.map((row) => (
              <tr key={row.code}>
                <Td className="font-mono text-xs text-slate-500 dark:text-slate-400">{row.http}</Td>
                <Td className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                  {row.code}
                </Td>
                <Td className="text-xs text-slate-600 dark:text-slate-400">{row.cause}</Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      </Card>

      {/* Examples pointer */}
      <Card padding="lg" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-blue-50/70 dark:bg-blue-950/25 border-blue-200 dark:border-blue-900/50">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Ready-to-use PHP & WooCommerce Examples
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Find complete integration samples under <code className="font-mono text-xs">/examples/php-checkout</code> and{' '}
            <code className="font-mono text-xs">/examples/woocommerce-paynest</code> in the project repository.
          </p>
        </div>
        <Link
          to="/register"
          className="px-4 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-colors shrink-0 text-center"
        >
          {lang === 'bn' ? 'ফ্রি শুরু করুন' : 'Get API Key'}
        </Link>
      </Card>
    </div>
  );
}
