import { createSeedDatabase, type MockDatabase, type MockUserRecord } from './seed';
import { ALL_PERMISSION_KEYS, PERMISSIONS } from '../config/permissions';
import type {
  AdminGlobalSearchResult,
  AdminSession,
  AppRelease,
  AuditLog,
  AuthSession,
  BlockedTrx,
  Brand,
  Device,
  Invoice,
  LoginHistoryItem,
  NotificationItem,
  ParserRule,
  PaymentLink,
  PaymentMethod,
  PermissionDef,
  Plan,
  PlanOrder,
  RoleRecord,
  SiteSettings,
  SmsMessage,
  User,
  Wallet,
  WebhookDelivery,
} from '../types';
import { randomKey } from '../utils/format';

const DB_KEY = 'paynest_mock_db_v1';
const USE_MOCK = (import.meta.env.VITE_USE_MOCK ?? 'true') !== 'false';
const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '/api/v1') as string;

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
        settings: { ...seeded.settings, ...(parsed.settings ?? {}) },
      };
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
    if (matchingSms && matchingSms.amount !== null && matchingSms.amount !== inv.amount) {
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

    if (matchingSms && matchingSms.status === 'unused') {
      matchingSms.status = 'matched';
      matchingSms.matchedInvoiceId = inv.id;
      inv.status = 'completed';
      inv.method = input.method;
      inv.trxId = cleanTrx;
      inv.senderNumber = input.senderNumber || matchingSms.counterparty;
      inv.smsId = matchingSms.id;
      inv.completedAt = new Date().toISOString();
      inv.mismatchReason = null;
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
    const db = loadDb();
    if (plan.id) {
      const idx = db.plans.findIndex((p) => p.id === plan.id);
      if (idx === -1) apiError('NOT_FOUND', 'Plan not found');
      db.plans[idx] = { ...db.plans[idx], ...plan };
      pushAudit(db, actorName, 'admin.plan.update', db.plans[idx].nameEn);
      saveDb(db);
      return db.plans[idx];
    }
    const created: Plan = {
      id: `plan_${Date.now()}`,
      slug: plan.nameEn.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      nameBn: plan.nameBn || plan.nameEn,
      nameEn: plan.nameEn,
      priceBdt: plan.priceBdt,
      billingCycle: plan.billingCycle ?? 'monthly',
      durationDays: plan.durationDays ?? 30,
      maxBrands: plan.maxBrands ?? 3,
      maxDevices: plan.maxDevices ?? 2,
      maxWallets: plan.maxWallets ?? 5,
      maxMonthlyPayments: plan.maxMonthlyPayments ?? 1000,
      removeBranding: Boolean(plan.removeBranding),
      prioritySupport: Boolean(plan.prioritySupport),
      popular: Boolean(plan.popular),
      active: plan.active ?? true,
      featuresBn: plan.featuresBn ?? [`${plan.maxBrands ?? 3}টি ব্র্যান্ড`],
      featuresEn: plan.featuresEn ?? [`${plan.maxBrands ?? 3} brands`, `${plan.maxMonthlyPayments ?? 1000} payments/mo`],
      sortOrder: db.plans.length + 1,
    };
    db.plans.push(created);
    pushAudit(db, actorName, 'admin.plan.create', created.nameEn);
    saveDb(db);
    return created;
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
};
