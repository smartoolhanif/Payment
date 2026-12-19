export function formatBdt(amount: number, decimals = 2): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `৳${safe.toLocaleString('en-BD', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function maskSecret(value: string, start = 6, end = 4): string {
  if (!value) return '';
  if (value.length <= start + end) return value;
  const middleLen = Math.min(10, Math.max(4, value.length - start - end));
  return `${value.slice(0, start)}${'•'.repeat(middleLen)}${value.slice(-end)}`;
}

export function maskPhone(phone: string | null | undefined): string {
  if (!phone) return '—';
  const cleaned = phone.replace(/\s+/g, '');
  if (cleaned.length < 7) return cleaned;
  return `${cleaned.slice(0, 4)}••••${cleaned.slice(-3)}`;
}

export function maskTrx(trx: string | null | undefined): string {
  if (!trx) return '—';
  if (trx.length <= 5) return trx;
  return `${trx.slice(0, 3)}•••${trx.slice(-2)}`;
}

export function formatDateLong(date: Date | string, lang: 'bn' | 'en' = 'en'): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function formatShortDate(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export const formatDate = formatShortDate;

export function formatDateTime(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatTimeAgo(date: string | null, lang: 'bn' | 'en' = 'en'): string {
  if (!date) return lang === 'bn' ? 'এখনও সংযুক্ত হয়নি' : 'Never connected';
  const diffMs = Date.now() - new Date(date).getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60000));
  if (mins < 1) return lang === 'bn' ? 'এইমাত্র' : 'Just now';
  if (mins < 60) return lang === 'bn' ? `${mins} মিনিট আগে` : `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return lang === 'bn' ? `${hours} ঘণ্টা আগে` : `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  return lang === 'bn' ? `${days} দিন আগে` : `${days}d ago`;
}

export function isValidBdPhone(value: string): boolean {
  return /^01[3-9]\d{8}$/.test(value.trim());
}

export function randomKey(prefix: string, len = 14): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  for (let i = 0; i < len; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}_${out}`;
}

export function classNames(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export const METHOD_META: Record<
  'bkash' | 'nagad' | 'rocket' | 'upay' | 'binance',
  { label: string; color: string; bgSoft: string; textColor: string; svg: string; sender: string }
> = {
  bkash: {
    label: 'bKash',
    color: '#E2136E',
    bgSoft: 'bg-pink-50 dark:bg-pink-950/40',
    textColor: 'text-pink-700 dark:text-pink-300',
    svg: '/assets/methods/bkash.svg',
    sender: 'bKash',
  },
  nagad: {
    label: 'Nagad',
    color: '#EA580C',
    bgSoft: 'bg-orange-50 dark:bg-orange-950/40',
    textColor: 'text-orange-700 dark:text-orange-300',
    svg: '/assets/methods/nagad.svg',
    sender: 'NAGAD',
  },
  rocket: {
    label: 'Rocket',
    color: '#7C3AED',
    bgSoft: 'bg-violet-50 dark:bg-violet-950/40',
    textColor: 'text-violet-700 dark:text-violet-300',
    svg: '/assets/methods/rocket.svg',
    sender: '16216',
  },
  upay: {
    label: 'Upay',
    color: '#2563EB',
    bgSoft: 'bg-blue-50 dark:bg-blue-950/40',
    textColor: 'text-blue-700 dark:text-blue-300',
    svg: '/assets/methods/upay.svg',
    sender: 'Upay',
  },
  binance: {
    label: 'Binance Pay',
    color: '#CA8A04',
    bgSoft: 'bg-amber-50 dark:bg-amber-950/40',
    textColor: 'text-amber-700 dark:text-amber-300',
    svg: '/assets/methods/binance.svg',
    sender: 'BINANCE',
  },
};
