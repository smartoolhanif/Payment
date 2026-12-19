import React, { useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Ban,
  Bell,
  BookOpen,
  CreditCard,
  Crown,
  ExternalLink,
  FlaskConical,
  Globe,
  LayoutDashboard,
  Link2,
  LogOut,
  Menu,
  MessageSquareText,
  Moon,
  Settings,
  Smartphone,
  Store,
  Sun,
  User as UserIcon,
  ShieldAlert,
  Wallet,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Logo, SupportBubble } from '../components/ui';
import { useT } from '../i18n';
import { api } from '../services/api';
import { useAppStore } from '../store/useAppStore';
import type { NotificationItem } from '../types';
import { classNames, formatTimeAgo } from '../utils/format';

interface NavEntry {
  to: string;
  label: string;
  icon: React.ReactNode;
  external?: boolean;
  exact?: boolean;
}

export function DashboardLayout() {
  const { lang, t } = useT();
  const user = useAppStore((s) => s.user);
  const impersonator = useAppStore((s) => s.impersonator);
  const stopImpersonation = useAppStore((s) => s.stopImpersonation);
  const logout = useAppStore((s) => s.logout);
  const sidebarOpen = useAppStore((s) => s.sidebarOpen);
  const setSidebarOpen = useAppStore((s) => s.setSidebarOpen);
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const toggleLang = useAppStore((s) => s.toggleLang);
  const settings = useAppStore((s) => s.settings);
  const location = useLocation();
  const navigate = useNavigate();

  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  useEffect(() => {
    if (!user) return;
    api.getNotifications(user.id).then(setNotifications).catch(() => {});
  }, [user]);

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname, setSidebarOpen]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const groups: Array<{ title: string; items: NavEntry[] }> = [
    {
      title: t.sidebar.main,
      items: [
        { to: '/app', label: t.sidebar.dashboard, icon: <LayoutDashboard className="h-[18px] w-[18px]" />, exact: true },
        { to: '/app/payments', label: t.sidebar.payments, icon: <CreditCard className="h-[18px] w-[18px]" /> },
        { to: '/app/links', label: t.sidebar.paymentLinks, icon: <Link2 className="h-[18px] w-[18px]" /> },
        { to: '/app/sms', label: t.sidebar.smsInbox, icon: <MessageSquareText className="h-[18px] w-[18px]" /> },
      ],
    },
    {
      title: t.sidebar.setup,
      items: [
        { to: '/app/brands', label: t.sidebar.brands, icon: <Store className="h-[18px] w-[18px]" /> },
        { to: '/app/devices', label: t.sidebar.devices, icon: <Smartphone className="h-[18px] w-[18px]" /> },
        { to: '/app/wallets', label: t.sidebar.wallets, icon: <Wallet className="h-[18px] w-[18px]" /> },
      ],
    },
    {
      title: t.sidebar.tools,
      items: [
        { to: '/docs', label: t.sidebar.docs, icon: <BookOpen className="h-[18px] w-[18px]" />, external: true },
      ],
    },
    {
      title: t.sidebar.account,
      items: [
        { to: '/app/plans', label: t.sidebar.plans, icon: <Crown className="h-[18px] w-[18px]" /> },
        { to: '/app/settings', label: t.sidebar.settings, icon: <Settings className="h-[18px] w-[18px]" /> },
      ],
    },
    {
      title: t.sidebar.other,
      items: [
        { to: '/app/sms-tester', label: t.sidebar.smsTester, icon: <FlaskConical className="h-[18px] w-[18px]" /> },
        { to: '/app/blocked-trx', label: t.sidebar.blockedTrx, icon: <Ban className="h-[18px] w-[18px]" /> },
      ],
    },
  ];

  const isActive = (entry: NavEntry) => {
    if (entry.exact) return location.pathname === entry.to;
    return location.pathname.startsWith(entry.to);
  };

  const pageTitle = (() => {
    for (const g of groups) {
      for (const item of g.items) {
        if (!item.external && isActive(item)) return item.label;
      }
    }
    return t.sidebar.dashboard;
  })();

  const handleLogout = () => {
    logout();
    toast.success('Signed out');
    navigate('/login');
  };

  const initials = (user?.name ?? 'U')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const SidebarContent = (
    <div className="h-full flex flex-col bg-white dark:bg-slate-900 border-r border-slate-200/70 dark:border-slate-800">
      <div className="p-5 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center justify-between mb-4">
          <Link to="/">
            <Logo size="sm" name={settings.brandName} />
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden h-9 w-9 rounded-xl inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex items-center gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70">
          <div className="h-11 w-11 rounded-2xl pn-gradient-blue text-white font-bold text-sm inline-flex items-center justify-center shrink-0">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{user?.name ?? 'Merchant'}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {user?.role === 'admin' || user?.role === 'super_admin' ? t.sidebar.roleAdmin : t.sidebar.roleUser}
            </p>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2">
          <Link
            to="/app/settings"
            className="h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-blue-600 inline-flex items-center justify-center"
            title="Profile"
          >
            <UserIcon className="h-4 w-4" />
          </Link>
          <button
            type="button"
            onClick={() => setNotifOpen((v) => !v)}
            className="relative h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-blue-600 inline-flex items-center justify-center cursor-pointer"
            title="Notifications"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute right-2 top-1.5 h-2 w-2 rounded-full bg-rose-500" />
            )}
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="h-9 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 hover:bg-rose-100 inline-flex items-center justify-center cursor-pointer"
            title="Logout"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto p-4 space-y-5">
        {groups.map((group) => (
          <div key={group.title}>
            <p className="px-3 mb-2 text-[10px] font-bold tracking-widest uppercase text-slate-400">
              {group.title}
            </p>
            <div className="space-y-1">
              {group.items.map((item) => {
                const active = !item.external && isActive(item);
                const classes = classNames(
                  'flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl text-sm font-semibold transition-all',
                  active
                    ? 'pn-gradient-sidebar-active text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white',
                );
                if (item.external) {
                  return (
                    <Link key={item.to} to={item.to} className={classes}>
                      <span className="flex items-center gap-2.5 truncate">
                        {item.icon}
                        <span className="truncate">{item.label}</span>
                      </span>
                      <ExternalLink className="h-3.5 w-3.5 opacity-60 shrink-0" />
                    </Link>
                  );
                }
                return (
                  <Link key={item.to} to={item.to} className={classes}>
                    <span className="flex items-center gap-2.5 truncate">
                      {item.icon}
                      <span className="truncate">{item.label}</span>
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-4 border-t border-slate-100 dark:border-slate-800 safe-pb">
        <button
          type="button"
          onClick={() => toast.success('APK download will be wired to admin releases in Phase 6 (v1.0 · 0.4 MB).')}
          className="w-full h-11 px-4 rounded-full bg-gradient-to-r from-violet-100 via-fuchsia-100 to-pink-100 dark:from-violet-950/80 dark:to-pink-950/80 border border-fuchsia-200/80 dark:border-fuchsia-800/70 text-fuchsia-700 dark:text-fuchsia-200 text-xs font-bold inline-flex items-center justify-center gap-2 hover:brightness-95 transition cursor-pointer"
        >
          <Smartphone className="h-4 w-4" />
          <span>{t.sidebar.verifyApp}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex">
      {/* Desktop fixed sidebar */}
      <aside className="hidden lg:block fixed inset-y-0 left-0 w-[280px] z-30">{SidebarContent}</aside>

      {/* Mobile drawer */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-slate-900/45 backdrop-blur-xs flex"
          onClick={() => setSidebarOpen(false)}
        >
          <aside className="w-[280px] max-w-[85vw] h-full shadow-2xl" onClick={(e) => e.stopPropagation()}>
            {SidebarContent}
          </aside>
        </div>
      )}

      <div className="flex-1 lg:pl-[280px] min-w-0 flex flex-col">
        {impersonator && (
          <div className="sticky top-0 z-30 bg-amber-500 text-amber-950 px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-bold shadow-sm">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span className="truncate">
                You are impersonating {user?.name} ({user?.email})
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                stopImpersonation();
                toast.success('Returned to Admin panel');
                navigate('/admin/users');
              }}
              className="px-3 py-1 rounded-lg bg-amber-950 text-amber-50 hover:bg-amber-900 text-xs font-bold transition cursor-pointer shrink-0"
            >
              Return to Admin
            </button>
          </div>
        )}
        <header className="sticky top-0 z-20 h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border-b border-slate-200/70 dark:border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden h-10 w-10 rounded-xl inline-flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="text-lg font-extrabold text-slate-900 dark:text-white truncate">{pageTitle}</h1>
          </div>

          <div className="flex items-center gap-2 shrink-0 relative">
            <button
              type="button"
              onClick={toggleLang}
              className="h-9 px-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
            >
              <Globe className="h-4 w-4" />
              <span>{lang === 'bn' ? 'EN' : 'বাং'}</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="h-9 w-9 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center cursor-pointer"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              className="relative h-9 w-9 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center cursor-pointer"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-500" />
              )}
            </button>
            <Link
              to="/app/settings"
              className="h-9 w-9 rounded-xl pn-gradient-blue text-white font-bold text-xs inline-flex items-center justify-center"
            >
              {initials}
            </Link>

            {notifOpen && (
              <div className="absolute right-0 top-12 w-80 pn-card p-3 shadow-2xl z-40">
                <div className="flex items-center justify-between px-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">Notifications</span>
                  <button
                    type="button"
                    onClick={() => {
                      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
                    }}
                    className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                  >
                    Mark all read
                  </button>
                </div>
                <div className="mt-2 max-h-64 overflow-y-auto space-y-1">
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      className={classNames(
                        'p-2.5 rounded-xl text-xs',
                        n.read ? 'opacity-70' : 'bg-blue-50/70 dark:bg-blue-950/40',
                      )}
                    >
                      <p className="font-bold text-slate-900 dark:text-white">{n.title}</p>
                      <p className="text-slate-600 dark:text-slate-300 mt-0.5">{n.body}</p>
                      <p className="text-[11px] text-slate-400 mt-1">{formatTimeAgo(n.createdAt, lang)}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          <Outlet />
        </main>
      </div>

      <SupportBubble />
    </div>
  );
}
