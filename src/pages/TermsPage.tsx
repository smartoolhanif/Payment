import { useT } from '../i18n';
import { Card } from '../components/ui';

export function TermsPage() {
  const { lang } = useT();
  const isBn = lang === 'bn';

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-18">
      <Card padding="lg" className="space-y-6 leading-relaxed text-sm sm:text-base text-slate-600 dark:text-slate-300">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            {isBn ? 'ব্যবহারের শর্তাবলি' : 'Terms of Service'}
          </h1>
          <p className="mt-1 text-xs text-slate-400">Last updated: 18 December 2026</p>
        </div>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {isBn ? '১. সেবার ধরন' : '1. Nature of service'}
          </h2>
          <p>
            {isBn
              ? 'PayNest কেবল একটি SMS-ভিত্তিক পেমেন্ট ভেরিফিকেশন ও ইনভয়েস ম্যানেজমেন্ট সফটওয়্যার। এটি ব্যাংক বা MFS এজেন্ট হিসেবে কাজ করে না।'
              : 'PayNest provides SMS-based payment verification and invoice tracking software. It does not operate as a bank, payment processor, or MFS agent.'}
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {isBn ? '২. মার্চেন্টদের দায়িত্ব ও আইন মেনে চলা' : '2. Merchant compliance'}
          </h2>
          <p>
            {isBn
              ? 'সংশ্লিষ্ট মোবাইল ফিন্যান্সিয়াল সার্ভিস (bKash, Nagad, Rocket, Upay) প্রদানকারীর নীতিমালা এবং স্থানীয় আইন মেনে চলা সম্পূর্ণরূপে মার্চেন্টের দায়িত্ব। কিছু প্রদানকারী বাণিজ্যিক কাজে Personal অ্যাকাউন্ট ব্যবহারের অনুমতি দেয় না।'
              : 'Merchants are solely responsible for complying with the terms of their mobile financial service provider and applicable local laws. Personal accounts may not be permitted for commercial use by some providers.'}
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {isBn ? '৩. অপব্যবহার ও অ্যাকাউন্ট স্থগিত' : '3. Misuse & suspension'}
          </h2>
          <p>
            {isBn
              ? 'প্রতারণা, জাল TrxID চেষ্টা বা অবৈধ লেনদেনের সাথে জড়িত থাকলে কোনো পূর্ব নোটিশ ছাড়াই অ্যাকাউন্ট স্থগিত করা হতে পারে।'
              : 'Accounts engaged in fraud, abusive API traffic, or unlawful goods/services may be suspended immediately.'}
          </p>
        </section>
      </Card>
    </div>
  );
}
