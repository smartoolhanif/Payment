import { BRAND_CONFIG } from '../../config/brand';
import { classNames } from '../../utils/format';

interface LogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  name?: string;
}

export function Logo({ className, size = 'md', showText = true, name }: LogoProps) {
  const iconSizes = {
    sm: 'h-8 w-8 rounded-xl',
    md: 'h-10 w-10 rounded-2xl',
    lg: 'h-12 w-12 rounded-2xl',
  };
  const textSizes = {
    sm: 'text-lg',
    md: 'text-xl',
    lg: 'text-2xl',
  };
  const label = name || BRAND_CONFIG.name;

  return (
    <span className={classNames('inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0', className)}>
      <span
        className={classNames(
          'inline-flex items-center justify-center pn-gradient-primary shadow-md shadow-blue-500/20',
          iconSizes[size],
        )}
      >
        <svg viewBox="0 0 28 28" className="w-[62%] h-[62%]" fill="none" aria-hidden="true">
          <path
            d="M5 10.5C5 7.46 7.46 5 10.5 5H17.5C20.54 5 23 7.46 23 10.5V14.5C23 17.54 20.54 20 17.5 20H11.5L6.5 23.5V19.6C5.56 18.62 5 17.3 5 15.8V10.5Z"
            fill="rgba(255,255,255,0.28)"
          />
          <path
            d="M9.5 13L12.7 16.2L19 9.8"
            stroke="#ffffff"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      {showText && (
        <span className={classNames('font-extrabold tracking-tight text-slate-900 dark:text-white', textSizes[size])}>
          {label}
        </span>
      )}
    </span>
  );
}
