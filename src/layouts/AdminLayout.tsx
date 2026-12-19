import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  Ban,
  BarChart3,
  Bell,
  BookOpen,
  Clock,
  Crown,
  Database,
  FileCode2,
  FileText,
  Globe,
  HeartPulse,
  HelpCircle,
  History,
  Landmark,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  MessageCircle,
  MessageSquareText,
  Moon,
  MonitorSmartphone,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Repeat,
  Search,
  Send,
  Settings,
  Share2,
  ShieldAlert,
  ShieldBan,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sun,
  TicketPercent,
  Users,
  Webhook,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Logo } from '../components/ui';
import { userHasPermission } from '../config/permissions';
import { api } from '../services/api';
import { useAppStore } from '../store/useAppStore';
import type { AdminGlobalSearchResult, NotificationItem } from '../types';
import { classNames, formatBdt } from '../utils/format';

interface AdminNavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  permission: string;
  end?: boolean;
}

interface AdminNavGroup {
  label: string;
  items: AdminNavItem[];
}

const ADMIN_NAV_GROUPS: AdminNavGroup[] = [
  {
    label: 'OVERVIEW',
    items: [
      { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, permission: 'dashboard.view', end: true },
      { to: '/admin/analytics', label: 'Analytics & Reports', icon: BarChart3, permission: 'analytics.view' },
      { to: '/admin/health', label: 'System Health', icon: HeartPulse, permission: 'health.view' },
    ],
  },
  {
    label: 'USERS & PLANS',
    items: [
      { to: '/admin/users', label: 'Users', icon: Users, permission: 'users.view' },
      { to: '/admin/subscriptions', label: 'Subscriptions', icon: Repeat, permission: 'plans.view' },
      { to: '/admin/plans', label: 'Plans', icon: Crown, permission: 'plans.view' },
      { to: '/admin/plan-orders', label: 'Plan Orders', icon: ShoppingBag, permission: 'orders.review' },
      { to: '/admin/coupons', label: 'Coupons', icon: TicketPercent, permission: 'coupons.manage' },
      { to: '/admin/affiliates', label: 'Affiliates', icon: Share2, permission: 'affiliates.manage' },
    ],
  },
  {
    label: 'PAYMENTS',
    items: [
      { to: '/admin/gateway', label: 'Platform Gateway', icon: Landmark, permission: 'gateway.view' },
      { to: '/admin/invoices', label: 'Platform Invoices', icon: FileText, permission: 'orders.review' },
      { to: '/admin/sms', label: 'Payments & SMS', icon: MessageSquareText, permission: 'payments.view' },
      { to: '/admin/blocked', label: 'Blocked TrxID', icon: Ban, permission: 'blocked.manage' },
    ],
  },
  {
    label: 'DEVICES',
    items: [
      { to: '/admin/devices', label: 'Devices Monitor', icon: MonitorSmartphone, permission: 'devices.view' },
      { to: '/admin/releases', label: 'App Releases', icon: Smartphone, permission: 'releases.manage' },
    ],
  },
  {
    label: 'SECURITY',
    items: [
      { to: '/admin/fraud', label: 'Fraud & Risk', icon: ShieldAlert, permission: 'fraud.manage' },
      { to: '/admin/blocklist', label: 'Blocklist', icon: ShieldBan, permission: 'blocklist.manage' },
      { to: '/admin/roles', label: 'Admins & Roles', icon: ShieldCheck, permission: 'roles.view' },
      { to: '/admin/audit', label: 'Audit Logs', icon: Activity, permission: 'audit.view' },
      { to: '/admin/login-history', label: 'Login History', icon: History, permission: 'login_history.view' },
    ],
  },
  {
    label: 'MARKETING',
    items: [
      { to: '/admin/seo', label: 'SEO Tools', icon: Globe, permission: 'seo.view' },
      { to: '/admin/blogs', label: 'Blogs', icon: BookOpen, permission: 'content.edit' },
      { to: '/admin/content', label: 'Pages & Content', icon: FileText, permission: 'content.edit' },
      { to: '/admin/announcements', label: 'Announcements', icon: Megaphone, permission: 'campaigns.manage' },
      { to: '/admin/campaigns', label: 'Campaigns', icon: Send, permission: 'campaigns.manage' },
      { to: '/admin/notifications', label: 'Notifications', icon: Bell, permission: 'campaigns.manage' },
    ],
  },
  {
    label: 'SUPPORT',
    items: [
      { to: '/admin/tickets', label: 'Tickets', icon: LifeBuoy, permission: 'tickets.manage' },
      { to: '/admin/live-chat', label: 'Live Chat', icon: MessageCircle, permission: 'tickets.manage' },
      { to: '/admin/faqs', label: 'FAQ & Testimonials', icon: HelpCircle, permission: 'content.edit' },
    ],
  },
  {
    label: 'SYSTEM',
    items: [
      { to: '/admin/settings', label: 'Settings', icon: Settings, permission: 'settings.view' },
      { to: '/admin/templates', label: 'Email Templates', icon: Mail, permission: 'templates.manage' },
      { to: '/admin/parser', label: 'Parser Rules', icon: FileCode2, permission: 'parser.manage' },
      { to: '/admin/cron', label: 'Cron Jobs', icon: Clock, permission: 'cron.manage' },
      { to: '/admin/backups', label: 'Backups', icon: Database, permission: 'backups.manage' },
      { to: '/admin/webhooks', label: 'Webhook Monitor', icon: Webhook, permission: 'webhooks.manage' },
    ],
  },
];

export function AdminLayout() {
  const user = useAppStore((s) => s.user);
  const logout = useAppStore((s) => s.logout);
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const settings = useAppStore((s) => s.settings);
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchRes, setSearchRes] = useState<AdminGlobalSearchResult | null>(null);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const searchRef = useRef<HTMLDivElement>(null);
  const quickRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  const visibleGroups = useMemo(
    () =>
      ADMIN_NAV_GROUPS.map((group) => ({
        ...group,
        items: group.items.filter((item) => userHasPermission(user, item.permission)),
      })).filter((g) => g.items.length > 0),
    [user],
  );

  useEffect(() => {
    if (!user) return;
    api.getNotifications(user.id).then(setNotifications).catch(() => {});
  }, [user]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchRes(null);
      return;
    }
    const timer = window.setTimeout(() => {
      api.adminGlobalSearch(q).then((r) => {
        setSearchRes(r);
        setSearchOpen(true);
      }).catch(() => {});
    }, 180);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchRef.current && !searchRef.current.contains(target)) setSearchOpen(false);
      if (quickRef.current && !quickRef.current.contains(target)) setQuickAddOpen(false);
      if (notifRef.current && !notifRef.current.contains(target)) setNotifOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleLogout = () => {
    logout();
    toast.success('Signed out');
    navigate('/login');
  };

  const unreadCount = notifications.filter((n) => !n.read).length;
  const initials = (user?.name ?? 'A')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const totalHits =
    (searchRes?.users.length ?? 0) +
    (searchRes?.invoices.length ?? 0) +
    (searchRes?.sms.length ?? 0);

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex flex-col h-full">
      <div className={classNames('flex items-center justify-between px-4 h-16 border-b border-indigo-400/15 shrink-0')}>
        <Link to="/admin" onClick={() => setMobileOpen(false)} className="flex items-center gap-2 min-w-0">
          {!collapsed || isMobile ? (
            <>
              <Logo size="sm" name={settings.brandName} className="[&_span:last-child]:text-white" />
              <span className="px-1.5 py-0.5 rounded-md bg-indigo-500/30 text-[10px] font-bold uppercase tracking-wider text-indigo-200 shrink-0">
                Admin
              </span>
            </>
          ) : (
            <div className="mx-auto h-9 w-9 rounded-xl bg-indigo-500/25 flex items-center justify-center text-indigo-200">
              <ShieldCheck className="h-5 w-5" />
            </div>
          )}
        </Link>
        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="p-1.5 rounded-lg text-indigo-200 hover:bg-white/10 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {visibleGroups.map((group) => (
          <div key={group.label} className="space-y-1">
            {(!collapsed || isMobile) && (
              <p className="px-3 text-[10px] font-bold uppercase tracking-widest text-indigo-300/60 mb-1.5">
                {group.label}
              </p>
            )}
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setMobileOpen(false)}
                  title={collapsed && !isMobile ? item.label : undefined}
                  className={({ isActive }) =>
                    classNames(
                      'flex items-center gap-2.5 rounded-xl text-sm font-medium transition-colors',
                      collapsed && !isMobile ? 'justify-center p-2.5' : 'px-3 py-2',
                      isActive
                        ? 'bg-indigo-500/30 text-white shadow-sm ring-1 ring-indigo-400/30'
                        : 'text-indigo-100/75 hover:bg-white/10 hover:text-white',
                    )
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                </NavLink>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-indigo-400/15 space-y-2 shrink-0">
        <Link
          to="/app"
          onClick={() => setMobileOpen(false)}
          className={classNames(
            'flex items-center justify-center rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/15 text-indigo-100 transition',
            collapsed && !isMobile ? 'p-2.5' : 'py-2 px-3',
          )}
          title="Switch to Merchant App"
        >
          {collapsed && !isMobile ? '↗' : 'Switch to Merchant App'}
        </Link>
        <button
          type="button"
          onClick={handleLogout}
          className={classNames(
            'w-full flex items-center justify-center gap-2 rounded-xl text-xs font-semibold text-rose-300 hover:bg-rose-500/15 transition cursor-pointer',
            collapsed && !isMobile ? 'p-2.5' : 'py-2 px-3',
          )}
          title="Sign out"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {(!collapsed || isMobile) && <span>Sign out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950">
      {/* Desktop darker-indigo collapsible sidebar */}
      <aside
        className={classNames(
          'hidden lg:flex flex-col shrink-0 bg-[#16143b] dark:bg-[#0e0c26] text-indigo-100 border-r border-indigo-900/40 transition-all duration-200 sticky top-0 h-screen',
          collapsed ? 'w-[76px]' : 'w-64',
        )}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] bg-[#16143b] dark:bg-[#0e0c26] text-indigo-100 h-full shadow-2xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 flex items-center justify-between gap-3 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden h-9 w-9 rounded-xl inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              aria-label="Open admin menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              className="hidden lg:inline-flex h-9 w-9 rounded-xl items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>

            {/* Global Search */}
            <div ref={searchRef} className="relative flex-1 max-w-md">
              <div className="flex items-center gap-2 h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-transparent focus-within:border-indigo-400 focus-within:bg-white dark:focus-within:bg-slate-900 transition">
                <Search className="h-4 w-4 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onFocus={() => searchRes && setSearchOpen(true)}
                  placeholder="Search users, invoices, TrxID, SMS..."
                  className="w-full bg-transparent text-xs sm:text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
                />
              </div>

              {searchOpen && searchRes && (
                <div className="absolute left-0 right-0 mt-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-2 z-50 max-h-96 overflow-y-auto">
                  {totalHits === 0 ? (
                    <p className="text-xs text-slate-500 px-3 py-4 text-center">No matches for &ldquo;{searchQuery}&rdquo;</p>
                  ) : (
                    <div className="space-y-2">
                      {searchRes.users.length > 0 && (
                        <div>
                          <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">Users</p>
                          {searchRes.users.map((u) => (
                            <button
                              key={u.id}
                              type="button"
                              onClick={() => {
                                setSearchOpen(false);
                                navigate(`/admin/users/${u.id}`);
                              }}
                              className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{u.name}</p>
                                <p className="text-[11px] text-slate-500 truncate">{u.email}</p>
                              </div>
                              <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                {u.role}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                      {searchRes.invoices.length > 0 && (
                        <div>
                          <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">Invoices</p>
                          {searchRes.invoices.map((inv) => (
                            <button
                              key={inv.id}
                              type="button"
                              onClick={() => {
                                setSearchOpen(false);
                                navigate('/admin/sms');
                              }}
                              className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-mono font-semibold text-slate-900 dark:text-white truncate">
                                  {inv.publicId} {inv.trxId ? `· ${inv.trxId}` : ''}
                                </p>
                                <p className="text-[11px] text-slate-500 truncate">{inv.customerName}</p>
                              </div>
                              <span className="text-xs font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                                {formatBdt(inv.amount)}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                      {searchRes.sms.length > 0 && (
                        <div>
                          <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">SMS</p>
                          {searchRes.sms.map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => {
                                setSearchOpen(false);
                                navigate('/admin/sms');
                              }}
                              className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer"
                            >
                              <span className="text-xs font-mono text-slate-800 dark:text-slate-200 truncate">
                                {s.sender} · {s.trxId ?? '—'}
                              </span>
                              <span className="text-[10px] uppercase font-bold text-slate-500">{s.status}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right Action Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Quick-Add Menu */}
            <div ref={quickRef} className="relative">
              <button
                type="button"
                onClick={() => setQuickAddOpen((v) => !v)}
                className="h-9 px-2.5 rounded-xl inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition cursor-pointer"
                aria-label="Quick add menu"
              >
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">Quick Add</span>
              </button>
              {quickAddOpen && (
                <div className="absolute right-0 mt-2 w-48 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-1.5 z-50">
                  {userHasPermission(user, 'roles.manage') && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuickAddOpen(false);
                        navigate('/admin/roles');
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      New Admin / Role
                    </button>
                  )}
                  {userHasPermission(user, 'plans.edit') && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuickAddOpen(false);
                        navigate('/admin/plans');
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Manage Plans
                    </button>
                  )}
                  {userHasPermission(user, 'blocked.manage') && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuickAddOpen(false);
                        navigate('/admin/blocked');
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Block a TrxID
                    </button>
                  )}
                  {userHasPermission(user, 'settings.view') && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuickAddOpen(false);
                        navigate('/admin/settings');
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Site Settings
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Notification Bell */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                className="relative h-9 w-9 rounded-xl inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-slate-900" />
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-3 z-50">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">Admin Alerts</span>
                    <span className="text-[11px] text-slate-400">{unreadCount} unread</span>
                  </div>
                  {notifications.length === 0 ? (
                    <p className="text-xs text-slate-500 py-4 text-center">No recent alerts.</p>
                  ) : (
                    <div className="space-y-1.5 max-h-64 overflow-y-auto">
                      {notifications.slice(0, 6).map((n) => (
                        <div key={n.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                          <p className="text-xs font-semibold text-slate-900 dark:text-white">{n.title}</p>
                          <p className="text-[11px] text-slate-500 mt-0.5">{n.body}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              className="h-9 w-9 rounded-xl inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Admin Avatar */}
            <div className="flex items-center gap-2 pl-2 border-l border-slate-200 dark:border-slate-800">
              <div className="h-8 w-8 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                {initials}
              </div>
              <div className="hidden md:block leading-tight">
                <p className="text-xs font-bold text-slate-900 dark:text-white">{user?.name}</p>
                <p className="text-[10px] font-medium text-indigo-600 dark:text-indigo-400">
                  {user?.roleName || (user?.role === 'super_admin' ? 'Super Admin' : 'Staff')}
                </p>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
