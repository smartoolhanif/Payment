import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ChevronDown,
  Layers,
  Link2,
  Play,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Webhook,
  Zap,
} from 'lucide-react';
import { LiveSmsDemoCard } from '../components/public/LiveSmsDemoCard';
import { Button } from '../components/ui';
import { useT } from '../i18n';
import { classNames, METHOD_META } from '../utils/format';

export function LandingPage() {
  const { t } = useT();
  const [openFaq, setOpenFaq] = useState<number>(0);

  const steps = [
    {
      num: '01',
      title: t.how.s1Title,
      desc: t.how.s1Desc,
      grad: 'pn-gradient-blue',
      icon: Smartphone,
    },
    {
      num: '02',
      title: t.how.s2Title,
      desc: t.how.s2Desc,
      grad: 'pn-gradient-purple',
      icon: Zap,
    },
    {
      num: '03',
      title: t.how.s3Title,
      desc: t.how.s3Desc,
      grad: 'pn-gradient-teal',
      icon: Webhook,
    },
  ];

  const features = [
    { title: t.features.f1Title, desc: t.features.f1Desc, icon: ShieldCheck, grad: 'pn-gradient-green' },
    { title: t.features.f2Title, desc: t.features.f2Desc, icon: Link2, grad: 'pn-gradient-blue' },
    { title: t.features.f3Title, desc: t.features.f3Desc, icon: Webhook, grad: 'pn-gradient-teal' },
    { title: t.features.f4Title, desc: t.features.f4Desc, icon: Layers, grad: 'pn-gradient-purple' },
    { title: t.features.f5Title, desc: t.features.f5Desc, icon: Smartphone, grad: 'pn-gradient-orange' },
    { title: t.features.f6Title, desc: t.features.f6Desc, icon: SlidersHorizontal, grad: 'pn-gradient-red' },
  ];

  const methods = (['bkash', 'nagad', 'rocket', 'upay', 'binance'] as const).map((key) => ({
    key,
    ...METHOD_META[key],
  }));

  return (
    <div className="overflow-hidden">
      {/* Hero */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-16 sm:pt-16 sm:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <p className="text-sm font-semibold text-blue-600 dark:text-cyan-400">
              {t.hero.eyebrow}
            </p>

            <h1 className="text-[clamp(2.15rem,4.6vw,3.8rem)] font-extrabold leading-[1.16] tracking-tight text-slate-900 dark:text-white">
              {t.hero.headlinePrefix}{' '}
              <span className="pn-gradient-primary-text">{t.hero.headlineAccent}</span>
            </h1>

            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
              {t.hero.subtext}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link to="/register">
                <Button size="lg" rightIcon={<ArrowRight className="h-4 w-4" />}>
                  {t.hero.ctaPrimary}
                </Button>
              </Link>
              <Link to="/login">
                <Button size="lg" variant="outline">
                  {t.hero.ctaLogin}
                </Button>
              </Link>
              <Link to="/pay/demo">
                <Button size="lg" variant="secondary" leftIcon={<Play className="h-4 w-4 fill-current" />}>
                  {t.hero.ctaDemo}
                </Button>
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-3 text-sm text-slate-500 dark:text-slate-400">
              <span>{t.hero.trust1}</span>
              <span aria-hidden="true">·</span>
              <span>{t.hero.trust2}</span>
              <span aria-hidden="true">·</span>
              <span>{t.hero.trust3}</span>
            </div>
          </div>

          <div className="lg:col-span-5">
            <LiveSmsDemoCard />
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20 scroll-mt-20">
        <div className="max-w-2xl mb-10">
          <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            {t.how.title}
          </h2>
          <p className="mt-3 text-base text-slate-600 dark:text-slate-400">{t.how.subtitle}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {steps.map((s) => {
            const Icon = s.icon;
            return (
              <div key={s.num} className="pn-card p-7 flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <div
                    className={classNames(
                      'h-14 w-14 rounded-2xl inline-flex items-center justify-center text-white shadow-lg',
                      s.grad,
                    )}
                  >
                    <Icon className="h-6 w-6" />
                  </div>
                  <span className="text-2xl font-extrabold text-slate-200 dark:text-slate-700 tabular-nums">
                    {s.num}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white leading-snug">{s.title}</h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{s.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Features */}
      <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20 scroll-mt-20">
        <div className="max-w-2xl mb-10">
          <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            {t.features.title}
          </h2>
          <p className="mt-3 text-base text-slate-600 dark:text-slate-400">{t.features.subtitle}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {features.map((feat) => {
            const Icon = feat.icon;
            return (
              <div key={feat.title} className="pn-card p-6 hover:-translate-y-0.5 transition-transform duration-200">
                <div
                  className={classNames(
                    'h-12 w-12 rounded-2xl inline-flex items-center justify-center text-white shadow-md mb-4',
                    feat.grad,
                  )}
                >
                  <Icon className="h-6 w-6" />
                </div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">{feat.title}</h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{feat.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Payment methods */}
      <section id="methods" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-18 scroll-mt-20">
        <div className="pn-card-lg p-7 sm:p-10 text-center">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            {t.methods.title}
          </h2>
          <p className="mt-2.5 text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-xl mx-auto">
            {t.methods.subtitle}
          </p>

          <div className="mt-8 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {methods.map((m) => (
              <div
                key={m.key}
                className="flex flex-col items-center justify-center p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70"
              >
                <img
                  src={m.svg}
                  alt={m.label}
                  className="h-12 w-auto object-contain"
                  referrerPolicy="no-referrer"
                />
                <span className="mt-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                  {m.key === 'binance' ? 'Manual ID' : `Sender: ${m.sender}`}
                </span>
              </div>
            ))}
          </div>

          <p className="mt-6 text-xs text-slate-400">{t.methods.replaceNote}</p>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20 scroll-mt-20">
        <div className="text-center mb-10">
          <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            {t.faq.title}
          </h2>
          <p className="mt-3 text-base text-slate-600 dark:text-slate-400">{t.faq.subtitle}</p>
        </div>

        <div className="space-y-3">
          {t.faq.items.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q} className="pn-card overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                  aria-expanded={isOpen}
                  className="w-full px-6 py-5 flex items-center justify-between gap-4 text-left cursor-pointer"
                >
                  <span className="text-base font-bold text-slate-900 dark:text-white">{item.q}</span>
                  <ChevronDown
                    className={classNames(
                      'h-5 w-5 text-slate-400 shrink-0 transition-transform duration-200',
                      isOpen && 'rotate-180 text-blue-600',
                    )}
                  />
                </button>
                {isOpen && (
                  <div className="px-6 pb-5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed border-t border-slate-100 dark:border-slate-800 pt-4">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Final CTA */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="rounded-[28px] pn-gradient-primary p-8 sm:p-12 text-center text-white shadow-xl shadow-blue-500/25">
          <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white">{t.cta.title}</h2>
          <p className="mt-3 text-sm sm:text-base text-blue-50 max-w-xl mx-auto">{t.cta.subtitle}</p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Link to="/register">
              <Button variant="dark" size="lg" rightIcon={<ArrowRight className="h-4 w-4" />}>
                {t.cta.button}
              </Button>
            </Link>
            <Link to="/docs">
              <Button
                variant="outline"
                size="lg"
                className="bg-white/15 border-white/40 text-white hover:bg-white/25 dark:bg-white/15 dark:border-white/40 dark:text-white"
              >
                {t.cta.docsButton}
              </Button>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
