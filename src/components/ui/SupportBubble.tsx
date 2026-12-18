import { Headset } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { useT } from '../../i18n';

export function SupportBubble() {
  const url = useAppStore((s) => s.settings.supportTelegramUrl);
  const { t } = useT();

  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      aria-label={t.common.supportTitle}
      title={t.common.supportTitle}
      className="fixed right-5 bottom-5 z-40 group flex items-center justify-center h-14 w-14 rounded-full pn-gradient-primary text-white shadow-xl shadow-blue-500/35 transition-transform duration-200 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-400/50"
      style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
    >
      <span
        aria-hidden="true"
        className="pn-support-ring absolute inset-0 rounded-full bg-cyan-400/40 pointer-events-none"
      />
      <Headset className="relative h-6 w-6" />
      <span
        aria-hidden="true"
        className="absolute right-0.5 top-0.5 h-3.5 w-3.5 rounded-full bg-emerald-400 border-2 border-white dark:border-slate-900"
      />
    </a>
  );
}
