import React from 'react';
import { Badge, type BadgeTone } from './Badge';
import { classNames } from '../../utils/format';

export interface StatCardProps {
  label: string;
  value: string;
  caption?: string;
  pillText?: string;
  pillTone?: BadgeTone;
  icon: React.ReactNode;
  gradient: 'purple' | 'blue' | 'teal' | 'orange' | 'red' | 'green';
}

const gradMap = {
  purple: 'pn-gradient-purple shadow-violet-500/25',
  blue: 'pn-gradient-blue shadow-blue-500/25',
  teal: 'pn-gradient-teal shadow-cyan-500/25',
  orange: 'pn-gradient-orange shadow-amber-500/25',
  red: 'pn-gradient-red shadow-rose-500/25',
  green: 'pn-gradient-green shadow-emerald-500/25',
};

export function StatCard({
  label,
  value,
  caption,
  pillText,
  pillTone = 'blue',
  icon,
  gradient,
}: StatCardProps) {
  return (
    <div className="pn-card p-5 flex flex-col justify-between gap-4">
      <div className="flex items-start justify-between gap-3">
        <div
          className={classNames(
            'h-14 w-14 rounded-2xl inline-flex items-center justify-center text-white shadow-lg shrink-0',
            gradMap[gradient],
          )}
        >
          {icon}
        </div>
        {pillText && <Badge tone={pillTone}>{pillText}</Badge>}
      </div>
      <div>
        <p className="text-[11px] font-bold tracking-wider uppercase text-slate-400 dark:text-slate-500">
          {label}
        </p>
        <p className="mt-1 text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums tracking-tight">
          {value}
        </p>
        {caption && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{caption}</p>}
      </div>
    </div>
  );
}
