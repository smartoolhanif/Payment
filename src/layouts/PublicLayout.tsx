import { useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Globe, Menu, Moon, Send, Sun, X } from 'lucide-react';
import { Button, Logo, SupportBubble } from '../components/ui';
import { BRAND_CONFIG } from '../config/brand';
import { useT } from '../i18n';
import { useAppStore } from '../store/useAppStore';

export function PublicLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { lang, t } = useT();
  const toggleLang = useAppStore((s) => s.toggleLang);
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const user = useAppStore((s) => s.user);
  const settings = useAppStore((s) => s.settings);
  const location = useLocation();
  const navigate = useNavigate();

  const handleHashLink = (hash: string) => {
    setMobileOpen(false);
    if (location.pathname !== '/') {
      navigate('/');
      setTimeout(() => {
        const el = document.getElementById(hash);
        el?.scrollIntoView({ behavior: 'smooth' });
      }, 80);
      return;
    }
    const el = document.getElementById(hash);
    el?.scrollIntoView({ behavior: 'smooth' });
  };

  const navItems = [
    { label: t.nav.howItWorks, type: 'hash' as const, target: 'how-it-works' },
    { label: t.nav.features, type: 'hash' as const, target: 'features' },
    { label: t.nav.methods, type: 'hash' as const, target: 'methods' },
    { label: t.nav.faq, type: 'hash' as const, target: 'faq' },
    { label: t.nav.packages, type: 'route' as const, target: '/plans' },
    { label: t.nav.docs, type: 'route' as const, target: '/docs' },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 safe-pt bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border-b border-slate-200/70 dark:border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-[72px] flex items-center justify-between gap-4">
          <Link to="/" className="shrink-0" aria-label={settings.brandName}>
            <Logo name={settings.brandName} />
          </Link>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            {navItems.map((item) =>
              item.type === 'hash' ? (
                <button
                  key={item.target}
                  type="button"
                  onClick={() => handleHashLink(item.target)}
                  className="hover:text-blue-600 dark:hover:text-cyan-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {item.label}
                </button>
              ) : (
                <Link
                  key={item.target}
                  to={item.target}
                  className="hover:text-blue-600 dark:hover:text-cyan-400 transition-colors whitespace-nowrap shrink-0"
                >
                  {item.label}
                </Link>
              ),
            )}
          </nav>

          <div className="hidden lg:flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleLang}
              className="h-10 px-3 rounded-xl inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              aria-label={t.common.language}
            >
              <Globe className="h-4 w-4" />
              <span>{lang === 'bn' ? 'EN' : 'বাং'}</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="h-10 w-10 rounded-xl inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label={theme === 'dark' ? t.common.lightMode : t.common.darkMode}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {user ? (
              <Link to={user.role === 'admin' || user.role === 'super_admin' ? '/admin' : '/app'}>
                <Button size="sm" variant="primary">
                  {t.nav.dashboard}
                </Button>
              </Link>
            ) : (
              <>
                <Link to="/login">
                  <Button size="sm" variant="ghost">
                    {t.nav.login}
                  </Button>
                </Link>
                <Link to="/register">
                  <Button size="sm" variant="primary">
                    {t.nav.signup}
                  </Button>
                </Link>
              </>
            )}
          </div>

          <div className="flex lg:hidden items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleLang}
              className="h-10 px-2.5 rounded-xl inline-flex items-center gap-1 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label={t.common.language}
            >
              <Globe className="h-4 w-4" />
              <span>{lang === 'bn' ? 'EN' : 'বাং'}</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              className="h-11 w-11 rounded-xl inline-flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Toggle menu"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Menu */}
        {mobileOpen && (
          <div className="lg:hidden border-t border-slate-200/70 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 pt-3 pb-5 space-y-1.5 shadow-xl">
            {navItems.map((item) =>
              item.type === 'hash' ? (
                <button
                  key={item.target}
                  type="button"
                  onClick={() => handleHashLink(item.target)}
                  className="w-full text-left px-4 py-3 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {item.label}
                </button>
              ) : (
                <Link
                  key={item.target}
                  to={item.target}
                  onClick={() => setMobileOpen(false)}
                  className="block px-4 py-3 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {item.label}
                </Link>
              ),
            )}

            <div className="flex items-center justify-between px-4 py-2">
              <span className="text-sm text-slate-600 dark:text-slate-300">
                {theme === 'dark' ? t.common.lightMode : t.common.darkMode}
              </span>
              <button
                type="button"
                onClick={toggleTheme}
                className="h-10 w-10 rounded-xl inline-flex items-center justify-center bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>

            <div className="pt-2 grid grid-cols-2 gap-2.5">
              {user ? (
                <Link
                  to={user.role === 'admin' || user.role === 'super_admin' ? '/admin' : '/app'}
                  onClick={() => setMobileOpen(false)}
                  className="col-span-2"
                >
                  <Button fullWidth>{t.nav.dashboard}</Button>
                </Link>
              ) : (
                <>
                  <Link to="/login" onClick={() => setMobileOpen(false)}>
                    <Button variant="outline" fullWidth>
                      {t.nav.login}
                    </Button>
                  </Link>
                  <Link to="/register" onClick={() => setMobileOpen(false)}>
                    <Button fullWidth>{t.nav.signup}</Button>
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="mt-20 border-t border-slate-200/80 dark:border-slate-800 bg-white/75 dark:bg-slate-900/75 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-10">
            <div className="md:col-span-2 space-y-4">
              <Logo name={settings.brandName} />
              <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md leading-relaxed">
                {t.footer.tagline}
              </p>
              <a
                href={settings.supportTelegramUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 text-sm font-semibold text-blue-600 dark:text-cyan-400 hover:underline"
              >
                <Send className="h-4 w-4" />
                <span>{t.footer.telegram}</span>
              </a>
            </div>

            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-white mb-3">{t.footer.product}</h4>
              <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-400">
                <li>
                  <button
                    type="button"
                    onClick={() => handleHashLink('how-it-works')}
                    className="hover:text-blue-600 dark:hover:text-cyan-400 cursor-pointer"
                  >
                    {t.nav.howItWorks}
                  </button>
                </li>
                <li>
                  <Link to="/plans" className="hover:text-blue-600 dark:hover:text-cyan-400">
                    {t.nav.packages}
                  </Link>
                </li>
                <li>
                  <Link to="/pay/demo" className="hover:text-blue-600 dark:hover:text-cyan-400">
                    {t.hero.ctaDemo}
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-white mb-3">{t.footer.legal}</h4>
              <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-400">
                <li>
                  <Link to="/docs" className="hover:text-blue-600 dark:hover:text-cyan-400">
                    {t.nav.docs}
                  </Link>
                </li>
                <li>
                  <Link to="/privacy" className="hover:text-blue-600 dark:hover:text-cyan-400">
                    {t.footer.privacy}
                  </Link>
                </li>
                <li>
                  <Link to="/terms" className="hover:text-blue-600 dark:hover:text-cyan-400">
                    {t.footer.terms}
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 pt-6 border-t border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
            <p>
              © {new Date().getFullYear()} {settings.brandName}. {t.footer.copyright}
            </p>
            <div className="flex items-center gap-4">
              <a href={BRAND_CONFIG.social.telegram} target="_blank" rel="noreferrer" className="hover:text-blue-600">
                Telegram
              </a>
              <a href={BRAND_CONFIG.social.facebook} target="_blank" rel="noreferrer" className="hover:text-blue-600">
                Facebook
              </a>
              <a href={BRAND_CONFIG.social.github} target="_blank" rel="noreferrer" className="hover:text-blue-600">
                GitHub
              </a>
            </div>
          </div>
        </div>
      </footer>

      <SupportBubble />
    </div>
  );
}
