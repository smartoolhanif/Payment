import { useT } from '../i18n';
import { Card } from '../components/ui';

export function PrivacyPage() {
  const { lang } = useT();
  const isBn = lang === 'bn';

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-18">
      <Card padding="lg" className="space-y-6 leading-relaxed text-sm sm:text-base text-slate-600 dark:text-slate-300">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            {isBn ? 'প্রাইভেসি পলিসি' : 'Privacy Policy'}
          </h1>
          <p className="mt-1 text-xs text-slate-400">Last updated: 18 December 2026</p>
        </div>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {isBn ? '১. কোন SMS প্রক্রিয়া করা হয়' : '1. Which SMS messages are processed'}
          </h2>
          <p>
            {isBn
              ? 'PayNest Verify অ্যান্ড্রয়েড অ্যাপটি কেবল অনুমোদিত MFS প্রেরকদের (bKash, NAGAD, 16216, Upay) পেমেন্ট কনফার্মেশন SMS প্রক্রিয়া করে। কোনো OTP, ব্যক্তিগত মেসেজ বা অন্য কোনো অ্যাপের তথ্য কখনো ফোন থেকে আপলোড করা হয় না।'
              : 'The PayNest Verify Android app processes ONLY payment confirmation SMS from whitelisted MFS senders (bKash, NAGAD, 16216, Upay). OTP codes, personal messages, and unrelated SMS never leave your device.'}
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {isBn ? '২. ডেটা সংরক্ষণ ও মাস্কিং' : '2. Retention & masking'}
          </h2>
          <p>
            {isBn
              ? 'কাঁচা SMS বডি ডিফল্টভাবে ৯০ দিনের বেশি সংরক্ষণ করা হয় না। তালিকা ও লগে ফোন নম্বর এবং TrxID আংশিকভাবে মাস্ক করে প্রদর্শন করা হয়।'
              : 'Full raw SMS payloads are not retained beyond the configurable retention window (default 90 days). Phone numbers and TrxIDs are masked in logs and tables.'}
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {isBn ? '৩. তহবিল সংরক্ষণ না করা' : '3. Non-custodial operation'}
          </h2>
          <p>
            {isBn
              ? 'PayNest কোনো পেমেন্ট প্রসেসর নয় এবং কখনো গ্রাহক বা মার্চেন্টের অর্থ ধরে রাখে না। সমস্ত অর্থ সরাসরি মার্চেন্টের নিজের ওয়ালেটে যায়।'
              : 'PayNest is not a payment processor and never holds customer or merchant funds. All payments go directly to the merchant’s own mobile wallet.'}
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {isBn ? '৪. ডেটা মুছে ফেলার অধিকার' : '4. Stop & delete data'}
          </h2>
          <p>
            {isBn
              ? 'অ্যান্ড্রয়েড অ্যাপের "Stop and delete data" বাটন অথবা ড্যাশবোর্ড সেটিংস থেকে যেকোনো সময় ডেটা সিঙ্ক বন্ধ ও অ্যাকাউন্ট মুছে ফেলতে পারবেন।'
              : 'Merchants may halt syncing and erase stored data at any time from the Android app ("Stop and delete data") or from Account Settings.'}
          </p>
        </section>
      </Card>
    </div>
  );
}
