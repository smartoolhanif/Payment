import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowLeft, CheckCircle2, Mail } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, Card, Input, Logo } from '../components/ui';
import { useT } from '../i18n';
import { api } from '../services/api';
import { useAppStore } from '../store/useAppStore';

const forgotSchema = z.object({
  email: z.string().email('Enter a valid email address'),
});

type ForgotForm = z.infer<typeof forgotSchema>;

export function ForgotPasswordPage() {
  const { t } = useT();
  const settings = useAppStore((s) => s.settings);
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotForm>({
    resolver: zodResolver(forgotSchema),
  });

  const onSubmit = async (data: ForgotForm) => {
    setSubmitting(true);
    try {
      const res = await api.forgotPassword(data.email);
      setSent(true);
      toast.success(res.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-140px)] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-3">
          <div className="flex justify-center">
            <Logo size="lg" name={settings.brandName} />
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">{t.auth.forgotTitle}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t.auth.forgotSub}</p>
        </div>

        <Card padding="lg">
          {sent ? (
            <div className="text-center py-4 space-y-3">
              <div className="mx-auto h-12 w-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-500 inline-flex items-center justify-center">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Reset link dispatched</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Check your inbox for further instructions.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <Input
                label={t.auth.email}
                type="email"
                placeholder="you@store.com"
                leftIcon={<Mail className="h-4 w-4" />}
                error={errors.email?.message}
                {...register('email')}
              />
              <Button type="submit" fullWidth loading={submitting}>
                {t.auth.forgotBtn}
              </Button>
            </form>
          )}
        </Card>

        <div className="text-center">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 dark:text-cyan-400 hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{t.auth.backToLogin}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
