# ADMIN PANEL v2 + PLATFORM UPGRADE — Addendum to PROJECT_SPEC.md

> **Instruction to the AI (Google AI Studio):** This file is an **update** to the existing project described in `PROJECT_SPEC.md`. Read both. This file **replaces section 9 (Admin Panel)** of the original spec and **adds new modules**. Keep the same stack, design system, brand constants and folder structure.
>
> **Critical rule:** The old admin panel only displayed static pages. In this update **every admin page must be fully functional end-to-end**: working UI → `src/services/api.ts` → real backend endpoint in `/backend` → database table. No placeholder pages, no fake buttons, no TODOs. Every list needs search, filters, pagination, sorting, bulk actions and CSV export. Every create/edit/delete needs validation, a confirmation modal for destructive actions, a toast, and an audit-log entry.
>
> Build in the phases listed in section 14. If output is too long, continue when I say "continue".

Terminology: "merchant" = "user" = a customer of this platform who buys a plan. "Admin" = the platform owner/staff.

---

## 1. ADMIN LAYOUT & NAVIGATION

Route prefix `/admin`. Desktop: fixed left sidebar (collapsible) + top bar with global search (users, invoices, TrxIDs, SMS), notification bell, quick-add menu, theme toggle, admin avatar. Mobile: drawer. Same design system as the merchant dashboard (rounded cards, gradient headers) but with a distinct darker-indigo sidebar so it is obvious it is the admin area.

Sidebar groups:

```
OVERVIEW        Dashboard · Analytics & Reports · System Health
USERS & PLANS   Users · Subscriptions · Plans · Plan Orders · Coupons · Affiliates
PAYMENTS        Platform Gateway · Platform Invoices · All Merchant Payments · SMS Messages · Blocked TrxID · Refund/Dispute Requests
DEVICES         Devices Monitor · App Releases
SECURITY        Fraud & Risk Center · IP/Number Blocklist · Admin Users & Roles · Audit Logs · Login History
MARKETING       SEO Tools · Blogs · Pages & Landing Content · Announcements · Email & SMS Campaigns · Notifications
SUPPORT         Tickets · Live Chat Settings · FAQ & Testimonials
SYSTEM          Settings · Parser Rules · Methods & Senders · Email Templates · Cron Jobs · Backups · Webhook Monitor · Data Retention
```

Permission system: every menu item and every action maps to a permission key (e.g. `users.view`, `users.suspend`, `plans.edit`, `gateway.edit`, `seo.edit`). Roles: Super Admin (all), Manager, Support, Finance, Content/SEO — plus custom roles with a permission checkbox matrix. Hide what the role cannot access and enforce it on the backend.

---

## 2. ADMIN DASHBOARD

- KPI cards: Total users, New users (today/7d/30d), Active subscriptions, Expiring in 7 days, **MRR**, Revenue today / this month / all-time, Merchant payments processed (count + volume), Online devices vs offline, Pending plan orders, Open tickets, Failed webhooks (24h), Flagged payments
- Charts: signups (line), revenue by day (bar), revenue by plan (donut), payment volume by method (stacked), plan distribution, churn vs new subscriptions
- Widgets: latest signups, latest plan orders (with Approve/Reject inline), alerts feed (devices offline > 30 min, repeated TrxID abuse, webhook failure spike, SMTP failure, cron not run), top 10 merchants by volume
- Date-range picker with presets (Today, 7d, 30d, This month, Custom) that drives all widgets

---

## 3. USERS (merchants) — with plan visibility

**Users list** (table, mobile-friendly card view too):
columns: avatar+name, email, phone, **Current Plan (badge)**, **Plan status** (Active / Expired / Trial / None / Cancelled), **Plan expiry date + days left**, brands/devices/wallets used vs limit, total collected, joined date, last login, status (Active/Suspended/Banned).
Filters: plan, plan status, expiring within 3/7/30 days, expired, never purchased, registered date range, verified email, suspended. Search by name/email/phone/brand key/device key/TrxID. Sort by any column. Bulk actions: assign plan, extend days, suspend, send email/notification, export CSV.

**User detail page** (tabs):
1. **Overview** — profile, status, notes (internal admin notes), tags (VIP, risky…), quick actions: Edit, Suspend/Activate, Ban, Reset password, Force logout, **Impersonate (login as user)** with audit log and a visible "You are impersonating" banner, Delete (soft delete)
2. **Plan & Subscription** — current plan, start/expiry, auto-renew, **Assign / Change / Extend / Revoke plan** (with reason field), plan history timeline, usage meters (brands, devices, wallets, monthly payments vs limits), manual override of limits per user
3. **Brands / Wallets / Devices** — read + admin edit/disable
4. **Payments & SMS** — their invoices and SMS, with filters
5. **Billing** — plan orders/invoices, receipts, credit balance (admin can add/remove credit), refunds
6. **Activity** — login history (IP, device, location), audit entries, API usage
7. **Tickets & Notes**

---

## 4. SUBSCRIPTIONS & PLANS

### 4.1 Subscriptions page
Global table of all subscriptions: user, plan, status, started, expires, amount paid, source (self-purchase / admin-assigned / coupon / trial / affiliate reward), auto-renew. Filters (plan, status, expiring soon, source), bulk extend/cancel, export. Summary cards on top: Active, Trial, Expired, Cancelled, MRR, Expiring in 7 days.

### 4.2 Plans (CRUD)
Fields: name, slug, description, price (BDT) with optional USD price, billing period (daily/weekly/monthly/quarterly/half-yearly/yearly/lifetime/custom days), trial days, **limits** (brands, devices, wallets, payments/month, payment links, API requests/min, webhook retries, SMS retention days), **feature flags** (remove "Powered by" branding, custom logo on payment page, priority support, Binance/International tab, multi-device failover, custom domain, advanced analytics), badge text ("Popular"), colour, sort order, visibility (public/hidden/private-link), active toggle, grace period days. Duplicate plan, reorder by drag-and-drop, archive instead of delete when subscribers exist. Show "N subscribers" on each plan; clicking opens the filtered subscribers list.

### 4.3 Plan Orders
Queue of plan purchases (status: pending, awaiting verification, paid, failed, expired, refunded, rejected). Detail drawer: user, plan, amount, coupon, method, TrxID/proof, matched SMS (if auto-verified), timeline. Actions: Approve, Reject (with reason), Refund (mark + credit), Resend receipt. Auto-approval when the platform gateway verifies the payment (section 5).

### 4.4 Lifecycle automation (backend cron, see section 12)
Expire subscriptions at end of grace period → downgrade to Free/None and **enforce limits** (disable extra brands/devices/wallets, never delete data); email/notification reminders at 7, 3, 1 days before expiry and on expiry; renewal reminders with a one-click renew link; upgrade/downgrade with **proration credit**; pause/resume.

### 4.5 Coupons
Code, type (percent/fixed), value, max discount, applicable plans, min amount, usage limit total/per-user, valid from/to, new-users-only, stackable flag, usage report.

### 4.6 Affiliates / Referrals
Each user gets a referral code/link. Admin configures commission (percent or fixed, first purchase only or recurring), minimum payout, payout methods. Pages: affiliate list, referral tracking, commission ledger, payout requests (approve/reject/mark paid), fraud checks (same IP/device self-referral flag).

---

## 5. PLATFORM PAYMENT GATEWAY (so merchants can buy plans)

The admin needs the same capability merchants have: receive money on their own wallets and verify it automatically. Implement it by **dog-fooding the engine**: create a special system brand (`is_system=true`, hidden from merchants) owned by the admin, with its own wallets and devices. Plan purchases create **invoices on that system brand** and use the **same hosted payment page** (`/pay/?id=`). On `payment.completed` the backend internally activates/renews the subscription (no external webhook needed, but also fire the normal webhook log for visibility).

**Admin page: Platform Gateway**
- **Wallets** tab: add/edit/disable the admin's receiving wallets per method (bKash Personal/Agent/Payment, Nagad, Rocket, Upay, Binance Pay ID, optional bank transfer details) with number, display label, min/max, assigned admin device, priority and daily limit. Rotation option: round-robin or random among active wallets of the same method to spread load.
- **Devices** tab: admin's own SMS devices (same device-key flow) with online status.
- **Payment modes** (toggle each): *Auto-verify via SMS* (default), *Manual verification* (user submits TrxID + optional screenshot, admin approves in Plan Orders), *Wallet credit* (user tops up credit, pays plans from credit).
- **Checkout settings**: invoice expiry minutes, allowed methods, instructions text (Bangla/English), tax/VAT percent and display, currency, invoice number format (`INV-{YYYY}{MM}-{SEQ}`), company details printed on invoices (name, address, BIN/TIN, logo).
- **Test mode** with a "simulate payment" button (only in non-production env).
- **Platform Invoices page**: list of all invoices generated for plan purchases, PDF/HTML receipt download, resend email.

**Merchant side (update to Premium Plans page):** "Buy / Renew / Upgrade" opens an order summary (plan, period, coupon field, tax, total, credit balance toggle) → creates a platform invoice → redirects to the hosted payment page → on success shows a success screen, activates the plan instantly, emails the receipt, and shows the plan in the sidebar badge. Handle: pending-too-long reminders, expired invoice → "create new payment", wrong amount → manual review flow.

---

## 6. SEO TOOLS (Admin → Marketing → SEO Tools)

Because this is a React SPA, implement SEO properly:
- Use `react-helmet-async` for runtime meta tags **and** add a lightweight **prerender/SSR layer** for crawlers: either `vite-plugin-ssr`/`vite-ssg` for public pages or an Express middleware that detects bots and serves HTML with correct meta tags, JSON-LD and content. Document the choice in README.
- Provide `/sitemap.xml` and `/robots.txt` generated dynamically from the database settings.

**SEO Tools module — tabs:**
1. **Global SEO**: site title template (`%page% | %site%`), default meta description, default OG image, Twitter card settings, favicon/touch icons, default robots meta, canonical domain (www/non-www, https enforce), site language and **hreflang** (bn / en).
2. **Page SEO editor**: list every public page (landing, plans, docs, blogs, privacy, terms, demo) + custom pages. For each: SEO title (with live character counter and SERP preview for desktop/mobile), meta description (counter + preview), slug, canonical URL, robots (index/noindex, follow/nofollow), OG title/description/image (with upload and a social card preview), Twitter card, focus keyword, schema type.
3. **SEO Score checker**: per page and per blog post, run rules and show a score out of 100 with pass/fail list: title length, description length, focus keyword in title/H1/first paragraph/URL, single H1, heading hierarchy, image alt text, internal/external links, word count, readability, canonical present, OG image present, page speed hints. Show "Fix" links.
4. **Sitemap manager**: auto-generated, include/exclude pages, priority and changefreq per page, last-modified auto, "Ping search engines / submit to Search Console" instructions, sitemap preview.
5. **Robots.txt editor** with validation and presets.
6. **Structured data (JSON-LD)**: toggles/templates for Organization, WebSite + SearchAction, SoftwareApplication (the Android app), FAQPage (auto from FAQ module), Article (blogs), BreadcrumbList, Product/Offer (plans). Live preview + copy + validation hints.
7. **Redirect manager**: 301/302 rules (source → target), import/export CSV, hit counter, loop detection.
8. **404 monitor**: log of missing URLs with hit counts and a one-click "Create redirect".
9. **Tracking & verification codes**: Google Analytics 4 ID, Google Tag Manager ID, Google Search Console and Bing verification meta, Facebook Pixel ID, TikTok Pixel, custom header/footer scripts (admin-only, sanitised warning). Cookie-consent banner toggle with text editor.
10. **Keyword tracker** (manual entries): keyword, target page, current rank (admin enters), history chart.
11. **Blog SEO**: blog editor gets the same SEO panel (slug, meta, OG, schema, score) + reading time, categories, tags, related posts, scheduled publishing, author box.
12. **Image SEO**: media library with alt-text and title fields, bulk alt editor, WebP conversion on upload, lazy loading, size warnings.
13. **Social share image generator**: auto-create OG images (title + logo on brand gradient) via `<canvas>` or server-side SVG→PNG.
14. **Site audit**: one-click crawl of public pages checking broken links, missing meta, duplicate titles/descriptions, noindex pages, slow assets; export report.

---

## 7. CONTENT & MARKETING

- **Pages & Landing Content (CMS):** edit every landing section (hero text/CTA, features, steps, methods strip, FAQ, pricing section visibility, footer links) from admin; reorder sections; Bangla/English fields; preview before publish; revision history with restore.
- **Blogs:** rich text editor (headings, images, code blocks, tables, embeds), categories, tags, featured image, SEO panel, draft/scheduled/published, comments toggle.
- **FAQ & Testimonials:** CRUD, reorder, show/hide, FAQ feeds JSON-LD.
- **Announcements/Banners:** top bar banner or dashboard popup for all users or a plan segment, with start/end date, colour, link, dismissible.
- **Email & SMS campaigns:** audience segment builder (plan, status, expiry window, joined date, usage level), template with variables (`{name}`, `{plan}`, `{expiry}`), send now/schedule, delivery stats; channels: email (SMTP), in-app notification, Telegram bot broadcast (optional), SMS gateway (optional, configurable).
- **Notifications:** system for in-app notifications with types and read state; admin can push to one/all.
- **Email Templates:** welcome, verify email, password reset, plan purchased, plan expiring, plan expired, payment received, ticket reply, device offline — editable (HTML + plain), variables list, test-send button.

---

## 8. SUPPORT

- **Tickets:** user creates, admin replies (attachments), assign to staff, priority, category, status (open/pending/solved/closed), internal notes, canned replies, SLA timer, email notification both ways, satisfaction rating.
- **Live Chat Settings:** configure the floating support bubble: Telegram/WhatsApp/Messenger link, online hours, offline message, show/hide per page.

---

## 9. SECURITY, FRAUD & RISK

- **Fraud & Risk Center:** feed of flagged events with score and reason: repeated wrong TrxID attempts, same TrxID tried across brands, amount-mismatch bursts, SMS from unknown sender hitting the endpoint, unusual device IP/location change, invoice created from blocked IP, rapid account creation from one IP/device. Actions: dismiss, block TrxID, block IP/number, suspend user.
- **Blocklist:** IPs, CIDR ranges, phone numbers, emails, domains, device fingerprints; used by registration, login, invoice creation and payment submission.
- **Admin Users & Roles:** CRUD, role matrix, enforce 2FA (TOTP) for admins, session list with revoke, login history, IP allow-list for admin area, password policy.
- **Audit Logs:** immutable log of every admin/user sensitive action (who, what, before/after JSON diff, IP, time), filter + export.
- **Login History** for users and admins.
- Rate limiting config per endpoint group editable in Settings; CAPTCHA toggle (Cloudflare Turnstile/hCaptcha site key fields) on register/login/forgot-password.

---

## 10. DEVICES & SYSTEM MONITORING

- **Devices Monitor:** all devices of all users: owner, online/offline, last seen, battery, app version, queue size, SMS today, failures; auto-alert (email/notification to owner **and** admin) when offline longer than a configurable threshold; remote actions: disable device, rotate key, force "update required".
- **App Releases:** upload APK file or URL, version, version code, size (auto-detected), changelog, mandatory-update flag, min supported version, SHA-256 checksum shown on the download page.
- **Webhook Monitor:** global delivery log, success rate, slowest endpoints, bulk retry failed.
- **System Health:** DB size, queue backlog, last cron runs and durations, error rate, memory/CPU (basic), storage, SMTP test, backend version; downloadable error log viewer.
- **Cron Jobs page:** list of scheduled jobs (expire invoices, expire subscriptions, send reminders, retry webhooks, device-offline checks, retention cleanup, sitemap refresh, backup) with last run/next run/status and a **Run now** button.
- **Backups:** manual and scheduled DB backup (download `.sqlite`/SQL dump), restore instructions, retention count.
- **Data Retention:** configure SMS retention days, log retention, soft-delete purge.

---

## 11. ANALYTICS & REPORTS

- Revenue report (by day/plan/method/coupon), MRR/ARR, ARPU, churn rate, renewal rate, trial→paid conversion, cohort retention table
- Merchant payment analytics: volume, success rate, average completion time, top methods, peak hours heatmap
- Funnel: visitors → signups → brand created → device connected → first payment → plan purchased (use event tracking table `events`)
- Export any report as CSV/PDF; scheduled weekly email report to admins

---

## 12. SETTINGS (expanded)

General (site name, logo, favicon, colours, timezone `Asia/Dhaka`, default language, currency BDT, date format) · Registration (open/closed, email verification required, default plan, trial days, disposable-email blocking) · Payment timeout defaults · Support links · SMTP + test · Telegram bot token · Storage (local/S3-compatible) · Legal pages (versioned; user must re-accept on change) · Maintenance mode with custom message and admin bypass · Feature flags (enable/disable International tab, UPI tab, affiliates, coupons, blog) · Custom CSS/JS (admin only) · Danger zone (reset demo data in non-production).

---

## 13. BACKEND ADDITIONS

**New/changed tables:** `subscriptions`, `plan_history`, `plan_orders`, `platform_invoices`, `platform_wallets`, `coupons`, `coupon_redemptions`, `credits_ledger`, `affiliates`, `referrals`, `commissions`, `payout_requests`, `roles`, `permissions`, `role_permissions`, `admin_sessions`, `login_history`, `audit_logs` (before/after JSON), `flags` (fraud events), `blocklist`, `seo_pages`, `seo_settings`, `redirects`, `not_found_log`, `keywords`, `media`, `blogs`, `blog_categories`, `site_content` (versioned), `announcements`, `campaigns`, `campaign_logs`, `email_templates`, `notifications`, `tickets`, `ticket_messages`, `events`, `cron_runs`, `backups`, `settings` (key/value, typed), add `is_system` to `brands`, add limits-override JSON to `users`.

**Core endpoints** (all under `/api/v1/admin/*`, RBAC-protected, paginated, filterable): users, subscriptions, plans, plan-orders, coupons, affiliates, platform-gateway (wallets/devices/settings), platform-invoices, payments, sms, devices, app-releases, fraud, blocklist, roles, admins, audit, seo (pages, settings, sitemap, robots, redirects, 404, keywords, audit, score), blogs, content, announcements, campaigns, templates, tickets, cron, backups, health, analytics, settings.
**Public/merchant endpoints:** `GET /plans`, `POST /billing/orders` (creates platform invoice), `GET /billing/orders/:id`, `POST /billing/coupon/validate`, `GET /billing/subscription`, `POST /billing/cancel`, referral endpoints, `GET /sitemap.xml`, `GET /robots.txt`.

**Entitlement enforcement:** a single backend middleware `enforcePlanLimits(resource)` used by brand/device/wallet/payment-link/invoice creation endpoints; return clear errors (`PLAN_LIMIT_REACHED`, `PLAN_EXPIRED`) that the frontend turns into an upgrade prompt.

**Cron (node-cron):** expire invoices (every minute), expire subscriptions + grace (hourly), reminder emails (daily), webhook retries (every minute), device-offline check (every 5 min), retention cleanup (daily), sitemap refresh (daily), backup (daily).

---

## 14. BUILD ORDER

1. **Phase A:** RBAC + admin layout + sidebar + audit log infrastructure + settings
2. **Phase B:** Users list/detail with plan columns, filters, assign/extend/revoke plan; Subscriptions; Plans CRUD; entitlement middleware
3. **Phase C:** Platform Gateway (wallets, devices, modes), plan purchase flow on merchant side, Plan Orders, platform invoices/receipts, coupons
4. **Phase D:** Dashboard, analytics & reports, devices monitor, webhook monitor, system health, cron, backups
5. **Phase E:** SEO Tools (all tabs) + prerender layer + sitemap/robots + redirects + 404 monitor + blogs SEO
6. **Phase F:** Content CMS, announcements, campaigns, email templates, notifications, tickets, live-chat settings
7. **Phase G:** Fraud center, blocklist, affiliates, admin 2FA, login history
8. **Phase H:** Seed data for all new modules (20+ users on different plans, orders, coupons, SEO pages, tickets), tests, README update

## 15. ACCEPTANCE CHECKLIST (verify before finishing)

- [ ] Admin can see every user with plan name, status and expiry in the Users table and filter by plan
- [ ] Admin can assign/extend/revoke a plan for any user and the user's limits change immediately
- [ ] Admin can add wallets/devices in Platform Gateway; a merchant can buy a plan through the hosted payment page; the plan activates automatically after SMS verification; receipt email and invoice are generated
- [ ] Expired plans are downgraded by cron and extra brands/devices are disabled (not deleted)
- [ ] Every SEO tab works and changes appear in the rendered HTML meta tags, `/sitemap.xml` and `/robots.txt`
- [ ] Role-restricted staff cannot open or call endpoints they lack permission for
- [ ] Every destructive action asks for confirmation and writes an audit log
- [ ] No page shows static/fake data when the real backend is running
- [ ] Mobile layout works for all admin pages
- [ ] `npm run build` passes with zero TypeScript errors

Deliver all files with full contents. Do not abbreviate with "…" or "rest of the code".
