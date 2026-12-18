import React from 'react';
import { classNames } from '../../utils/format';

export type BadgeTone = 'blue' | 'cyan' | 'orange' | 'green' | 'red' | 'purple' | 'neutral';

const toneClasses: Record<BadgeTone, string> = {
  blue: 'bg-blue-50 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300',
  cyan: 'bg-cyan-50 text-cyan-700 dark:bg-cyan-950/70 dark:text-cyan-300',
  orange: 'bg-amber-50 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300',
  green: 'bg-emerald-500 text-white',
  red: 'bg-rose-50 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300',
  purple: 'bg-violet-50 text-violet-700 dark:bg-violet-950/70 dark:text-violet-300',
  neutral: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

export interface BadgeProps {
  children: React.ReactNode;
  tone?: BadgeTone;
  className?: string;
}

export function Badge({ children, tone = 'neutral', className }: BadgeProps) {
  return (
    <span
      className={classNames(
        'inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 tabular-nums',
        toneClasses[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
