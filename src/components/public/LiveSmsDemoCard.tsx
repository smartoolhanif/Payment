import { useEffect, useState } from 'react';
import { CheckCircle2, MessageSquareText, RotateCcw, Send, ShieldCheck } from 'lucide-react';
import { useT } from '../../i18n';
import { classNames } from '../../utils/format';

export function LiveSmsDemoCard() {
  const { t } = useT();
  const [step, setStep] = useState(0); // 0..4 looping

  useEffect(() => {
    const timer = window.setInterval(() => {
      setStep((prev) => (prev + 1) % 5);
    }, 2200);
    return () => window.clearInterval(timer);
  }, []);

  const stages = [
    {
      label: t.liveDemo.step1,
      sub: t.liveDemo.step1Sub,
      icon: MessageSquareText,
      grad: 'pn-gradient-purple',
    },
    {
      label: t.liveDemo.step2,
      sub: t.liveDemo.step2Sub,
      icon: Send,
      grad: 'pn-gradient-blue',
    },
    {
      label: t.liveDemo.step3,
      sub: t.liveDemo.step3Sub,
      icon: ShieldCheck,
      grad: 'pn-gradient-orange',
    },
    {
      label: t.liveDemo.step4,
      sub: t.liveDemo.step4Sub,
      icon: CheckCircle2,
      grad: 'pn-gradient-green',
    },
  ];

  return (
    <div className="pn-card-lg p-6 sm:p-7 relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 h-56 w-56 rounded-full bg-cyan-400/15 blur-3xl"
      />
      <div className="relative">
        <div className="flex items-center justify-between gap-3 mb-5">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">{t.liveDemo.title}</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t.liveDemo.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => setStep(0)}
            className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-200/80 dark:hover:bg-slate-700 cursor-pointer shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{t.liveDemo.replay}</span>
          </button>
        </div>

        {/* Incoming SMS bubble */}
        <div className="rounded-2xl p-4 bg-gradient-to-br from-slate-900 to-slate-800 dark:from-slate-950 dark:to-slate-900 text-white shadow-md mb-5">
          <div className="flex items-center justify-between text-[11px] text-slate-300 mb-2">
            <span className="font-bold text-pink-300">{t.liveDemo.sender}</span>
            <span className="tabular-nums">10:33 AM</span>
          </div>
          <p className="text-xs sm:text-[13px] font-mono leading-relaxed text-slate-100">
            {t.liveDemo.smsText}
          </p>
          <div className="mt-3 h-1 w-full rounded-full bg-white/10 overflow-hidden">
            <div key={step} className="pn-progress-bar h-full w-full pn-gradient-primary" />
          </div>
        </div>

        {/* Pipeline steps */}
        <div className="space-y-2.5">
          {stages.map((stage, idx) => {
            const Icon = stage.icon;
            const reached = step >= idx + 1 || (idx === 0 && step === 0);
            const active = step === idx + 1 || (step === 0 && idx === 0);
            const completed = step > idx + 1 || (idx === 3 && step === 4);

            return (
              <div
                key={stage.label}
                className={classNames(
                  'flex items-center gap-3.5 p-3 rounded-2xl border transition-all duration-300',
                  active
                    ? 'bg-blue-50/80 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800 scale-[1.01]'
                    : completed
                      ? 'bg-emerald-50/60 dark:bg-emerald-950/25 border-emerald-200/70 dark:border-emerald-900/60'
                      : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-100 dark:border-slate-800 opacity-60',
                )}
              >
                <div
                  className={classNames(
                    'h-10 w-10 rounded-xl inline-flex items-center justify-center text-white shrink-0 shadow-sm',
                    reached ? stage.grad : 'bg-slate-300 dark:bg-slate-700',
                  )}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{stage.label}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{stage.sub}</p>
                </div>
                {completed && (
                  <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 shrink-0">OK</span>
                )}
                {active && !completed && (
                  <span className="h-2.5 w-2.5 rounded-full bg-blue-500 shrink-0" />
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
