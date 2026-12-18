export interface PermissionDef {
  key: string;
  group: string;
  label: string;
}

export const PERMISSIONS: PermissionDef[] = [
  // Overview
  { key: 'dashboard.view', group: 'Overview', label: 'View admin dashboard' },
  { key: 'analytics.view', group: 'Overview', label: 'View analytics & reports' },
  { key: 'health.view', group: 'Overview', label: 'View system health & logs' },

  // Users & Plans
  { key: 'users.view', group: 'Users & Plans', label: 'View users & plans' },
  { key: 'users.edit', group: 'Users & Plans', label: 'Edit user profiles & tags' },
  { key: 'users.suspend', group: 'Users & Plans', label: 'Suspend or ban users' },
  { key: 'users.impersonate', group: 'Users & Plans', label: 'Impersonate merchant accounts' },
  { key: 'users.delete', group: 'Users & Plans', label: 'Soft-delete user accounts' },
  { key: 'subscriptions.manage', group: 'Users & Plans', label: 'Assign, extend, or revoke subscriptions' },
  { key: 'plans.view', group: 'Users & Plans', label: 'View plans & orders' },
  { key: 'plans.edit', group: 'Users & Plans', label: 'Create, edit, and archive plans' },
  { key: 'orders.review', group: 'Users & Plans', label: 'Approve, reject, or refund plan orders' },
  { key: 'coupons.manage', group: 'Users & Plans', label: 'Manage discount coupons' },
  { key: 'affiliates.manage', group: 'Users & Plans', label: 'Manage affiliates & payouts' },

  // Payments
  { key: 'gateway.view', group: 'Payments', label: 'View platform gateway' },
  { key: 'gateway.edit', group: 'Payments', label: 'Configure platform wallets, devices & modes' },
  { key: 'payments.view', group: 'Payments', label: 'View merchant payments & SMS' },
  { key: 'blocked.manage', group: 'Payments', label: 'Manage blocked TrxIDs' },

  // Devices
  { key: 'devices.view', group: 'Devices', label: 'Monitor merchant devices' },
  { key: 'devices.manage', group: 'Devices', label: 'Disable devices & rotate keys' },
  { key: 'releases.manage', group: 'Devices', label: 'Publish Android app releases' },

  // Security
  { key: 'fraud.manage', group: 'Security', label: 'Manage fraud & risk flags' },
  { key: 'blocklist.manage', group: 'Security', label: 'Manage IP/number blocklist' },
  { key: 'roles.view', group: 'Security', label: 'View admin users & roles' },
  { key: 'roles.manage', group: 'Security', label: 'Manage admin users, roles & permissions' },
  { key: 'audit.view', group: 'Security', label: 'View & export audit logs' },
  { key: 'login_history.view', group: 'Security', label: 'View login history' },

  // Marketing & Content
  { key: 'seo.view', group: 'Marketing', label: 'View SEO tools' },
  { key: 'seo.edit', group: 'Marketing', label: 'Edit SEO, sitemaps, robots & redirects' },
  { key: 'content.edit', group: 'Marketing', label: 'Edit blogs, CMS pages, FAQ & testimonials' },
  { key: 'campaigns.manage', group: 'Marketing', label: 'Send announcements & campaigns' },

  // Support
  { key: 'tickets.manage', group: 'Support', label: 'Manage support tickets & live chat' },

  // System
  { key: 'settings.view', group: 'System', label: 'View site settings' },
  { key: 'settings.edit', group: 'System', label: 'Edit site settings & feature flags' },
  { key: 'parser.manage', group: 'System', label: 'Manage SMS parser rules & senders' },
  { key: 'templates.manage', group: 'System', label: 'Edit email templates' },
  { key: 'cron.manage', group: 'System', label: 'Run cron jobs & manage retention' },
  { key: 'backups.manage', group: 'System', label: 'Create & download DB backups' },
  { key: 'webhooks.manage', group: 'System', label: 'Monitor & retry webhooks' },
];

export const ALL_PERMISSION_KEYS = PERMISSIONS.map((p) => p.key);

export interface DefaultRoleDef {
  id: string;
  slug: string;
  name: string;
  description: string;
  isSystem: boolean;
  permissions: string[];
}

export const DEFAULT_ROLES: DefaultRoleDef[] = [
  {
    id: 'role_super_admin',
    slug: 'super_admin',
    name: 'Super Admin',
    description: 'Unrestricted access to every platform module and security control.',
    isSystem: true,
    permissions: ALL_PERMISSION_KEYS,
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
  },
];
