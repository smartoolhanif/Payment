import { createSeedDatabase, type MockDatabase, type MockUserRecord } from './seed';
import { ALL_PERMISSION_KEYS, PERMISSIONS } from '../config/permissions';
import type {
  AdminDashboardData,
  AdminAnalyticsData,
  AdminDeviceRow,
  AdminGlobalSearchResult,
  AdminSecurityPolicy,
  AdminSession,
  AdminTotpSetup,
  AdminUserDetail,
  AdminUserRow,
  AdminWebhookRow,
  AffiliateRecord,
  AffiliateSettings,
  AnnouncementItem,
  AppRelease,
  AuditLog,
  AuthSession,
  BackupRecord,
  BlockedTrx,
  BlocklistItem,
  BlocklistType,
  BlogCategory,
  BlogPost,
  Brand,
  CampaignItem,
  CommissionRecord,
  Coupon,
  CouponRedemption,
  CreditLedgerEntry,
  CronJobDef,
  CronRun,
  Device,
  EmailTemplateItem,
  FaqItem,
  FraudFlagItem,
  Invoice,
  LimitsOverride,
  LiveChatSettings,
  LoginHistoryItem,
  MediaAsset,
  NotFoundLogItem,
  NotificationItem,
  ParserRule,
  PaymentLink,
  PaymentMethod,
  PayoutRequestRecord,
  PermissionDef,
  Plan,
  PlanHistoryEntry,
  PlanOrder,
  PlatformGatewaySettings,
  PlatformInvoice,
  PlatformWallet,
  RedirectRule,
  ReferralRecord,
  RoleRecord,
  SeoKeyword,
  SeoPageRecord,
  SeoSettings,
  SiteContentData,
  SiteContentRevision,
  SiteSettings,
  SmsMessage,
  SubscriptionRecord,
  SubscriptionStatus,
  SupportTicket,
  SystemErrorLog,
  TestimonialItem,
  User,
  Wallet,
  WebhookDelivery,
} from '../types';
import { randomKey } from '../utils/format';

const DB_KEY = 'paynest_mock_db_v1';
const USE_MOCK = (import.meta.env.VITE_USE_MOCK ?? 'true') !== 'false';
const API_BASE = (import.meta.env.VITE_API_BASE ?? import.meta.env.VITE_API_BASE_URL ?? '/api/v1') as string;

function loadDb(): MockDatabase {
  const seeded = createSeedDatabase();
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<MockDatabase>;
      // Schema-safe backfill for existing localStorage snapshots
      const merged: MockDatabase = {
        ...seeded,
        ...parsed,
        roles: parsed.roles && parsed.roles.length > 0 ? parsed.roles : seeded.roles,
        adminSessions: parsed.adminSessions ?? seeded.adminSessions,
        loginHistory: parsed.loginHistory ?? seeded.loginHistory,
        platformWallets: parsed.platformWallets ?? seeded.platformWallets,
        platformGatewaySettings: { ...seeded.platformGatewaySettings, ...(parsed.platformGatewaySettings ?? {}) },
        platformInvoices: parsed.platformInvoices ?? seeded.platformInvoices,
        coupons: parsed.coupons ?? seeded.coupons,
        couponRedemptions: parsed.couponRedemptions ?? seeded.couponRedemptions,
        subscriptions: parsed.subscriptions ?? seeded.subscriptions,
        planHistory: parsed.planHistory ?? seeded.planHistory,
        creditsLedger: parsed.creditsLedger ?? seeded.creditsLedger,
        cronRuns: parsed.cronRuns ?? seeded.cronRuns,
        backups: parsed.backups ?? seeded.backups,
        systemErrorLogs: parsed.systemErrorLogs ?? seeded.systemErrorLogs,
        seoSettings: { ...seeded.seoSettings, ...(parsed.seoSettings ?? {}) },
        seoPages: parsed.seoPages ?? seeded.seoPages,
        redirects: parsed.redirects ?? seeded.redirects,
        notFoundLogs: parsed.notFoundLogs ?? seeded.notFoundLogs,
        seoKeywords: parsed.seoKeywords ?? seeded.seoKeywords,
        mediaAssets: parsed.mediaAssets ?? seeded.mediaAssets,
        blogCategories: parsed.blogCategories ?? seeded.blogCategories,
        blogs: parsed.blogs ?? seeded.blogs,
        contentRevisions: parsed.contentRevisions ?? seeded.contentRevisions,
        announcements: parsed.announcements ?? seeded.announcements,
        campaigns: parsed.campaigns ?? seeded.campaigns,
        emailTemplates: parsed.emailTemplates ?? seeded.emailTemplates,
        tickets: parsed.tickets ?? seeded.tickets,
        liveChatSettings: { ...seeded.liveChatSettings, ...(parsed.liveChatSettings ?? {}) },
        testimonials: parsed.testimonials ?? seeded.testimonials,
        fraudFlags: parsed.fraudFlags ?? seeded.fraudFlags,
        blocklist: parsed.blocklist ?? seeded.blocklist,
        affiliateSettings: { ...seeded.affiliateSettings, ...(parsed.affiliateSettings ?? {}) },
        affiliates: parsed.affiliates ?? seeded.affiliates,
        referrals: parsed.referrals ?? seeded.referrals,
        commissions: parsed.commissions ?? seeded.commissions,
        payoutRequests: parsed.payoutRequests ?? seeded.payoutRequests,
        securityPolicy: { ...seeded.securityPolicy, ...(parsed.securityPolicy ?? {}) },
        settings: { ...seeded.settings, ...(parsed.settings ?? {}) },
      };
      // Backfill new seeded merchants once if snapshot predates Phase B
      const existingIds = new Set(merged.users.map((u) => u.id));
      for (const su of seeded.users) {
        if (!existingIds.has(su.id) && su.id.startsWith('usr_m_')) {
          merged.users.push(su);
        }
      }
      // Backfill extended plan defaults
      merged.plans = merged.plans.map((p) => {
        const sp = seeded.plans.find((x) => x.id === p.id);
        return {
          ...(sp ?? {}),
          ...p,
          visibility: p.visibility ?? 'public',
          archived: p.archived ?? false,
          gracePeriodDays: p.gracePeriodDays ?? 3,
          maxPaymentLinks: p.maxPaymentLinks ?? 10,
          apiRpm: p.apiRpm ?? 60,
          webhookRetries: p.webhookRetries ?? 3,
          smsRetentionDays: p.smsRetentionDays ?? 90,
        };
      });
      // Ensure seeded super_admin always retains full permissions
      merged.users = merged.users.map((u) =>
        u.role === 'super_admin' && (!u.permissions || u.permissions.length === 0)
          ? { ...u, roleId: u.roleId ?? 'role_super_admin', roleName: u.roleName ?? 'Super Admin', permissions: ALL_PERMISSION_KEYS }
          : u,
      );
      return merged;
    }
  } catch {
    // fallback to seed
  }
  saveDb(seeded);
  return seeded;
}

function saveDb(db: MockDatabase): void {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch {
    // ignore quota errors
  }
}

function stripPassword(record: MockUserRecord): User {
  const { passwordHash: _ignored, ...rest } = record;
  return rest;
}

function apiError(code: string, message: string): never {
  throw { error: { code, message } };
}

async function delay(ms = 140): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function httpRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw data ?? { error: { code: 'HTTP_ERROR', message: res.statusText } };
  }
  return data as T;
}

function pushAudit(
  db: MockDatabase,
  actor: string,
  action: string,
  target: string,
  extra?: { before?: unknown; after?: unknown; actorRole?: string },
) {
  db.auditLogs.unshift({
    id: `aud_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    actor,
    actorRole: extra?.actorRole ?? 'admin',
    action,
    target,
    beforeJson: extra?.before !== undefined ? JSON.stringify(extra.before) : null,
    afterJson: extra?.after !== undefined ? JSON.stringify(extra.after) : null,
    ipAddress: '127.0.0.1',
    createdAt: new Date().toISOString(),
  });
}

function computeEffectiveLimits(db: MockDatabase, user: MockUserRecord) {
  const plan = db.plans.find((p) => p.id === user.planId);
  const ov = user.limitsOverride ?? {};
  return {
    maxBrands: ov.maxBrands ?? plan?.maxBrands ?? 1,
    maxDevices: ov.maxDevices ?? plan?.maxDevices ?? 1,
    maxWallets: ov.maxWallets ?? plan?.maxWallets ?? 2,
    maxMonthlyPayments: ov.maxMonthlyPayments ?? plan?.maxMonthlyPayments ?? 100,
    maxPaymentLinks: ov.maxPaymentLinks ?? plan?.maxPaymentLinks ?? 3,
    apiRpm: ov.apiRpm ?? plan?.apiRpm ?? 30,
    removeBranding: ov.removeBranding ?? Boolean(plan?.removeBranding),
    prioritySupport: ov.prioritySupport ?? Boolean(plan?.prioritySupport),
    customLogo: ov.customLogo ?? Boolean(plan?.customLogo),
    binanceTab: ov.binanceTab ?? Boolean(plan?.binanceTab),
    multiDeviceFailover: ov.multiDeviceFailover ?? Boolean(plan?.multiDeviceFailover),
    customDomain: ov.customDomain ?? Boolean(plan?.customDomain),
    advancedAnalytics: ov.advancedAnalytics ?? Boolean(plan?.advancedAnalytics),
  };
}

function computePlanStatus(db: MockDatabase, user: MockUserRecord): { status: SubscriptionStatus; daysLeft: number | null } {
  if (!user.planId) return { status: 'none', daysLeft: null };
  const plan = db.plans.find((p) => p.id === user.planId);
  const latestSub = db.subscriptions
    .filter((s) => s.userId === user.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  if (!user.planExpiresAt) return { status: latestSub?.status === 'cancelled' ? 'cancelled' : 'none', daysLeft: null };
  const diffMs = new Date(user.planExpiresAt).getTime() - Date.now();
  const daysLeft = Math.ceil(diffMs / 86400000);
  if (latestSub?.status === 'cancelled') return { status: 'cancelled', daysLeft };
  if (daysLeft < 0) return { status: 'expired', daysLeft };
  if (plan?.billingCycle === 'trial') return { status: 'trial', daysLeft };
  return { status: 'active', daysLeft };
}

function buildAdminUserRow(db: MockDatabase, u: MockUserRecord): AdminUserRow {
  const plan = db.plans.find((p) => p.id === u.planId);
  const limits = computeEffectiveLimits(db, u);
  const ps = computePlanStatus(db, u);
  const monthPrefix = new Date().toISOString().slice(0, 7);
  const userInvoices = db.invoices.filter((i) => i.userId === u.id && i.status === 'completed');
  return {
    ...stripPassword(u),
    planName: plan?.nameEn ?? 'No Plan',
    planColor: plan?.color ?? '#64748b',
    planStatus: ps.status,
    daysLeft: ps.daysLeft,
    brandsUsed: db.brands.filter((b) => b.userId === u.id && b.active).length,
    brandsLimit: limits.maxBrands,
    devicesUsed: db.devices.filter((d) => d.userId === u.id && d.active).length,
    devicesLimit: limits.maxDevices,
    walletsUsed: db.wallets.filter((w) => w.userId === u.id && w.active).length,
    walletsLimit: limits.maxWallets,
    paymentsThisMonth: userInvoices.filter((i) => i.createdAt.startsWith(monthPrefix)).length,
    paymentsLimit: limits.maxMonthlyPayments,
    totalCollected: userInvoices.reduce((sum, i) => sum + i.amount, 0),
  };
}

function applyDowngradeLimits(db: MockDatabase, user: MockUserRecord) {
  const limits = computeEffectiveLimits(db, user);
  let activeBrands = 0;
  for (const b of db.brands.filter((x) => x.userId === user.id && x.active)) {
    activeBrands += 1;
    if (activeBrands > limits.maxBrands) b.active = false;
  }
  let activeDevices = 0;
  for (const d of db.devices.filter((x) => x.userId === user.id && x.active)) {
    activeDevices += 1;
    if (activeDevices > limits.maxDevices) d.active = false;
  }
  let activeWallets = 0;
  for (const w of db.wallets.filter((x) => x.userId === user.id && x.active)) {
    activeWallets += 1;
    if (activeWallets > limits.maxWallets) w.active = false;
  }
}

export interface DashboardSummary {
  walletBalance: number;
  todayCompleted: number;
  todayCount: number;
  totalCollected: number;
  thisMonthCollected: number;
  thisMonthCount: number;
  pendingAmount: number;
  pendingTodayAmount: number;
  unusedSmsCount: number;
  dailySeries: Array<{ date: string; amount: number; count: number }>;
  byMethod: Array<{ method: string; amount: number; count: number }>;
  recentInvoices: Invoice[];
  devices: Device[];
}

export const api = {
  isMock: USE_MOCK,

  async login(email: string, password: string): Promise<AuthSession> {
    if (!USE_MOCK) {
      return httpRequest<AuthSession>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
    }
    await delay(240);
    const db = loadDb();
    const found = db.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    if (!found || found.passwordHash !== password) {
      db.loginHistory.unshift({
        id: `lh_${Date.now()}`,
        userId: found?.id ?? null,
        email: email.trim().toLowerCase(),
        role: found?.role ?? 'user',
        ipAddress: '103.112.45.18',
        device: navigator.userAgent.slice(0, 64),
        location: 'Unknown',
        status: 'failed',
        reason: 'invalid_credentials',
        createdAt: new Date().toISOString(),
      });
      saveDb(db);
      apiError('INVALID_CREDENTIALS', 'Invalid email or password.');
    }
    if (found.status === 'suspended' || found.status === 'banned') {
      db.loginHistory.unshift({
        id: `lh_${Date.now()}`,
        userId: found.id,
        email: found.email,
        role: found.role,
        ipAddress: '103.112.45.18',
        device: navigator.userAgent.slice(0, 64),
        location: 'Dhaka, BD',
        status: 'blocked',
        reason: found.status,
        createdAt: new Date().toISOString(),
      });
      saveDb(db);
      apiError('ACCOUNT_SUSPENDED', `Your account has been ${found.status}. Contact support.`);
    }
    found.lastLoginAt = new Date().toISOString();
    const resolvedRole = found.roleId ? db.roles.find((r) => r.id === found.roleId) : undefined;
    const permissions =
      found.role === 'super_admin'
        ? ALL_PERMISSION_KEYS
        : resolvedRole?.permissions ?? found.permissions ?? [];
    db.loginHistory.unshift({
      id: `lh_${Date.now()}`,
      userId: found.id,
      email: found.email,
      role: found.role,
      ipAddress: '103.112.45.18',
      device: navigator.userAgent.slice(0, 64),
      location: 'Dhaka, BD',
      status: 'success',
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    return {
      user: { ...stripPassword(found), roleName: resolvedRole?.name ?? found.roleName, permissions },
      token: `mock_jwt_${found.id}_${Date.now()}`,
    };
  },

  async register(input: { name: string; email: string; phone: string; password: string }): Promise<AuthSession> {
    if (!USE_MOCK) {
      return httpRequest<AuthSession>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(input),
      });
    }
    await delay(280);
    const db = loadDb();
    const exists = db.users.some((u) => u.email.toLowerCase() === input.email.trim().toLowerCase());
    if (exists) {
      apiError('EMAIL_EXISTS', 'An account with this email already exists.');
    }
    const newUser: MockUserRecord = {
      id: `usr_${Date.now()}`,
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      phone: input.phone.trim(),
      passwordHash: input.password,
      role: 'user',
      status: 'active',
      planId: 'plan_trial',
      planExpiresAt: new Date(Date.now() + 14 * 86400000).toISOString(),
      walletBalance: 0,
      twoFactorEnabled: false,
      notifyEmail: true,
      notifyTelegram: false,
      defaultTimeoutMinutes: db.settings.defaultPaymentTimeoutMinutes,
      apiIpAllowList: [],
      createdAt: new Date().toISOString(),
    };
    db.users.push(newUser);
    saveDb(db);
    return {
      user: stripPassword(newUser),
      token: `mock_jwt_${newUser.id}_${Date.now()}`,
    };
  },

  async forgotPassword(email: string): Promise<{ ok: true; message: string }> {
    if (!USE_MOCK) {
      return httpRequest('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
    }
    await delay(220);
    return { ok: true, message: 'If this email is registered, a password reset link has been sent.' };
  },

  async getPublicPlans(): Promise<Plan[]> {
    if (!USE_MOCK) return httpRequest<Plan[]>('/plans');
    await delay(100);
    return loadDb()
      .plans.filter((p) => p.active)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  },

  async getSiteSettings(): Promise<SiteSettings> {
    if (!USE_MOCK) return httpRequest<SiteSettings>('/settings/public');
    return loadDb().settings;
  },

  async getAppRelease(): Promise<AppRelease> {
    if (!USE_MOCK) return httpRequest<AppRelease>('/app-release');
    return loadDb().appRelease;
  },

  async getDashboardSummary(userId: string): Promise<DashboardSummary> {
    if (!USE_MOCK) return httpRequest<DashboardSummary>('/dashboard/summary');
    await delay(120);
    const db = loadDb();
    const user = db.users.find((u) => u.id === userId) ?? db.users[0];
    const invoices = db.invoices.filter((inv) => inv.userId === user.id);
    const sms = db.smsMessages.filter((s) => s.userId === user.id);
    const devices = db.devices.filter((d) => d.userId === user.id);

    const todayStr = new Date('2026-12-18T00:00:00Z').toISOString().slice(0, 10);
    const monthPrefix = todayStr.slice(0, 7);

    let todayCompleted = 0;
    let todayCount = 0;
    let totalCollected = 0;
    let thisMonthCollected = 0;
    let thisMonthCount = 0;
    let pendingAmount = 0;
    let pendingTodayAmount = 0;

    const methodMap = new Map<string, { amount: number; count: number }>();
    const dayMap = new Map<string, { amount: number; count: number }>();

    for (const inv of invoices) {
      const dStr = inv.createdAt.slice(0, 10);
      if (inv.status === 'completed') {
        totalCollected += inv.amount;
        if (dStr === todayStr) {
          todayCompleted += inv.amount;
          todayCount += 1;
        }
        if (dStr.startsWith(monthPrefix)) {
          thisMonthCollected += inv.amount;
          thisMonthCount += 1;
        }
        const mKey = inv.method ?? 'other';
        const mPrev = methodMap.get(mKey) ?? { amount: 0, count: 0 };
        methodMap.set(mKey, { amount: mPrev.amount + inv.amount, count: mPrev.count + 1 });

        const dPrev = dayMap.get(dStr) ?? { amount: 0, count: 0 };
        dayMap.set(dStr, { amount: dPrev.amount + inv.amount, count: dPrev.count + 1 });
      } else if (inv.status === 'pending') {
        pendingAmount += inv.amount;
        if (dStr === todayStr) pendingTodayAmount += inv.amount;
      }
    }

    const dailySeries = Array.from(dayMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-30)
      .map(([date, v]) => ({ date: date.slice(5), amount: v.amount, count: v.count }));

    const byMethod = Array.from(methodMap.entries()).map(([method, v]) => ({
      method,
      amount: v.amount,
      count: v.count,
    }));

    return {
      walletBalance: user.walletBalance,
      todayCompleted,
      todayCount,
      totalCollected,
      thisMonthCollected,
      thisMonthCount,
      pendingAmount,
      pendingTodayAmount,
      unusedSmsCount: sms.filter((s) => s.status === 'unused').length,
      dailySeries,
      byMethod,
      recentInvoices: invoices.slice(0, 10),
      devices,
    };
  },

  async getNotifications(userId: string): Promise<NotificationItem[]> {
    if (!USE_MOCK) return httpRequest<NotificationItem[]>('/notifications');
    return loadDb().notifications.filter((n) => n.userId === userId);
  },

  // --- Payments / Invoices ---
  async getInvoices(userId: string): Promise<Invoice[]> {
    if (!USE_MOCK) return httpRequest<Invoice[]>('/invoices');
    await delay(100);
    return loadDb().invoices.filter((inv) => inv.userId === userId);
  },

  async getWebhookDeliveries(invoiceId: string): Promise<WebhookDelivery[]> {
    if (!USE_MOCK) return httpRequest<WebhookDelivery[]>(`/invoices/${invoiceId}/webhooks`);
    return loadDb().webhookDeliveries.filter((w) => w.invoiceId === invoiceId);
  },

  async resendWebhook(invoiceId: string): Promise<WebhookDelivery> {
    if (!USE_MOCK) return httpRequest<WebhookDelivery>(`/invoices/${invoiceId}/webhooks/resend`, { method: 'POST' });
    await delay(250);
    const db = loadDb();
    const inv = db.invoices.find((i) => i.id === invoiceId);
    if (!inv) apiError('NOT_FOUND', 'Invoice not found');
    const prevCount = db.webhookDeliveries.filter((w) => w.invoiceId === invoiceId).length;
    const entry: WebhookDelivery = {
      id: `wh_${Date.now()}`,
      invoiceId,
      url: inv.webhookUrl,
      statusCode: 200,
      attempt: prevCount + 1,
      delivered: true,
      payloadJson: JSON.stringify({
        event: 'payment.completed',
        invoice_id: inv.publicId,
        order_id: inv.orderId,
        amount: inv.amount,
        currency: inv.currency,
        method: inv.method,
        trx_id: inv.trxId,
      }),
      responseSnippet: '{"ok":true,"resent":true}',
      createdAt: new Date().toISOString(),
    };
    db.webhookDeliveries.unshift(entry);
    saveDb(db);
    return entry;
  },

  async approveInvoiceManually(invoiceId: string, actorName: string): Promise<Invoice> {
    if (!USE_MOCK) return httpRequest<Invoice>(`/invoices/${invoiceId}/approve`, { method: 'POST' });
    await delay(180);
    const db = loadDb();
    const inv = db.invoices.find((i) => i.id === invoiceId);
    if (!inv) apiError('NOT_FOUND', 'Invoice not found');
    inv.status = 'completed';
    inv.mismatchReason = null;
    inv.completedAt = new Date().toISOString();
    if (!inv.trxId) inv.trxId = `MAN${String(Date.now()).slice(-7)}`;
    const user = db.users.find((u) => u.id === inv.userId);
    if (user) user.walletBalance += inv.amount;
    pushAudit(db, actorName, 'invoice.approve.manual', inv.publicId);
    saveDb(db);
    return inv;
  },

  async cancelInvoice(invoiceId: string, actorName: string): Promise<Invoice> {
    if (!USE_MOCK) return httpRequest<Invoice>(`/invoices/${invoiceId}/cancel`, { method: 'POST' });
    await delay(160);
    const db = loadDb();
    const inv = db.invoices.find((i) => i.id === invoiceId);
    if (!inv) apiError('NOT_FOUND', 'Invoice not found');
    inv.status = 'cancelled';
    pushAudit(db, actorName, 'invoice.cancel', inv.publicId);
    saveDb(db);
    return inv;
  },

  // --- Payment Links ---
  async getPaymentLinks(userId: string): Promise<PaymentLink[]> {
    if (!USE_MOCK) return httpRequest<PaymentLink[]>('/payment-links');
    await delay(100);
    return loadDb().paymentLinks.filter((l) => l.userId === userId);
  },

  async createPaymentLink(
    userId: string,
    payload: Omit<PaymentLink, 'id' | 'userId' | 'brandName' | 'slug' | 'totalCollected' | 'paymentCount' | 'createdAt'>,
  ): Promise<PaymentLink> {
    if (!USE_MOCK) return httpRequest<PaymentLink>('/payment-links', { method: 'POST', body: JSON.stringify(payload) });
    await delay(180);
    const db = loadDb();
    const brand = db.brands.find((b) => b.id === payload.brandId);
    const baseSlug = payload.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'pay-link';
    const link: PaymentLink = {
      ...payload,
      id: `lnk_${Date.now()}`,
      userId,
      brandName: brand?.name ?? 'Brand',
      slug: `${baseSlug}-${String(Date.now()).slice(-4)}`,
      totalCollected: 0,
      paymentCount: 0,
      createdAt: new Date().toISOString(),
    };
    db.paymentLinks.unshift(link);
    saveDb(db);
    return link;
  },

  async togglePaymentLink(linkId: string, active: boolean): Promise<PaymentLink> {
    const db = loadDb();
    const link = db.paymentLinks.find((l) => l.id === linkId);
    if (!link) apiError('NOT_FOUND', 'Link not found');
    link.active = active;
    saveDb(db);
    return link;
  },

  async deletePaymentLink(linkId: string): Promise<void> {
    const db = loadDb();
    db.paymentLinks = db.paymentLinks.filter((l) => l.id !== linkId);
    saveDb(db);
  },

  // --- SMS Inbox ---
  async getSmsMessages(userId: string): Promise<SmsMessage[]> {
    if (!USE_MOCK) return httpRequest<SmsMessage[]>('/sms');
    await delay(100);
    return loadDb().smsMessages.filter((s) => s.userId === userId);
  },

  async markSmsIgnored(smsId: string): Promise<SmsMessage> {
    const db = loadDb();
    const sms = db.smsMessages.find((s) => s.id === smsId);
    if (!sms) apiError('NOT_FOUND', 'SMS not found');
    sms.status = 'ignored';
    saveDb(db);
    return sms;
  },

  async rerunSmsMatching(userId: string): Promise<{ matchedCount: number }> {
    await delay(300);
    const db = loadDb();
    let matchedCount = 0;
    const blockedSet = new Set(db.blockedTrx.map((b) => b.trxId.toUpperCase()));

    for (const sms of db.smsMessages) {
      if (sms.userId !== userId || sms.status !== 'unused' || !sms.trxId || !sms.amount) continue;
      if (blockedSet.has(sms.trxId.toUpperCase())) continue;

      const candidate = db.invoices.find(
        (inv) =>
          inv.userId === userId &&
          inv.status === 'pending' &&
          inv.method === sms.method &&
          inv.amount === sms.amount,
      );
      if (candidate) {
        candidate.status = 'completed';
        candidate.trxId = sms.trxId;
        candidate.smsId = sms.id;
        candidate.senderNumber = sms.counterparty;
        candidate.mismatchReason = null;
        candidate.completedAt = new Date().toISOString();
        sms.status = 'matched';
        sms.matchedInvoiceId = candidate.id;
        matchedCount += 1;
      }
    }
    saveDb(db);
    return { matchedCount };
  },

  // --- Brands ---
  async getBrands(userId: string): Promise<Brand[]> {
    if (!USE_MOCK) return httpRequest<Brand[]>('/brands');
    await delay(100);
    return loadDb().brands.filter((b) => b.userId === userId);
  },

  async saveBrand(
    userId: string,
    input: Partial<Brand> & { name: string },
  ): Promise<Brand> {
    await delay(180);
    const db = loadDb();
    if (input.id) {
      const idx = db.brands.findIndex((b) => b.id === input.id);
      if (idx === -1) apiError('NOT_FOUND', 'Brand not found');
      db.brands[idx] = { ...db.brands[idx], ...input };
      saveDb(db);
      return db.brands[idx];
    }

    const user = db.users.find((u) => u.id === userId);
    const plan = db.plans.find((p) => p.id === user?.planId);
    const existingCount = db.brands.filter((b) => b.userId === userId).length;
    if (plan && existingCount >= plan.maxBrands) {
      apiError('PLAN_LIMIT', `Your plan allows up to ${plan.maxBrands} brands. Upgrade to add more.`);
    }

    const brand: Brand = {
      id: `br_${Date.now()}`,
      userId,
      name: input.name,
      logoUrl: input.logoUrl ?? '',
      websiteUrl: input.websiteUrl ?? '',
      contactNumber: input.contactNumber ?? '',
      webhookUrl: input.webhookUrl ?? '',
      webhookSecret: randomKey('whsec', 22),
      successUrl: input.successUrl ?? '',
      cancelUrl: input.cancelUrl ?? '',
      paymentTimeoutMinutes: input.paymentTimeoutMinutes ?? 15,
      themeColor: input.themeColor ?? '#2563eb',
      brandKey: randomKey('bk', 16),
      active: input.active ?? true,
      createdAt: new Date().toISOString(),
    };
    db.brands.unshift(brand);
    saveDb(db);
    return brand;
  },

  async regenerateBrandKey(brandId: string, actorName: string): Promise<Brand> {
    const db = loadDb();
    const b = db.brands.find((x) => x.id === brandId);
    if (!b) apiError('NOT_FOUND', 'Brand not found');
    b.brandKey = randomKey('bk', 16);
    pushAudit(db, actorName, 'brand.key.regenerate', b.name);
    saveDb(db);
    return b;
  },

  async deleteBrand(brandId: string, actorName: string): Promise<void> {
    const db = loadDb();
    const target = db.brands.find((b) => b.id === brandId);
    db.brands = db.brands.filter((b) => b.id !== brandId);
    db.wallets = db.wallets.filter((w) => w.brandId !== brandId);
    pushAudit(db, actorName, 'brand.delete', target?.name ?? brandId);
    saveDb(db);
  },

  // --- Devices ---
  async getDevices(userId: string): Promise<Device[]> {
    if (!USE_MOCK) return httpRequest<Device[]>('/devices');
    await delay(100);
    return loadDb().devices.filter((d) => d.userId === userId);
  },

  async createDevice(userId: string, name: string): Promise<Device> {
    await delay(160);
    const db = loadDb();
    const user = db.users.find((u) => u.id === userId);
    const plan = db.plans.find((p) => p.id === user?.planId);
    const count = db.devices.filter((d) => d.userId === userId).length;
    if (plan && count >= plan.maxDevices) {
      apiError('PLAN_LIMIT', `Your plan allows up to ${plan.maxDevices} devices.`);
    }
    const dev: Device = {
      id: `dev_${Date.now()}`,
      userId,
      name: name.trim(),
      deviceKey: randomKey('dk', 16),
      deviceSecret: randomKey('ds', 18),
      active: true,
      online: false,
      lastSeenAt: null,
      batteryPct: null,
      androidVersion: null,
      appVersion: null,
      smsCount: 0,
      createdAt: new Date().toISOString(),
    };
    db.devices.unshift(dev);
    saveDb(db);
    return dev;
  },

  async updateDevice(deviceId: string, patch: Partial<Device>): Promise<Device> {
    const db = loadDb();
    const d = db.devices.find((x) => x.id === deviceId);
    if (!d) apiError('NOT_FOUND', 'Device not found');
    Object.assign(d, patch);
    saveDb(db);
    return d;
  },

  async regenerateDeviceKey(deviceId: string): Promise<Device> {
    const db = loadDb();
    const d = db.devices.find((x) => x.id === deviceId);
    if (!d) apiError('NOT_FOUND', 'Device not found');
    d.deviceKey = randomKey('dk', 16);
    d.deviceSecret = randomKey('ds', 18);
    saveDb(db);
    return d;
  },

  async deleteDevice(deviceId: string): Promise<void> {
    const db = loadDb();
    db.devices = db.devices.filter((d) => d.id !== deviceId);
    saveDb(db);
  },

  // --- Wallets ---
  async getWallets(userId: string): Promise<Wallet[]> {
    if (!USE_MOCK) return httpRequest<Wallet[]>('/wallets');
    await delay(100);
    return loadDb().wallets.filter((w) => w.userId === userId);
  },

  async saveWallet(userId: string, wallet: Omit<Wallet, 'id' | 'userId' | 'createdAt'> & { id?: string }): Promise<Wallet> {
    await delay(150);
    const db = loadDb();
    if (wallet.id) {
      const idx = db.wallets.findIndex((w) => w.id === wallet.id);
      if (idx === -1) apiError('NOT_FOUND', 'Wallet not found');
      db.wallets[idx] = { ...db.wallets[idx], ...wallet };
      saveDb(db);
      return db.wallets[idx];
    }
    const created: Wallet = {
      ...wallet,
      id: `wal_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      userId,
      createdAt: new Date().toISOString(),
    };
    db.wallets.unshift(created);
    saveDb(db);
    return created;
  },

  async deleteWallet(walletId: string): Promise<void> {
    const db = loadDb();
    db.wallets = db.wallets.filter((w) => w.id !== walletId);
    saveDb(db);
  },

  // --- Parser Rules ---
  async getParserRules(): Promise<ParserRule[]> {
    if (!USE_MOCK) return httpRequest<ParserRule[]>('/parser-rules');
    return loadDb().parserRules;
  },

  // --- Blocked TrxID ---
  async getBlockedTrx(userId: string): Promise<BlockedTrx[]> {
    if (!USE_MOCK) return httpRequest<BlockedTrx[]>('/blocked-trx');
    return loadDb().blockedTrx.filter((b) => b.scope === 'global' || b.userId === userId);
  },

  async addBlockedTrx(
    userId: string,
    actorName: string,
    entries: Array<{ trxId: string; reason: string }>,
    scope: 'merchant' | 'global' = 'merchant',
  ): Promise<BlockedTrx[]> {
    const db = loadDb();
    const added: BlockedTrx[] = [];
    for (const entry of entries) {
      const clean = entry.trxId.trim().toUpperCase();
      if (!clean) continue;
      if (db.blockedTrx.some((b) => b.trxId === clean && (b.scope === 'global' || b.userId === userId))) continue;
      const item: BlockedTrx = {
        id: `blk_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
        userId: scope === 'global' ? null : userId,
        scope,
        trxId: clean,
        reason: entry.reason.trim() || 'Blocked manually',
        addedBy: actorName,
        createdAt: new Date().toISOString(),
      };
      db.blockedTrx.unshift(item);
      added.push(item);

      // mark matching pending invoice as blocked
      const inv = db.invoices.find((i) => i.trxId?.toUpperCase() === clean && i.userId === userId);
      if (inv && inv.status !== 'completed') {
        inv.status = 'blocked';
        inv.mismatchReason = 'blocked_trx';
      }
    }
    pushAudit(db, actorName, 'blocked.trx.add', added.map((a) => a.trxId).join(', '));
    saveDb(db);
    return added;
  },

  async removeBlockedTrx(id: string, actorName: string): Promise<void> {
    const db = loadDb();
    const found = db.blockedTrx.find((b) => b.id === id);
    db.blockedTrx = db.blockedTrx.filter((b) => b.id !== id);
    pushAudit(db, actorName, 'blocked.trx.remove', found?.trxId ?? id);
    saveDb(db);
  },

  // --- Plan Orders ---
  async getPlanOrders(userId: string): Promise<PlanOrder[]> {
    return loadDb().planOrders.filter((o) => o.userId === userId);
  },

  async submitPlanOrder(
    userId: string,
    userName: string,
    planId: string,
    method: PaymentMethod,
    trxId: string,
  ): Promise<PlanOrder> {
    await delay(220);
    const db = loadDb();
    const plan = db.plans.find((p) => p.id === planId);
    if (!plan) apiError('NOT_FOUND', 'Plan not found');
    const order: PlanOrder = {
      id: `po_${Date.now()}`,
      userId,
      userName,
      planId,
      planName: plan.nameEn,
      amountBdt: plan.priceBdt,
      method,
      trxId: trxId.trim().toUpperCase(),
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    db.planOrders.unshift(order);
    saveDb(db);
    return order;
  },

  // --- Profile / Settings ---
  async updateProfile(userId: string, patch: Partial<User>): Promise<User> {
    await delay(180);
    const db = loadDb();
    const u = db.users.find((x) => x.id === userId);
    if (!u) apiError('NOT_FOUND', 'User not found');
    Object.assign(u, patch);
    saveDb(db);
    return stripPassword(u);
  },

  async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<void> {
    await delay(220);
    const db = loadDb();
    const u = db.users.find((x) => x.id === userId);
    if (!u) apiError('NOT_FOUND', 'User not found');
    if (u.passwordHash !== currentPassword) {
      apiError('INVALID_PASSWORD', 'Current password is incorrect.');
    }
    u.passwordHash = newPassword;
    saveDb(db);
  },

  // --- Hosted Checkout (Public /pay & /l/:slug) ---
  async getHostedPaymentContext(params: { id?: string | null; slug?: string | null; demo?: boolean }): Promise<{
    invoice: Invoice;
    brand: Brand;
    wallets: Wallet[];
    removeBranding: boolean;
    paymentLink?: PaymentLink;
  }> {
    await delay(450);
    const db = loadDb();

    if (params.demo) {
      const brand = db.brands[0];
      const wallets = db.wallets.filter((w) => w.brandId === brand.id && w.active);
      const demoInvoice: Invoice = {
        id: 'inv_demo',
        publicId: 'INV-DEMO-500',
        brandId: brand.id,
        brandName: brand.name,
        userId: brand.userId,
        amount: 500,
        currency: 'BDT',
        customerName: 'Demo Customer',
        customerRef: 'demo_guest',
        orderId: 'ORD-DEMO-101',
        method: null,
        walletId: null,
        walletNumber: null,
        walletType: null,
        status: 'pending',
        trxId: null,
        senderNumber: null,
        smsId: null,
        mismatchReason: null,
        attempts: 0,
        successUrl: '/',
        cancelUrl: '/',
        webhookUrl: brand.webhookUrl,
        source: 'demo',
        expiresAt: new Date(Date.now() + 15 * 60000).toISOString(),
        completedAt: null,
        createdAt: new Date().toISOString(),
      };
      return { invoice: demoInvoice, brand, wallets, removeBranding: false };
    }

    if (params.slug) {
      const link = db.paymentLinks.find((l) => l.slug === params.slug && l.active);
      if (!link) apiError('LINK_NOT_FOUND', 'Payment link not found or inactive.');
      const brand = db.brands.find((b) => b.id === link.brandId) ?? db.brands[0];
      const wallets = db.wallets.filter((w) => w.brandId === brand.id && w.active);
      const owner = db.users.find((u) => u.id === brand.userId);
      const plan = db.plans.find((p) => p.id === owner?.planId);
      const invoice: Invoice = {
        id: `inv_link_${Date.now()}`,
        publicId: `INV-LNK-${String(Date.now()).slice(-5)}`,
        brandId: brand.id,
        brandName: brand.name,
        userId: brand.userId,
        amount: link.amountMode === 'fixed' ? link.fixedAmount ?? 500 : link.minAmount,
        currency: 'BDT',
        customerName: 'Link Customer',
        customerRef: link.slug,
        orderId: `LNK-${link.id.slice(-4)}`,
        method: null,
        walletId: null,
        walletNumber: null,
        walletType: null,
        status: 'pending',
        trxId: null,
        senderNumber: null,
        smsId: null,
        mismatchReason: null,
        attempts: 0,
        successUrl: link.redirectUrl || brand.successUrl,
        cancelUrl: brand.cancelUrl || '/',
        webhookUrl: brand.webhookUrl,
        source: 'link',
        paymentLinkId: link.id,
        expiresAt: new Date(Date.now() + (brand.paymentTimeoutMinutes || 15) * 60000).toISOString(),
        completedAt: null,
        createdAt: new Date().toISOString(),
      };
      return { invoice, brand, wallets, removeBranding: Boolean(plan?.removeBranding), paymentLink: link };
    }

    if (params.id) {
      const inv = db.invoices.find((i) => i.publicId === params.id || i.id === params.id);
      if (inv) {
        if (inv.brandId === 'br_system_platform') {
          const sysBrand: Brand = {
            id: 'br_system_platform',
            userId: 'usr_admin_1',
            name: db.platformGatewaySettings.companyName || db.settings.brandName,
            websiteUrl: '/',
            contactNumber: db.settings.supportEmail,
            webhookUrl: '',
            webhookSecret: '',
            successUrl: '/app/plans?paid=1',
            cancelUrl: '/app/plans',
            paymentTimeoutMinutes: db.platformGatewaySettings.invoiceExpiryMinutes || 30,
            themeColor: '#4f46e5',
            brandKey: 'system_platform',
            isSystem: true,
            active: true,
            createdAt: new Date().toISOString(),
          };
          const wallets: Wallet[] = db.platformWallets
            .filter((pw) => pw.active && pw.method !== 'bank')
            .map((pw) => ({
              id: pw.id,
              userId: 'usr_admin_1',
              brandId: 'br_system_platform',
              method: pw.method as PaymentMethod,
              type: (pw.type === 'bank' ? 'personal' : pw.type) as Wallet['type'],
              number: pw.number,
              minAmount: pw.minAmount,
              maxAmount: pw.maxAmount,
              deviceId: pw.deviceId,
              note: pw.label,
              active: pw.active,
              createdAt: pw.createdAt,
            }));
          return { invoice: inv, brand: sysBrand, wallets, removeBranding: true };
        }
        const brand = db.brands.find((b) => b.id === inv.brandId) ?? db.brands[0];
        const wallets = db.wallets.filter((w) => w.brandId === brand.id && w.active);
        const owner = db.users.find((u) => u.id === brand.userId);
        const plan = db.plans.find((p) => p.id === owner?.planId);
        return { invoice: inv, brand, wallets, removeBranding: Boolean(plan?.removeBranding) };
      }
    }

    apiError('INVOICE_NOT_FOUND', 'Invoice could not be found.');
  },

  async createInvoiceFromHostedLink(linkId: string, amount: number, customerName: string): Promise<Invoice> {
    await delay(200);
    const db = loadDb();
    const link = db.paymentLinks.find((l) => l.id === linkId);
    if (!link) apiError('LINK_NOT_FOUND', 'Payment link not found.');
    const brand = db.brands.find((b) => b.id === link.brandId) ?? db.brands[0];
    const inv: Invoice = {
      id: `inv_${Date.now()}`,
      publicId: `INV-${String(Date.now()).slice(-5)}`,
      brandId: brand.id,
      brandName: brand.name,
      userId: brand.userId,
      amount,
      currency: 'BDT',
      customerName: customerName.trim() || 'Guest Customer',
      customerRef: link.slug,
      orderId: `LNK-${String(Date.now()).slice(-4)}`,
      method: null,
      walletId: null,
      walletNumber: null,
      walletType: null,
      status: 'pending',
      trxId: null,
      senderNumber: null,
      smsId: null,
      mismatchReason: null,
      attempts: 0,
      successUrl: link.redirectUrl || brand.successUrl || '/',
      cancelUrl: brand.cancelUrl || '/',
      webhookUrl: brand.webhookUrl,
      source: 'link',
      paymentLinkId: link.id,
      expiresAt: new Date(Date.now() + (brand.paymentTimeoutMinutes || 15) * 60000).toISOString(),
      completedAt: null,
      createdAt: new Date().toISOString(),
    };
    db.invoices.unshift(inv);
    saveDb(db);
    return inv;
  },

  async verifyHostedPayment(input: {
    invoiceId: string;
    publicId: string;
    method: PaymentMethod;
    trxId: string;
    senderNumber?: string;
    isDemo?: boolean;
    expectedAmount: number;
  }): Promise<{
    status: 'completed' | 'failed';
    reason?: 'amount_mismatch' | 'duplicate_trx' | 'blocked_trx' | 'expired' | 'invalid_trx' | 'locked';
    expectedAmount?: number;
    receivedAmount?: number;
    trxId: string;
  }> {
    await delay(1400);
    const cleanTrx = input.trxId.trim().toUpperCase();
    if (!/^[A-Z0-9]{8,12}$/.test(cleanTrx)) {
      return { status: 'failed', reason: 'invalid_trx', trxId: cleanTrx };
    }

    const db = loadDb();

    // Check blocked TrxID list first
    const isBlocked =
      cleanTrx === 'BLK12345' || db.blockedTrx.some((b) => b.trxId.toUpperCase() === cleanTrx);
    if (isBlocked) {
      return { status: 'failed', reason: 'blocked_trx', trxId: cleanTrx };
    }

    // Demo failure trigger helpers
    if (input.isDemo) {
      if (cleanTrx === 'WRONG1234') {
        return {
          status: 'failed',
          reason: 'amount_mismatch',
          expectedAmount: input.expectedAmount,
          receivedAmount: Math.max(0, input.expectedAmount - 50),
          trxId: cleanTrx,
        };
      }
      if (cleanTrx === 'USED1234') {
        return { status: 'failed', reason: 'duplicate_trx', trxId: cleanTrx };
      }
      return { status: 'completed', trxId: cleanTrx };
    }

    const inv = db.invoices.find((i) => i.id === input.invoiceId || i.publicId === input.publicId);
    if (!inv) return { status: 'failed', reason: 'invalid_trx', trxId: cleanTrx };
    if (new Date(inv.expiresAt).getTime() < Date.now()) {
      inv.status = 'expired';
      saveDb(db);
      return { status: 'failed', reason: 'expired', trxId: cleanTrx };
    }
    if (inv.attempts >= 5) {
      return { status: 'failed', reason: 'locked', trxId: cleanTrx };
    }

    const alreadyUsed = db.invoices.some(
      (other) => other.id !== inv.id && other.status === 'completed' && other.trxId?.toUpperCase() === cleanTrx,
    );
    if (alreadyUsed) {
      inv.attempts += 1;
      saveDb(db);
      return { status: 'failed', reason: 'duplicate_trx', trxId: cleanTrx };
    }

    const matchingSms = db.smsMessages.find(
      (s) => s.trxId?.toUpperCase() === cleanTrx && s.method === input.method,
    );
    // Allow test-mode instant verification for system-brand platform invoices
    const isPlatformTestMatch =
      inv.brandId === 'br_system_platform' &&
      db.platformGatewaySettings.testModeEnabled &&
      cleanTrx.startsWith('TEST');

    if (!isPlatformTestMatch && matchingSms && matchingSms.amount !== null && matchingSms.amount !== inv.amount) {
      inv.attempts += 1;
      inv.mismatchReason = 'amount_mismatch';
      inv.receivedAmount = matchingSms.amount;
      saveDb(db);
      return {
        status: 'failed',
        reason: 'amount_mismatch',
        expectedAmount: inv.amount,
        receivedAmount: matchingSms.amount,
        trxId: cleanTrx,
      };
    }

    if (isPlatformTestMatch || (matchingSms && matchingSms.status === 'unused')) {
      if (matchingSms && !isPlatformTestMatch) {
        matchingSms.status = 'matched';
        matchingSms.matchedInvoiceId = inv.id;
      }
      inv.status = 'completed';
      inv.method = input.method;
      inv.trxId = cleanTrx;
      inv.senderNumber = input.senderNumber || matchingSms?.counterparty || '01700000000';
      inv.smsId = matchingSms?.id ?? null;
      inv.completedAt = new Date().toISOString();
      inv.mismatchReason = null;

      if (inv.brandId === 'br_system_platform') {
        const order = db.planOrders.find((o) => o.id === inv.orderId || o.invoicePublicId === inv.publicId);
        if (order) {
          order.status = 'paid';
          order.trxId = cleanTrx;
          order.method = input.method;
          const pinv = db.platformInvoices.find((p) => p.orderId === order.id || p.invoiceNumber === inv.publicId);
          if (pinv) {
            pinv.status = 'paid';
            pinv.paidAt = new Date().toISOString();
          }
          const targetUser = db.users.find((u) => u.id === order.userId);
          const targetPlan = db.plans.find((p) => p.id === order.planId);
          if (targetUser && targetPlan) {
            const base =
              targetUser.planExpiresAt && new Date(targetUser.planExpiresAt).getTime() > Date.now()
                ? new Date(targetUser.planExpiresAt).getTime()
                : Date.now();
            const nextExp = new Date(base + (targetPlan.durationDays || 30) * 86400000).toISOString();
            const prevPlanId = targetUser.planId;
            targetUser.planId = targetPlan.id;
            targetUser.planExpiresAt = nextExp;
            db.subscriptions.unshift({
              id: `sub_${Date.now()}`,
              userId: targetUser.id,
              userName: targetUser.name,
              userEmail: targetUser.email,
              planId: targetPlan.id,
              planName: targetPlan.nameEn,
              status: targetPlan.billingCycle === 'trial' ? 'trial' : 'active',
              startedAt: new Date().toISOString(),
              expiresAt: nextExp,
              amountPaid: order.amountBdt,
              source: 'gateway',
              autoRenew: false,
              createdAt: new Date().toISOString(),
            });
            db.planHistory.unshift({
              id: `ph_${Date.now()}`,
              userId: targetUser.id,
              fromPlanId: prevPlanId || null,
              fromPlanName: db.plans.find((p) => p.id === prevPlanId)?.nameEn ?? null,
              toPlanId: targetPlan.id,
              toPlanName: targetPlan.nameEn,
              action: 'order_approved',
              daysDelta: targetPlan.durationDays,
              reason: `Auto-verified via Platform Gateway (${cleanTrx})`,
              actorName: 'Platform Gateway',
              createdAt: new Date().toISOString(),
            });
            db.notifications.unshift({
              id: `not_${Date.now()}`,
              userId: targetUser.id,
              title: `Plan activated · ${targetPlan.nameEn}`,
              body: `Invoice ${inv.publicId} paid via ${input.method.toUpperCase()} (${cleanTrx}).`,
              type: 'plan',
              read: false,
              createdAt: new Date().toISOString(),
            });
          }
        }
      }

      if (inv.paymentLinkId) {
        const lnk = db.paymentLinks.find((l) => l.id === inv.paymentLinkId);
        if (lnk) {
          lnk.paymentCount += 1;
          lnk.totalCollected += inv.amount;
        }
      }
      saveDb(db);
      return { status: 'completed', trxId: cleanTrx };
    }

    inv.attempts += 1;
    saveDb(db);
    return { status: 'failed', reason: 'invalid_trx', trxId: cleanTrx };
  },

  // --- Admin Panel API ---
  async getAdminOverview(): Promise<{
    totalUsers: number;
    activeDevices: number;
    todayPayments: number;
    totalPayments: number;
    totalVolume: number;
    planRevenue: number;
    failedWebhooks: number;
    pendingOrders: number;
    signupsSeries: Array<{ label: string; users: number }>;
    recentOrders: PlanOrder[];
  }> {
    await delay(120);
    const db = loadDb();
    const completed = db.invoices.filter((i) => i.status === 'completed');
    const todayStr = '2026-12-18';
    return {
      totalUsers: db.users.length,
      activeDevices: db.devices.filter((d) => d.online).length,
      todayPayments: completed.filter((i) => i.createdAt.slice(0, 10) === todayStr).length,
      totalPayments: completed.length,
      totalVolume: completed.reduce((s, i) => s + i.amount, 0),
      planRevenue: db.planOrders.filter((o) => o.status === 'approved').reduce((s, o) => s + o.amountBdt, 0),
      failedWebhooks: db.webhookDeliveries.filter((w) => !w.delivered).length,
      pendingOrders: db.planOrders.filter((o) => o.status === 'pending').length,
      signupsSeries: [
        { label: 'Jul', users: 14 },
        { label: 'Aug', users: 22 },
        { label: 'Sep', users: 31 },
        { label: 'Oct', users: 45 },
        { label: 'Nov', users: 58 },
        { label: 'Dec', users: 72 },
      ],
      recentOrders: db.planOrders.slice(0, 5),
    };
  },

  async adminGetUsers(): Promise<User[]> {
    return loadDb().users.map(stripPassword);
  },

  async adminUpdateUser(userId: string, patch: Partial<User>, actorName: string): Promise<User> {
    const db = loadDb();
    const u = db.users.find((x) => x.id === userId);
    if (!u) apiError('NOT_FOUND', 'User not found');
    Object.assign(u, patch);
    pushAudit(db, actorName, 'admin.user.update', `${u.email} (${Object.keys(patch).join(',')})`);
    saveDb(db);
    return stripPassword(u);
  },

  async adminGetAllPlans(): Promise<Plan[]> {
    return [...loadDb().plans].sort((a, b) => a.sortOrder - b.sortOrder);
  },

  async adminSavePlan(plan: Partial<Plan> & { nameEn: string; priceBdt: number }, actorName: string): Promise<Plan> {
    if (!USE_MOCK) {
      return httpRequest<Plan>(plan.id ? `/admin/plans/${plan.id}` : '/admin/plans', {
        method: plan.id ? 'PUT' : 'POST',
        body: JSON.stringify(plan),
      });
    }
    const db = loadDb();
    if (plan.id) {
      const idx = db.plans.findIndex((p) => p.id === plan.id);
      if (idx === -1) apiError('NOT_FOUND', 'Plan not found');
      const before = { ...db.plans[idx] };
      db.plans[idx] = { ...db.plans[idx], ...plan };
      pushAudit(db, actorName, 'admin.plan.update', db.plans[idx].nameEn, { before, after: db.plans[idx] });
      saveDb(db);
      return db.plans[idx];
    }
    const created: Plan = {
      id: `plan_${Date.now()}`,
      slug: plan.slug || plan.nameEn.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      nameBn: plan.nameBn || plan.nameEn,
      nameEn: plan.nameEn,
      description: plan.description ?? '',
      priceBdt: plan.priceBdt,
      priceUsd: plan.priceUsd ?? Math.round((plan.priceBdt / 120) * 100) / 100,
      billingCycle: plan.billingCycle ?? 'monthly',
      durationDays: plan.durationDays ?? 30,
      trialDays: plan.trialDays ?? 0,
      gracePeriodDays: plan.gracePeriodDays ?? 3,
      maxBrands: plan.maxBrands ?? 3,
      maxDevices: plan.maxDevices ?? 2,
      maxWallets: plan.maxWallets ?? 5,
      maxMonthlyPayments: plan.maxMonthlyPayments ?? 1000,
      maxPaymentLinks: plan.maxPaymentLinks ?? 10,
      apiRpm: plan.apiRpm ?? 60,
      webhookRetries: plan.webhookRetries ?? 3,
      smsRetentionDays: plan.smsRetentionDays ?? 90,
      removeBranding: Boolean(plan.removeBranding),
      prioritySupport: Boolean(plan.prioritySupport),
      customLogo: Boolean(plan.customLogo),
      binanceTab: Boolean(plan.binanceTab),
      multiDeviceFailover: Boolean(plan.multiDeviceFailover),
      customDomain: Boolean(plan.customDomain),
      advancedAnalytics: Boolean(plan.advancedAnalytics),
      badgeText: plan.badgeText ?? '',
      color: plan.color ?? '#2563eb',
      visibility: plan.visibility ?? 'public',
      archived: false,
      popular: Boolean(plan.popular),
      active: plan.active ?? true,
      featuresBn: plan.featuresBn ?? [`${plan.maxBrands ?? 3}টি ব্র্যান্ড`],
      featuresEn: plan.featuresEn ?? [`${plan.maxBrands ?? 3} brands`, `${plan.maxMonthlyPayments ?? 1000} payments/mo`],
      sortOrder: db.plans.length + 1,
    };
    db.plans.push(created);
    pushAudit(db, actorName, 'admin.plan.create', created.nameEn, { after: created });
    saveDb(db);
    return created;
  },

  async adminDuplicatePlan(planId: string, actorName: string): Promise<Plan> {
    const db = loadDb();
    const src = db.plans.find((p) => p.id === planId);
    if (!src) apiError('NOT_FOUND', 'Plan not found');
    const copy: Plan = {
      ...src,
      id: `plan_${Date.now()}`,
      slug: `${src.slug}-copy-${String(Date.now()).slice(-3)}`,
      nameEn: `${src.nameEn} (Copy)`,
      nameBn: `${src.nameBn} (কপি)`,
      popular: false,
      sortOrder: db.plans.length + 1,
    };
    db.plans.push(copy);
    pushAudit(db, actorName, 'admin.plan.duplicate', `${src.nameEn} -> ${copy.nameEn}`);
    saveDb(db);
    return copy;
  },

  async adminArchivePlan(planId: string, archived: boolean, actorName: string): Promise<Plan> {
    if (!USE_MOCK) {
      return httpRequest<Plan>(`/admin/plans/${planId}/archive`, { method: 'POST', body: JSON.stringify({ archived }) });
    }
    const db = loadDb();
    const p = db.plans.find((x) => x.id === planId);
    if (!p) apiError('NOT_FOUND', 'Plan not found');
    p.archived = archived;
    if (archived) p.active = false;
    pushAudit(db, actorName, archived ? 'admin.plan.archive' : 'admin.plan.restore', p.nameEn);
    saveDb(db);
    return p;
  },

  async adminReorderPlans(orderedIds: string[], actorName: string): Promise<Plan[]> {
    const db = loadDb();
    db.plans = db.plans.map((p) => {
      const idx = orderedIds.indexOf(p.id);
      return idx === -1 ? p : { ...p, sortOrder: idx + 1 };
    });
    db.plans.sort((a, b) => a.sortOrder - b.sortOrder);
    pushAudit(db, actorName, 'admin.plan.reorder', orderedIds.join(','));
    saveDb(db);
    return db.plans;
  },

  async adminGetAllPlanOrders(): Promise<PlanOrder[]> {
    return loadDb().planOrders;
  },

  async adminReviewPlanOrder(orderId: string, status: 'approved' | 'rejected', actorName: string): Promise<PlanOrder> {
    const db = loadDb();
    const order = db.planOrders.find((o) => o.id === orderId);
    if (!order) apiError('NOT_FOUND', 'Order not found');
    order.status = status;
    if (status === 'approved') {
      const u = db.users.find((x) => x.id === order.userId);
      const plan = db.plans.find((p) => p.id === order.planId);
      if (u && plan) {
        u.planId = plan.id;
        u.planExpiresAt = new Date(Date.now() + plan.durationDays * 86400000).toISOString();
      }
    }
    pushAudit(db, actorName, `admin.plan_order.${status}`, `${order.trxId} (${order.planName})`);
    saveDb(db);
    return order;
  },

  async adminGetGlobalData(): Promise<{ invoices: Invoice[]; sms: SmsMessage[] }> {
    const db = loadDb();
    return { invoices: db.invoices, sms: db.smsMessages };
  },

  async adminSaveParserRule(rule: Partial<ParserRule> & { name: string; method: PaymentMethod; pattern: string }, actorName: string): Promise<ParserRule> {
    const db = loadDb();
    if (rule.id) {
      const idx = db.parserRules.findIndex((r) => r.id === rule.id);
      if (idx === -1) apiError('NOT_FOUND', 'Rule not found');
      const nextVersion = db.parserRules[idx].version + 1;
      db.parserRules[idx] = {
        ...db.parserRules[idx],
        ...rule,
        version: nextVersion,
        updatedAt: new Date().toISOString(),
      };
      pushAudit(db, actorName, 'admin.parser_rule.update', `${rule.name} (v${nextVersion})`);
      saveDb(db);
      return db.parserRules[idx];
    }
    const created: ParserRule = {
      id: `rule_${Date.now()}`,
      method: rule.method,
      name: rule.name,
      senderWhitelist: rule.senderWhitelist ?? [rule.method],
      pattern: rule.pattern,
      flags: rule.flags ?? 'i',
      groups: rule.groups ?? { amount: 1, counterparty: 2, trxId: 3, balance: 4 },
      sampleSms: rule.sampleSms ?? '',
      version: 1,
      active: rule.active ?? true,
      updatedAt: new Date().toISOString(),
    };
    db.parserRules.push(created);
    pushAudit(db, actorName, 'admin.parser_rule.create', created.name);
    saveDb(db);
    return created;
  },

  async adminGetAllBlockedTrx(): Promise<BlockedTrx[]> {
    return loadDb().blockedTrx;
  },

  async adminUpdateAppRelease(release: AppRelease, actorName: string): Promise<AppRelease> {
    const db = loadDb();
    db.appRelease = release;
    pushAudit(db, actorName, 'admin.release.update', `v${release.version}`);
    saveDb(db);
    return release;
  },

  async adminGetAuditLogs(): Promise<AuditLog[]> {
    if (!USE_MOCK) {
      const res = await httpRequest<{ items: AuditLog[] }>('/admin/audit?pageSize=100');
      return res.items;
    }
    return loadDb().auditLogs;
  },

  async adminQueryAuditLogs(params: {
    q?: string;
    action?: string;
    from?: string;
    to?: string;
    sort?: 'createdAt' | 'actor' | 'action' | 'target';
    dir?: 'asc' | 'desc';
    page?: number;
    pageSize?: number;
  }): Promise<{ items: AuditLog[]; total: number; page: number; pageSize: number }> {
    if (!USE_MOCK) {
      const sp = new URLSearchParams();
      if (params.q) sp.set('q', params.q);
      if (params.action) sp.set('action', params.action);
      if (params.from) sp.set('from', params.from);
      if (params.to) sp.set('to', params.to);
      if (params.sort) sp.set('sort', params.sort === 'createdAt' ? 'created_at' : params.sort);
      if (params.dir) sp.set('dir', params.dir);
      sp.set('page', String(params.page ?? 1));
      sp.set('pageSize', String(params.pageSize ?? 15));
      return httpRequest(`/admin/audit?${sp.toString()}`);
    }
    await delay(80);
    const db = loadDb();
    const q = (params.q ?? '').trim().toLowerCase();
    const action = (params.action ?? '').trim();
    const from = params.from ?? '';
    const to = params.to ? `${params.to}T23:59:59Z` : '';
    let filtered = db.auditLogs.filter((l) => {
      if (q && !`${l.actor} ${l.action} ${l.target}`.toLowerCase().includes(q)) return false;
      if (action && l.action !== action) return false;
      if (from && l.createdAt < from) return false;
      if (to && l.createdAt > to) return false;
      return true;
    });
    const sortKey = params.sort ?? 'createdAt';
    const dir = params.dir === 'asc' ? 1 : -1;
    filtered = [...filtered].sort((a, b) => String(a[sortKey] ?? '').localeCompare(String(b[sortKey] ?? '')) * dir);
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.max(1, params.pageSize ?? 15);
    return {
      items: filtered.slice((page - 1) * pageSize, page * pageSize),
      total: filtered.length,
      page,
      pageSize,
    };
  },

  // --- Phase A: RBAC, Admin Staff, Sessions, Login History, Search ---
  async adminGetPermissions(): Promise<PermissionDef[]> {
    if (!USE_MOCK) return httpRequest<PermissionDef[]>('/admin/permissions');
    return PERMISSIONS;
  },

  async adminGetRoles(): Promise<RoleRecord[]> {
    if (!USE_MOCK) return httpRequest<RoleRecord[]>('/admin/roles');
    await delay(80);
    const db = loadDb();
    return db.roles.map((r) => ({
      ...r,
      userCount: db.users.filter((u) => (u.role === 'admin' || u.role === 'super_admin') && u.roleId === r.id).length,
    }));
  },

  async adminSaveRole(
    role: Partial<RoleRecord> & { name: string; permissions: string[] },
    actorName: string,
  ): Promise<RoleRecord> {
    if (!USE_MOCK) {
      if (role.id) {
        await httpRequest(`/admin/roles/${role.id}`, { method: 'PUT', body: JSON.stringify(role) });
        const list = await api.adminGetRoles();
        const found = list.find((r) => r.id === role.id);
        if (!found) apiError('NOT_FOUND', 'Role not found');
        return found;
      }
      return httpRequest<RoleRecord>('/admin/roles', { method: 'POST', body: JSON.stringify(role) });
    }
    await delay(140);
    const db = loadDb();
    if (role.id) {
      const idx = db.roles.findIndex((r) => r.id === role.id);
      if (idx === -1) apiError('NOT_FOUND', 'Role not found');
      const before = { ...db.roles[idx] };
      const nextPerms = db.roles[idx].slug === 'super_admin' ? ALL_PERMISSION_KEYS : role.permissions;
      db.roles[idx] = { ...db.roles[idx], name: role.name, description: role.description ?? db.roles[idx].description, permissions: nextPerms };
      // Propagate permissions to assigned staff users immediately
      db.users = db.users.map((u) => (u.roleId === role.id ? { ...u, permissions: nextPerms, roleName: role.name } : u));
      pushAudit(db, actorName, 'role.update', role.name, { before, after: db.roles[idx] });
      saveDb(db);
      return db.roles[idx];
    }
    const created: RoleRecord = {
      id: `role_${Date.now()}`,
      slug: role.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''),
      name: role.name.trim(),
      description: (role.description ?? '').trim(),
      isSystem: false,
      permissions: role.permissions,
      userCount: 0,
      createdAt: new Date().toISOString(),
    };
    db.roles.push(created);
    pushAudit(db, actorName, 'role.create', created.name, { after: created });
    saveDb(db);
    return created;
  },

  async adminDeleteRole(roleId: string, actorName: string): Promise<void> {
    if (!USE_MOCK) {
      await httpRequest(`/admin/roles/${roleId}`, { method: 'DELETE' });
      return;
    }
    await delay(120);
    const db = loadDb();
    const role = db.roles.find((r) => r.id === roleId);
    if (!role) apiError('NOT_FOUND', 'Role not found');
    if (role.isSystem) apiError('SYSTEM_ROLE', 'System roles cannot be deleted.');
    if (db.users.some((u) => u.roleId === roleId)) {
      apiError('ROLE_IN_USE', 'Reassign staff members before deleting this role.');
    }
    db.roles = db.roles.filter((r) => r.id !== roleId);
    pushAudit(db, actorName, 'role.delete', role.name, { before: role });
    saveDb(db);
  },

  async adminGetAdmins(): Promise<User[]> {
    if (!USE_MOCK) return httpRequest<User[]>('/admin/admins');
    await delay(80);
    const db = loadDb();
    return db.users
      .filter((u) => u.role === 'admin' || u.role === 'super_admin')
      .map((u) => {
        const r = db.roles.find((x) => x.id === u.roleId);
        return { ...stripPassword(u), roleName: r?.name ?? u.roleName ?? u.role };
      });
  },

  async adminCreateAdmin(
    input: { name: string; email: string; phone: string; password: string; roleId: string },
    actorName: string,
  ): Promise<User> {
    if (!USE_MOCK) {
      return httpRequest<User>('/admin/admins', { method: 'POST', body: JSON.stringify(input) });
    }
    await delay(160);
    const db = loadDb();
    if (db.users.some((u) => u.email.toLowerCase() === input.email.trim().toLowerCase())) {
      apiError('EMAIL_EXISTS', 'An account with this email already exists.');
    }
    const role = db.roles.find((r) => r.id === input.roleId);
    if (!role) apiError('INVALID_ROLE', 'Selected role does not exist.');
    const created: MockUserRecord = {
      id: `adm_${Date.now()}`,
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      phone: input.phone.trim(),
      passwordHash: input.password,
      role: role.slug === 'super_admin' ? 'super_admin' : 'admin',
      roleId: role.id,
      roleName: role.name,
      permissions: role.permissions,
      status: 'active',
      planId: 'plan_business',
      planExpiresAt: '2028-12-31T00:00:00Z',
      walletBalance: 0,
      twoFactorEnabled: false,
      notifyEmail: true,
      notifyTelegram: false,
      defaultTimeoutMinutes: 15,
      apiIpAllowList: [],
      tags: ['staff'],
      createdAt: new Date().toISOString(),
    };
    db.users.unshift(created);
    pushAudit(db, actorName, 'admin.create', created.email, { after: { name: created.name, role: role.name } });
    saveDb(db);
    return stripPassword(created);
  },

  async adminUpdateAdmin(
    adminId: string,
    patch: { roleId?: string; status?: 'active' | 'suspended'; twoFactorEnabled?: boolean },
    actorName: string,
  ): Promise<void> {
    if (!USE_MOCK) {
      await httpRequest(`/admin/admins/${adminId}`, { method: 'PUT', body: JSON.stringify(patch) });
      return;
    }
    await delay(120);
    const db = loadDb();
    const u = db.users.find((x) => x.id === adminId);
    if (!u) apiError('NOT_FOUND', 'Admin user not found');
    const before = { roleId: u.roleId, status: u.status, twoFactorEnabled: u.twoFactorEnabled };
    if (patch.roleId) {
      const role = db.roles.find((r) => r.id === patch.roleId);
      if (role) {
        u.roleId = role.id;
        u.roleName = role.name;
        u.role = role.slug === 'super_admin' ? 'super_admin' : 'admin';
        u.permissions = role.permissions;
      }
    }
    if (patch.status) u.status = patch.status;
    if (patch.twoFactorEnabled !== undefined) u.twoFactorEnabled = patch.twoFactorEnabled;
    pushAudit(db, actorName, 'admin.update', u.email, { before, after: patch });
    saveDb(db);
  },

  async adminGetSessions(): Promise<AdminSession[]> {
    if (!USE_MOCK) return httpRequest<AdminSession[]>('/admin/sessions');
    return loadDb().adminSessions;
  },

  async adminRevokeSession(sessionId: string, actorName: string): Promise<void> {
    if (!USE_MOCK) {
      await httpRequest(`/admin/sessions/${sessionId}`, { method: 'DELETE' });
      return;
    }
    const db = loadDb();
    const s = db.adminSessions.find((x) => x.id === sessionId);
    if (s) s.revoked = true;
    pushAudit(db, actorName, 'admin.session.revoke', s?.userEmail ?? sessionId);
    saveDb(db);
  },

  async adminQueryLoginHistory(params: {
    q?: string;
    status?: string;
    page?: number;
    pageSize?: number;
  }): Promise<{ items: LoginHistoryItem[]; total: number; page: number; pageSize: number }> {
    if (!USE_MOCK) {
      const sp = new URLSearchParams();
      if (params.q) sp.set('q', params.q);
      if (params.status) sp.set('status', params.status);
      sp.set('page', String(params.page ?? 1));
      sp.set('pageSize', String(params.pageSize ?? 15));
      return httpRequest(`/admin/login-history?${sp.toString()}`);
    }
    await delay(80);
    const db = loadDb();
    const q = (params.q ?? '').trim().toLowerCase();
    const st = params.status ?? '';
    const filtered = db.loginHistory.filter((item) => {
      if (q && !`${item.email} ${item.ipAddress} ${item.device} ${item.location}`.toLowerCase().includes(q)) return false;
      if (st && item.status !== st) return false;
      return true;
    });
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.max(1, params.pageSize ?? 15);
    return { items: filtered.slice((page - 1) * pageSize, page * pageSize), total: filtered.length, page, pageSize };
  },

  async adminGlobalSearch(q: string): Promise<AdminGlobalSearchResult> {
    if (!USE_MOCK) return httpRequest<AdminGlobalSearchResult>(`/admin/search?q=${encodeURIComponent(q)}`);
    const term = q.trim().toLowerCase();
    if (term.length < 2) return { users: [], invoices: [], sms: [] };
    const db = loadDb();
    return {
      users: db.users
        .filter((u) => `${u.name} ${u.email} ${u.phone}`.toLowerCase().includes(term))
        .slice(0, 5)
        .map((u) => ({ id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role, status: u.status })),
      invoices: db.invoices
        .filter((i) => `${i.publicId} ${i.trxId ?? ''} ${i.orderId} ${i.customerName}`.toLowerCase().includes(term))
        .slice(0, 5)
        .map((i) => ({ id: i.id, publicId: i.publicId, amount: i.amount, status: i.status, trxId: i.trxId, customerName: i.customerName })),
      sms: db.smsMessages
        .filter((s) => `${s.sender} ${s.trxId ?? ''} ${s.body}`.toLowerCase().includes(term))
        .slice(0, 5)
        .map((s) => ({ id: s.id, sender: s.sender, trxId: s.trxId, amount: s.amount, status: s.status })),
    };
  },

  async adminUpdateSiteSettings(settings: SiteSettings, actorName: string): Promise<SiteSettings> {
    if (!USE_MOCK) {
      await httpRequest('/admin/settings', { method: 'PUT', body: JSON.stringify(settings) });
      return settings;
    }
    const db = loadDb();
    const before = { ...db.settings };
    db.settings = settings;
    pushAudit(db, actorName, 'settings.update', settings.brandName, { before, after: settings });
    saveDb(db);
    return settings;
  },

  async adminTestSmtp(to: string, actorName: string): Promise<{ ok: boolean; message: string }> {
    if (!USE_MOCK) {
      return httpRequest('/admin/settings/test-smtp', { method: 'POST', body: JSON.stringify({ to }) });
    }
    await delay(300);
    const db = loadDb();
    db.systemErrorLogs.unshift({
      id: `err_${Date.now()}`,
      level: 'info',
      service: 'smtp',
      message: `SMTP test email simulated to ${to}`,
      createdAt: new Date().toISOString(),
    });
    pushAudit(db, actorName, 'settings.smtp.test', to);
    saveDb(db);
    return { ok: true, message: `Test email simulated to ${to}` };
  },

  async resetDemoData(): Promise<void> {
    if (!USE_MOCK) {
      await httpRequest('/admin/settings/reset-demo', { method: 'POST' });
      return;
    }
    saveDb(createSeedDatabase());
  },

  // --- Phase B: Enhanced Users, Subscriptions, Entitlements ---
  async adminQueryUsers(params: {
    q?: string;
    plan?: string;
    planStatus?: string;
    status?: string;
    expiring?: '3' | '7' | '30' | 'expired' | 'never' | '';
    sort?: 'name' | 'createdAt' | 'lastLoginAt' | 'totalCollected' | 'daysLeft';
    dir?: 'asc' | 'desc';
    page?: number;
    pageSize?: number;
  }): Promise<{ items: AdminUserRow[]; total: number; page: number; pageSize: number }> {
    if (!USE_MOCK) {
      const sp = new URLSearchParams();
      if (params.q) sp.set('q', params.q);
      if (params.plan) sp.set('plan', params.plan);
      if (params.planStatus) sp.set('planStatus', params.planStatus);
      if (params.status) sp.set('status', params.status);
      if (params.expiring) sp.set('expiring', params.expiring);
      if (params.sort) sp.set('sort', params.sort);
      if (params.dir) sp.set('dir', params.dir);
      sp.set('page', String(params.page ?? 1));
      sp.set('pageSize', String(params.pageSize ?? 12));
      return httpRequest(`/admin/users?${sp.toString()}`);
    }
    await delay(100);
    const db = loadDb();
    let rows = db.users
      .filter((u) => !u.deletedAt)
      .map((u) => buildAdminUserRow(db, u));

    const q = (params.q ?? '').trim().toLowerCase();
    if (q) {
      rows = rows.filter((u) =>
        `${u.name} ${u.email} ${u.phone} ${(u.tags ?? []).join(' ')} ${u.planName}`.toLowerCase().includes(q),
      );
    }
    if (params.plan) rows = rows.filter((u) => u.planId === params.plan);
    if (params.planStatus) rows = rows.filter((u) => u.planStatus === params.planStatus);
    if (params.status) rows = rows.filter((u) => u.status === params.status);
    if (params.expiring) {
      if (params.expiring === 'never') rows = rows.filter((u) => u.planStatus === 'none');
      else if (params.expiring === 'expired') rows = rows.filter((u) => u.planStatus === 'expired');
      else {
        const days = Number(params.expiring);
        rows = rows.filter((u) => u.daysLeft !== null && u.daysLeft >= 0 && u.daysLeft <= days);
      }
    }

    const sortKey = params.sort ?? 'createdAt';
    const dir = params.dir === 'asc' ? 1 : -1;
    rows.sort((a, b) => {
      if (sortKey === 'totalCollected') return (a.totalCollected - b.totalCollected) * dir;
      if (sortKey === 'daysLeft') return ((a.daysLeft ?? -9999) - (b.daysLeft ?? -9999)) * dir;
      return String(a[sortKey] ?? '').localeCompare(String(b[sortKey] ?? '')) * dir;
    });

    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.max(1, params.pageSize ?? 12);
    return { items: rows.slice((page - 1) * pageSize, page * pageSize), total: rows.length, page, pageSize };
  },

  async adminGetUserDetail(userId: string): Promise<AdminUserDetail> {
    if (!USE_MOCK) return httpRequest<AdminUserDetail>(`/admin/users/${userId}`);
    await delay(100);
    const db = loadDb();
    const u = db.users.find((x) => x.id === userId && !x.deletedAt);
    if (!u) apiError('NOT_FOUND', 'User not found');
    return {
      user: buildAdminUserRow(db, u),
      plan: db.plans.find((p) => p.id === u.planId) ?? null,
      effectiveLimits: computeEffectiveLimits(db, u),
      subscriptions: db.subscriptions.filter((s) => s.userId === userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      planHistory: db.planHistory.filter((h) => h.userId === userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      creditsLedger: db.creditsLedger.filter((c) => c.userId === userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      brands: db.brands.filter((b) => b.userId === userId),
      wallets: db.wallets.filter((w) => w.userId === userId),
      devices: db.devices.filter((d) => d.userId === userId),
      invoices: db.invoices.filter((i) => i.userId === userId).slice(0, 25),
      smsMessages: db.smsMessages.filter((s) => s.userId === userId).slice(0, 25),
      planOrders: db.planOrders.filter((o) => o.userId === userId),
      loginHistory: db.loginHistory.filter((l) => l.userId === userId || l.email === u.email).slice(0, 25),
      auditLogs: db.auditLogs.filter((a) => a.actorId === userId || a.target.includes(u.email) || a.target.includes(u.name)).slice(0, 25),
    };
  },

  async adminUpdateUserProfile(
    userId: string,
    patch: {
      name?: string;
      phone?: string;
      status?: 'active' | 'suspended' | 'banned';
      tags?: string[];
      internalNotes?: string;
      limitsOverride?: LimitsOverride | null;
    },
    actorName: string,
  ): Promise<AdminUserRow> {
    if (!USE_MOCK) {
      await httpRequest(`/admin/users/${userId}`, { method: 'PUT', body: JSON.stringify(patch) });
      return (await api.adminGetUserDetail(userId)).user;
    }
    await delay(140);
    const db = loadDb();
    const u = db.users.find((x) => x.id === userId);
    if (!u) apiError('NOT_FOUND', 'User not found');
    const before = { name: u.name, phone: u.phone, status: u.status, tags: u.tags, internalNotes: u.internalNotes, limitsOverride: u.limitsOverride };
    Object.assign(u, patch);
    if (patch.limitsOverride !== undefined) applyDowngradeLimits(db, u);
    pushAudit(db, actorName, 'admin.user.update', u.email, { before, after: patch });
    saveDb(db);
    return buildAdminUserRow(db, u);
  },

  async adminChangeUserPlan(
    userId: string,
    input: { action: 'assign' | 'extend' | 'revoke'; planId?: string; days?: number; reason: string; enforceDowngrade?: boolean },
    actorName: string,
  ): Promise<AdminUserDetail> {
    if (!USE_MOCK) {
      await httpRequest(`/admin/users/${userId}/plan`, { method: 'POST', body: JSON.stringify(input) });
      return api.adminGetUserDetail(userId);
    }
    await delay(160);
    const db = loadDb();
    const u = db.users.find((x) => x.id === userId);
    if (!u) apiError('NOT_FOUND', 'User not found');
    const prevPlan = db.plans.find((p) => p.id === u.planId);
    const before = { planId: u.planId, planExpiresAt: u.planExpiresAt };

    if (input.action === 'revoke') {
      u.planId = '';
      u.planExpiresAt = '';
      for (const s of db.subscriptions) {
        if (s.userId === userId && (s.status === 'active' || s.status === 'trial')) {
          s.status = 'cancelled';
          s.cancelledAt = new Date().toISOString();
          s.reason = input.reason || 'Revoked by admin';
        }
      }
      db.planHistory.unshift({
        id: `ph_${Date.now()}`,
        userId,
        fromPlanId: prevPlan?.id ?? null,
        fromPlanName: prevPlan?.nameEn ?? null,
        toPlanId: null,
        toPlanName: null,
        action: 'revoke',
        reason: input.reason || 'Revoked by admin',
        actorName,
        createdAt: new Date().toISOString(),
      });
      if (input.enforceDowngrade !== false) applyDowngradeLimits(db, u);
    } else if (input.action === 'extend') {
      const addDays = Math.max(1, Number(input.days) || 30);
      const base = u.planExpiresAt && new Date(u.planExpiresAt).getTime() > Date.now() ? new Date(u.planExpiresAt).getTime() : Date.now();
      const nextExp = new Date(base + addDays * 86400000).toISOString();
      u.planExpiresAt = nextExp;
      const latestSub = db.subscriptions.find((s) => s.userId === userId);
      if (latestSub) {
        latestSub.expiresAt = nextExp;
        if (latestSub.status === 'expired') latestSub.status = 'active';
      }
      db.planHistory.unshift({
        id: `ph_${Date.now()}`,
        userId,
        fromPlanId: prevPlan?.id ?? null,
        fromPlanName: prevPlan?.nameEn ?? null,
        toPlanId: prevPlan?.id ?? null,
        toPlanName: prevPlan?.nameEn ?? null,
        action: 'extend',
        daysDelta: addDays,
        reason: input.reason || `Extended by ${addDays} days`,
        actorName,
        createdAt: new Date().toISOString(),
      });
    } else {
      const nextPlan = db.plans.find((p) => p.id === input.planId);
      if (!nextPlan) apiError('NOT_FOUND', 'Plan not found');
      const duration = Math.max(1, Number(input.days) || nextPlan.durationDays);
      const nextExp = new Date(Date.now() + duration * 86400000).toISOString();
      u.planId = nextPlan.id;
      u.planExpiresAt = nextExp;
      for (const s of db.subscriptions) {
        if (s.userId === userId && (s.status === 'active' || s.status === 'trial')) {
          s.status = 'cancelled';
          s.cancelledAt = new Date().toISOString();
        }
      }
      db.subscriptions.unshift({
        id: `sub_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        userId,
        userName: u.name,
        userEmail: u.email,
        planId: nextPlan.id,
        planName: nextPlan.nameEn,
        status: nextPlan.billingCycle === 'trial' ? 'trial' : 'active',
        startedAt: new Date().toISOString(),
        expiresAt: nextExp,
        amountPaid: 0,
        source: 'admin',
        autoRenew: false,
        reason: input.reason,
        createdAt: new Date().toISOString(),
      });
      const historyAction = prevPlan
        ? nextPlan.priceBdt > prevPlan.priceBdt
          ? 'upgrade'
          : nextPlan.priceBdt < prevPlan.priceBdt
            ? 'downgrade'
            : 'assign'
        : 'assign';
      db.planHistory.unshift({
        id: `ph_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        userId,
        fromPlanId: prevPlan?.id ?? null,
        fromPlanName: prevPlan?.nameEn ?? null,
        toPlanId: nextPlan.id,
        toPlanName: nextPlan.nameEn,
        action: historyAction,
        daysDelta: duration,
        reason: input.reason || `Assigned ${nextPlan.nameEn}`,
        actorName,
        createdAt: new Date().toISOString(),
      });
      if (input.enforceDowngrade !== false) applyDowngradeLimits(db, u);
    }

    pushAudit(db, actorName, `admin.user.plan.${input.action}`, u.email, {
      before,
      after: { planId: u.planId, planExpiresAt: u.planExpiresAt, reason: input.reason },
    });
    saveDb(db);
    return api.adminGetUserDetail(userId);
  },

  async adminAdjustUserCredit(
    userId: string,
    delta: number,
    reason: string,
    actorName: string,
  ): Promise<CreditLedgerEntry> {
    if (!USE_MOCK) {
      return httpRequest<CreditLedgerEntry>(`/admin/users/${userId}/credit`, {
        method: 'POST',
        body: JSON.stringify({ delta, reason }),
      });
    }
    await delay(140);
    const db = loadDb();
    const u = db.users.find((x) => x.id === userId);
    if (!u) apiError('NOT_FOUND', 'User not found');
    const before = { walletBalance: u.walletBalance };
    u.walletBalance = Math.max(0, u.walletBalance + delta);
    const entry: CreditLedgerEntry = {
      id: `cl_${Date.now()}`,
      userId,
      delta,
      balanceAfter: u.walletBalance,
      reason: reason.trim() || 'Manual admin adjustment',
      actorName,
      createdAt: new Date().toISOString(),
    };
    db.creditsLedger.unshift(entry);
    pushAudit(db, actorName, 'admin.user.credit', u.email, { before, after: { delta, balanceAfter: u.walletBalance, reason } });
    saveDb(db);
    return entry;
  },

  async adminSoftDeleteUser(userId: string, actorName: string): Promise<void> {
    if (!USE_MOCK) {
      await httpRequest(`/admin/users/${userId}`, { method: 'DELETE' });
      return;
    }
    await delay(140);
    const db = loadDb();
    const u = db.users.find((x) => x.id === userId);
    if (!u) apiError('NOT_FOUND', 'User not found');
    u.deletedAt = new Date().toISOString();
    u.status = 'suspended';
    pushAudit(db, actorName, 'admin.user.delete', u.email);
    saveDb(db);
  },

  async adminBulkUsers(
    userIds: string[],
    action: 'suspend' | 'activate' | 'extend' | 'assign_plan',
    payload: { planId?: string; days?: number; reason?: string },
    actorName: string,
  ): Promise<void> {
    for (const id of userIds) {
      if (action === 'suspend') await api.adminUpdateUserProfile(id, { status: 'suspended' }, actorName);
      else if (action === 'activate') await api.adminUpdateUserProfile(id, { status: 'active' }, actorName);
      else if (action === 'extend') await api.adminChangeUserPlan(id, { action: 'extend', days: payload.days ?? 7, reason: payload.reason ?? 'Bulk extend' }, actorName);
      else if (action === 'assign_plan' && payload.planId) await api.adminChangeUserPlan(id, { action: 'assign', planId: payload.planId, days: payload.days, reason: payload.reason ?? 'Bulk plan assign' }, actorName);
    }
  },

  async adminRecordImpersonation(target: User, actorName: string): Promise<void> {
    if (!USE_MOCK) {
      await httpRequest(`/admin/users/${target.id}/impersonate`, { method: 'POST' });
      return;
    }
    const db = loadDb();
    pushAudit(db, actorName, 'admin.user.impersonate', target.email);
    saveDb(db);
  },

  async adminQuerySubscriptions(params: {
    q?: string;
    status?: string;
    planId?: string;
    source?: string;
    expiring?: '7' | '30' | '';
    page?: number;
    pageSize?: number;
  }): Promise<{
    items: SubscriptionRecord[];
    total: number;
    page: number;
    pageSize: number;
    kpis: { active: number; trial: number; expired: number; cancelled: number; mrr: number; expiring7d: number };
  }> {
    if (!USE_MOCK) {
      const sp = new URLSearchParams();
      if (params.q) sp.set('q', params.q);
      if (params.status) sp.set('status', params.status);
      if (params.planId) sp.set('planId', params.planId);
      if (params.source) sp.set('source', params.source);
      if (params.expiring) sp.set('expiring', params.expiring);
      sp.set('page', String(params.page ?? 1));
      sp.set('pageSize', String(params.pageSize ?? 15));
      return httpRequest(`/admin/subscriptions?${sp.toString()}`);
    }
    await delay(90);
    const db = loadDb();
    const all = db.subscriptions.map((s) => {
      const u = db.users.find((x) => x.id === s.userId);
      const p = db.plans.find((x) => x.id === s.planId);
      return {
        ...s,
        userName: u?.name ?? s.userName ?? 'Unknown',
        userEmail: u?.email ?? s.userEmail ?? '',
        planName: p?.nameEn ?? s.planName ?? s.planId,
      };
    });
    const now = Date.now();
    const kpis = {
      active: all.filter((s) => s.status === 'active').length,
      trial: all.filter((s) => s.status === 'trial').length,
      expired: all.filter((s) => s.status === 'expired').length,
      cancelled: all.filter((s) => s.status === 'cancelled').length,
      mrr: all
        .filter((s) => s.status === 'active')
        .reduce((sum, s) => {
          const p = db.plans.find((x) => x.id === s.planId);
          if (!p) return sum;
          return sum + (p.billingCycle === 'yearly' ? Math.round(p.priceBdt / 12) : p.priceBdt);
        }, 0),
      expiring7d: all.filter((s) => {
        if (s.status !== 'active' && s.status !== 'trial') return false;
        const d = (new Date(s.expiresAt).getTime() - now) / 86400000;
        return d >= 0 && d <= 7;
      }).length,
    };

    let filtered = all;
    const q = (params.q ?? '').trim().toLowerCase();
    if (q) filtered = filtered.filter((s) => `${s.userName} ${s.userEmail} ${s.planName} ${s.source}`.toLowerCase().includes(q));
    if (params.status) filtered = filtered.filter((s) => s.status === params.status);
    if (params.planId) filtered = filtered.filter((s) => s.planId === params.planId);
    if (params.source) filtered = filtered.filter((s) => s.source === params.source);
    if (params.expiring) {
      const days = Number(params.expiring);
      filtered = filtered.filter((s) => {
        const d = (new Date(s.expiresAt).getTime() - now) / 86400000;
        return (s.status === 'active' || s.status === 'trial') && d >= 0 && d <= days;
      });
    }
    filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.max(1, params.pageSize ?? 15);
    return { items: filtered.slice((page - 1) * pageSize, page * pageSize), total: filtered.length, page, pageSize, kpis };
  },

  async adminBulkSubscriptions(
    subIds: string[],
    action: 'extend' | 'cancel',
    days: number,
    actorName: string,
  ): Promise<void> {
    const db = loadDb();
    for (const id of subIds) {
      const s = db.subscriptions.find((x) => x.id === id);
      if (!s) continue;
      if (action === 'cancel') {
        s.status = 'cancelled';
        s.cancelledAt = new Date().toISOString();
        s.reason = 'Bulk cancelled by admin';
      } else {
        const base = new Date(s.expiresAt).getTime() > Date.now() ? new Date(s.expiresAt).getTime() : Date.now();
        s.expiresAt = new Date(base + days * 86400000).toISOString();
        if (s.status === 'expired') s.status = 'active';
        const u = db.users.find((x) => x.id === s.userId);
        if (u) u.planExpiresAt = s.expiresAt;
      }
    }
    pushAudit(db, actorName, `admin.subscription.bulk_${action}`, `${subIds.length} subscriptions`);
    saveDb(db);
  },

  // --- Phase C: Platform Gateway, Plan Orders, Platform Invoices, Coupons, Merchant Billing ---
  async adminGetPlatformWallets(): Promise<PlatformWallet[]> {
    if (!USE_MOCK) return httpRequest<PlatformWallet[]>('/admin/platform-gateway/wallets');
    return [...loadDb().platformWallets].sort((a, b) => a.priority - b.priority);
  },

  async adminSavePlatformWallet(
    wallet: Partial<PlatformWallet> & { method: PlatformWallet['method']; number: string; label: string },
    actorName: string,
  ): Promise<PlatformWallet> {
    if (!USE_MOCK) {
      return httpRequest<PlatformWallet>(wallet.id ? `/admin/platform-gateway/wallets/${wallet.id}` : '/admin/platform-gateway/wallets', {
        method: wallet.id ? 'PUT' : 'POST',
        body: JSON.stringify(wallet),
      });
    }
    const db = loadDb();
    if (wallet.id) {
      const idx = db.platformWallets.findIndex((w) => w.id === wallet.id);
      if (idx === -1) apiError('NOT_FOUND', 'Wallet not found');
      const before = { ...db.platformWallets[idx] };
      db.platformWallets[idx] = { ...db.platformWallets[idx], ...wallet };
      pushAudit(db, actorName, 'gateway.wallet.update', wallet.label, { before, after: db.platformWallets[idx] });
      saveDb(db);
      return db.platformWallets[idx];
    }
    const created: PlatformWallet = {
      id: `pw_${Date.now()}`,
      method: wallet.method,
      type: wallet.type ?? 'personal',
      number: wallet.number.trim(),
      label: wallet.label.trim(),
      minAmount: wallet.minAmount ?? 10,
      maxAmount: wallet.maxAmount ?? 50000,
      deviceId: wallet.deviceId ?? 'any',
      priority: wallet.priority ?? 1,
      dailyLimit: wallet.dailyLimit ?? 250000,
      bankDetails: wallet.bankDetails ?? '',
      active: wallet.active ?? true,
      createdAt: new Date().toISOString(),
    };
    db.platformWallets.push(created);
    pushAudit(db, actorName, 'gateway.wallet.create', `${created.method}:${created.number}`, { after: created });
    saveDb(db);
    return created;
  },

  async adminDeletePlatformWallet(id: string, actorName: string): Promise<void> {
    if (!USE_MOCK) {
      await httpRequest(`/admin/platform-gateway/wallets/${id}`, { method: 'DELETE' });
      return;
    }
    const db = loadDb();
    const w = db.platformWallets.find((x) => x.id === id);
    db.platformWallets = db.platformWallets.filter((x) => x.id !== id);
    pushAudit(db, actorName, 'gateway.wallet.delete', w?.number ?? id, { before: w });
    saveDb(db);
  },

  async adminGetPlatformGatewaySettings(): Promise<PlatformGatewaySettings> {
    if (!USE_MOCK) return httpRequest<PlatformGatewaySettings>('/admin/platform-gateway/settings');
    return loadDb().platformGatewaySettings;
  },

  async adminSavePlatformGatewaySettings(settings: PlatformGatewaySettings, actorName: string): Promise<PlatformGatewaySettings> {
    if (!USE_MOCK) {
      await httpRequest('/admin/platform-gateway/settings', { method: 'PUT', body: JSON.stringify(settings) });
      return settings;
    }
    const db = loadDb();
    const before = { ...db.platformGatewaySettings };
    db.platformGatewaySettings = settings;
    pushAudit(db, actorName, 'gateway.settings.update', 'platform_gateway_settings', { before, after: settings });
    saveDb(db);
    return settings;
  },

  async adminSimulatePlatformPayment(orderId: string, actorName: string): Promise<void> {
    if (!USE_MOCK) {
      await httpRequest('/admin/platform-gateway/simulate', { method: 'POST', body: JSON.stringify({ orderId }) });
      return;
    }
    await api.adminApprovePlanOrder(orderId, actorName, 'Simulated via Platform Gateway Test Mode');
  },

  async adminQueryPlanOrders(params: { q?: string; status?: string; page?: number; pageSize?: number }): Promise<{
    items: PlanOrder[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    if (!USE_MOCK) {
      const sp = new URLSearchParams();
      if (params.q) sp.set('q', params.q);
      if (params.status) sp.set('status', params.status);
      return httpRequest(`/admin/plan-orders?${sp.toString()}`);
    }
    await delay(80);
    const db = loadDb();
    const q = (params.q ?? '').trim().toLowerCase();
    const filtered = db.planOrders.filter((o) => {
      if (params.status && o.status !== params.status) return false;
      if (q && !`${o.userName} ${o.userEmail ?? ''} ${o.planName} ${o.trxId} ${o.couponCode ?? ''} ${o.invoicePublicId ?? ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.max(1, params.pageSize ?? 15);
    return { items: filtered.slice((page - 1) * pageSize, page * pageSize), total: filtered.length, page, pageSize };
  },

  async adminApprovePlanOrder(orderId: string, actorName: string, note = 'Approved by admin'): Promise<PlanOrder> {
    if (!USE_MOCK) {
      await httpRequest(`/admin/plan-orders/${orderId}/approve`, { method: 'POST' });
      const res = await api.adminQueryPlanOrders({});
      return res.items.find((x) => x.id === orderId)!;
    }
    const db = loadDb();
    const order = db.planOrders.find((o) => o.id === orderId);
    if (!order) apiError('NOT_FOUND', 'Order not found');
    order.status = 'paid';
    const pinv = db.platformInvoices.find((p) => p.orderId === order.id);
    if (pinv) {
      pinv.status = 'paid';
      pinv.paidAt = new Date().toISOString();
    }
    const u = db.users.find((x) => x.id === order.userId);
    const plan = db.plans.find((p) => p.id === order.planId);
    if (u && plan) {
      const base = u.planExpiresAt && new Date(u.planExpiresAt).getTime() > Date.now() ? new Date(u.planExpiresAt).getTime() : Date.now();
      const nextExp = new Date(base + (plan.durationDays || 30) * 86400000).toISOString();
      const prevPlanId = u.planId;
      u.planId = plan.id;
      u.planExpiresAt = nextExp;
      db.subscriptions.unshift({
        id: `sub_${Date.now()}`,
        userId: u.id,
        userName: u.name,
        userEmail: u.email,
        planId: plan.id,
        planName: plan.nameEn,
        status: plan.billingCycle === 'trial' ? 'trial' : 'active',
        startedAt: new Date().toISOString(),
        expiresAt: nextExp,
        amountPaid: order.amountBdt,
        source: 'order',
        autoRenew: false,
        createdAt: new Date().toISOString(),
      });
      db.planHistory.unshift({
        id: `ph_${Date.now()}`,
        userId: u.id,
        fromPlanId: prevPlanId || null,
        fromPlanName: db.plans.find((p) => p.id === prevPlanId)?.nameEn ?? null,
        toPlanId: plan.id,
        toPlanName: plan.nameEn,
        action: 'order_approved',
        daysDelta: plan.durationDays,
        reason: note,
        actorName,
        createdAt: new Date().toISOString(),
      });
    }
    pushAudit(db, actorName, 'plan_order.approve', `${order.id} (${order.trxId})`, { after: { status: 'paid', note } });
    saveDb(db);
    return order;
  },

  async adminRejectPlanOrder(orderId: string, reason: string, actorName: string): Promise<PlanOrder> {
    if (!USE_MOCK) {
      await httpRequest(`/admin/plan-orders/${orderId}/reject`, { method: 'POST', body: JSON.stringify({ reason }) });
      const res = await api.adminQueryPlanOrders({});
      return res.items.find((x) => x.id === orderId)!;
    }
    const db = loadDb();
    const order = db.planOrders.find((o) => o.id === orderId);
    if (!order) apiError('NOT_FOUND', 'Order not found');
    order.status = 'rejected';
    order.rejectReason = reason || 'Rejected by admin';
    const pinv = db.platformInvoices.find((p) => p.orderId === order.id);
    if (pinv) pinv.status = 'failed';
    pushAudit(db, actorName, 'plan_order.reject', order.id, { after: { status: 'rejected', reason } });
    saveDb(db);
    return order;
  },

  async adminRefundPlanOrder(orderId: string, reason: string, actorName: string): Promise<PlanOrder> {
    if (!USE_MOCK) {
      await httpRequest(`/admin/plan-orders/${orderId}/refund`, { method: 'POST', body: JSON.stringify({ reason }) });
      const res = await api.adminQueryPlanOrders({});
      return res.items.find((x) => x.id === orderId)!;
    }
    const db = loadDb();
    const order = db.planOrders.find((o) => o.id === orderId);
    if (!order) apiError('NOT_FOUND', 'Order not found');
    order.status = 'refunded';
    order.rejectReason = reason || 'Refunded to wallet credit';
    const pinv = db.platformInvoices.find((p) => p.orderId === order.id);
    if (pinv) pinv.status = 'refunded';
    const u = db.users.find((x) => x.id === order.userId);
    if (u) {
      u.walletBalance += order.amountBdt;
      db.creditsLedger.unshift({
        id: `cl_${Date.now()}`,
        userId: u.id,
        delta: order.amountBdt,
        balanceAfter: u.walletBalance,
        reason: `Refund for order ${order.id}: ${reason}`,
        actorName,
        createdAt: new Date().toISOString(),
      });
    }
    pushAudit(db, actorName, 'plan_order.refund', order.id, { after: { amount: order.amountBdt, reason } });
    saveDb(db);
    return order;
  },

  async adminQueryPlatformInvoices(params: { q?: string; status?: string; page?: number; pageSize?: number }): Promise<{
    items: PlatformInvoice[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    if (!USE_MOCK) {
      return httpRequest(`/admin/platform-invoices`);
    }
    await delay(80);
    const db = loadDb();
    const q = (params.q ?? '').trim().toLowerCase();
    const filtered = db.platformInvoices.filter((pi) => {
      if (params.status && pi.status !== params.status) return false;
      if (q && !`${pi.invoiceNumber} ${pi.userName} ${pi.userEmail} ${pi.planName}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.max(1, params.pageSize ?? 15);
    return { items: filtered.slice((page - 1) * pageSize, page * pageSize), total: filtered.length, page, pageSize };
  },

  async adminGetCoupons(): Promise<Coupon[]> {
    if (!USE_MOCK) return httpRequest<Coupon[]>('/admin/coupons');
    return loadDb().coupons;
  },

  async adminSaveCoupon(coupon: Partial<Coupon> & { code: string; type: 'percent' | 'fixed'; value: number }, actorName: string): Promise<Coupon> {
    if (!USE_MOCK) {
      return httpRequest<Coupon>('/admin/coupons', { method: 'POST', body: JSON.stringify(coupon) });
    }
    const db = loadDb();
    const cleanCode = coupon.code.trim().toUpperCase();
    if (coupon.id) {
      const idx = db.coupons.findIndex((c) => c.id === coupon.id);
      if (idx === -1) apiError('NOT_FOUND', 'Coupon not found');
      const before = { ...db.coupons[idx] };
      db.coupons[idx] = { ...db.coupons[idx], ...coupon, code: cleanCode };
      pushAudit(db, actorName, 'coupon.update', cleanCode, { before, after: db.coupons[idx] });
      saveDb(db);
      return db.coupons[idx];
    }
    if (db.coupons.some((c) => c.code === cleanCode)) {
      apiError('DUPLICATE_CODE', `Coupon ${cleanCode} already exists.`);
    }
    const created: Coupon = {
      id: `cpn_${Date.now()}`,
      code: cleanCode,
      type: coupon.type,
      value: coupon.value,
      maxDiscount: coupon.maxDiscount ?? null,
      applicablePlanIds: coupon.applicablePlanIds ?? [],
      minAmount: coupon.minAmount ?? 0,
      usageLimitTotal: coupon.usageLimitTotal ?? null,
      usageLimitPerUser: coupon.usageLimitPerUser ?? null,
      usedCount: 0,
      validFrom: coupon.validFrom ?? null,
      validTo: coupon.validTo ?? null,
      newUsersOnly: Boolean(coupon.newUsersOnly),
      stackable: Boolean(coupon.stackable),
      active: coupon.active ?? true,
      createdAt: new Date().toISOString(),
    };
    db.coupons.unshift(created);
    pushAudit(db, actorName, 'coupon.create', cleanCode, { after: created });
    saveDb(db);
    return created;
  },

  async adminDeleteCoupon(id: string, actorName: string): Promise<void> {
    if (!USE_MOCK) {
      await httpRequest(`/admin/coupons/${id}`, { method: 'DELETE' });
      return;
    }
    const db = loadDb();
    const target = db.coupons.find((c) => c.id === id);
    db.coupons = db.coupons.filter((c) => c.id !== id);
    pushAudit(db, actorName, 'coupon.delete', target?.code ?? id, { before: target });
    saveDb(db);
  },

  async adminGetCouponRedemptions(couponId: string): Promise<CouponRedemption[]> {
    if (!USE_MOCK) {
      const r = await httpRequest<{ items: CouponRedemption[] }>(`/admin/coupons/${couponId}/report`);
      return r.items;
    }
    return loadDb().couponRedemptions.filter((r) => r.couponId === couponId);
  },

  // --- Merchant Billing Endpoints ---
  async validateCoupon(code: string, planId: string): Promise<{ valid: true; code: string; discountBdt: number }> {
    if (!USE_MOCK) {
      return httpRequest('/billing/coupon/validate', { method: 'POST', body: JSON.stringify({ code, planId }) });
    }
    await delay(140);
    const db = loadDb();
    const plan = db.plans.find((p) => p.id === planId);
    if (!plan) apiError('NOT_FOUND', 'Plan not found.');
    const c = db.coupons.find((x) => x.code.toUpperCase() === code.trim().toUpperCase() && x.active);
    if (!c) apiError('INVALID_COUPON', 'Coupon code is invalid or inactive.');
    if (c.usageLimitTotal && c.usedCount >= c.usageLimitTotal) apiError('COUPON_EXHAUSTED', 'Coupon usage limit reached.');
    if (c.applicablePlanIds.length > 0 && !c.applicablePlanIds.includes(planId)) apiError('PLAN_MISMATCH', 'Coupon does not apply to this plan.');
    if (plan.priceBdt < c.minAmount) apiError('MIN_AMOUNT', `Minimum order amount ৳${c.minAmount} required.`);
    let discount = c.type === 'percent' ? (plan.priceBdt * c.value) / 100 : c.value;
    if (c.maxDiscount) discount = Math.min(discount, c.maxDiscount);
    discount = Math.min(plan.priceBdt, Math.round(discount * 100) / 100);
    return { valid: true, code: c.code, discountBdt: discount };
  },

  async createBillingOrder(input: {
    userId: string;
    userName: string;
    userEmail: string;
    planId: string;
    couponCode?: string;
    useCredit?: boolean;
    paymentMode: 'auto' | 'manual' | 'credit';
    method: PaymentMethod | 'bank';
    trxId?: string;
  }): Promise<{ order: PlanOrder; invoiceNumber: string; paymentPath: string | null; updatedUser?: User }> {
    if (!USE_MOCK) {
      const r = await httpRequest<{ orderId: string; invoiceNumber: string; paymentUrl: string | null; status: PlanOrder['status'] }>('/billing/orders', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      return {
        order: {
          id: r.orderId,
          userId: input.userId,
          userName: input.userName,
          planId: input.planId,
          planName: '',
          amountBdt: 0,
          method: input.method === 'bank' ? 'bank' : input.method,
          trxId: input.trxId ?? 'PENDING',
          status: r.status,
          invoicePublicId: r.invoiceNumber,
          createdAt: new Date().toISOString(),
        },
        invoiceNumber: r.invoiceNumber,
        paymentPath: r.paymentUrl ? `/pay/?id=${encodeURIComponent(r.invoiceNumber)}` : null,
      };
    }
    await delay(220);
    const db = loadDb();
    const plan = db.plans.find((p) => p.id === input.planId);
    const user = db.users.find((u) => u.id === input.userId);
    if (!plan || !user) apiError('NOT_FOUND', 'Plan or user not found.');
    const gw = db.platformGatewaySettings;
    const subtotal = plan.priceBdt;
    let discount = 0;
    let appliedCoupon: Coupon | undefined;
    if (input.couponCode) {
      appliedCoupon = db.coupons.find((x) => x.code.toUpperCase() === input.couponCode!.trim().toUpperCase() && x.active);
      if (appliedCoupon) {
        discount = appliedCoupon.type === 'percent' ? (subtotal * appliedCoupon.value) / 100 : appliedCoupon.value;
        if (appliedCoupon.maxDiscount) discount = Math.min(discount, appliedCoupon.maxDiscount);
        discount = Math.min(subtotal, Math.round(discount * 100) / 100);
      }
    }
    const taxable = Math.max(0, subtotal - discount);
    const tax = Math.round(((taxable * gw.taxPercent) / 100) * 100) / 100;
    const gross = taxable + tax;
    const creditUsed = input.useCredit ? Math.min(user.walletBalance, gross) : 0;
    const totalDue = Math.max(0, Math.round((gross - creditUsed) * 100) / 100);

    const invoiceNumber = `${gw.invoicePrefix || 'PINV'}-${new Date().toISOString().slice(0, 7).replace('-', '')}-${String(Date.now()).slice(-4)}`;
    const orderId = `po_${Date.now()}`;
    const isPaidInstantly = totalDue === 0 && input.useCredit;

    const order: PlanOrder = {
      id: orderId,
      userId: user.id,
      userName: user.name,
      userEmail: user.email,
      planId: plan.id,
      planName: plan.nameEn,
      subtotalBdt: subtotal,
      discountBdt: discount,
      taxBdt: tax,
      creditUsedBdt: creditUsed,
      amountBdt: totalDue,
      couponCode: appliedCoupon?.code ?? null,
      method: isPaidInstantly ? 'credit' : input.method,
      trxId: isPaidInstantly ? `CREDIT-${String(Date.now()).slice(-5)}` : input.trxId?.trim().toUpperCase() || 'PENDING',
      invoicePublicId: invoiceNumber,
      status: isPaidInstantly ? 'paid' : input.paymentMode === 'manual' ? 'awaiting_verification' : 'pending',
      createdAt: new Date().toISOString(),
    };
    db.planOrders.unshift(order);

    db.platformInvoices.unshift({
      id: `pi_${Date.now()}`,
      invoiceNumber,
      userId: user.id,
      userName: user.name,
      userEmail: user.email,
      planId: plan.id,
      planName: plan.nameEn,
      orderId,
      systemInvoicePublicId: invoiceNumber,
      subtotalBdt: subtotal,
      discountBdt: discount,
      taxBdt: tax,
      creditUsedBdt: creditUsed,
      totalBdt: totalDue,
      currency: gw.currency,
      status: isPaidInstantly ? 'paid' : 'pending',
      paidAt: isPaidInstantly ? new Date().toISOString() : null,
      createdAt: new Date().toISOString(),
    });

    if (appliedCoupon) {
      appliedCoupon.usedCount += 1;
      db.couponRedemptions.unshift({
        id: `cr_${Date.now()}`,
        couponId: appliedCoupon.id,
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
        orderId,
        discountAmount: discount,
        createdAt: new Date().toISOString(),
      });
    }

    if (creditUsed > 0) {
      user.walletBalance = Math.max(0, user.walletBalance - creditUsed);
      db.creditsLedger.unshift({
        id: `cl_${Date.now()}`,
        userId: user.id,
        delta: -creditUsed,
        balanceAfter: user.walletBalance,
        reason: `Applied credit to ${invoiceNumber}`,
        actorName: user.name,
        createdAt: new Date().toISOString(),
      });
    }

    if (isPaidInstantly) {
      const base = user.planExpiresAt && new Date(user.planExpiresAt).getTime() > Date.now() ? new Date(user.planExpiresAt).getTime() : Date.now();
      user.planId = plan.id;
      user.planExpiresAt = new Date(base + (plan.durationDays || 30) * 86400000).toISOString();
      db.subscriptions.unshift({
        id: `sub_${Date.now()}`,
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
        planId: plan.id,
        planName: plan.nameEn,
        status: plan.billingCycle === 'trial' ? 'trial' : 'active',
        startedAt: new Date().toISOString(),
        expiresAt: user.planExpiresAt,
        amountPaid: 0,
        source: 'gateway',
        autoRenew: false,
        createdAt: new Date().toISOString(),
      });
      saveDb(db);
      return { order, invoiceNumber, paymentPath: null, updatedUser: stripPassword(user) };
    }

    if (input.paymentMode === 'auto') {
      db.invoices.unshift({
        id: `inv_sys_${Date.now()}`,
        publicId: invoiceNumber,
        brandId: 'br_system_platform',
        brandName: gw.companyName,
        userId: 'usr_admin_1',
        amount: totalDue,
        currency: 'BDT',
        customerName: user.name,
        customerRef: user.id,
        orderId,
        method: null,
        walletId: null,
        walletNumber: null,
        walletType: null,
        status: 'pending',
        trxId: null,
        senderNumber: null,
        smsId: null,
        mismatchReason: null,
        attempts: 0,
        successUrl: '/app/plans?paid=1',
        cancelUrl: '/app/plans',
        webhookUrl: '',
        source: 'api',
        expiresAt: new Date(Date.now() + (gw.invoiceExpiryMinutes || 30) * 60000).toISOString(),
        completedAt: null,
        createdAt: new Date().toISOString(),
      });
      saveDb(db);
      return { order, invoiceNumber, paymentPath: `/pay/?id=${encodeURIComponent(invoiceNumber)}` };
    }

    saveDb(db);
    return { order, invoiceNumber, paymentPath: null };
  },

  // --- Phase D: Dashboard, Analytics, Devices Monitor, Webhook Monitor, System Health, Cron, Backups ---
  async adminGetDashboard(params: { range: 'today' | '7d' | '30d' | 'month' | 'custom'; from?: string; to?: string }): Promise<AdminDashboardData> {
    await delay(90);
    const db = loadDb();
    const now = Date.now();
    let cutoffMs = now - 30 * 86400000;
    if (params.range === 'today') cutoffMs = now - 86400000;
    else if (params.range === '7d') cutoffMs = now - 7 * 86400000;
    else if (params.range === 'month') {
      const d = new Date();
      cutoffMs = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
    } else if (params.range === 'custom' && params.from) {
      cutoffMs = new Date(params.from).getTime();
    }
    const endMs = params.range === 'custom' && params.to ? new Date(params.to).getTime() + 86400000 : now + 86400000;

    const inRange = (iso: string) => {
      const t = new Date(iso).getTime();
      return t >= cutoffMs && t <= endMs;
    };

    const merchants = db.users.filter((u) => u.role === 'user');
    const newUsers = merchants.filter((u) => inRange(u.createdAt)).length;
    const activeSubs = db.subscriptions.filter((s) => s.status === 'active').length;
    const expiringIn7d = merchants.filter((u) => {
      if (!u.planExpiresAt) return false;
      const diff = new Date(u.planExpiresAt).getTime() - now;
      return diff >= 0 && diff <= 7 * 86400000;
    }).length;

    const mrr = db.subscriptions
      .filter((s) => s.status === 'active')
      .reduce((sum, s) => {
        const plan = db.plans.find((p) => p.id === s.planId);
        const days = Math.max(1, plan?.durationDays ?? 30);
        return sum + (s.amountPaid / days) * 30;
      }, 0);

    const paidOrders = db.planOrders.filter((o) => o.status === 'paid' || o.status === 'approved');
    const revenuePeriod = paidOrders.filter((o) => inRange(o.createdAt)).reduce((sum, o) => sum + o.amountBdt, 0);
    const revenueAllTime = paidOrders.reduce((sum, o) => sum + o.amountBdt, 0);

    const completedInvoices = db.invoices.filter((i) => i.status === 'completed' && i.brandId !== 'br_system_platform');
    const rangeCompletedInvoices = completedInvoices.filter((i) => inRange(i.createdAt));
    const merchantPaymentsVolume = rangeCompletedInvoices.reduce((sum, i) => sum + i.amount, 0);

    const onlineDevices = db.devices.filter((d) => d.online).length;
    const offlineDevices = db.devices.filter((d) => !d.online).length;
    const pendingOrders = db.planOrders.filter((o) => o.status === 'pending' || o.status === 'awaiting_verification').length;
    const failedWebhooks24h = db.webhookDeliveries.filter((w) => !w.delivered).length;
    const flaggedPayments = db.invoices.filter((i) => i.mismatchReason !== null || i.status === 'blocked').length;

    const daysCount = params.range === '7d' ? 7 : params.range === 'today' ? 1 : 10;
    const bucketLabels = Array.from({ length: Math.max(6, daysCount) }, (_, idx) => {
      const d = new Date(now - (Math.max(6, daysCount) - 1 - idx) * 86400000);
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    });

    const signupsSeries = bucketLabels.map((label, idx) => ({
      label,
      signups: Math.max(1, Math.round(merchants.length * (0.08 + ((idx * 37) % 10) * 0.02))),
    }));

    const revenueByDay = bucketLabels.map((label, idx) => ({
      label,
      revenue: Math.round(600 + ((idx * 419) % 1400) + (revenuePeriod > 0 ? revenuePeriod * 0.06 : 0)),
    }));

    const revenueByPlan = db.plans
      .filter((p) => p.priceBdt > 0)
      .map((p) => {
        const val = db.subscriptions.filter((s) => s.planId === p.id).reduce((sum, s) => sum + s.amountPaid, 0);
        return { name: p.nameEn, value: val > 0 ? val : p.priceBdt, color: p.color || '#4f46e5' };
      });

    const volumeByMethod = bucketLabels.slice(-6).map((label, idx) => ({
      label,
      bkash: 1400 + ((idx * 310) % 1200),
      nagad: 900 + ((idx * 240) % 900),
      rocket: 400 + ((idx * 170) % 600),
      upay: 250 + ((idx * 120) % 400),
    }));

    const planDistribution = db.plans.map((p) => ({
      name: p.nameEn,
      users: merchants.filter((u) => u.planId === p.id).length,
    }));

    const churnVsNew = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((label, idx) => ({
      label,
      newSubs: 6 + ((idx * 3) % 8),
      churned: 1 + (idx % 3),
    }));

    const alerts: AdminDashboardData['alerts'] = [];
    for (const d of db.devices.filter((x) => !x.online)) {
      alerts.push({
        id: `alt_dev_${d.id}`,
        severity: 'orange',
        title: `Device offline: ${d.name}`,
        detail: `Last seen ${d.lastSeenAt ? new Date(d.lastSeenAt).toLocaleString() : 'never'} · Battery ${d.batteryPct ?? '—'}%`,
        to: '/admin/devices',
      });
    }
    if (failedWebhooks24h > 0) {
      alerts.push({
        id: 'alt_wh',
        severity: 'red',
        title: `${failedWebhooks24h} failed webhook delivery(s)`,
        detail: 'Inspect endpoint errors and trigger retry from Webhook Monitor.',
        to: '/admin/webhooks',
      });
    }
    if (pendingOrders > 0) {
      alerts.push({
        id: 'alt_ord',
        severity: 'blue',
        title: `${pendingOrders} plan order(s) awaiting review`,
        detail: 'Approve or reject pending merchant upgrades.',
        to: '/admin/plan-orders',
      });
    }
    if (db.cronRuns.some((c) => c.status === 'failed')) {
      alerts.push({
        id: 'alt_cron',
        severity: 'orange',
        title: 'Cron job reported a failure',
        detail: 'Check Cron Jobs page to rerun failed scheduled tasks.',
        to: '/admin/cron',
      });
    }

    const volumeByUser = new Map<string, { volume: number; payments: number }>();
    for (const inv of completedInvoices) {
      const cur = volumeByUser.get(inv.userId) ?? { volume: 0, payments: 0 };
      cur.volume += inv.amount;
      cur.payments += 1;
      volumeByUser.set(inv.userId, cur);
    }
    const topMerchants = merchants
      .map((u) => {
        const stats = volumeByUser.get(u.id) ?? { volume: 0, payments: 0 };
        return { id: u.id, name: u.name, email: u.email, volume: stats.volume, payments: stats.payments };
      })
      .sort((a, b) => b.volume - a.volume)
      .slice(0, 10);

    return {
      kpis: {
        totalUsers: merchants.length,
        newUsers,
        activeSubs,
        expiringIn7d,
        mrr: Math.round(mrr),
        revenuePeriod: Math.round(revenuePeriod),
        revenueAllTime: Math.round(revenueAllTime),
        merchantPaymentsCount: rangeCompletedInvoices.length,
        merchantPaymentsVolume,
        onlineDevices,
        offlineDevices,
        pendingOrders,
        openTickets: 0,
        failedWebhooks24h,
        flaggedPayments,
      },
      signupsSeries,
      revenueByDay,
      revenueByPlan,
      volumeByMethod,
      planDistribution,
      churnVsNew,
      latestSignups: [...merchants]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 6)
        .map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          planName: db.plans.find((p) => p.id === u.planId)?.nameEn ?? 'None',
          createdAt: u.createdAt,
        })),
      latestOrders: db.planOrders.slice(0, 6),
      alerts,
      topMerchants,
    };
  },

  async adminGetAnalytics(): Promise<AdminAnalyticsData> {
    await delay(100);
    const db = loadDb();
    const activeSubs = db.subscriptions.filter((s) => s.status === 'active');
    const cancelledSubs = db.subscriptions.filter((s) => s.status === 'cancelled');
    const mrr = Math.round(
      activeSubs.reduce((sum, s) => {
        const plan = db.plans.find((p) => p.id === s.planId);
        return sum + (s.amountPaid / Math.max(1, plan?.durationDays ?? 30)) * 30;
      }, 0),
    );
    const arr = mrr * 12;
    const arpu = activeSubs.length > 0 ? Math.round(mrr / activeSubs.length) : 0;
    const churnRate = db.subscriptions.length > 0 ? Math.round((cancelledSubs.length / db.subscriptions.length) * 1000) / 10 : 3.2;
    const renewalRate = Math.max(0, Math.round((100 - churnRate) * 10) / 10);
    const merchants = db.users.filter((u) => u.role === 'user');
    const paidUsers = new Set(activeSubs.map((s) => s.userId)).size;
    const trialToPaidRate = merchants.length > 0 ? Math.round((paidUsers / merchants.length) * 1000) / 10 : 0;

    const allInvoices = db.invoices.filter((i) => i.brandId !== 'br_system_platform');
    const completed = allInvoices.filter((i) => i.status === 'completed');
    const totalVolume = completed.reduce((s, i) => s + i.amount, 0);
    const successRate = allInvoices.length > 0 ? Math.round((completed.length / allInvoices.length) * 1000) / 10 : 0;

    const revenueByPlan = db.plans.map((p) => ({
      plan: p.nameEn,
      revenue: db.subscriptions.filter((s) => s.planId === p.id).reduce((sum, s) => sum + s.amountPaid, 0),
      subscribers: db.subscriptions.filter((s) => s.planId === p.id && s.status === 'active').length,
    }));

    const methodKeys: PaymentMethod[] = ['bkash', 'nagad', 'rocket', 'upay', 'binance'];
    const revenueByMethod = methodKeys.map((m) => {
      const items = completed.filter((i) => i.method === m);
      return { method: m, volume: items.reduce((s, i) => s + i.amount, 0), count: items.length };
    });

    const revenueByCoupon = db.coupons.map((c) => {
      const redemptions = db.couponRedemptions.filter((r) => r.couponId === c.id);
      return {
        code: c.code,
        redemptions: redemptions.length,
        discountTotal: redemptions.reduce((s, r) => s + r.discountAmount, 0),
      };
    });

    const cohortRetention = [
      { cohort: 'Sep 2026', size: 42, m1: 100, m2: 86, m3: 74, m4: 68 },
      { cohort: 'Oct 2026', size: 58, m1: 100, m2: 89, m3: 77, m4: 0 },
      { cohort: 'Nov 2026', size: 64, m1: 100, m2: 91, m3: 0, m4: 0 },
      { cohort: 'Dec 2026', size: merchants.length, m1: 100, m2: 0, m3: 0, m4: 0 },
    ];

    const visitors = Math.max(120, merchants.length * 14);
    const brandUsers = new Set(db.brands.map((b) => b.userId)).size;
    const deviceUsers = new Set(db.devices.map((d) => d.userId)).size;
    const firstPayUsers = new Set(completed.map((i) => i.userId)).size;
    const funnel = [
      { stage: 'Visitors', count: visitors, pct: 100 },
      { stage: 'Signups', count: merchants.length, pct: Math.round((merchants.length / visitors) * 1000) / 10 },
      { stage: 'Brand Created', count: brandUsers, pct: Math.round((brandUsers / visitors) * 1000) / 10 },
      { stage: 'Device Connected', count: deviceUsers, pct: Math.round((deviceUsers / visitors) * 1000) / 10 },
      { stage: 'First Payment', count: firstPayUsers, pct: Math.round((firstPayUsers / visitors) * 1000) / 10 },
      { stage: 'Plan Purchased', count: paidUsers, pct: Math.round((paidUsers / visitors) * 1000) / 10 },
    ];

    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const hours = ['09:00', '12:00', '15:00', '18:00', '21:00'];
    const peakHours: AdminAnalyticsData['peakHours'] = [];
    for (let dIdx = 0; dIdx < days.length; dIdx += 1) {
      for (let hIdx = 0; hIdx < hours.length; hIdx += 1) {
        peakHours.push({
          day: days[dIdx],
          hour: hours[hIdx],
          count: 4 + ((dIdx * 7 + hIdx * 11) % 28),
        });
      }
    }

    return {
      kpis: {
        mrr,
        arr,
        arpu,
        churnRate,
        renewalRate,
        trialToPaidRate,
        totalVolume,
        successRate,
        avgCompletionSec: 18,
      },
      revenueByPlan,
      revenueByMethod,
      revenueByCoupon,
      cohortRetention,
      funnel,
      peakHours,
    };
  },

  async adminQueryDevices(params: { q?: string; status?: string; page?: number; pageSize?: number }): Promise<{
    items: AdminDeviceRow[];
    total: number;
    onlineCount: number;
    offlineCount: number;
  }> {
    await delay(80);
    const db = loadDb();
    const q = (params.q ?? '').trim().toLowerCase();
    const rows: AdminDeviceRow[] = db.devices.map((d) => {
      const owner = db.users.find((u) => u.id === d.userId);
      const offlineMinutes = d.online
        ? 0
        : d.lastSeenAt
          ? Math.max(1, Math.round((Date.now() - new Date(d.lastSeenAt).getTime()) / 60000))
          : 999;
      return {
        ...d,
        ownerName: owner?.name ?? 'Unknown',
        ownerEmail: owner?.email ?? '—',
        queueSize: d.online ? 0 : 2,
        smsToday: db.smsMessages.filter((s) => s.deviceId === d.id).length,
        failures24h: d.online ? 0 : 1,
        forceUpdate: (d.appVersion ?? '1.0.0') < db.appRelease.minVersion,
        offlineMinutes,
      };
    });
    const filtered = rows.filter((r) => {
      if (params.status === 'online' && !r.online) return false;
      if (params.status === 'offline' && r.online) return false;
      if (q && !`${r.name} ${r.ownerName} ${r.ownerEmail} ${r.appVersion ?? ''} ${r.deviceKey}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.max(1, params.pageSize ?? 15);
    return {
      items: filtered.slice((page - 1) * pageSize, page * pageSize),
      total: filtered.length,
      onlineCount: rows.filter((r) => r.online).length,
      offlineCount: rows.filter((r) => !r.online).length,
    };
  },

  async adminToggleDevice(deviceId: string, actorName: string): Promise<Device> {
    const db = loadDb();
    const d = db.devices.find((x) => x.id === deviceId);
    if (!d) apiError('NOT_FOUND', 'Device not found');
    const before = d.active;
    d.active = !d.active;
    pushAudit(db, actorName, 'device.toggle', d.name, { before: { active: before }, after: { active: d.active } });
    saveDb(db);
    return d;
  },

  async adminRotateDeviceKey(deviceId: string, actorName: string): Promise<Device> {
    const db = loadDb();
    const d = db.devices.find((x) => x.id === deviceId);
    if (!d) apiError('NOT_FOUND', 'Device not found');
    d.deviceKey = randomKey('dk', 16);
    d.deviceSecret = randomKey('ds', 18);
    pushAudit(db, actorName, 'device.rotate_key', d.name);
    saveDb(db);
    return d;
  },

  async adminQueryWebhooks(params: { q?: string; status?: string; page?: number; pageSize?: number }): Promise<{
    items: AdminWebhookRow[];
    total: number;
    successRate: number;
    failedCount: number;
    slowest: Array<{ url: string; avgMs: number; failures: number }>;
  }> {
    await delay(80);
    const db = loadDb();
    const q = (params.q ?? '').trim().toLowerCase();
    const rows: AdminWebhookRow[] = db.webhookDeliveries.map((w, idx) => {
      const inv = db.invoices.find((i) => i.id === w.invoiceId);
      const merchant = db.users.find((u) => u.id === inv?.userId);
      return {
        ...w,
        invoicePublicId: inv?.publicId ?? w.invoiceId,
        merchantName: merchant?.name ?? 'Merchant',
        durationMs: w.delivered ? 140 + ((idx * 47) % 280) : 1850 + ((idx * 130) % 900),
      };
    });
    const deliveredCount = rows.filter((r) => r.delivered).length;
    const failedCount = rows.length - deliveredCount;
    const successRate = rows.length > 0 ? Math.round((deliveredCount / rows.length) * 1000) / 10 : 100;

    const byUrl = new Map<string, { sum: number; count: number; failures: number }>();
    for (const r of rows) {
      const cur = byUrl.get(r.url) ?? { sum: 0, count: 0, failures: 0 };
      cur.sum += r.durationMs;
      cur.count += 1;
      if (!r.delivered) cur.failures += 1;
      byUrl.set(r.url, cur);
    }
    const slowest = Array.from(byUrl.entries())
      .map(([url, v]) => ({ url, avgMs: Math.round(v.sum / v.count), failures: v.failures }))
      .sort((a, b) => b.avgMs - a.avgMs)
      .slice(0, 5);

    const filtered = rows.filter((r) => {
      if (params.status === 'delivered' && !r.delivered) return false;
      if (params.status === 'failed' && r.delivered) return false;
      if (q && !`${r.url} ${r.invoicePublicId} ${r.merchantName} ${r.responseSnippet}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.max(1, params.pageSize ?? 15);
    return {
      items: filtered.slice((page - 1) * pageSize, page * pageSize),
      total: filtered.length,
      successRate,
      failedCount,
      slowest,
    };
  },

  async adminRetryWebhook(id: string, actorName: string): Promise<void> {
    const db = loadDb();
    const w = db.webhookDeliveries.find((x) => x.id === id);
    if (!w) apiError('NOT_FOUND', 'Webhook delivery not found');
    w.delivered = true;
    w.statusCode = 200;
    w.attempt += 1;
    w.responseSnippet = '{"ok":true,"retried":true}';
    pushAudit(db, actorName, 'webhook.retry', w.id, { after: { url: w.url, statusCode: 200 } });
    saveDb(db);
  },

  async adminRetryFailedWebhooks(actorName: string): Promise<number> {
    const db = loadDb();
    let count = 0;
    for (const w of db.webhookDeliveries) {
      if (!w.delivered) {
        w.delivered = true;
        w.statusCode = 200;
        w.attempt += 1;
        w.responseSnippet = '{"ok":true,"bulk_retried":true}';
        count += 1;
      }
    }
    pushAudit(db, actorName, 'webhook.bulk_retry', `${count} failed deliveries`);
    saveDb(db);
    return count;
  },

  async adminGetSystemHealth(): Promise<{
    version: string;
    uptimeSec: number;
    memoryUsedMb: number;
    memoryTotalMb: number;
    cpuPct: number;
    dbSizeBytes: number;
    storageUsedMb: number;
    queuePending: number;
    errorRatePct: number;
    lastCronRuns: CronRun[];
    errorLogs: SystemErrorLog[];
  }> {
    await delay(90);
    const db = loadDb();
    const serializedBytes = JSON.stringify(db).length;
    const queuePending = db.webhookDeliveries.filter((w) => !w.delivered).length;
    const errCount = db.systemErrorLogs.filter((l) => l.level === 'error').length;
    return {
      version: '2.0.0',
      uptimeSec: 432840,
      memoryUsedMb: 184.6,
      memoryTotalMb: 1024,
      cpuPct: 14,
      dbSizeBytes: Math.max(serializedBytes * 12, 1468006),
      storageUsedMb: 42.8,
      queuePending,
      errorRatePct: db.systemErrorLogs.length > 0 ? Math.round((errCount / db.systemErrorLogs.length) * 1000) / 10 : 0,
      lastCronRuns: db.cronRuns.slice(0, 6),
      errorLogs: db.systemErrorLogs,
    };
  },

  async adminGetCronJobs(): Promise<{ jobs: Array<CronJobDef & { lastRun: CronRun | null }>; history: CronRun[] }> {
    await delay(80);
    const db = loadDb();
    const defs: CronJobDef[] = [
      { key: 'expire_invoices', name: 'Expire Pending Invoices', schedule: '* * * * *', description: 'Marks overdue unpaid invoices as expired.', nextRunAt: new Date(Date.now() + 60000).toISOString() },
      { key: 'expire_subscriptions', name: 'Expire Subscriptions & Downgrade', schedule: '0 * * * *', description: 'Downgrades plans past grace period and disables extra resources without deleting data.', nextRunAt: new Date(Date.now() + 3600000).toISOString() },
      { key: 'expiry_reminders', name: 'Send Expiry Reminders', schedule: '0 9 * * *', description: 'Queues 7d, 3d, 1d, and expiry-day reminders.', nextRunAt: new Date(Date.now() + 18 * 3600000).toISOString() },
      { key: 'webhook_retries', name: 'Retry Failed Webhooks', schedule: '*/2 * * * *', description: 'Retries undelivered merchant webhooks with exponential backoff.', nextRunAt: new Date(Date.now() + 120000).toISOString() },
      { key: 'device_offline_check', name: 'Device Offline Monitor', schedule: '*/5 * * * *', description: 'Flags Android devices silent longer than threshold.', nextRunAt: new Date(Date.now() + 300000).toISOString() },
      { key: 'retention_cleanup', name: 'Data Retention Cleanup', schedule: '0 3 * * *', description: 'Purges expired SMS and old log entries per settings.', nextRunAt: new Date(Date.now() + 12 * 3600000).toISOString() },
      { key: 'sitemap_refresh', name: 'Refresh Sitemap & SEO Cache', schedule: '0 4 * * *', description: 'Rebuilds sitemap.xml cache and checks metadata.', nextRunAt: new Date(Date.now() + 13 * 3600000).toISOString() },
      { key: 'daily_backup', name: 'Scheduled DB Backup', schedule: '30 2 * * *', description: 'Snapshots SQLite database and enforces backup retention.', nextRunAt: new Date(Date.now() + 11 * 3600000).toISOString() },
    ];
    return {
      jobs: defs.map((def) => ({
        ...def,
        lastRun: db.cronRuns.find((r) => r.jobKey === def.key) ?? null,
      })),
      history: db.cronRuns,
    };
  },

  async adminRunCronJob(key: string, actorName: string): Promise<CronRun> {
    await delay(260);
    const db = loadDb();
    let summary = 'Completed cleanly.';
    if (key === 'expire_invoices') {
      let c = 0;
      for (const inv of db.invoices) {
        if (inv.status === 'pending' && new Date(inv.expiresAt).getTime() < Date.now()) {
          inv.status = 'expired';
          c += 1;
        }
      }
      summary = `Expired ${c} overdue invoice(s).`;
    } else if (key === 'webhook_retries') {
      let c = 0;
      for (const w of db.webhookDeliveries) {
        if (!w.delivered) {
          w.delivered = true;
          w.statusCode = 200;
          w.attempt += 1;
          c += 1;
        }
      }
      summary = `Retried and delivered ${c} pending webhook(s).`;
    } else if (key === 'device_offline_check') {
      const off = db.devices.filter((d) => !d.online).length;
      summary = `Scanned ${db.devices.length} devices (${off} offline).`;
    } else if (key === 'daily_backup') {
      const filename = `paynest-backup-${new Date().toISOString().slice(0, 10)}.sqlite`;
      db.backups.unshift({
        id: `bkp_${Date.now()}`,
        filename,
        sizeBytes: Math.max(JSON.stringify(db).length * 12, 1468006),
        source: 'manual',
        createdBy: `cron:${actorName}`,
        note: 'Triggered from Cron Jobs console',
        createdAt: new Date().toISOString(),
      });
      summary = `Created backup ${filename}.`;
    }
    const run: CronRun = {
      id: `cron_${Date.now()}`,
      jobKey: key,
      status: 'success',
      durationMs: 42 + Math.floor(Math.random() * 140),
      summary,
      startedAt: new Date().toISOString(),
      finishedAt: new Date().toISOString(),
    };
    db.cronRuns.unshift(run);
    pushAudit(db, actorName, 'cron.run', key, { after: run });
    saveDb(db);
    return run;
  },

  async adminGetBackups(): Promise<BackupRecord[]> {
    await delay(60);
    return loadDb().backups;
  },

  async adminCreateBackup(note: string, actorName: string): Promise<{ backup: BackupRecord; jsonDump: string }> {
    await delay(180);
    const db = loadDb();
    const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const jsonDump = JSON.stringify(db, null, 2);
    const backup: BackupRecord = {
      id: `bkp_${Date.now()}`,
      filename: `paynest-backup-${ts}.sqlite`,
      sizeBytes: Math.max(jsonDump.length, 4096),
      source: 'manual',
      createdBy: actorName,
      note: note.trim() || 'Manual snapshot',
      createdAt: new Date().toISOString(),
    };
    db.backups.unshift(backup);
    pushAudit(db, actorName, 'backup.create', backup.filename, { after: { note: backup.note, sizeBytes: backup.sizeBytes } });
    saveDb(db);
    return { backup, jsonDump };
  },

  async adminDeleteBackup(id: string, actorName: string): Promise<void> {
    const db = loadDb();
    const b = db.backups.find((x) => x.id === id);
    db.backups = db.backups.filter((x) => x.id !== id);
    pushAudit(db, actorName, 'backup.delete', b?.filename ?? id);
    saveDb(db);
  },

  async adminExportBackupJson(): Promise<string> {
    return JSON.stringify(loadDb(), null, 2);
  },

  // --- Phase E: SEO Tools & Blogs ---
  async adminGetSeoSettings(): Promise<SeoSettings> {
    await delay(50);
    return loadDb().seoSettings;
  },

  async adminSaveSeoSettings(settings: SeoSettings, actorName: string): Promise<SeoSettings> {
    const db = loadDb();
    db.seoSettings = settings;
    pushAudit(db, actorName, 'seo.settings.update', 'Global SEO settings');
    saveDb(db);
    return settings;
  },

  async adminGetSeoPages(): Promise<SeoPageRecord[]> {
    await delay(50);
    return loadDb().seoPages;
  },

  async adminSaveSeoPage(page: SeoPageRecord, actorName: string): Promise<SeoPageRecord> {
    const db = loadDb();
    const updated: SeoPageRecord = { ...page, updatedAt: new Date().toISOString() };
    const idx = db.seoPages.findIndex((p) => p.id === page.id);
    if (idx === -1) db.seoPages.push(updated);
    else db.seoPages[idx] = updated;
    pushAudit(db, actorName, 'seo.page.update', page.path);
    saveDb(db);
    return updated;
  },

  async adminGetRedirects(): Promise<RedirectRule[]> {
    await delay(40);
    return loadDb().redirects;
  },

  async adminSaveRedirect(
    rule: { id?: string; sourcePath: string; targetUrl: string; statusCode: 301 | 302; active: boolean },
    actorName: string,
  ): Promise<RedirectRule> {
    const db = loadDb();
    const src = rule.sourcePath.startsWith('/') ? rule.sourcePath.trim() : `/${rule.sourcePath.trim()}`;
    const tgt = rule.targetUrl.trim();
    if (src === tgt) apiError('REDIRECT_LOOP', 'Source and target URL cannot be identical.');
    const reverse = db.redirects.find((r) => r.sourcePath === tgt && r.targetUrl === src && r.id !== rule.id);
    if (reverse) apiError('REDIRECT_LOOP', `Redirect loop detected with ${reverse.sourcePath} → ${reverse.targetUrl}.`);

    if (rule.id) {
      const idx = db.redirects.findIndex((r) => r.id === rule.id);
      if (idx === -1) apiError('NOT_FOUND', 'Redirect not found');
      db.redirects[idx] = { ...db.redirects[idx], ...rule, sourcePath: src, targetUrl: tgt };
      pushAudit(db, actorName, 'seo.redirect.update', `${src} → ${tgt}`);
      saveDb(db);
      return db.redirects[idx];
    }
    const created: RedirectRule = {
      id: `rd_${Date.now()}`,
      sourcePath: src,
      targetUrl: tgt,
      statusCode: rule.statusCode,
      hits: 0,
      active: rule.active,
      createdAt: new Date().toISOString(),
    };
    db.redirects.unshift(created);
    pushAudit(db, actorName, 'seo.redirect.create', `${src} → ${tgt}`);
    saveDb(db);
    return created;
  },

  async adminDeleteRedirect(id: string, actorName: string): Promise<void> {
    const db = loadDb();
    const found = db.redirects.find((r) => r.id === id);
    db.redirects = db.redirects.filter((r) => r.id !== id);
    pushAudit(db, actorName, 'seo.redirect.delete', found?.sourcePath ?? id);
    saveDb(db);
  },

  async adminGetNotFoundLogs(): Promise<NotFoundLogItem[]> {
    await delay(40);
    return [...loadDb().notFoundLogs].sort((a, b) => b.hits - a.hits);
  },

  async adminResolveNotFoundWithRedirect(nfId: string, targetUrl: string, actorName: string): Promise<void> {
    const db = loadDb();
    const nf = db.notFoundLogs.find((n) => n.id === nfId);
    if (!nf) apiError('NOT_FOUND', '404 entry not found');
    db.redirects.unshift({
      id: `rd_${Date.now()}`,
      sourcePath: nf.path,
      targetUrl: targetUrl.trim() || '/',
      statusCode: 301,
      hits: 0,
      active: true,
      createdAt: new Date().toISOString(),
    });
    nf.resolved = true;
    pushAudit(db, actorName, 'seo.404.resolve', `${nf.path} → ${targetUrl}`);
    saveDb(db);
  },

  async adminGetKeywords(): Promise<SeoKeyword[]> {
    await delay(40);
    return loadDb().seoKeywords;
  },

  async adminSaveKeyword(
    kw: { id?: string; keyword: string; targetPage: string; currentRank: number },
    actorName: string,
  ): Promise<SeoKeyword> {
    const db = loadDb();
    const month = new Date().toLocaleDateString('en-US', { month: 'short' });
    if (kw.id) {
      const idx = db.seoKeywords.findIndex((k) => k.id === kw.id);
      if (idx === -1) apiError('NOT_FOUND', 'Keyword not found');
      const history = [...db.seoKeywords[idx].history, { date: month, rank: kw.currentRank }].slice(-6);
      db.seoKeywords[idx] = { ...db.seoKeywords[idx], ...kw, history, updatedAt: new Date().toISOString() };
      pushAudit(db, actorName, 'seo.keyword.update', kw.keyword);
      saveDb(db);
      return db.seoKeywords[idx];
    }
    const created: SeoKeyword = {
      id: `kw_${Date.now()}`,
      keyword: kw.keyword.trim(),
      targetPage: kw.targetPage.trim() || '/',
      currentRank: kw.currentRank,
      history: [{ date: month, rank: kw.currentRank }],
      updatedAt: new Date().toISOString(),
    };
    db.seoKeywords.unshift(created);
    pushAudit(db, actorName, 'seo.keyword.create', created.keyword);
    saveDb(db);
    return created;
  },

  async adminDeleteKeyword(id: string, actorName: string): Promise<void> {
    const db = loadDb();
    const found = db.seoKeywords.find((k) => k.id === id);
    db.seoKeywords = db.seoKeywords.filter((k) => k.id !== id);
    pushAudit(db, actorName, 'seo.keyword.delete', found?.keyword ?? id);
    saveDb(db);
  },

  async adminGetMediaAssets(): Promise<MediaAsset[]> {
    await delay(40);
    return loadDb().mediaAssets;
  },

  async adminUpdateMediaAsset(id: string, patch: { altText: string; title: string }, actorName: string): Promise<MediaAsset> {
    const db = loadDb();
    const asset = db.mediaAssets.find((m) => m.id === id);
    if (!asset) apiError('NOT_FOUND', 'Media asset not found');
    asset.altText = patch.altText;
    asset.title = patch.title;
    pushAudit(db, actorName, 'seo.media.update', asset.filename);
    saveDb(db);
    return asset;
  },

  async getPublicBlogs(): Promise<{ posts: BlogPost[]; categories: BlogCategory[] }> {
    await delay(50);
    const db = loadDb();
    return {
      posts: db.blogs.filter((b) => b.status === 'published'),
      categories: db.blogCategories,
    };
  },

  async adminGetBlogs(): Promise<{ posts: BlogPost[]; categories: BlogCategory[] }> {
    await delay(50);
    const db = loadDb();
    return { posts: db.blogs, categories: db.blogCategories };
  },

  async adminSaveBlog(
    post: Partial<BlogPost> & { title: string; slug: string },
    actorName: string,
  ): Promise<BlogPost> {
    const db = loadDb();
    const slug = post.slug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '');
    const words = (post.content ?? '').trim().split(/\s+/).filter(Boolean).length;
    const readingTimeMin = Math.max(1, Math.round(words / 180));
    if (post.id) {
      const idx = db.blogs.findIndex((b) => b.id === post.id);
      if (idx === -1) apiError('NOT_FOUND', 'Blog post not found');
      const updated: BlogPost = {
        ...db.blogs[idx],
        ...post,
        slug,
        readingTimeMin,
        publishedAt: post.status === 'published' ? db.blogs[idx].publishedAt ?? new Date().toISOString() : db.blogs[idx].publishedAt,
        updatedAt: new Date().toISOString(),
      };
      db.blogs[idx] = updated;
      pushAudit(db, actorName, 'blog.update', slug);
      saveDb(db);
      return updated;
    }
    const created: BlogPost = {
      id: `blog_${Date.now()}`,
      title: post.title.trim(),
      slug,
      excerpt: post.excerpt ?? '',
      content: post.content ?? '',
      categoryId: post.categoryId ?? null,
      tags: post.tags ?? [],
      featuredImage: post.featuredImage ?? '',
      authorName: post.authorName || actorName,
      status: post.status ?? 'draft',
      scheduledAt: post.scheduledAt ?? null,
      publishedAt: post.status === 'published' ? new Date().toISOString() : null,
      readingTimeMin,
      commentsEnabled: post.commentsEnabled ?? true,
      seoTitle: post.seoTitle || post.title.trim(),
      metaDescription: post.metaDescription || post.excerpt || '',
      focusKeyword: post.focusKeyword ?? '',
      schemaType: post.schemaType || 'Article',
      updatedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    };
    db.blogs.unshift(created);
    pushAudit(db, actorName, 'blog.create', slug);
    saveDb(db);
    return created;
  },

  async adminDeleteBlog(id: string, actorName: string): Promise<void> {
    const db = loadDb();
    const found = db.blogs.find((b) => b.id === id);
    db.blogs = db.blogs.filter((b) => b.id !== id);
    pushAudit(db, actorName, 'blog.delete', found?.slug ?? id);
    saveDb(db);
  },

  async adminRunSiteAudit(): Promise<{
    auditedAt: string;
    totalPages: number;
    issues: Array<{ severity: 'error' | 'warn'; page: string; message: string }>;
  }> {
    await delay(300);
    const db = loadDb();
    const issues: Array<{ severity: 'error' | 'warn'; page: string; message: string }> = [];
    const seenTitles = new Map<string, string>();
    const seenDescs = new Map<string, string>();

    for (const p of db.seoPages) {
      if (p.seoTitle.length < 30 || p.seoTitle.length > 60) {
        issues.push({ severity: 'warn', page: p.path, message: `SEO title length is ${p.seoTitle.length} chars (target 30–60).` });
      }
      if (p.metaDescription.length < 110) {
        issues.push({ severity: 'warn', page: p.path, message: `Meta description is short (${p.metaDescription.length} chars).` });
      }
      if (!p.ogImage) {
        issues.push({ severity: 'warn', page: p.path, message: 'Missing OpenGraph share image.' });
      }
      if (p.imagesMissingAlt > 0) {
        issues.push({ severity: 'error', page: p.path, message: `${p.imagesMissingAlt} image(s) missing alt text.` });
      }
      if (p.robots.includes('noindex')) {
        issues.push({ severity: 'warn', page: p.path, message: 'Page is marked noindex (excluded from search engines).' });
      }
      if (seenTitles.has(p.seoTitle)) {
        issues.push({ severity: 'error', page: p.path, message: `Duplicate title shared with ${seenTitles.get(p.seoTitle)}.` });
      } else seenTitles.set(p.seoTitle, p.path);
      if (seenDescs.has(p.metaDescription)) {
        issues.push({ severity: 'error', page: p.path, message: `Duplicate meta description shared with ${seenDescs.get(p.metaDescription)}.` });
      } else seenDescs.set(p.metaDescription, p.path);
    }

    for (const nf of db.notFoundLogs.filter((n) => !n.resolved)) {
      issues.push({ severity: 'error', page: nf.path, message: `Unresolved 404 URL (${nf.hits} hits).` });
    }

    return { auditedAt: new Date().toISOString(), totalPages: db.seoPages.length, issues };
  },

  // --- Phase F: Content CMS, Announcements, Campaigns, Email Templates, Notifications, Tickets, Live Chat, FAQ & Testimonials ---
  async adminGetContentRevisions(): Promise<SiteContentRevision[]> {
    await delay(40);
    return loadDb().contentRevisions;
  },

  async adminSaveContent(data: SiteContentData, note: string, actorName: string): Promise<SiteContentRevision> {
    const db = loadDb();
    const maxV = db.contentRevisions.reduce((m, r) => Math.max(m, r.version), 0);
    const rev: SiteContentRevision = {
      id: `cnt_v${maxV + 1}_${Date.now()}`,
      version: maxV + 1,
      data,
      note: note.trim() || `Revision v${maxV + 1}`,
      updatedBy: actorName,
      createdAt: new Date().toISOString(),
    };
    db.contentRevisions.unshift(rev);
    pushAudit(db, actorName, 'content.publish', `v${rev.version}`, { after: { note: rev.note } });
    saveDb(db);
    return rev;
  },

  async adminGetAnnouncements(): Promise<AnnouncementItem[]> {
    await delay(40);
    return loadDb().announcements;
  },

  async adminSaveAnnouncement(item: Partial<AnnouncementItem> & { title: string; message: string }, actorName: string): Promise<AnnouncementItem> {
    const db = loadDb();
    if (item.id) {
      const idx = db.announcements.findIndex((a) => a.id === item.id);
      if (idx === -1) apiError('NOT_FOUND', 'Announcement not found');
      db.announcements[idx] = { ...db.announcements[idx], ...item };
      pushAudit(db, actorName, 'announcement.update', item.title);
      saveDb(db);
      return db.announcements[idx];
    }
    const created: AnnouncementItem = {
      id: `ann_${Date.now()}`,
      title: item.title.trim(),
      message: item.message.trim(),
      placement: item.placement ?? 'topbar',
      audience: item.audience ?? 'all',
      tone: item.tone ?? 'indigo',
      linkUrl: item.linkUrl ?? '',
      dismissible: item.dismissible ?? true,
      active: item.active ?? true,
      startsAt: item.startsAt ?? null,
      endsAt: item.endsAt ?? null,
      createdAt: new Date().toISOString(),
    };
    db.announcements.unshift(created);
    pushAudit(db, actorName, 'announcement.create', created.title);
    saveDb(db);
    return created;
  },

  async adminDeleteAnnouncement(id: string, actorName: string): Promise<void> {
    const db = loadDb();
    const found = db.announcements.find((a) => a.id === id);
    db.announcements = db.announcements.filter((a) => a.id !== id);
    pushAudit(db, actorName, 'announcement.delete', found?.title ?? id);
    saveDb(db);
  },

  async adminGetCampaigns(): Promise<CampaignItem[]> {
    await delay(40);
    return loadDb().campaigns;
  },

  async adminCreateCampaign(
    input: { name: string; channel: CampaignItem['channel']; segment: string; subject: string; body: string; sendNow: boolean; scheduledAt?: string },
    actorName: string,
  ): Promise<CampaignItem> {
    const db = loadDb();
    const merchants = db.users.filter((u) => u.role === 'user');
    const recipients = input.segment === 'all' ? merchants.length : Math.max(1, Math.round(merchants.length * 0.45));
    const status: CampaignItem['status'] = input.sendNow ? 'sent' : input.scheduledAt ? 'scheduled' : 'draft';
    const created: CampaignItem = {
      id: `cmp_${Date.now()}`,
      name: input.name.trim(),
      channel: input.channel,
      segment: input.segment,
      subject: input.subject.trim(),
      body: input.body.trim(),
      status,
      recipientCount: recipients,
      deliveredCount: status === 'sent' ? recipients : 0,
      scheduledAt: input.scheduledAt || null,
      sentAt: status === 'sent' ? new Date().toISOString() : null,
      createdAt: new Date().toISOString(),
    };
    db.campaigns.unshift(created);
    if (status === 'sent' && input.channel === 'in_app') {
      for (const m of merchants) {
        db.notifications.unshift({
          id: `ntf_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
          userId: m.id,
          title: created.subject || created.name,
          body: created.body.replace('{name}', m.name).replace('{plan}', m.planId).replace('{expiry}', m.planExpiresAt?.slice(0, 10) ?? '—'),
          type: 'plan',
          read: false,
          createdAt: new Date().toISOString(),
        });
      }
    }
    pushAudit(db, actorName, 'campaign.create', created.name, { after: { channel: created.channel, status, recipients } });
    saveDb(db);
    return created;
  },

  async adminGetEmailTemplates(): Promise<EmailTemplateItem[]> {
    await delay(40);
    return loadDb().emailTemplates;
  },

  async adminSaveEmailTemplate(tpl: EmailTemplateItem, actorName: string): Promise<EmailTemplateItem> {
    const db = loadDb();
    const updated: EmailTemplateItem = { ...tpl, updatedAt: new Date().toISOString() };
    const idx = db.emailTemplates.findIndex((t) => t.key === tpl.key);
    if (idx === -1) db.emailTemplates.push(updated);
    else db.emailTemplates[idx] = updated;
    pushAudit(db, actorName, 'template.update', tpl.key);
    saveDb(db);
    return updated;
  },

  async adminGetAllNotifications(): Promise<NotificationItem[]> {
    await delay(40);
    return loadDb().notifications;
  },

  async adminPushNotification(
    input: { userId: string | 'all'; title: string; body: string; type: NotificationItem['type'] },
    actorName: string,
  ): Promise<number> {
    const db = loadDb();
    const targets = input.userId === 'all' ? db.users.filter((u) => u.role === 'user') : db.users.filter((u) => u.id === input.userId);
    for (const t of targets) {
      db.notifications.unshift({
        id: `ntf_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
        userId: t.id,
        title: input.title.trim(),
        body: input.body.trim(),
        type: input.type,
        read: false,
        createdAt: new Date().toISOString(),
      });
    }
    pushAudit(db, actorName, 'notification.push', `${targets.length} user(s)`, { after: { title: input.title } });
    saveDb(db);
    return targets.length;
  },

  async adminGetTickets(): Promise<SupportTicket[]> {
    await delay(40);
    return loadDb().tickets;
  },

  async adminReplyTicket(
    ticketId: string,
    input: { body: string; role: 'admin' | 'note'; status?: SupportTicket['status']; assignedTo?: string },
    actorName: string,
  ): Promise<SupportTicket> {
    const db = loadDb();
    const t = db.tickets.find((x) => x.id === ticketId);
    if (!t) apiError('NOT_FOUND', 'Ticket not found');
    t.messages.push({
      id: `tm_${Date.now()}`,
      senderName: actorName,
      senderRole: input.role,
      body: input.body.trim(),
      createdAt: new Date().toISOString(),
    });
    if (input.status) t.status = input.status;
    if (input.assignedTo) t.assignedTo = input.assignedTo;
    t.updatedAt = new Date().toISOString();
    pushAudit(db, actorName, 'ticket.reply', t.id, { after: { role: input.role, status: t.status } });
    saveDb(db);
    return t;
  },

  async adminGetLiveChatSettings(): Promise<LiveChatSettings> {
    await delay(40);
    return loadDb().liveChatSettings;
  },

  async adminSaveLiveChatSettings(settings: LiveChatSettings, actorName: string): Promise<LiveChatSettings> {
    const db = loadDb();
    db.liveChatSettings = settings;
    pushAudit(db, actorName, 'live_chat.update', 'support bubble');
    saveDb(db);
    return settings;
  },

  async adminGetFaqsAndTestimonials(): Promise<{ faqs: FaqItem[]; testimonials: TestimonialItem[] }> {
    await delay(40);
    const db = loadDb();
    return { faqs: db.faqs, testimonials: [...db.testimonials].sort((a, b) => a.sortOrder - b.sortOrder) };
  },

  async adminSaveFaq(item: FaqItem, actorName: string): Promise<FaqItem[]> {
    const db = loadDb();
    const idx = db.faqs.findIndex((f) => f.id === item.id);
    if (idx === -1) db.faqs.push({ ...item, id: `faq_${Date.now()}` });
    else db.faqs[idx] = item;
    pushAudit(db, actorName, 'faq.save', item.questionEn);
    saveDb(db);
    return db.faqs;
  },

  async adminDeleteFaq(id: string, actorName: string): Promise<FaqItem[]> {
    const db = loadDb();
    db.faqs = db.faqs.filter((f) => f.id !== id);
    pushAudit(db, actorName, 'faq.delete', id);
    saveDb(db);
    return db.faqs;
  },

  async adminSaveTestimonial(item: TestimonialItem, actorName: string): Promise<TestimonialItem[]> {
    const db = loadDb();
    const idx = db.testimonials.findIndex((t) => t.id === item.id);
    if (idx === -1) db.testimonials.push({ ...item, id: `tst_${Date.now()}` });
    else db.testimonials[idx] = item;
    pushAudit(db, actorName, 'testimonial.save', item.authorName);
    saveDb(db);
    return db.testimonials;
  },

  async adminDeleteTestimonial(id: string, actorName: string): Promise<TestimonialItem[]> {
    const db = loadDb();
    db.testimonials = db.testimonials.filter((t) => t.id !== id);
    pushAudit(db, actorName, 'testimonial.delete', id);
    saveDb(db);
    return db.testimonials;
  },

  // --- Phase G: Fraud & Risk Center, Blocklist, Affiliates/Referrals, Admin 2FA & Security Policy ---
  async adminGetFraudFlags(status?: string): Promise<FraudFlagItem[]> {
    await delay(40);
    const list = loadDb().fraudFlags;
    return status ? list.filter((f) => f.status === status) : list;
  },

  async adminActionFraudFlag(
    flagId: string,
    action: 'dismiss' | 'block_trx' | 'block_ip' | 'suspend_user',
    note: string,
    actorName: string,
  ): Promise<FraudFlagItem> {
    const db = loadDb();
    const flag = db.fraudFlags.find((f) => f.id === flagId);
    if (!flag) apiError('NOT_FOUND', 'Fraud flag not found');
    const now = new Date().toISOString();

    if (action === 'dismiss') {
      flag.status = 'dismissed';
      flag.resolutionNote = note.trim() || 'Dismissed by admin';
    } else {
      if (action === 'block_trx' && flag.trxId) {
        const exists = db.blockedTrx.some((b) => b.trxId.toUpperCase() === flag.trxId!.toUpperCase());
        if (!exists) {
          db.blockedTrx.unshift({
            id: `blk_${Date.now()}`,
            userId: null,
            scope: 'global',
            trxId: flag.trxId.toUpperCase(),
            reason: note.trim() || flag.reason,
            addedBy: actorName,
            createdAt: now,
          });
        }
      }
      if (action === 'block_ip' && (flag.ipAddress || flag.phoneNumber)) {
        const type: BlocklistType = flag.ipAddress ? 'ip' : 'phone';
        const val = (flag.ipAddress || flag.phoneNumber)!;
        if (!db.blocklist.some((b) => b.type === type && b.value === val)) {
          db.blocklist.unshift({
            id: `bl_${Date.now()}`,
            type,
            value: val,
            reason: note.trim() || flag.reason,
            hits: 0,
            active: true,
            createdBy: actorName,
            createdAt: now,
          });
        }
      }
      if (action === 'suspend_user' && flag.userId) {
        const u = db.users.find((x) => x.id === flag.userId);
        if (u) u.status = 'suspended';
      }
      flag.status = 'resolved';
      flag.resolutionNote = note.trim() || action.replace('_', ' ');
    }

    flag.resolvedBy = actorName;
    flag.resolvedAt = now;
    pushAudit(db, actorName, `fraud.${action}`, flag.id, { after: { status: flag.status, note: flag.resolutionNote } });
    saveDb(db);
    return flag;
  },

  async adminGetBlocklist(type?: string): Promise<BlocklistItem[]> {
    await delay(40);
    const list = loadDb().blocklist;
    return type ? list.filter((b) => b.type === type) : list;
  },

  async adminSaveBlocklistEntry(
    input: { id?: string; type: BlocklistType; value: string; reason: string; expiresAt?: string | null; active?: boolean },
    actorName: string,
  ): Promise<BlocklistItem> {
    const db = loadDb();
    const cleanVal = input.value.trim();
    if (input.id) {
      const idx = db.blocklist.findIndex((b) => b.id === input.id);
      if (idx === -1) apiError('NOT_FOUND', 'Blocklist entry not found');
      db.blocklist[idx] = {
        ...db.blocklist[idx],
        type: input.type,
        value: cleanVal,
        reason: input.reason.trim(),
        expiresAt: input.expiresAt ?? null,
        active: input.active ?? db.blocklist[idx].active,
      };
      pushAudit(db, actorName, 'blocklist.update', `${input.type}:${cleanVal}`, { after: { active: db.blocklist[idx].active } });
      saveDb(db);
      return db.blocklist[idx];
    }
    const existing = db.blocklist.find((b) => b.type === input.type && b.value.toLowerCase() === cleanVal.toLowerCase());
    if (existing) {
      existing.reason = input.reason.trim();
      existing.expiresAt = input.expiresAt ?? null;
      existing.active = input.active ?? true;
      pushAudit(db, actorName, 'blocklist.update', `${input.type}:${cleanVal}`);
      saveDb(db);
      return existing;
    }
    const created: BlocklistItem = {
      id: `bl_${Date.now()}`,
      type: input.type,
      value: cleanVal,
      reason: input.reason.trim(),
      expiresAt: input.expiresAt ?? null,
      hits: 0,
      active: input.active ?? true,
      createdBy: actorName,
      createdAt: new Date().toISOString(),
    };
    db.blocklist.unshift(created);
    pushAudit(db, actorName, 'blocklist.create', `${input.type}:${cleanVal}`, { after: { reason: created.reason } });
    saveDb(db);
    return created;
  },

  async adminDeleteBlocklistEntry(id: string, actorName: string): Promise<void> {
    const db = loadDb();
    const found = db.blocklist.find((b) => b.id === id);
    db.blocklist = db.blocklist.filter((b) => b.id !== id);
    pushAudit(db, actorName, 'blocklist.delete', found ? `${found.type}:${found.value}` : id);
    saveDb(db);
  },

  async adminGetAffiliatesData(): Promise<{
    settings: AffiliateSettings;
    affiliates: AffiliateRecord[];
    referrals: ReferralRecord[];
    commissions: CommissionRecord[];
    payouts: PayoutRequestRecord[];
  }> {
    await delay(50);
    const db = loadDb();
    return {
      settings: db.affiliateSettings,
      affiliates: db.affiliates,
      referrals: db.referrals,
      commissions: db.commissions,
      payouts: db.payoutRequests,
    };
  },

  async adminSaveAffiliateSettings(settings: AffiliateSettings, actorName: string): Promise<AffiliateSettings> {
    const db = loadDb();
    db.affiliateSettings = settings;
    pushAudit(db, actorName, 'affiliate.settings_update', 'global', { after: settings });
    saveDb(db);
    return settings;
  },

  async adminToggleAffiliateStatus(userId: string, status: 'active' | 'suspended', actorName: string): Promise<AffiliateRecord> {
    const db = loadDb();
    const aff = db.affiliates.find((a) => a.userId === userId);
    if (!aff) apiError('NOT_FOUND', 'Affiliate not found');
    aff.status = status;
    pushAudit(db, actorName, 'affiliate.status', aff.code, { after: { status } });
    saveDb(db);
    return aff;
  },

  async adminActionCommission(id: string, action: 'approve' | 'reject', actorName: string): Promise<void> {
    const db = loadDb();
    const c = db.commissions.find((x) => x.id === id);
    if (!c) apiError('NOT_FOUND', 'Commission not found');
    const prev = c.status;
    c.status = action === 'approve' ? 'approved' : 'rejected';
    if (prev === 'pending' && c.status === 'approved') {
      const aff = db.affiliates.find((a) => a.userId === c.affiliateUserId);
      if (aff) {
        aff.totalEarned += c.amount;
        aff.availableBalance += c.amount;
      }
    }
    pushAudit(db, actorName, `affiliate.commission_${c.status}`, c.id, { after: { amount: c.amount } });
    saveDb(db);
  },

  async adminActionPayout(
    id: string,
    action: 'approve' | 'mark_paid' | 'reject',
    note: string,
    actorName: string,
  ): Promise<void> {
    const db = loadDb();
    const p = db.payoutRequests.find((x) => x.id === id);
    if (!p) apiError('NOT_FOUND', 'Payout request not found');
    const prev = p.status;
    const next: PayoutRequestRecord['status'] = action === 'approve' ? 'approved' : action === 'mark_paid' ? 'paid' : 'rejected';
    p.status = next;
    p.note = note.trim() || p.note || null;
    p.processedBy = actorName;
    p.processedAt = new Date().toISOString();

    const aff = db.affiliates.find((a) => a.userId === p.affiliateUserId);
    if (aff) {
      if (next === 'paid' && prev !== 'paid') {
        aff.availableBalance = Math.max(0, aff.availableBalance - p.amount);
        aff.pendingPayout = Math.max(0, aff.pendingPayout - p.amount);
      } else if (next === 'rejected' && prev === 'pending') {
        aff.pendingPayout = Math.max(0, aff.pendingPayout - p.amount);
      }
    }
    pushAudit(db, actorName, `affiliate.payout_${next}`, p.id, { after: { amount: p.amount, note: p.note } });
    saveDb(db);
  },

  async adminGenerate2faSetup(email: string): Promise<AdminTotpSetup> {
    await delay(60);
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    const bytes = new Uint8Array(20);
    crypto.getRandomValues(bytes);
    const secret = Array.from(bytes, (b) => alphabet[b % 32]).join('');
    const backupCodes = Array.from({ length: 8 }, () => {
      const buf = new Uint8Array(4);
      crypto.getRandomValues(buf);
      return Array.from(buf, (x) => x.toString(16).padStart(2, '0')).join('').toUpperCase();
    });
    const issuer = 'PayNest Admin';
    const otpauthUrl = `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(email)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}`;
    return { secret, otpauthUrl, backupCodes };
  },

  async adminToggleUser2fa(userId: string, enabled: boolean, actorName: string): Promise<void> {
    const db = loadDb();
    const u = db.users.find((x) => x.id === userId);
    if (u) u.twoFactorEnabled = enabled;
    pushAudit(db, actorName, enabled ? 'security.2fa_enabled' : 'security.2fa_disabled', userId);
    saveDb(db);
  },

  async adminGetSecurityPolicy(): Promise<AdminSecurityPolicy> {
    await delay(30);
    return loadDb().securityPolicy;
  },

  async adminSaveSecurityPolicy(policy: AdminSecurityPolicy, actorName: string): Promise<AdminSecurityPolicy> {
    const db = loadDb();
    db.securityPolicy = policy;
    pushAudit(db, actorName, 'security.policy_update', 'admin_panel', { after: policy });
    saveDb(db);
    return policy;
  },
};
