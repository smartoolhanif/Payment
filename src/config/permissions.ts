import type { PermissionDef, User } from '../types';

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

  // Marketing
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

export function userHasPermission(user: User | null | undefined, permission?: string): boolean {
  if (!user) return false;
  if (user.role === 'super_admin') return true;
  if (user.role !== 'admin') return false;
  if (!permission) return true;
  if (!user.permissions || user.permissions.length === 0) return false;
  return user.permissions.includes(permission);
}
