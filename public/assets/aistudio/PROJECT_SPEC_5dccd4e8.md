# PROJECT SPEC — "PayNest": Auto Payment Verification Platform (Bangladesh MFS)

> **Instruction to the AI (Google AI Studio):** Read this entire file before writing any code. Build exactly what is described. Do not skip pages, do not leave TODO stubs. If the output is too long for one response, build in the phases listed in section 16 and continue when I say "continue". Ask no questions; where something is unspecified, make a sensible choice and note it in README.md.

---

## 1. WHAT THIS PRODUCT IS

PayNest is a **SMS-based auto payment verification gateway** for Bangladeshi mobile financial services (bKash, Nagad, Rocket, Upay) plus optional international methods.

- It is **NOT** a payment processor and **never holds customer money**. The customer sends money directly to the merchant's own wallet number.
- The merchant installs a tiny **Android app** on the phone that holds the SIM. The app reads incoming *payment confirmation SMS* and uploads them to the server.
- The server matches **TrxID + amount (+ sender number if available)** against open invoices and marks the payment **Completed** automatically, then fires a **webhook** to the merchant's website/bot.
- Merchants can also create **Payment Links** to collect money without any website.

**Brand name** is a placeholder: `PayNest`. Keep it in ONE constants file (`src/config/brand.ts`) and also editable from Admin Settings. Use your own original logo (simple SVG wordmark). Do NOT copy any other company's logo, name or assets.

**UI languages:** Bangla (default for the public payment page) and English, with a language toggle. Use the `Hind Siliguri` font for Bangla and `Inter` for English.

---

## 2. TECH STACK

### Web (frontend)
- React 18 + TypeScript + Vite
- Tailwind CSS (custom theme from section 3)
- React Router v6, Zustand (state), React Hook Form + Zod (validation)
- Recharts (charts), lucide-react (icons), react-hot-toast (toasts), qrcode.react (QR)
- i18n: simple JSON dictionaries `bn.json` / `en.json` with a `useT()` hook

### Backend (reference implementation, included in `/backend`)
- Node.js 20 + Express + TypeScript
- SQLite via `better-sqlite3` (easy to swap to PostgreSQL/MySQL; keep SQL in one `db/` folder)
- JWT auth (httpOnly cookie for web), bcrypt, zod validation, helmet, rate limiting (`express-rate-limit`)
- All endpoints under `/api/v1`

The frontend must talk to the backend ONLY through `src/services/api.ts`. Add a `VITE_USE_MOCK=true` flag so the frontend can run standalone with a localStorage mock and seeded demo data when the backend is not running.

### Android app (included in `/android-app`)
- **Native Kotlin/Java, NO Compose, NO AppCompat, NO Material, NO third-party libraries.** Details in section 12 (target APK ≤ 500 KB).

---

## 3. DESIGN SYSTEM (match this look closely)

Mobile-first, modern SaaS, soft and rounded, colorful pastel icon tiles.

**Colors**
- Page background: soft blue-gray gradient `#f5f8ff → #eef2fb`
- Surface/cards: white `#ffffff`, radius `24px`, shadow `0 8px 30px rgba(30,41,90,.08)`, 1px border `#eef0f7`
- Primary: `#2563eb`; Primary gradient (card headers, primary buttons): `#2b8cff → #18dcff` (135deg)
- Active sidebar item gradient: `#5b2be0 → #ee1c7e` (left to right), white text, glow shadow
- Text: heading `#0f172a`, body `#475569`, muted `#94a3b8`
- Success `#10b981`, Warning `#f59e0b`, Danger `#ef4444`, Info `#06b6d4`
- Pastel icon tile backgrounds with saturated gradient icon boxes: purple `#8b5cf6→#a855f7`, blue `#3b82f6→#2563eb`, teal `#14b8a6→#06b6d4`, orange `#f59e0b→#fb923c`, red/pink `#f43f5e→#e11d48`, green `#10b981→#34d399`, yellow `#fde68a`
- Dark mode: supported via toggle in Settings

**Components**
- Pill badges (rounded-full) e.g. "Total ৳0.00" in light blue, "0 payments" in light cyan, "Today ৳0.00" in light orange, "Active" in solid green with white text
- Large rounded buttons (`h-12`, radius `16px`), gradient primary, soft red for destructive
- Inputs: white, `h-12`, radius `16px`, 1px `#e2e8f0` border, focus ring primary
- Stat card: gradient icon tile (56px, radius 16) top-left, UPPERCASE small label, big bold number, muted caption, optional pill
- Floating **support chat bubble** bottom-right (gradient circle with headset icon, small green "online" dot, soft pulsing ring) linking to a Telegram URL from settings
- Mobile drawer sidebar (slide-in, with dim overlay), desktop: fixed 280px sidebar
- Skeleton loaders, empty states with icon + CTA, confirm modal for every destructive action, toast on every action
- Respect safe-area insets; min tap target 44px

---

## 4. ROLES

1. **Guest** — public site, public payment page
2. **User (merchant)** — dashboard (section 6)
3. **Admin / Super admin** — admin panel at `/admin` (section 9)

Seed demo accounts: `merchant@demo.com / merchant123`, `admin@demo.com / admin123`.

---

## 5. PUBLIC WEBSITE

### 5.1 Landing page `/`
- Sticky navbar: logo, How it works, Features, Methods, FAQ, Packages, Docs, Login, Sign up; hamburger on mobile
- Hero (Bangla): headline "নিজের নম্বরে টাকা নিন, *পেমেন্ট ভেরিফাই হোক অটো*", subtext, buttons **Get Started** and **Login**, and **▶ Demo Payment**
- Animated "live demo" card showing an SMS bubble → "SMS ধরা পড়েছে" → "সার্ভারে পাঠানো হচ্ছে" → "TrxID ও টাকা মিলছে" → "✓ পেমেন্ট ভেরিফাইড" (looping CSS/JS animation)
- 3-step "How it works": customer sends money → app reads SMS → auto complete + webhook
- Features grid (6): Auto verify (blocks duplicate TrxID and wrong amount), Payment Links, API & Webhooks, Multiple brands (own logo + API key each), Lightweight app (offline SMS queue, auto upload), You stay in control (block TrxID, cancel old payments)
- Payment methods strip: bKash, Nagad, Rocket, Upay, Binance (draw simple original text/SVG badges, do not use official logos from the web — leave an `assets/methods/` folder with placeholder SVGs the owner can replace)
- FAQ accordion (money does not pass through us; which SMS the app reads — only payment SMS from the four MFS senders; how to take payment without a website; wrong amount behaviour + manual approve)
- Footer: quick links, Telegram support link, social

### 5.2 Other public pages
`/plans` (packages), `/login`, `/register`, `/forgot-password`, `/privacy`, `/terms`, `/docs` (public API docs mirror), `/pay/demo` (demo payment page).

---

## 6. MERCHANT DASHBOARD (`/app/*`)

Sidebar structure (exact grouping and order):

```
MAIN      Dashboard · Payments · Payment Links · SMS Inbox
SETUP     Brands · Devices · Wallets
TOOLS     Developer Docs (external-link icon)
ACCOUNT   Premium Plans · Settings
OTHER     SMS Tester · Blocked TrxID
[ Payment Verify App ]  ← highlighted pill button (purple-pink soft bg) that downloads the APK
```
Top of drawer: logo, user avatar (generated default avatar), name, role "User", three icon buttons (profile, notifications, logout).
Top bar: hamburger, page title, notification bell, avatar.

### 6.1 Dashboard
- "Welcome back, {NAME}! 👋" and subtext "Here is what is happening with your payments today."
- Date pill with calendar icon, e.g. "Friday, 18 December 2026"
- 2-column stat cards: **Wallet Balance** (purple), **Today Completed** (blue, pill "Total ৳x"), **This Month** (teal, month name, pill "N payments"), **Pending Amount** (orange, "Awaiting completion", pill "Today ৳x"), **Unused SMS** (red, "SMS records not used yet")
- Below: area chart "Last 30 days collected", donut "By method", recent payments table (last 10), device status strip (online/offline, last seen, SMS count)

### 6.2 Payments
Searchable/filterable table (status: pending/completed/expired/cancelled/blocked, method, brand, date range, amount), pagination, row drawer with full detail (invoice ID, brand, customer, method, wallet number, TrxID, amount, SMS id, timestamps, webhook delivery log + **Resend webhook**), actions: **Approve manually**, **Cancel**, **Block TrxID**, export CSV.

### 6.3 Payment Links
Create link (brand, title, fixed or open amount, min/max, expiry, success redirect URL, note). List with copy, open, QR code, enable/disable, delete, plus per-link collected total and payment count. Public URL: `/pay/?id={invoiceId}` and `/l/{slug}`.

### 6.4 SMS Inbox
List of all SMS received from devices: sender, raw body, parsed method/TrxID/amount/sender-number, received time, device, status (**Unused / Matched / Ignored / Duplicate**). Filters, search by TrxID, button "Mark ignored", "Re-run matching".

### 6.5 Brands (SETUP)
- Header "My Brands" with count badge and **+ Add new** outlined button
- Brand card: gradient header with index badge and brand name; round avatar (first letter or uploaded logo) overlapping the header; rows for website (globe icon), WhatsApp/contact number (green icon), "N wallets · ৳x collected"; **Brand Key** box (masked like `bk_mzf••••••••••80pc`, eye toggle, copy button, regenerate button with confirm); status pill + active toggle; **Edit Brand** (blue gradient) and **Delete** (red) buttons
- Brand fields: name, logo, website URL, contact number, webhook URL, webhook secret (auto-generated), success URL, cancel URL, payment timeout minutes (default 15), theme colour
- Plan limits control how many brands can be created

### 6.6 Devices (SETUP)
- Header "My Devices" with count and **+ Add new**
- Device card: gradient header with device name, round phone icon, **Device Key** box (`dk_xof••••••••y9je`, reveal/copy), pills: Active, "N SMS", connection line ("No device connected yet" or "Last seen 2 min ago · battery 80% · Android 13"), buttons **Turn off**, **New key**, **Delete**
- **App Setup** card with the 4 steps: (1) install the app on the phone with the SIM, (2) tap Add new → copy the Device Key, (3) in the app paste the Device Key → Active, (4) SMS permission ON · Battery saver OFF · Xiaomi: Autostart ON. Then **Download App** button, version/size/date line (e.g. "v1.0 · 0.4 MB · date" read from admin-uploaded APK metadata), and a copyable "App link (for another phone)".

### 6.7 Wallets (SETUP)
- Top card "Payment Methods": horizontally scrollable method chips with prev/next arrows (bKash, Nagad, Rocket, Upay, Binance Pay); selected chip uses blue-cyan gradient
- Brand selector bar (name of selected brand)
- Setup card with gradient header "bKash Setup for {BRAND}":
  - **Status** select (Active / Inactive)
  - **Active Payment Type** toggles: Personal, Agent, Payment (each can be on/off; each type has its own number field shown when enabled)
  - **Personal bKash Number** (BD phone validation `01XXXXXXXXX`)
  - **Minimum / Maximum Amount** (৳)
  - **Device (phone with this SIM)** select: Any device or a specific device
  - **Save Settings** button
- Below: "Wallets of {BRAND}" list with each wallet (method, type, number, limits, device, active toggle, edit, delete)
- Binance Pay wallet: Binance Pay ID + note; verification mode "manual approve" (Phase 2: optional Binance API key)

### 6.8 Developer Docs
Opens `/docs` (also reachable externally). Full API docs in section 11 with copyable examples in cURL, PHP, Node.js, Python.

### 6.9 Premium Plans
Cards for plans (free trial, monthly, yearly...) with limits (brands, devices, wallets, monthly payments, remove branding, priority support). Buy flow: choose plan → pay via a configurable admin wallet number → submit TrxID → admin approves (or auto-verify through the platform itself). Show current plan, expiry countdown, invoice history.

### 6.10 Settings
Profile, change password, 2FA toggle (UI + TOTP backend optional), notification preferences (email/Telegram), language, theme (light/dark), default payment timeout, IP allow-list for API, delete account.

### 6.11 SMS Tester
Paste a raw SMS (or choose a sample for each method), pick method, press **Test**: shows detected sender validity, parsed TrxID, amount, counterparty number, balance, timestamp, and which rule matched. Used to debug parser rules before going live.

### 6.12 Blocked TrxID
Table of blocked TrxIDs (TrxID, reason, date, added by), add single/bulk, unblock. A blocked TrxID can never complete any payment.

---

## 7. HOSTED PAYMENT PAGE (`/pay/?id={invoiceId}`) — design to replicate

Mobile-first, centered card layout, max width 480px on desktop.

1. **Demo banner** (only for demo invoices): dark navy bar, yellow "DEMO" badge, text "এটা শুধু একটা নমুনা পেমেন্ট পেজ", link "← হোম".
2. **Loading screen**: "Loading Secure Payment…", "Connecting to payment gateway…", "256-bit SSL Encrypted Connection" with lock icon.
3. **Header card** (white, radius 32): small brand logo top-left, red circular **✕** (cancel) top-right, large circular brand logo centered, brand name, a "Details" pill button opening a bottom sheet with: amount, merchant, invoice ID, customer, created time.
4. **Cancel confirm modal**: "Cancel Payment? Are you sure you want to cancel this payment? It will not be processed." buttons **No, Continue** / **Yes, Cancel** → redirects to the brand cancel URL.
5. **Tabs** (pill chips): `Mobile Banking` (default, blue filled), `International`, `UPI India` (rupee icon).
6. **Method grid** (2 columns of white cards ~100px tall): logo centered, small top-right blue badge **PERSONAL** / **PAYMENT** / **AGENT** showing the wallet type. Only methods the merchant enabled appear. Selected card gets a blue border + check.
7. **Sticky bottom bar**: big pill button **"Pay 500 BDT"** (light blue disabled state until a method is chosen, then primary gradient).
8. After choosing a method → **Payment instruction step**:
   - Amount (large, `৳500.00`), countdown **"সময় বাকি mm:ss"** (turns red < 60s), merchant name, invoice ID (monospace, copy), customer name
   - Wallet number in a big copy box with the wallet type label and a clear instruction list in Bangla: open the app → Send Money/Cash Out/Payment → enter this number → enter **exact** amount → complete → copy the TrxID
   - Inputs: **TrxID** (required, uppercase, 8–12 alphanumeric), optional sender number
   - Button **Verify Payment**
   - Live status polling every 3 seconds: *Waiting for payment* → *Matching* → ✓ **Payment Verified** (success animation + auto redirect in 5s to success URL with `?invoice=&status=completed`)
   - Failure states: wrong amount (shows expected vs received), duplicate/used TrxID, blocked TrxID, expired (timer ended), with retry action
9. Footer: "Powered by PayNest" (removable on premium plans).

The invoice is created via API (section 11) or via a Payment Link. Customers never need an account.

---

## 8. MATCHING & VERIFICATION ENGINE (backend core)

1. **Device uploads SMS** (`POST /api/v1/device/sms`) with: `sender`, `body`, `received_at`, `sim_slot`, `sms_hash`.
2. **Sender whitelist** per method (configurable in admin, defaults): bKash → `bKash`; Nagad → `NAGAD`; Rocket → `16216`; Upay → `Upay`. SMS from any other sender is stored as *Ignored* and is NOT parsed.
3. **Parser rules** are data, not hard-coded: stored in a `parser_rules` table (method, regex, group mappings, version) editable from Admin so format changes do not need a redeploy. Seed sensible default regexes for typical "You have received Tk X from NUMBER … TrxID XXXXXXXXXX" style messages for each method, with unit tests.
4. Extract: `trx_id`, `amount`, `counterparty_number`, `balance` (if present), `timestamp`.
5. **De-duplication:** `sms_hash` unique per device; `trx_id` unique per method globally. A second SMS with a used TrxID is marked *Duplicate*.
6. **Match** against open invoices of the brand that owns that wallet: same method, `amount` exactly equal, status pending, not expired, and (if the customer entered a sender number) counterparty matches. Then customer-submitted TrxID must equal the SMS TrxID.
7. On success: invoice → `completed`, SMS → `Matched`, wallet balance/collected totals update, **webhook** queued.
8. If the SMS arrives before the customer submits the TrxID, keep it *Unused* for up to 24h and match when the customer submits.
9. Wrong amount → invoice stays pending with reason `amount_mismatch`; admin/user can **Approve manually**.
10. **Blocked TrxID** list is checked first.
11. **Webhook**: HMAC-SHA256 signature header `X-Signature` (`sha256=` + hex of body signed with the brand's webhook secret) + `X-Timestamp`; retries with exponential backoff (1m, 5m, 30m, 2h, 12h), manual resend; delivery log kept.

### Anti-fraud (required)
- Every device request is signed: header `X-Device-Key` + `X-Signature` = HMAC-SHA256(body + timestamp, device_secret); reject if timestamp skew > 5 min; nonce replay protection
- Rate limits on device and public endpoints; lock an invoice after 5 wrong TrxID attempts
- Never trust the amount or status sent from the browser — status is decided only by the server matching an uploaded SMS
- Optional extra verification: SMS `received_at` must be after invoice `created_at`
- Mask TrxIDs and phone numbers in logs

---

## 9. ADMIN PANEL (`/admin`, separate layout)

- **Dashboard:** total users, active devices, today/total payments, volume, plan revenue, signups chart, failed webhooks, pending plan approvals
- **Users:** list/search, view, edit, suspend/activate, impersonate, assign/extend plan, reset password, view their brands/devices/wallets
- **Plans:** CRUD (name, price, duration, limits for brands/devices/wallets/monthly payments, remove-branding flag, features, popular flag, sort, active)
- **Plan Orders:** approve/reject with TrxID proof
- **Payments & SMS (global):** filters, export
- **Parser Rules:** CRUD + built-in tester (same as SMS Tester) + version history + enable/disable
- **Sender Whitelist & Methods:** enable/disable methods, edit labels/logos, sender IDs
- **Blocked TrxID (global)**
- **App Release:** upload APK metadata (version, size, changelog, mandatory flag, download URL), force-update flag consumed by the app
- **Blogs/Pages/FAQ:** edit landing texts, FAQ, privacy, terms
- **Settings:** brand name, logo/favicon, colors, support Telegram link, SMTP, maintenance mode, registration on/off, default plan, default payment timeout
- **Admin users & roles** with permission checkboxes; **Audit log**

---

## 10. DATABASE (SQL, in `/backend/db/schema.sql`)

Tables: `users`, `plans`, `subscriptions`, `plan_orders`, `brands`(brand_key, webhook_url, webhook_secret…), `devices`(device_key, secret, last_seen, battery, app_version), `wallets`(brand_id, method, type, number, min, max, device_id, active), `invoices`(public_id, brand_id, amount, currency, customer_name, customer_ref, method, wallet_id, status, trx_id, expires_at, completed_at, metadata_json, source = api|link), `payment_links`, `sms_messages`(device_id, sender, body, sms_hash, method, trx_id, amount, counterparty, received_at, status, matched_invoice_id), `parser_rules`, `blocked_trx`, `webhook_deliveries`, `notifications`, `tickets`, `audit_logs`, `settings`, `app_releases`. Add indexes on `trx_id`, `status`, `brand_id`, `created_at`, unique constraints as described in section 8.

---

## 11. PUBLIC API (`/api/v1`, auth header `X-Brand-Key: bk_...`)

- `POST /invoices` — body: `{ amount, currency:"BDT", customer_name, customer_ref, order_id, success_url, cancel_url, webhook_url?, metadata? }` → `{ invoice_id, payment_url, expires_at }`
- `GET  /invoices/{id}` — status, amount, trx_id, method, completed_at
- `POST /invoices/{id}/verify` — `{ trx_id }` (server-side verification trigger)
- `POST /invoices/{id}/cancel`
- Webhook payload to merchant: `{ event:"payment.completed", invoice_id, order_id, amount, currency, method, trx_id, customer_ref, completed_at }` with signature headers (section 8)
- Device endpoints: `POST /device/register`, `POST /device/heartbeat`, `POST /device/sms`, `GET /device/config` (returns whitelist senders, min app version)
- Errors use `{ error: { code, message } }` with documented codes.

Docs page must include working copyable examples (cURL, PHP, Node.js, Python) and a ready WordPress/WooCommerce plugin skeleton and a generic PHP checkout example in `/examples`.

---

## 12. ANDROID APP — "PayNest Verify" (target APK ≤ 500 KB)

**Why it can be tiny:** write it as plain native Android with only framework APIs.

Requirements:
- Language: Kotlin (or Java), `minSdk 23`, `targetSdk 34`
- **Do not use**: Jetpack Compose, AppCompat, Material Components, ConstraintLayout, Fragment/ViewModel libs, Retrofit/OkHttp, Gson/Moshi, Glide, Firebase, WorkManager, Room, coroutines library. Use only: `android.app.Activity`, platform `View`s with a simple programmatic or XML layout, `HttpsURLConnection`, `org.json`, `SharedPreferences`/`SQLiteOpenHelper`, `BroadcastReceiver`, `JobScheduler`/`AlarmManager`, `ForegroundService` (minimal)
- Build config: `minifyEnabled true`, `shrinkResources true`, R8 full mode, `vectorDrawables` only (no PNGs), a single launcher icon as vector/adaptive, `resConfigs "en"`, no unused resources, `debuggable false`
- Output a **release APK**, signed with a keystore generation script; write `android-app/BUILD.md` with exact `gradlew assembleRelease` steps and the expected size

Screens (single Activity with simple views):
1. **Setup**: field "Device Key" (paste), **Active** button, server URL (default from build config), status line (connected / last upload time / queued count)
2. **Status**: toggle ON/OFF, counters (sent, queued, failed), last 20 SMS list (masked), **Send test** button, **Battery & Autostart help** button (deep links to battery optimisation settings; Xiaomi autostart guide)

Behaviour:
- `RECEIVE_SMS` permission (and `READ_SMS` only if truly needed for the history sync; prefer `RECEIVE_SMS` only). `BroadcastReceiver` on `SMS_RECEIVED` with high priority
- **Filter on-device:** only SMS whose sender is in the whitelist from `/device/config` are uploaded. All other SMS never leave the phone (show this clearly in the app and on the setup page)
- Local queue in SQLite; upload with signed request (HMAC-SHA256 of body + timestamp using the device secret); retry with exponential backoff; flush queue on network change (`ConnectivityManager.NetworkCallback`) and on boot (`BOOT_COMPLETED`)
- Heartbeat every 15 min (battery %, app version, queue size)
- Handle multi-part SMS concatenation and dual SIM (`sim_slot`)
- Show an ongoing low-priority notification only if the OS requires a foreground service
- First-run consent screen explaining exactly what is read and sent, with a link to the privacy policy; "Stop and delete data" button
- Check `min_app_version` from config and show an update prompt

---

## 13. SECURITY, PRIVACY & COMPLIANCE (required)

- Hash passwords with bcrypt; store API/device secrets hashed where possible, show full secret only once on creation (afterwards masked with an explicit reveal+re-auth for display of the brand key)
- CSRF protection for cookie auth, strict CORS, helmet headers, input validation everywhere, parameterised SQL only
- Confirm modal + audit log entry for destructive actions
- Privacy Policy and Terms pages must state: only payment SMS from whitelisted senders are processed; no OTP or personal SMS are uploaded; merchants are responsible for complying with the terms of their mobile financial service provider and local law (personal accounts may not be permitted for commercial use by some providers — show a clear warning in the Wallets page when "Personal" type is enabled)
- Do not store full raw SMS beyond the retention period (configurable, default 90 days) and mask phone numbers in lists

---

## 14. QUALITY BAR

- TypeScript strict mode, ESLint, consistent folder structure:
  - `src/{components,pages,layouts,hooks,services,store,types,utils,i18n,config}`
  - `backend/{src,db,tests}`, `android-app/`, `examples/`
- Reusable UI kit: Button, Input, Select, Toggle, Modal, Drawer, Table, Badge, Card, Tabs, StatCard, CopyBox, SecretBox, EmptyState, Skeleton
- Full form validation with friendly Bangla/English messages
- No console errors, accessible labels, keyboard navigation
- Unit tests for the SMS parser and matching engine (at least 15 cases: valid, wrong amount, duplicate, expired, blocked, spoofed sender, out-of-order arrival)
- Seed script producing realistic demo data (users, brands, wallets, 60 payments, 40 SMS)
- `README.md` with setup (`npm install && npm run dev`, backend start, env variables), deployment notes (VPS + Nginx + PM2), and the endpoint map

---

## 15. SAMPLE DATA FOR THE SMS TESTER (illustrative only — real formats may differ; parser rules must remain editable)

- bKash: `You have received Tk 840.00 from 017XXXXXXXX. Fee Tk 0.00. Balance Tk 1,240.50. TrxID DK4XXXXXXX at 18/12/2026 10:33`
- Nagad: `Money Received. Amount: Tk 500.00 Sender: 018XXXXXXXX Ref: N/A TxnID: 7XXXXXXX Balance: Tk 700.00 18/12/2026 10:35`
- Rocket: `Tk500.00 received from A/C: 017XXXXXXXX-X Fee: Tk0, Your A/C Balance: Tk700.00 TxnId: 12XXXXXXXX 18/12/26 10:40`
- Upay: `You have received Tk 500.00 from 019XXXXXXXX. TrxID UP5XXXXXXX. Balance Tk 900.00`

---

## 16. BUILD ORDER (follow these phases; after each phase make sure it runs)

1. **Phase 1 — Frontend shell:** design system, layouts, i18n, public landing page, auth pages, mock API layer with seed data
2. **Phase 2 — Merchant dashboard:** all pages in section 6
3. **Phase 3 — Hosted payment page:** full flow in section 7 incl. demo mode
4. **Phase 4 — Backend:** schema, auth, brands/devices/wallets, invoices API, matching engine, webhooks, tests
5. **Phase 5 — Admin panel**
6. **Phase 6 — Android app + BUILD.md**
7. **Phase 7 — Docs page, examples (PHP/WordPress), README, final polish**

Deliver every file with its full contents. Do not abbreviate with "…" or "rest of the code".
