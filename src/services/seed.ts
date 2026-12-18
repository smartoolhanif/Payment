import { ALL_PERMISSION_KEYS } from '../config/permissions';
import { BRAND_CONFIG } from '../config/brand';
import type {
  AdminSession,
  AppRelease,
  AuditLog,
  BlockedTrx,
  Brand,
  Device,
  FaqItem,
  Invoice,
  InvoiceStatus,
  LoginHistoryItem,
  NotificationItem,
  ParserRule,
  PaymentLink,
  PaymentMethod,
  Plan,
  PlanOrder,
  RoleRecord,
  SiteSettings,
  SmsMessage,
  User,
  Wallet,
  WebhookDelivery,
} from '../types';

export interface MockUserRecord extends User {
  passwordHash: string;
}

export interface MockDatabase {
  users: MockUserRecord[];
  roles: RoleRecord[];
  adminSessions: AdminSession[];
  loginHistory: LoginHistoryItem[];
  plans: Plan[];
  planOrders: PlanOrder[];
  brands: Brand[];
  devices: Device[];
  wallets: Wallet[];
  invoices: Invoice[];
  paymentLinks: PaymentLink[];
  smsMessages: SmsMessage[];
  parserRules: ParserRule[];
  blockedTrx: BlockedTrx[];
  webhookDeliveries: WebhookDelivery[];
  notifications: NotificationItem[];
  auditLogs: AuditLog[];
  appRelease: AppRelease;
  settings: SiteSettings;
  faqs: FaqItem[];
}

function daysAgoIso(days: number, hour = 11, minute = 20): string {
  const d = new Date('2026-12-18T12:00:00Z');
  d.setUTCDate(d.getUTCDate() - days);
  d.setUTCHours(hour, minute, 0, 0);
  return d.toISOString();
}

function minutesAgoIso(mins: number): string {
  return new Date(Date.now() - mins * 60000).toISOString();
}

const BD_NAMES = [
  'Tanvir Ahmed',
  'Nusrat Jahan',
  'Rakibul Hasan',
  'Farhana Akter',
  'Mahmudul Karim',
  'Sadia Islam',
  'Ariful Rahman',
  'Tasnim Chowdhury',
  'Kamrul Hossain',
  'Jannatul Ferdous',
  'Shakib Al Mamun',
  'Mim Sultana',
];

const METHODS: PaymentMethod[] = ['bkash', 'nagad', 'rocket', 'upay', 'binance'];
const AMOUNTS = [150, 250, 350, 490, 500, 680, 840, 999, 1200, 1500, 2400, 3200];

export function createSeedDatabase(): MockDatabase {
  const merchantId = 'usr_merchant_1';
  const adminId = 'usr_admin_1';

  const users: MockUserRecord[] = [
    {
      id: merchantId,
      name: 'Rafiqul Islam',
      email: 'merchant@demo.com',
      phone: '01711223344',
      passwordHash: 'merchant123',
      role: 'user',
      status: 'active',
      planId: 'plan_pro',
      planExpiresAt: '2027-01-18T00:00:00Z',
      walletBalance: 48620,
      twoFactorEnabled: false,
      notifyEmail: true,
      notifyTelegram: true,
      telegramChatId: '583920144',
      defaultTimeoutMinutes: 15,
      apiIpAllowList: [],
      createdAt: daysAgoIso(45),
    },
    {
      id: adminId,
      name: 'Nadia Rahman',
      email: 'admin@demo.com',
      phone: '01811998877',
      passwordHash: 'admin123',
      role: 'super_admin',
      roleId: 'role_super_admin',
      roleName: 'Super Admin',
      permissions: ALL_PERMISSION_KEYS,
      status: 'active',
      planId: 'plan_business',
      planExpiresAt: '2028-12-31T00:00:00Z',
      walletBalance: 0,
      twoFactorEnabled: true,
      notifyEmail: true,
      notifyTelegram: true,
      defaultTimeoutMinutes: 15,
      apiIpAllowList: [],
      tags: ['owner'],
      lastLoginAt: minutesAgoIso(18),
      createdAt: daysAgoIso(120),
    },
    {
      id: 'usr_staff_support',
      name: 'Farhan Kabir',
      email: 'support@demo.com',
      phone: '01911224466',
      passwordHash: 'support123',
      role: 'admin',
      roleId: 'role_support',
      roleName: 'Support',
      permissions: [
        'dashboard.view',
        'users.view',
        'plans.view',
        'payments.view',
        'devices.view',
        'tickets.manage',
        'blocked.manage',
      ],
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
      lastLoginAt: minutesAgoIso(180),
      createdAt: daysAgoIso(65),
    },
    {
      id: 'usr_staff_finance',
      name: 'Samira Chowdhury',
      email: 'finance@demo.com',
      phone: '01755001122',
      passwordHash: 'finance123',
      role: 'admin',
      roleId: 'role_finance',
      roleName: 'Finance',
      permissions: [
        'dashboard.view',
        'analytics.view',
        'users.view',
        'plans.view',
        'orders.review',
        'coupons.manage',
        'affiliates.manage',
        'gateway.view',
        'gateway.edit',
        'payments.view',
        'audit.view',
      ],
      status: 'active',
      planId: 'plan_business',
      planExpiresAt: '2028-12-31T00:00:00Z',
      walletBalance: 0,
      twoFactorEnabled: true,
      notifyEmail: true,
      notifyTelegram: false,
      defaultTimeoutMinutes: 15,
      apiIpAllowList: [],
      tags: ['staff'],
      lastLoginAt: daysAgoIso(1, 10, 15),
      createdAt: daysAgoIso(52),
    },
  ];

  const plans: Plan[] = [
    {
      id: 'plan_trial',
      slug: 'free-trial',
      nameBn: 'ফ্রি ট্রায়াল',
      nameEn: 'Free Trial',
      priceBdt: 0,
      billingCycle: 'trial',
      durationDays: 14,
      maxBrands: 1,
      maxDevices: 1,
      maxWallets: 2,
      maxMonthlyPayments: 100,
      removeBranding: false,
      prioritySupport: false,
      popular: false,
      active: true,
      featuresBn: ['১টি ব্র্যান্ড ও ১টি ডিভাইস', 'মাসে ১০০টি পেমেন্ট', '২টি ওয়ালেট নম্বর', 'স্ট্যান্ডার্ড API ও ওয়েবহুক'],
      featuresEn: ['1 brand & 1 device', '100 payments / month', '2 wallet numbers', 'Standard API & webhooks'],
      sortOrder: 1,
    },
    {
      id: 'plan_pro',
      slug: 'starter-monthly',
      nameBn: 'স্টার্টার প্রো',
      nameEn: 'Starter Pro',
      priceBdt: 299,
      billingCycle: 'monthly',
      durationDays: 30,
      maxBrands: 3,
      maxDevices: 3,
      maxWallets: 10,
      maxMonthlyPayments: 2500,
      removeBranding: false,
      prioritySupport: true,
      popular: true,
      active: true,
      featuresBn: ['৩টি ব্র্যান্ড ও ৩টি ডিভাইস', 'মাসে ২,৫০০টি পেমেন্ট', '১০টি ওয়ালেট নম্বর', 'পেমেন্ট লিংক ও QR কোড', 'প্রায়োরিটি টেলিগ্রাম সাপোর্ট'],
      featuresEn: ['3 brands & 3 devices', '2,500 payments / month', '10 wallet numbers', 'Payment Links & QR codes', 'Priority Telegram support'],
      sortOrder: 2,
    },
    {
      id: 'plan_business',
      slug: 'business-yearly',
      nameBn: 'বিজনেস বার্ষিক',
      nameEn: 'Business Yearly',
      priceBdt: 2990,
      billingCycle: 'yearly',
      durationDays: 365,
      maxBrands: 15,
      maxDevices: 10,
      maxWallets: 50,
      maxMonthlyPayments: 50000,
      removeBranding: true,
      prioritySupport: true,
      popular: false,
      active: true,
      featuresBn: ['১৫টি ব্র্যান্ড ও ১০টি ডিভাইস', 'মাসে ৫০,০০০টি পেমেন্ট', 'হোয়াইট-লেবেল (Powered by রিমুভ)', 'কাস্টম API IP allow-list', 'ডেডিকেটেড সাপোর্ট'],
      featuresEn: ['15 brands & 10 devices', '50,000 payments / month', 'White-label checkout', 'Custom API IP allow-list', 'Dedicated support'],
      sortOrder: 3,
    },
  ];

  const brands: Brand[] = [
    {
      id: 'br_1',
      userId: merchantId,
      name: 'Dhaka Gadget Hub',
      websiteUrl: 'https://dhakagadget.example',
      contactNumber: '01711223344',
      webhookUrl: 'https://dhakagadget.example/api/paynest-webhook',
      webhookSecret: 'whsec_8f9c2a4d7e1b6c5a3f0e9d2b',
      successUrl: 'https://dhakagadget.example/checkout/success',
      cancelUrl: 'https://dhakagadget.example/checkout/cancel',
      paymentTimeoutMinutes: 15,
      themeColor: '#2563eb',
      brandKey: 'bk_mzf94a2b81c7e380pc',
      active: true,
      createdAt: daysAgoIso(35),
    },
    {
      id: 'br_2',
      userId: merchantId,
      name: 'Bangla Course Lab',
      websiteUrl: 'https://courselab.example',
      contactNumber: '01819554433',
      webhookUrl: 'https://courselab.example/webhooks/payment',
      webhookSecret: 'whsec_3d2e1f9a0b8c7d6e5f4a3b2c',
      successUrl: 'https://courselab.example/thank-you',
      cancelUrl: 'https://courselab.example/cancelled',
      paymentTimeoutMinutes: 20,
      themeColor: '#7c3aed',
      brandKey: 'bk_qtp48d1e92a6f512xr',
      active: true,
      createdAt: daysAgoIso(18),
    },
  ];

  const devices: Device[] = [
    {
      id: 'dev_1',
      userId: merchantId,
      name: 'Xiaomi Redmi Note 12 (SIM 1)',
      deviceKey: 'dk_xof82m4p9a1k7y9je',
      deviceSecret: 'ds_91a8b7c6d5e4f3g2h1',
      active: true,
      online: true,
      lastSeenAt: minutesAgoIso(2),
      batteryPct: 84,
      androidVersion: 'Android 13',
      appVersion: '1.0.0',
      smsCount: 31,
      createdAt: daysAgoIso(32),
    },
    {
      id: 'dev_2',
      userId: merchantId,
      name: 'Samsung A14 Backup',
      deviceKey: 'dk_kpl37n8q2b6m4w2tz',
      deviceSecret: 'ds_44z3y2x1w0v9u8t7s6',
      active: true,
      online: false,
      lastSeenAt: minutesAgoIso(145),
      batteryPct: 47,
      androidVersion: 'Android 14',
      appVersion: '1.0.0',
      smsCount: 9,
      createdAt: daysAgoIso(12),
    },
  ];

  const wallets: Wallet[] = [
    {
      id: 'wal_1',
      userId: merchantId,
      brandId: 'br_1',
      method: 'bkash',
      type: 'personal',
      number: '01711223344',
      minAmount: 10,
      maxAmount: 25000,
      deviceId: 'dev_1',
      active: true,
      createdAt: daysAgoIso(32),
    },
    {
      id: 'wal_2',
      userId: merchantId,
      brandId: 'br_1',
      method: 'nagad',
      type: 'personal',
      number: '01819554433',
      minAmount: 10,
      maxAmount: 25000,
      deviceId: 'dev_1',
      active: true,
      createdAt: daysAgoIso(30),
    },
    {
      id: 'wal_3',
      userId: merchantId,
      brandId: 'br_1',
      method: 'rocket',
      type: 'agent',
      number: '01755667788',
      minAmount: 50,
      maxAmount: 30000,
      deviceId: 'any',
      active: true,
      createdAt: daysAgoIso(25),
    },
    {
      id: 'wal_4',
      userId: merchantId,
      brandId: 'br_1',
      method: 'upay',
      type: 'payment',
      number: '01911220099',
      minAmount: 20,
      maxAmount: 20000,
      deviceId: 'dev_2',
      active: true,
      createdAt: daysAgoIso(20),
    },
    {
      id: 'wal_5',
      userId: merchantId,
      brandId: 'br_2',
      method: 'binance',
      type: 'pay_id',
      number: '284910384',
      minAmount: 100,
      maxAmount: 100000,
      deviceId: 'any',
      note: 'USDT TRC20 / Binance Pay ID (manual review)',
      active: true,
      createdAt: daysAgoIso(14),
    },
  ];

  // Seed 60 realistic invoices spread over last 30 days
  const invoices: Invoice[] = [];
  const webhookDeliveries: WebhookDelivery[] = [];
  for (let i = 0; i < 60; i += 1) {
    const dayOffset = i < 6 ? 0 : Math.floor((i - 6) / 2);
    const method = METHODS[i % 4];
    const amount = AMOUNTS[i % AMOUNTS.length];
    const brand = i % 3 === 0 ? brands[1] : brands[0];
    let status: InvoiceStatus = 'completed';
    if (i === 1 || i === 3) status = 'pending';
    else if (i === 8 || i === 21) status = 'expired';
    else if (i === 14) status = 'cancelled';
    else if (i === 29) status = 'blocked';
    else if (i % 13 === 0 && i > 0) status = 'pending';

    const createdAt = daysAgoIso(dayOffset, 8 + (i % 12), (i * 7) % 55);
    const completedAt =
      status === 'completed' ? daysAgoIso(dayOffset, 8 + (i % 12), Math.min(59, ((i * 7) % 55) + 2)) : null;
    const trxId =
      status === 'completed' || status === 'blocked'
        ? `${method.slice(0, 2).toUpperCase()}${String(49000000 + i * 137).slice(0, 8)}`
        : null;
    const publicId = `INV-${10060 - i}`;

    invoices.push({
      id: `inv_${i + 1}`,
      publicId,
      brandId: brand.id,
      brandName: brand.name,
      userId: merchantId,
      amount,
      currency: 'BDT',
      customerName: BD_NAMES[i % BD_NAMES.length],
      customerRef: `cust_${100 + i}`,
      orderId: `ORD-${5200 + i}`,
      method,
      walletId: wallets[i % 4].id,
      walletNumber: wallets[i % 4].number,
      walletType: wallets[i % 4].type,
      status,
      trxId,
      senderNumber: `01${7 + (i % 3)}${String(12340000 + i * 319).slice(0, 8)}`,
      smsId: status === 'completed' && i < 32 ? `sms_${i + 1}` : null,
      mismatchReason: i === 3 ? 'amount_mismatch' : status === 'blocked' ? 'blocked_trx' : null,
      receivedAmount: i === 3 ? amount - 50 : undefined,
      attempts: status === 'completed' ? 1 : i === 3 ? 2 : 0,
      successUrl: brand.successUrl,
      cancelUrl: brand.cancelUrl,
      webhookUrl: brand.webhookUrl,
      source: i % 5 === 0 ? 'link' : 'api',
      paymentLinkId: i % 5 === 0 ? 'lnk_1' : undefined,
      expiresAt: new Date(new Date(createdAt).getTime() + 15 * 60000).toISOString(),
      completedAt,
      createdAt,
    });

    if (status === 'completed' && i < 20) {
      webhookDeliveries.push({
        id: `wh_${i + 1}`,
        invoiceId: `inv_${i + 1}`,
        url: brand.webhookUrl,
        statusCode: i === 7 ? 500 : 200,
        attempt: i === 7 ? 2 : 1,
        delivered: i !== 7,
        payloadJson: JSON.stringify({
          event: 'payment.completed',
          invoice_id: publicId,
          order_id: `ORD-${5200 + i}`,
          amount,
          currency: 'BDT',
          method,
          trx_id: trxId,
        }),
        responseSnippet: i === 7 ? '500 Internal Server Error' : '{"ok":true}',
        createdAt: completedAt ?? createdAt,
      });
    }
  }

  // Seed 40 SMS messages
  const smsMessages: SmsMessage[] = [];
  for (let i = 0; i < 40; i += 1) {
    const method = METHODS[i % 4];
    const sender = method === 'bkash' ? 'bKash' : method === 'nagad' ? 'NAGAD' : method === 'rocket' ? '16216' : 'Upay';
    const amount = AMOUNTS[i % AMOUNTS.length];
    const trx = `${method.slice(0, 2).toUpperCase()}${String(49000000 + i * 137).slice(0, 8)}`;
    const counterparty = `01${7 + (i % 3)}${String(12340000 + i * 319).slice(0, 8)}`;

    let body = '';
    if (method === 'bkash') {
      body = `You have received Tk ${amount}.00 from ${counterparty}. Fee Tk 0.00. Balance Tk ${(1200 + i * 180).toFixed(2)}. TrxID ${trx} at 18/12/2026 10:${String(i % 59).padStart(2, '0')}`;
    } else if (method === 'nagad') {
      body = `Money Received. Amount: Tk ${amount}.00 Sender: ${counterparty} Ref: N/A TxnID: ${trx} Balance: Tk ${(950 + i * 140).toFixed(2)} 18/12/2026 10:${String(i % 59).padStart(2, '0')}`;
    } else if (method === 'rocket') {
      body = `Tk${amount}.00 received from A/C: ${counterparty}-1 Fee: Tk0, Your A/C Balance: Tk${(700 + i * 120).toFixed(2)} TxnId: ${trx} 18/12/26 10:${String(i % 59).padStart(2, '0')}`;
    } else {
      body = `You have received Tk ${amount}.00 from ${counterparty}. TrxID ${trx}. Balance Tk ${(880 + i * 110).toFixed(2)}`;
    }

    const status = i < 28 ? 'matched' : i < 34 ? 'unused' : i < 37 ? 'duplicate' : 'ignored';
    smsMessages.push({
      id: `sms_${i + 1}`,
      userId: merchantId,
      deviceId: i % 4 === 0 ? 'dev_2' : 'dev_1',
      deviceName: i % 4 === 0 ? 'Samsung A14 Backup' : 'Xiaomi Redmi Note 12 (SIM 1)',
      sender: status === 'ignored' ? 'GP-OFFER' : sender,
      body: status === 'ignored' ? 'Enjoy 2GB data at Tk 49 for 3 days! Dial *121#' : body,
      smsHash: `hash_${1000 + i}`,
      method: status === 'ignored' ? null : method,
      trxId: status === 'ignored' ? null : trx,
      amount: status === 'ignored' ? null : amount,
      counterparty: status === 'ignored' ? null : counterparty,
      balance: status === 'ignored' ? null : 1200 + i * 150,
      simSlot: i % 2,
      receivedAt: daysAgoIso(Math.floor(i / 3), 9 + (i % 10), (i * 5) % 55),
      status,
      matchedInvoiceId: status === 'matched' ? `inv_${i + 1}` : null,
    });
  }

  const paymentLinks: PaymentLink[] = [
    {
      id: 'lnk_1',
      userId: merchantId,
      brandId: 'br_1',
      brandName: 'Dhaka Gadget Hub',
      slug: 'wireless-earbuds-pro',
      title: 'Wireless Earbuds Pro',
      note: 'Fast home delivery across Bangladesh (24-48 hrs).',
      amountMode: 'fixed',
      fixedAmount: 840,
      minAmount: 840,
      maxAmount: 840,
      expiresAt: null,
      redirectUrl: 'https://dhakagadget.example/order-confirmed',
      active: true,
      totalCollected: 15120,
      paymentCount: 18,
      createdAt: daysAgoIso(22),
    },
    {
      id: 'lnk_2',
      userId: merchantId,
      brandId: 'br_2',
      brandName: 'Bangla Course Lab',
      slug: 'fullstack-bootcamp-fee',
      title: 'Full-Stack Bootcamp Fee',
      note: 'Enter your batch fee or installment amount.',
      amountMode: 'open',
      minAmount: 500,
      maxAmount: 15000,
      expiresAt: '2027-02-01T00:00:00Z',
      redirectUrl: 'https://courselab.example/enrolled',
      active: true,
      totalCollected: 28500,
      paymentCount: 12,
      createdAt: daysAgoIso(14),
    },
    {
      id: 'lnk_3',
      userId: merchantId,
      brandId: 'br_1',
      brandName: 'Dhaka Gadget Hub',
      slug: 'express-repair-advance',
      title: 'Express Repair Advance',
      note: 'Booking deposit for phone & laptop servicing.',
      amountMode: 'fixed',
      fixedAmount: 500,
      minAmount: 500,
      maxAmount: 500,
      expiresAt: null,
      redirectUrl: 'https://dhakagadget.example/repair',
      active: false,
      totalCollected: 4500,
      paymentCount: 9,
      createdAt: daysAgoIso(8),
    },
  ];

  const parserRules: ParserRule[] = [
    {
      id: 'rule_bkash',
      method: 'bkash',
      name: 'bKash Receive Money v1',
      senderWhitelist: ['bKash'],
      pattern: 'received Tk ([\\d,]+(?:\\.\\d{1,2})?) from (01\\d{9}).*?Balance Tk ([\\d,]+(?:\\.\\d{1,2})?).*?TrxID ([A-Z0-9]{8,12})',
      flags: 'i',
      groups: { amount: 1, counterparty: 2, balance: 3, trxId: 4 },
      sampleSms:
        'You have received Tk 840.00 from 017XXXXXXXX. Fee Tk 0.00. Balance Tk 1,240.50. TrxID DK4XXXXXXX at 18/12/2026 10:33',
      version: 1,
      active: true,
      updatedAt: daysAgoIso(15),
    },
    {
      id: 'rule_nagad',
      method: 'nagad',
      name: 'Nagad Money Received v1',
      senderWhitelist: ['NAGAD'],
      pattern: 'Amount:\\s*Tk\\s*([\\d,]+(?:\\.\\d{1,2})?).*?Sender:\\s*(01\\d{9}).*?TxnID:\\s*([A-Z0-9]{7,12}).*?Balance:\\s*Tk\\s*([\\d,]+(?:\\.\\d{1,2})?)',
      flags: 'i',
      groups: { amount: 1, counterparty: 2, trxId: 3, balance: 4 },
      sampleSms:
        'Money Received. Amount: Tk 500.00 Sender: 018XXXXXXXX Ref: N/A TxnID: 7XXXXXXX Balance: Tk 700.00 18/12/2026 10:35',
      version: 1,
      active: true,
      updatedAt: daysAgoIso(15),
    },
    {
      id: 'rule_rocket',
      method: 'rocket',
      name: 'Rocket A/C Receive v1',
      senderWhitelist: ['16216'],
      pattern: 'Tk\\s*([\\d,]+(?:\\.\\d{1,2})?) received from A/C:\\s*(01\\d{9}(?:-\\d)?).*?Balance:\\s*Tk\\s*([\\d,]+(?:\\.\\d{1,2})?).*?TxnId:\\s*([A-Z0-9]{8,14})',
      flags: 'i',
      groups: { amount: 1, counterparty: 2, balance: 3, trxId: 4 },
      sampleSms:
        'Tk500.00 received from A/C: 017XXXXXXXX-X Fee: Tk0, Your A/C Balance: Tk700.00 TxnId: 12XXXXXXXX 18/12/26 10:40',
      version: 1,
      active: true,
      updatedAt: daysAgoIso(15),
    },
    {
      id: 'rule_upay',
      method: 'upay',
      name: 'Upay Received v1',
      senderWhitelist: ['Upay'],
      pattern: 'received Tk ([\\d,]+(?:\\.\\d{1,2})?) from (01\\d{9}).*?TrxID ([A-Z0-9]{8,12}).*?Balance Tk ([\\d,]+(?:\\.\\d{1,2})?)',
      flags: 'i',
      groups: { amount: 1, counterparty: 2, trxId: 3, balance: 4 },
      sampleSms:
        'You have received Tk 500.00 from 019XXXXXXXX. TrxID UP5XXXXXXX. Balance Tk 900.00',
      version: 1,
      active: true,
      updatedAt: daysAgoIso(15),
    },
  ];

  const blockedTrx: BlockedTrx[] = [
    {
      id: 'blk_1',
      userId: merchantId,
      scope: 'merchant',
      trxId: 'BK49003973',
      reason: 'Chargeback / disputed screenshot reported by support',
      addedBy: 'Rafiqul Islam',
      createdAt: daysAgoIso(6),
    },
    {
      id: 'blk_2',
      userId: null,
      scope: 'global',
      trxId: 'NG99881122',
      reason: 'Flagged reused TrxID across multiple merchant stores',
      addedBy: 'Admin',
      createdAt: daysAgoIso(11),
    },
  ];

  const planOrders: PlanOrder[] = [
    {
      id: 'po_1',
      userId: merchantId,
      userName: 'Rafiqul Islam',
      planId: 'plan_pro',
      planName: 'Starter Pro',
      amountBdt: 299,
      method: 'bkash',
      trxId: 'DK91AB72CD',
      status: 'approved',
      createdAt: daysAgoIso(2),
    },
    {
      id: 'po_2',
      userId: 'usr_demo_2',
      userName: 'Mehedi Hasan',
      planId: 'plan_business',
      planName: 'Business Yearly',
      amountBdt: 2990,
      method: 'nagad',
      trxId: 'NG72KP18LM',
      status: 'pending',
      createdAt: minutesAgoIso(45),
    },
  ];

  const notifications: NotificationItem[] = [
    {
      id: 'not_1',
      userId: merchantId,
      title: 'Payment verified · ৳840.00',
      body: 'Invoice INV-10060 completed via bKash.',
      type: 'payment',
      read: false,
      createdAt: minutesAgoIso(12),
    },
    {
      id: 'not_2',
      userId: merchantId,
      title: 'Backup device offline',
      body: 'Samsung A14 Backup has not sent a heartbeat for 2 hours.',
      type: 'device',
      read: false,
      createdAt: minutesAgoIso(95),
    },
    {
      id: 'not_3',
      userId: merchantId,
      title: 'Plan renewed',
      body: 'Starter Pro is active until 18 Jan 2027.',
      type: 'plan',
      read: true,
      createdAt: daysAgoIso(2),
    },
  ];

  const auditLogs: AuditLog[] = [
    {
      id: 'aud_1',
      actor: 'Rafiqul Islam',
      actorId: merchantId,
      actorRole: 'user',
      action: 'blocked.trx.add',
      target: 'BK49003973',
      beforeJson: null,
      afterJson: JSON.stringify({ trxId: 'BK49003973', scope: 'merchant', reason: 'Chargeback reported' }),
      ipAddress: '103.92.118.42',
      createdAt: daysAgoIso(6),
    },
    {
      id: 'aud_2',
      actor: 'Nadia Rahman',
      actorId: adminId,
      actorRole: 'super_admin',
      action: 'parser.rule.update',
      target: 'rule_bkash (v1)',
      beforeJson: JSON.stringify({ active: true, version: 0 }),
      afterJson: JSON.stringify({ active: true, version: 1, senderWhitelist: ['bKash'] }),
      ipAddress: '103.112.45.18',
      createdAt: daysAgoIso(15),
    },
    {
      id: 'aud_3',
      actor: 'Nadia Rahman',
      actorId: adminId,
      actorRole: 'super_admin',
      action: 'settings.update',
      target: 'defaultPaymentTimeoutMinutes, registrationOpen',
      beforeJson: JSON.stringify({ defaultPaymentTimeoutMinutes: 10, registrationOpen: true }),
      afterJson: JSON.stringify({ defaultPaymentTimeoutMinutes: 15, registrationOpen: true }),
      ipAddress: '103.112.45.18',
      createdAt: daysAgoIso(3, 14, 10),
    },
    {
      id: 'aud_4',
      actor: 'Samira Chowdhury',
      actorId: 'usr_staff_finance',
      actorRole: 'admin',
      action: 'admin.plan_order.approved',
      target: 'DK91AB72CD (Starter Pro)',
      beforeJson: JSON.stringify({ status: 'pending' }),
      afterJson: JSON.stringify({ status: 'approved', amountBdt: 299 }),
      ipAddress: '103.108.64.21',
      createdAt: daysAgoIso(2, 9, 30),
    },
  ];

  const roles: RoleRecord[] = [
    {
      id: 'role_super_admin',
      slug: 'super_admin',
      name: 'Super Admin',
      description: 'Unrestricted access to every platform module and security control.',
      isSystem: true,
      permissions: ALL_PERMISSION_KEYS,
      userCount: 1,
      createdAt: daysAgoIso(120),
    },
    {
      id: 'role_manager',
      slug: 'manager',
      name: 'Manager',
      description: 'Manages users, subscriptions, plans, orders, devices, and operations.',
      isSystem: true,
      permissions: [
        'dashboard.view',
        'analytics.view',
        'users.view',
        'users.edit',
        'users.suspend',
        'subscriptions.manage',
        'plans.view',
        'plans.edit',
        'orders.review',
        'coupons.manage',
        'payments.view',
        'blocked.manage',
        'devices.view',
        'devices.manage',
        'tickets.manage',
        'audit.view',
        'login_history.view',
        'campaigns.manage',
        'webhooks.manage',
      ],
      userCount: 0,
      createdAt: daysAgoIso(120),
    },
    {
      id: 'role_support',
      slug: 'support',
      name: 'Support',
      description: 'Handles tickets, views merchants, payments, devices, and blocked TrxIDs.',
      isSystem: true,
      permissions: [
        'dashboard.view',
        'users.view',
        'plans.view',
        'payments.view',
        'devices.view',
        'tickets.manage',
        'blocked.manage',
      ],
      userCount: 1,
      createdAt: daysAgoIso(120),
    },
    {
      id: 'role_finance',
      slug: 'finance',
      name: 'Finance',
      description: 'Manages platform gateway, plan orders, coupons, affiliates, and revenue reports.',
      isSystem: true,
      permissions: [
        'dashboard.view',
        'analytics.view',
        'users.view',
        'plans.view',
        'orders.review',
        'coupons.manage',
        'affiliates.manage',
        'gateway.view',
        'gateway.edit',
        'payments.view',
        'audit.view',
      ],
      userCount: 1,
      createdAt: daysAgoIso(120),
    },
    {
      id: 'role_content_seo',
      slug: 'content_seo',
      name: 'Content / SEO',
      description: 'Manages SEO tools, blogs, landing CMS, FAQs, announcements, and email templates.',
      isSystem: true,
      permissions: [
        'dashboard.view',
        'seo.view',
        'seo.edit',
        'content.edit',
        'campaigns.manage',
        'templates.manage',
      ],
      userCount: 0,
      createdAt: daysAgoIso(120),
    },
  ];

  const adminSessions: AdminSession[] = [
    {
      id: 'ses_1',
      userId: adminId,
      userName: 'Nadia Rahman',
      userEmail: 'admin@demo.com',
      ipAddress: '103.112.45.18',
      userAgent: 'Chrome 131 / macOS',
      lastActiveAt: minutesAgoIso(4),
      revoked: false,
      createdAt: minutesAgoIso(120),
    },
    {
      id: 'ses_2',
      userId: 'usr_staff_support',
      userName: 'Farhan Kabir',
      userEmail: 'support@demo.com',
      ipAddress: '103.108.64.21',
      userAgent: 'Firefox 133 / Windows 11',
      lastActiveAt: minutesAgoIso(42),
      revoked: false,
      createdAt: daysAgoIso(0, 8, 10),
    },
  ];

  const loginHistory: LoginHistoryItem[] = [
    {
      id: 'lh_1',
      userId: adminId,
      email: 'admin@demo.com',
      role: 'super_admin',
      ipAddress: '103.112.45.18',
      device: 'Chrome 131 / macOS',
      location: 'Dhaka, BD',
      status: 'success',
      createdAt: minutesAgoIso(18),
    },
    {
      id: 'lh_2',
      userId: 'usr_staff_support',
      email: 'support@demo.com',
      role: 'admin',
      ipAddress: '103.108.64.21',
      device: 'Firefox 133 / Windows 11',
      location: 'Dhaka, BD',
      status: 'success',
      createdAt: minutesAgoIso(180),
    },
    {
      id: 'lh_3',
      userId: merchantId,
      email: 'merchant@demo.com',
      role: 'user',
      ipAddress: '103.92.118.42',
      device: 'Chrome Mobile / Android 13',
      location: 'Chattogram, BD',
      status: 'success',
      createdAt: daysAgoIso(1, 16, 40),
    },
    {
      id: 'lh_4',
      userId: null,
      email: 'admin@demo.com',
      role: 'super_admin',
      ipAddress: '185.220.101.14',
      device: 'curl/8.4.0',
      location: 'Unknown',
      status: 'failed',
      reason: 'invalid_credentials',
      createdAt: daysAgoIso(2, 3, 12),
    },
    {
      id: 'lh_5',
      userId: 'usr_staff_finance',
      email: 'finance@demo.com',
      role: 'admin',
      ipAddress: '103.108.64.21',
      device: 'Safari 18 / macOS',
      location: 'Sylhet, BD',
      status: 'success',
      createdAt: daysAgoIso(1, 10, 15),
    },
  ];

  const faqs: FaqItem[] = [
    {
      id: 'faq_1',
      questionBn: 'টাকা কি আপনাদের কাছে জমা থাকে?',
      questionEn: 'Does customer money pass through your platform?',
      answerBn: 'না। PayNest কোনো পেমেন্ট প্রসেসর নয় এবং কখনো আপনার বা গ্রাহকের টাকা ধরে রাখে না। গ্রাহক সরাসরি আপনার নিজের MFS নম্বরে টাকা পাঠায়।',
      answerEn: 'No. PayNest is not a payment processor and never holds merchant or customer funds.',
    },
    {
      id: 'faq_2',
      questionBn: 'অ্যান্ড্রয়েড অ্যাপ কোন কোন SMS পড়ে?',
      questionEn: 'Which SMS messages does the Android app read?',
      answerBn: 'অ্যাপটি কেবল অনুমোদিত MFS প্রেরকদের (bKash, NAGAD, 16216, Upay) পেমেন্ট কনফার্মেশন SMS পড়ে। কোনো OTP বা ব্যক্তিগত SMS আপলোড হয় না।',
      answerEn: 'Only payment confirmation SMS from whitelisted MFS senders (bKash, NAGAD, 16216, Upay).',
    },
    {
      id: 'faq_3',
      questionBn: 'ওয়েবসাইট ছাড়া কীভাবে পেমেন্ট নেব?',
      questionEn: 'How can I accept payments without a website?',
      answerBn: 'Payment Links থেকে লিংক ও QR কোড তৈরি করে ফেসবুক, হোয়াটসঅ্যাপ বা টেলিগ্রামে গ্রাহককে পাঠাতে পারবেন।',
      answerEn: 'Create shareable Payment Links and QR codes directly from the dashboard.',
    },
    {
      id: 'faq_4',
      questionBn: 'গ্রাহক ভুল পরিমাণ টাকা পাঠালে কী হবে?',
      questionEn: 'What happens on a wrong payment amount?',
      answerBn: 'পরিমাণ না মিললে ইনভয়েস Pending থাকে। ড্যাশবোর্ডে যাচাই করে ম্যানুয়ালি Approve বা Cancel করা যায়।',
      answerEn: 'The invoice stays Pending flagged with amount_mismatch for manual review.',
    },
  ];

  return {
    users,
    roles,
    adminSessions,
    loginHistory,
    plans,
    planOrders,
    brands,
    devices,
    wallets,
    invoices,
    paymentLinks,
    smsMessages,
    parserRules,
    blockedTrx,
    webhookDeliveries,
    notifications,
    auditLogs,
    appRelease: {
      version: BRAND_CONFIG.appRelease.version,
      minVersion: '1.0.0',
      sizeLabel: BRAND_CONFIG.appRelease.sizeLabel,
      releasedAt: BRAND_CONFIG.appRelease.releasedAt,
      changelog: 'Initial release with offline SQLite SMS queue, HMAC signing, dual-SIM slot support, and Xiaomi Autostart guide.',
      mandatory: false,
      downloadUrl: BRAND_CONFIG.appRelease.downloadUrl,
    },
    settings: {
      brandName: BRAND_CONFIG.name,
      logoUrl: '',
      faviconUrl: '',
      primaryColor: '#2563eb',
      timezone: 'Asia/Dhaka',
      defaultLanguage: 'bn',
      currency: 'BDT',
      dateFormat: 'DD MMM YYYY',
      supportTelegramUrl: BRAND_CONFIG.supportTelegramUrl,
      supportWhatsappUrl: '',
      supportEmail: BRAND_CONFIG.supportEmail,
      maintenanceMode: false,
      maintenanceMessage: 'We are performing brief scheduled maintenance. Back shortly.',
      registrationOpen: true,
      emailVerificationRequired: false,
      defaultPlanId: 'plan_trial',
      trialDays: 14,
      blockDisposableEmails: true,
      captchaEnabled: false,
      captchaProvider: 'turnstile',
      captchaSiteKey: '',
      defaultPaymentTimeoutMinutes: BRAND_CONFIG.defaultPaymentTimeoutMinutes,
      smsRetentionDays: BRAND_CONFIG.smsRetentionDays,
      logRetentionDays: 90,
      smtpHost: 'smtp.example.com',
      smtpPort: 587,
      smtpUser: 'noreply@paynest.example',
      smtpFrom: 'PayNest <noreply@paynest.example>',
      telegramBotEnabled: false,
      telegramAdminChatId: '',
      storageDriver: 'local',
      termsVersion: '1.0',
      privacyVersion: '1.0',
      featureInternationalTab: true,
      featureUpiTab: false,
      featureAffiliates: true,
      featureCoupons: true,
      featureBlog: true,
      customCss: '',
      customJs: '',
      rateLimitPublicPerMin: 120,
      rateLimitAuthPerMin: 20,
    },
    faqs,
  };
}
