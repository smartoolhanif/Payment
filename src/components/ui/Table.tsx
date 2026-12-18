import React from 'react';
import { classNames } from '../../utils/format';

export function TableWrap({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={classNames('w-full overflow-x-auto', className)}>
      <table className="w-full text-left border-collapse text-sm">{children}</table>
    </div>
  );
}

export function Th({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <th
      className={classNames(
        'py-3 px-4 text-[11px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100 dark:border-slate-800 whitespace-nowrap',
        className,
      )}
    >
      {children}
    </th>
  );
}

export function Td({
  children,
  className,
  colSpan,
}: {
  children: React.ReactNode;
  className?: string;
  colSpan?: number;
}) {
  return (
    <td
      colSpan={colSpan}
      className={classNames(
        'py-3.5 px-4 text-slate-700 dark:text-slate-200 border-b border-slate-100/80 dark:border-slate-800/80 whitespace-nowrap',
        className,
      )}
    >
      {children}
    </td>
  );
}
