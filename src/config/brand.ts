export const BRAND_CONFIG = {
  name: 'PayNest',
  taglineBn: 'নিজের নম্বরে টাকা নিন, পেমেন্ট ভেরিফাই হোক অটো',
  taglineEn: 'Accept payments to your own number, verify automatically',
  supportTelegramUrl: 'https://t.me/paynest_support',
  supportEmail: 'support@paynest.example',
  websiteUrl: 'https://paynest.example',
  defaultCurrency: 'BDT',
  currencySymbol: '৳',
  defaultPaymentTimeoutMinutes: 15,
  smsRetentionDays: 90,
  appRelease: {
    version: '1.0.0',
    sizeLabel: '0.4 MB',
    releasedAt: '2026-12-10',
    downloadUrl: '/downloads/paynest-verify-v1.0.apk',
  },
  social: {
    telegram: 'https://t.me/paynest_support',
    facebook: 'https://facebook.com',
    youtube: 'https://youtube.com',
    github: 'https://github.com',
  },
} as const;
