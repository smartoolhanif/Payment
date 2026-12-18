import { classNames } from '../../utils/format';

export interface TabItem {
  id: string;
  label: string;
}

export interface TabsProps {
  tabs: TabItem[];
  activeId: string;
  onChange: (id: string) => void;
  className?: string;
}

export function Tabs({ tabs, activeId, onChange, className }: TabsProps) {
  return (
    <div
      className={classNames(
        'inline-flex flex-wrap items-center gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800/80',
        className,
      )}
    >
      {tabs.map((tab) => {
        const active = tab.id === activeId;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={classNames(
              'px-4 py-2 text-sm font-semibold rounded-xl whitespace-nowrap shrink-0 transition-all cursor-pointer',
              active
                ? 'pn-gradient-primary text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white',
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
