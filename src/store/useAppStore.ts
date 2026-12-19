import { create } from 'zustand';
import { BRAND_CONFIG } from '../config/brand';
import type { Language, SiteSettings, ThemeMode, User } from '../types';

const LANG_KEY = 'paynest_lang';
const THEME_KEY = 'paynest_theme';
const SESSION_KEY = 'paynest_session';
const IMPERSONATOR_KEY = 'paynest_impersonator';

function readInitialLang(): Language {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === 'bn' || saved === 'en') return saved;
  } catch {
    // ignore storage errors
  }
  return 'bn';
}

function readInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore storage errors
  }
  return 'light';
}

function readInitialUser(): User | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { user?: User };
    return parsed?.user ?? null;
  } catch {
    return null;
  }
}

function readInitialImpersonator(): User | null {
  try {
    const raw = sessionStorage.getItem(IMPERSONATOR_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

export function applyDomTheme(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', theme === 'dark');
}

export function applyDomLang(lang: Language): void {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('lang', lang);
}

interface AppState {
  lang: Language;
  theme: ThemeMode;
  user: User | null;
  impersonator: User | null;
  sidebarOpen: boolean;
  settings: SiteSettings;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setUser: (user: User | null, token?: string) => void;
  startImpersonation: (target: User) => void;
  stopImpersonation: () => void;
  logout: () => void;
  setSidebarOpen: (open: boolean) => void;
  setSettings: (settings: SiteSettings) => void;
}

const initialLang = readInitialLang();
const initialTheme = readInitialTheme();
applyDomTheme(initialTheme);
applyDomLang(initialLang);

export const useAppStore = create<AppState>((set, get) => ({
  lang: initialLang,
  theme: initialTheme,
  user: readInitialUser(),
  impersonator: readInitialImpersonator(),
  sidebarOpen: false,
  settings: {
    brandName: BRAND_CONFIG.name,
    supportTelegramUrl: BRAND_CONFIG.supportTelegramUrl,
    supportEmail: BRAND_CONFIG.supportEmail,
    maintenanceMode: false,
    registrationOpen: true,
    defaultPaymentTimeoutMinutes: BRAND_CONFIG.defaultPaymentTimeoutMinutes,
    smsRetentionDays: BRAND_CONFIG.smsRetentionDays,
  },
  setLang: (lang) => {
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch {
      // ignore
    }
    applyDomLang(lang);
    set({ lang });
  },
  toggleLang: () =>
    set((state) => {
      const next: Language = state.lang === 'bn' ? 'en' : 'bn';
      try {
        localStorage.setItem(LANG_KEY, next);
      } catch {
        // ignore
      }
      applyDomLang(next);
      return { lang: next };
    }),
  setTheme: (theme) => {
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
    applyDomTheme(theme);
    set({ theme });
  },
  toggleTheme: () =>
    set((state) => {
      const next: ThemeMode = state.theme === 'light' ? 'dark' : 'light';
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch {
        // ignore
      }
      applyDomTheme(next);
      return { theme: next };
    }),
  setUser: (user, token) => {
    try {
      if (user) {
        localStorage.setItem(SESSION_KEY, JSON.stringify({ user, token: token ?? 'mock-jwt' }));
      } else {
        localStorage.removeItem(SESSION_KEY);
      }
    } catch {
      // ignore
    }
    set({ user });
  },
  startImpersonation: (target) => {
    const current = get().impersonator ?? get().user;
    if (!current) return;
    try {
      sessionStorage.setItem(IMPERSONATOR_KEY, JSON.stringify(current));
      localStorage.setItem(SESSION_KEY, JSON.stringify({ user: target, token: 'impersonated' }));
    } catch {
      // ignore
    }
    set({ impersonator: current, user: target, sidebarOpen: false });
  },
  stopImpersonation: () => {
    const original = get().impersonator;
    if (!original) return;
    try {
      sessionStorage.removeItem(IMPERSONATOR_KEY);
      localStorage.setItem(SESSION_KEY, JSON.stringify({ user: original, token: 'restored-admin' }));
    } catch {
      // ignore
    }
    set({ user: original, impersonator: null, sidebarOpen: false });
  },
  logout: () => {
    try {
      localStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(IMPERSONATOR_KEY);
    } catch {
      // ignore
    }
    set({ user: null, impersonator: null, sidebarOpen: false });
  },
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  setSettings: (settings) => set({ settings }),
}));
