import { useState } from 'react';
import { Check, Copy, Eye, EyeOff, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import { maskSecret, classNames } from '../../utils/format';

export interface CopyBoxProps {
  value: string;
  label?: string;
  mono?: boolean;
  className?: string;
}

export function CopyBox({ value, label, mono = true, className }: CopyBoxProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success('Copied to clipboard');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Failed to copy');
    }
  };

  return (
    <div
      className={classNames(
        'flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700',
        className,
      )}
    >
      <div className="min-w-0">
        {label && <p className="text-[11px] font-semibold text-slate-400 mb-0.5">{label}</p>}
        <p className={classNames('text-sm text-slate-800 dark:text-slate-100 truncate', mono && 'font-mono')}>
          {value}
        </p>
      </div>
      <button
        type="button"
        onClick={handleCopy}
        aria-label="Copy"
        className="h-9 w-9 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-slate-700 shrink-0 cursor-pointer"
      >
        {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
      </button>
    </div>
  );
}

export interface SecretBoxProps {
  label: string;
  value: string;
  onRegenerate?: () => void;
}

export function SecretBox({ label, value, onRegenerate }: SecretBoxProps) {
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success(`${label} copied`);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Failed to copy');
    }
  };

  return (
    <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700">
      <div className="min-w-0">
        <p className="text-[11px] font-semibold text-slate-400 mb-0.5">{label}</p>
        <p className="text-sm font-mono text-slate-800 dark:text-slate-100 truncate">
          {revealed ? value : maskSecret(value)}
        </p>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => setRevealed((p) => !p)}
          aria-label={revealed ? 'Hide secret' : 'Reveal secret'}
          className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:bg-white dark:hover:bg-slate-700 cursor-pointer"
        >
          {revealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={handleCopy}
          aria-label="Copy secret"
          className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:bg-white dark:hover:bg-slate-700 cursor-pointer"
        >
          {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
        </button>
        {onRegenerate && (
          <button
            type="button"
            onClick={onRegenerate}
            aria-label="Regenerate secret"
            className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-amber-600 hover:bg-white dark:hover:bg-slate-700 cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
