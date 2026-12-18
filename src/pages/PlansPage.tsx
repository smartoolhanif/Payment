import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Crown } from 'lucide-react';
import { Badge, Button, Card, Skeleton } from '../components/ui';
import { useT } from '../i18n';
import { api } from '../services/api';
import type { Plan } from '../types';
import { formatBdt } from '../utils/format';

export function PlansPage() {
  const { lang } = useT();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getPublicPlans()
      .then(setPlans)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
      <div className="text-center max-w-2xl mx-auto mb-12">
        <h1 className="text-3xl sm:text-5xl font-extrabold text-slate-900 dark:text-white tracking-tight">
          {lang === 'bn' ? 'সহজ ও স্বচ্ছ প্যাকেজ' : 'Simple, transparent pricing'}
        </h1>
        <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
          {lang === 'bn'
            ? 'কোনো লেনদেন ফি নেই। টাকা সরাসরি আপনার নম্বরেই থাকবে—শুধু আপনার ব্যবসার প্রয়োজন অনুযায়ী প্ল্যান বেছে নিন।'
            : 'Zero transaction commission. Money stays in your wallet—pick a plan that fits your volume.'}
        </p>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-96 rounded-[24px]" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
          {plans.map((plan) => (
            <Card
              key={plan.id}
              className={`flex flex-col justify-between p-7 ${
                plan.popular ? 'ring-2 ring-blue-500 relative' : ''
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-4">
                  <div className="flex items-center gap-2">
                    <div
                      className={`h-11 w-11 rounded-2xl inline-flex items-center justify-center text-white ${
                        plan.popular ? 'pn-gradient-primary' : 'pn-gradient-purple'
                      }`}
                    >
                      <Crown className="h-5 w-5" />
                    </div>
                    <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
                      {lang === 'bn' ? plan.nameBn : plan.nameEn}
                    </h2>
                  </div>
                  {plan.popular && <Badge tone="blue">{lang === 'bn' ? 'জনপ্রিয়' : 'Popular'}</Badge>}
                </div>

                <div className="mb-6">
                  <span className="text-4xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                    {plan.priceBdt === 0 ? (lang === 'bn' ? 'ফ্রি' : 'Free') : formatBdt(plan.priceBdt, 0)}
                  </span>
                  <span className="text-sm text-slate-500 dark:text-slate-400 ml-1.5">
                    / {plan.durationDays} {lang === 'bn' ? 'দিন' : 'days'}
                  </span>
                </div>

                <ul className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
                  {(lang === 'bn' ? plan.featuresBn : plan.featuresEn).map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5">
                      <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-8">
                <Link to="/register">
                  <Button fullWidth variant={plan.popular ? 'primary' : 'outline'}>
                    {lang === 'bn' ? 'এই প্যাকেজ দিয়ে শুরু করুন' : 'Choose plan'}
                  </Button>
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
