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
  limitsOverride?: LimitsOverride | null;
  lastLoginAt?: string | null;
  deletedAt?: string | null;
  createdAt: string;
}

export interface LimitsOverride {
  maxBrands?: number;
  maxDevices?: number;
  maxWallets?: number;
  maxMonthlyPayments?: number;
  maxPaymentLinks?: number;
  apiRpm?: number;
  removeBranding?: boolean;
  prioritySupport?: boolean;
  customLogo?: boolean;
  binanceTab?: boolean;
  multiDeviceFailover?: boolean;
  customDomain?: boolean;
  advancedAnalytics?: boolean;
}

export interface Plan {
  id: string;
  slug: string;
  nameBn: string;
  nameEn: string;
  description?: string;
  priceBdt: number;
  priceUsd?: number;
  billingCycle: 'trial' | 'weekly' | 'monthly' | 'quarterly' | 'yearly' | 'lifetime' | 'custom';
  durationDays: number;
  trialDays?: number;
  gracePeriodDays?: number;
  maxBrands: number;
  maxDevices: number;
  maxWallets: number;
  maxMonthlyPayments: number;
  maxPaymentLinks?: number;
  apiRpm?: number;
  webhookRetries?: number;
  smsRetentionDays?: number;
  removeBranding: boolean;
  prioritySupport: boolean;
  customLogo?: boolean;
  binanceTab?: boolean;
  multiDeviceFailover?: boolean;
  customDomain?: boolean;
  advancedAnalytics?: boolean;
  badgeText?: string;
  color?: string;
  visibility?: 'public' | 'hidden' | 'invite';
  archived?: boolean;
  popular: boolean;
  active: boolean;
  featuresBn: string[];
  featuresEn: string[];
  sortOrder: number;
}

export type SubscriptionStatus = 'active' | 'trial' | 'expired' | 'cancelled' | 'none';

export interface SubscriptionRecord {
  id: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  planId: string;
  planName?: string;
  status: Exclude<SubscriptionStatus, 'none'>;
  startedAt: string;
  expiresAt: string;
  amountPaid: number;
  source: 'admin' | 'order' | 'gateway' | 'trial' | 'coupon';
  autoRenew: boolean;
  reason?: string;
  cancelledAt?: string | null;
  createdAt: string;
}

export interface PlanHistoryEntry {
  id: string;
  userId: string;
  fromPlanId?: string | null;
  fromPlanName?: string | null;
  toPlanId?: string | null;
  toPlanName?: string | null;
  action: 'assign' | 'upgrade' | 'downgrade' | 'extend' | 'revoke' | 'trial' | 'order_approved' | 'expire';
  daysDelta?: number;
  reason?: string;
  actorName: string;
  createdAt: string;
}

export interface CreditLedgerEntry {
  id: string;
  userId: string;
  delta: number;
  balanceAfter: number;
  reason: string;
  actorName: string;
  createdAt: string;
}

export interface AdminUserRow extends User {
  planName: string;
  planColor?: string;
  planStatus: SubscriptionStatus;
  daysLeft: number | null;
  brandsUsed: number;
  brandsLimit: number;
  devicesUsed: number;
  devicesLimit: number;
  walletsUsed: number;
  walletsLimit: number;
  paymentsThisMonth: number;
  paymentsLimit: number;
  totalCollected: number;
}

export interface AdminUserDetail {
  user: AdminUserRow;
  plan: Plan | null;
  effectiveLimits: Required<Pick<LimitsOverride, 'maxBrands' | 'maxDevices' | 'maxWallets' | 'maxMonthlyPayments' | 'maxPaymentLinks' | 'apiRpm'>> & {
    removeBranding: boolean;
    prioritySupport: boolean;
    customLogo: boolean;
    binanceTab: boolean;
    multiDeviceFailover: boolean;
    customDomain: boolean;
    advancedAnalytics: boolean;
  };
  subscriptions: SubscriptionRecord[];
  planHistory: PlanHistoryEntry[];
  creditsLedger: CreditLedgerEntry[];
  brands: Brand[];
  wallets: Wallet[];
  devices: Device[];
  invoices: Invoice[];
  smsMessages: SmsMessage[];
  planOrders: PlanOrder[];
  loginHistory: LoginHistoryItem[];
  auditLogs: AuditLog[];
}

export interface PlanOrder {
  id: string;
  userId: string;
  userName: string;
  userEmail?: string;
  planId: string;
  planName: string;
  subtotalBdt?: number;
  discountBdt?: number;
  taxBdt?: number;
  creditUsedBdt?: number;
  amountBdt: number;
  couponCode?: string | null;
  method: PaymentMethod | 'credit' | 'bank';
  trxId: string;
  invoicePublicId?: string | null;
  proofNote?: string | null;
  rejectReason?: string | null;
  matchedSmsId?: string | null;
  status: 'pending' | 'awaiting_verification' | 'paid' | 'approved' | 'failed' | 'expired' | 'refunded' | 'rejected';
  createdAt: string;
}

export interface PlatformWallet {
  id: string;
  method: PaymentMethod | 'bank';
  type: WalletType | 'bank';
  number: string;
  label: string;
  minAmount: number;
  maxAmount: number;
  deviceId: string | 'any';
  priority: number;
  dailyLimit: number;
  bankDetails?: string;
  active: boolean;
  createdAt: string;
}

export interface PlatformGatewaySettings {
  modeAutoVerify: boolean;
  modeManualVerify: boolean;
  modeWalletCredit: boolean;
  rotation: 'round_robin' | 'random';
  invoiceExpiryMinutes: number;
  taxPercent: number;
  taxLabel: string;
  currency: 'BDT' | 'USD';
  invoicePrefix: string;
  instructionsEn: string;
  instructionsBn: string;
  companyName: string;
  companyAddress: string;
  companyBinTin: string;
  allowedMethods: Array<PaymentMethod | 'bank'>;
  testModeEnabled: boolean;
}

export interface PlatformInvoice {
  id: string;
  invoiceNumber: string;
  userId: string;
  userName: string;
  userEmail: string;
  planId: string;
  planName: string;
  orderId: string | null;
  systemInvoicePublicId?: string | null;
  subtotalBdt: number;
  discountBdt: number;
  taxBdt: number;
  creditUsedBdt: number;
  totalBdt: number;
  currency: 'BDT' | 'USD';
  status: 'pending' | 'paid' | 'failed' | 'expired' | 'refunded';
  paidAt?: string | null;
  createdAt: string;
}

export interface Coupon {
  id: string;
  code: string;
  type: 'percent' | 'fixed';
  value: number;
  maxDiscount?: number | null;
  applicablePlanIds: string[];
  minAmount: number;
  usageLimitTotal?: number | null;
  usageLimitPerUser?: number | null;
  usedCount: number;
  validFrom?: string | null;
  validTo?: string | null;
  newUsersOnly: boolean;
  stackable: boolean;
  active: boolean;
  createdAt: string;
}

export interface CouponRedemption {
  id: string;
  couponId: string;
  userId: string;
  userName: string;
  userEmail: string;
  orderId: string | null;
  discountAmount: number;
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
  isSystem?: boolean;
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

// --- Phase D Types: Dashboard, Analytics, Devices/Webhook Monitor, Health, Cron, Backups ---
export interface CronJobDef {
  key: string;
  name: string;
  schedule: string;
  description: string;
  nextRunAt: string;
}

export interface CronRun {
  id: string;
  jobKey: string;
  status: 'success' | 'failed' | 'running';
  durationMs: number;
  summary: string;
  startedAt: string;
  finishedAt: string | null;
}

export interface BackupRecord {
  id: string;
  filename: string;
  sizeBytes: number;
  source: 'manual' | 'scheduled';
  createdBy: string;
  note: string;
  createdAt: string;
}

export interface SystemErrorLog {
  id: string;
  level: 'error' | 'warn' | 'info';
  service: string;
  message: string;
  createdAt: string;
}

export interface AdminDeviceRow extends Device {
  ownerName: string;
  ownerEmail: string;
  queueSize: number;
  smsToday: number;
  failures24h: number;
  forceUpdate: boolean;
  offlineMinutes: number;
}

export interface AdminWebhookRow extends WebhookDelivery {
  invoicePublicId: string;
  merchantName: string;
  durationMs: number;
}

export interface AdminDashboardData {
  kpis: {
    totalUsers: number;
    newUsers: number;
    activeSubs: number;
    expiringIn7d: number;
    mrr: number;
    revenuePeriod: number;
    revenueAllTime: number;
    merchantPaymentsCount: number;
    merchantPaymentsVolume: number;
    onlineDevices: number;
    offlineDevices: number;
    pendingOrders: number;
    openTickets: number;
    failedWebhooks24h: number;
    flaggedPayments: number;
  };
  signupsSeries: Array<{ label: string; signups: number }>;
  revenueByDay: Array<{ label: string; revenue: number }>;
  revenueByPlan: Array<{ name: string; value: number; color: string }>;
  volumeByMethod: Array<{ label: string; bkash: number; nagad: number; rocket: number; upay: number }>;
  planDistribution: Array<{ name: string; users: number }>;
  churnVsNew: Array<{ label: string; newSubs: number; churned: number }>;
  latestSignups: Array<{ id: string; name: string; email: string; planName: string; createdAt: string }>;
  latestOrders: PlanOrder[];
  alerts: Array<{ id: string; severity: 'red' | 'orange' | 'blue'; title: string; detail: string; to: string }>;
  topMerchants: Array<{ id: string; name: string; email: string; volume: number; payments: number }>;
}

export interface AdminAnalyticsData {
  kpis: {
    mrr: number;
    arr: number;
    arpu: number;
    churnRate: number;
    renewalRate: number;
    trialToPaidRate: number;
    totalVolume: number;
    successRate: number;
    avgCompletionSec: number;
  };
  revenueByPlan: Array<{ plan: string; revenue: number; subscribers: number }>;
  revenueByMethod: Array<{ method: string; volume: number; count: number }>;
  revenueByCoupon: Array<{ code: string; redemptions: number; discountTotal: number }>;
  cohortRetention: Array<{ cohort: string; size: number; m1: number; m2: number; m3: number; m4: number }>;
  funnel: Array<{ stage: string; count: number; pct: number }>;
  peakHours: Array<{ hour: string; day: string; count: number }>;
}

// --- Phase E Types: SEO Tools & Blogs ---
export interface SeoSettings {
  titleTemplate: string;
  defaultDescription: string;
  defaultOgImage: string;
  twitterHandle: string;
  twitterCard: 'summary_large_image' | 'summary';
  defaultRobots: string;
  canonicalDomain: string;
  enforceHttps: boolean;
  defaultLanguage: 'bn' | 'en';
  hreflangEnabled: boolean;
  robotsTxt: string;
  ga4Id: string;
  gtmId: string;
  gscVerification: string;
  bingVerification: string;
  fbPixelId: string;
  tiktokPixelId: string;
  customHeadScripts: string;
  customFooterScripts: string;
  cookieBannerEnabled: boolean;
  cookieBannerText: string;
  schemaToggles: {
    organization: boolean;
    websiteSearch: boolean;
    softwareApp: boolean;
    faqPage: boolean;
    article: boolean;
    breadcrumb: boolean;
    productOffer: boolean;
  };
}

export interface SeoPageRecord {
  id: string;
  path: string;
  label: string;
  seoTitle: string;
  metaDescription: string;
  focusKeyword: string;
  canonicalUrl: string;
  robots: string;
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
  twitterCard: 'summary_large_image' | 'summary';
  schemaType: string;
  includeInSitemap: boolean;
  priority: number;
  changefreq: 'daily' | 'weekly' | 'monthly' | 'yearly';
  wordCount: number;
  hasSingleH1: boolean;
  imagesMissingAlt: number;
  updatedAt: string;
}

export interface RedirectRule {
  id: string;
  sourcePath: string;
  targetUrl: string;
  statusCode: 301 | 302;
  hits: number;
  active: boolean;
  createdAt: string;
}

export interface NotFoundLogItem {
  id: string;
  path: string;
  referrer: string;
  hits: number;
  resolved: boolean;
  lastSeenAt: string;
}

export interface SeoKeyword {
  id: string;
  keyword: string;
  targetPage: string;
  currentRank: number;
  history: Array<{ date: string; rank: number }>;
  updatedAt: string;
}

export interface MediaAsset {
  id: string;
  url: string;
  filename: string;
  altText: string;
  title: string;
  sizeKb: number;
  format: string;
  createdAt: string;
}

export interface BlogCategory {
  id: string;
  name: string;
  slug: string;
}

export interface BlogPost {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  categoryId: string | null;
  tags: string[];
  featuredImage: string;
  authorName: string;
  status: 'draft' | 'scheduled' | 'published';
  scheduledAt?: string | null;
  publishedAt?: string | null;
  readingTimeMin: number;
  commentsEnabled: boolean;
  seoTitle: string;
  metaDescription: string;
  focusKeyword: string;
  schemaType: string;
  updatedAt: string;
  createdAt: string;
}

// --- Phase F Types: Content CMS, Announcements, Campaigns, Templates, Tickets, Live Chat, Testimonials ---
export interface SiteContentData {
  heroBadgeEn: string;
  heroBadgeBn: string;
  heroTitleEn: string;
  heroTitleBn: string;
  heroSubtitleEn: string;
  heroSubtitleBn: string;
  heroCtaEn: string;
  heroCtaBn: string;
  showPricingSection: boolean;
  showFaqSection: boolean;
  showTestimonialsSection: boolean;
  sectionOrder: string[];
  footerNoteEn: string;
  footerNoteBn: string;
}

export interface SiteContentRevision {
  id: string;
  version: number;
  data: SiteContentData;
  note: string;
  updatedBy: string;
  createdAt: string;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  message: string;
  placement: 'topbar' | 'popup';
  audience: string;
  tone: 'blue' | 'indigo' | 'green' | 'orange' | 'red';
  linkUrl: string;
  dismissible: boolean;
  active: boolean;
  startsAt?: string | null;
  endsAt?: string | null;
  createdAt: string;
}

export interface CampaignItem {
  id: string;
  name: string;
  channel: 'email' | 'in_app' | 'telegram' | 'sms';
  segment: string;
  subject: string;
  body: string;
  status: 'draft' | 'scheduled' | 'sent';
  recipientCount: number;
  deliveredCount: number;
  scheduledAt?: string | null;
  sentAt?: string | null;
  createdAt: string;
}

export interface EmailTemplateItem {
  key: string;
  name: string;
  subject: string;
  htmlBody: string;
  textBody: string;
  variables: string[];
  updatedAt: string;
}

export interface TicketMessage {
  id: string;
  senderName: string;
  senderRole: 'user' | 'admin' | 'note';
  body: string;
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  subject: string;
  category: 'billing' | 'technical' | 'device' | 'general';
  priority: 'low' | 'normal' | 'high' | 'urgent';
  status: 'open' | 'pending' | 'solved' | 'closed';
  assignedTo: string;
  slaDueAt: string;
  rating?: number | null;
  messages: TicketMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface LiveChatSettings {
  enabled: boolean;
  telegramUrl: string;
  whatsappUrl: string;
  messengerUrl: string;
  onlineHours: string;
  offlineMessage: string;
  showOnLanding: boolean;
  showOnDocs: boolean;
  showOnDashboard: boolean;
  showOnCheckout: boolean;
}

export interface TestimonialItem {
  id: string;
  authorName: string;
  roleCompany: string;
  quoteEn: string;
  quoteBn: string;
  rating: number;
  visible: boolean;
  sortOrder: number;
}

// --- Phase G Types: Fraud & Risk Center, Blocklist, Affiliates/Referrals, Admin 2FA & Security Policy ---
export type FraudFlagType =
  | 'repeated_wrong_trx'
  | 'cross_brand_trx'
  | 'amount_mismatch_burst'
  | 'unknown_sender_sms'
  | 'device_ip_change'
  | 'blocked_ip_invoice'
  | 'rapid_signups';

export interface FraudFlagItem {
  id: string;
  type: FraudFlagType;
  riskScore: number;
  reason: string;
  trxId?: string | null;
  ipAddress?: string | null;
  phoneNumber?: string | null;
  brandId?: string | null;
  brandName?: string | null;
  userId?: string | null;
  userName?: string | null;
  status: 'open' | 'dismissed' | 'resolved';
  resolutionNote?: string | null;
  resolvedBy?: string | null;
  resolvedAt?: string | null;
  createdAt: string;
}

export type BlocklistType = 'ip' | 'cidr' | 'phone' | 'email' | 'domain' | 'device';

export interface BlocklistItem {
  id: string;
  type: BlocklistType;
  value: string;
  reason: string;
  expiresAt?: string | null;
  hits: number;
  active: boolean;
  createdBy: string;
  createdAt: string;
}

export interface AffiliateSettings {
  enabled: boolean;
  commissionType: 'percent' | 'fixed';
  commissionValue: number;
  recurring: boolean;
  minPayoutBdt: number;
  payoutMethods: Array<'bkash' | 'nagad' | 'rocket' | 'bank'>;
}

export interface AffiliateRecord {
  userId: string;
  userName: string;
  userEmail: string;
  code: string;
  totalReferrals: number;
  totalEarned: number;
  availableBalance: number;
  pendingPayout: number;
  status: 'active' | 'suspended';
  createdAt: string;
}

export interface ReferralRecord {
  id: string;
  affiliateUserId: string;
  affiliateName: string;
  referredUserId: string;
  referredName: string;
  referredEmail: string;
  signupIp: string;
  deviceFingerprint: string;
  suspiciousFlag: boolean;
  flagReason?: string | null;
  status: 'pending' | 'converted' | 'flagged';
  createdAt: string;
}

export interface CommissionRecord {
  id: string;
  affiliateUserId: string;
  affiliateName: string;
  referralId?: string | null;
  orderId: string;
  orderAmount: number;
  rateLabel: string;
  amount: number;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

export interface PayoutRequestRecord {
  id: string;
  affiliateUserId: string;
  affiliateName: string;
  affiliateEmail: string;
  amount: number;
  method: 'bkash' | 'nagad' | 'rocket' | 'bank';
  accountNumber: string;
  status: 'pending' | 'approved' | 'paid' | 'rejected';
  note?: string | null;
  processedBy?: string | null;
  processedAt?: string | null;
  createdAt: string;
}

export interface AdminTotpSetup {
  secret: string;
  otpauthUrl: string;
  backupCodes: string[];
}

export interface AdminSecurityPolicy {
  enforce2faAdmins: boolean;
  ipAllowlist: string[];
  minPasswordLength: number;
  requireSymbols: boolean;
  sessionTtlHours: number;
}
