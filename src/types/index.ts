export type Language = 'bn' | 'en';
export type ThemeMode = 'light' | 'dark';
export type UserRole = 'guest' | 'user' | 'admin' | 'super_admin';

export type PaymentMethod = 'bkash' | 'nagad' | 'rocket' | 'upay' | 'binance';
export type WalletType = 'personal' | 'agent' | 'payment' | 'pay_id';
export type InvoiceStatus = 'pending' | 'completed' | 'expired' | 'cancelled' | 'blocked';
export type SmsStatus = 'unused' | 'matched' | 'ignored' | 'duplicate';

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  roleId?: string | null;
  roleName?: string | null;
  permissions?: string[];
  avatarUrl?: string;
  status: 'active' | 'suspended' | 'banned';
  planId: string;
  planExpiresAt: string;
  walletBalance: number;
  twoFactorEnabled: boolean;
  notifyEmail: boolean;
  notifyTelegram: boolean;
  telegramChatId?: string;
  defaultTimeoutMinutes: number;
  apiIpAllowList: string[];
  tags?: string[];
  internalNotes?: string;
  lastLoginAt?: string | null;
  createdAt: string;
}

export interface Plan {
  id: string;
  slug: string;
  nameBn: string;
  nameEn: string;
  priceBdt: number;
  billingCycle: 'trial' | 'monthly' | 'yearly';
  durationDays: number;
  maxBrands: number;
  maxDevices: number;
  maxWallets: number;
  maxMonthlyPayments: number;
  removeBranding: boolean;
  prioritySupport: boolean;
  popular: boolean;
  active: boolean;
  featuresBn: string[];
  featuresEn: string[];
  sortOrder: number;
}

export interface PlanOrder {
  id: string;
  userId: string;
  userName: string;
  planId: string;
  planName: string;
  amountBdt: number;
  method: PaymentMethod;
  trxId: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

export interface Brand {
  id: string;
  userId: string;
  name: string;
  logoUrl?: string;
  websiteUrl: string;
  contactNumber: string;
  webhookUrl: string;
  webhookSecret: string;
  successUrl: string;
  cancelUrl: string;
  paymentTimeoutMinutes: number;
  themeColor: string;
  brandKey: string;
  active: boolean;
  createdAt: string;
}

export interface Device {
  id: string;
  userId: string;
  name: string;
  deviceKey: string;
  deviceSecret: string;
  active: boolean;
  online: boolean;
  lastSeenAt: string | null;
  batteryPct: number | null;
  androidVersion: string | null;
  appVersion: string | null;
  smsCount: number;
  createdAt: string;
}

export interface Wallet {
  id: string;
  userId: string;
  brandId: string;
  method: PaymentMethod;
  type: WalletType;
  number: string;
  minAmount: number;
  maxAmount: number;
  deviceId: string | 'any';
  note?: string;
  active: boolean;
  createdAt: string;
}

export interface WebhookDelivery {
  id: string;
  invoiceId: string;
  url: string;
  statusCode: number | null;
  attempt: number;
  delivered: boolean;
  payloadJson: string;
  responseSnippet: string;
  createdAt: string;
}

export interface Invoice {
  id: string;
  publicId: string;
  brandId: string;
  brandName: string;
  userId: string;
  amount: number;
  currency: 'BDT' | 'USD';
  customerName: string;
  customerRef: string;
  orderId: string;
  method: PaymentMethod | null;
  walletId: string | null;
  walletNumber: string | null;
  walletType: WalletType | null;
  status: InvoiceStatus;
  trxId: string | null;
  senderNumber: string | null;
  smsId: string | null;
  mismatchReason: 'amount_mismatch' | 'duplicate_trx' | 'blocked_trx' | null;
  receivedAmount?: number;
  attempts: number;
  successUrl: string;
  cancelUrl: string;
  webhookUrl: string;
  source: 'api' | 'link' | 'demo';
  paymentLinkId?: string;
  expiresAt: string;
  completedAt: string | null;
  createdAt: string;
}

export interface PaymentLink {
  id: string;
  userId: string;
  brandId: string;
  brandName: string;
  slug: string;
  title: string;
  note: string;
  amountMode: 'fixed' | 'open';
  fixedAmount?: number;
  minAmount: number;
  maxAmount: number;
  expiresAt: string | null;
  redirectUrl: string;
  active: boolean;
  totalCollected: number;
  paymentCount: number;
  createdAt: string;
}

export interface SmsMessage {
  id: string;
  userId: string;
  deviceId: string;
  deviceName: string;
  sender: string;
  body: string;
  smsHash: string;
  method: PaymentMethod | null;
  trxId: string | null;
  amount: number | null;
  counterparty: string | null;
  balance: number | null;
  simSlot: number;
  receivedAt: string;
  status: SmsStatus;
  matchedInvoiceId: string | null;
}

export interface ParserRule {
  id: string;
  method: PaymentMethod;
  name: string;
  senderWhitelist: string[];
  pattern: string;
  flags: string;
  groups: {
    amount: number;
    counterparty?: number;
    trxId: number;
    balance?: number;
  };
  sampleSms: string;
  version: number;
  active: boolean;
  updatedAt: string;
}

export interface BlockedTrx {
  id: string;
  userId: string | null;
  scope: 'merchant' | 'global';
  trxId: string;
  reason: string;
  addedBy: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  body: string;
  type: 'payment' | 'device' | 'plan' | 'security';
  read: boolean;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  actor: string;
  actorId?: string | null;
  actorRole?: string | null;
  action: string;
  target: string;
  beforeJson?: string | null;
  afterJson?: string | null;
  ipAddress?: string | null;
  createdAt: string;
}

export interface PermissionDef {
  key: string;
  group: string;
  label: string;
}

export interface RoleRecord {
  id: string;
  slug: string;
  name: string;
  description: string;
  isSystem: boolean;
  permissions: string[];
  userCount: number;
  createdAt: string;
}

export interface AdminSession {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  ipAddress: string;
  userAgent: string;
  lastActiveAt: string;
  revoked: boolean;
  createdAt: string;
}

export interface LoginHistoryItem {
  id: string;
  userId: string | null;
  email: string;
  role: string;
  ipAddress: string;
  device: string;
  location: string;
  status: 'success' | 'failed' | 'blocked';
  reason?: string | null;
  createdAt: string;
}

export interface AdminGlobalSearchResult {
  users: Array<{ id: string; name: string; email: string; phone: string; role: string; status: string }>;
  invoices: Array<{ id: string; publicId: string; amount: number; status: string; trxId: string | null; customerName: string }>;
  sms: Array<{ id: string; sender: string; trxId: string | null; amount: number | null; status: string }>;
}

export interface AppRelease {
  version: string;
  minVersion: string;
  sizeLabel: string;
  releasedAt: string;
  changelog: string;
  mandatory: boolean;
  downloadUrl: string;
}

export interface SiteSettings {
  // General
  brandName: string;
  logoUrl?: string;
  faviconUrl?: string;
  primaryColor?: string;
  timezone?: string;
  defaultLanguage?: Language;
  currency?: 'BDT' | 'USD';
  dateFormat?: string;

  // Registration & Auth
  registrationOpen: boolean;
  emailVerificationRequired?: boolean;
  defaultPlanId?: string;
  trialDays?: number;
  blockDisposableEmails?: boolean;
  captchaEnabled?: boolean;
  captchaProvider?: 'turnstile' | 'hcaptcha';
  captchaSiteKey?: string;

  // Payments & Support
  supportTelegramUrl: string;
  supportWhatsappUrl?: string;
  supportEmail: string;
  defaultPaymentTimeoutMinutes: number;
  smsRetentionDays: number;
  logRetentionDays?: number;

  // SMTP & Integrations
  smtpHost?: string;
  smtpPort?: number;
  smtpUser?: string;
  smtpFrom?: string;
  telegramBotEnabled?: boolean;
  telegramAdminChatId?: string;
  storageDriver?: 'local' | 's3';

  // Legal & Maintenance
  maintenanceMode: boolean;
  maintenanceMessage?: string;
  termsVersion?: string;
  privacyVersion?: string;

  // Feature Flags
  featureInternationalTab?: boolean;
  featureUpiTab?: boolean;
  featureAffiliates?: boolean;
  featureCoupons?: boolean;
  featureBlog?: boolean;

  // Admin Customization
  customCss?: string;
  customJs?: string;
  rateLimitPublicPerMin?: number;
  rateLimitAuthPerMin?: number;
}

export interface FaqItem {
  id: string;
  questionBn: string;
  questionEn: string;
  answerBn: string;
  answerEn: string;
}

export interface ApiErrorShape {
  error: {
    code: string;
    message: string;
  };
}

export interface AuthSession {
  user: User;
  token: string;
}
