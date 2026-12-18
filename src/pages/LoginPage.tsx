import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Lock, Mail, ShieldCheck, User as UserIcon } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, Card, Input, Logo } from '../components/ui';
import { useT } from '../i18n';
import { api } from '../services/api';
import { useAppStore } from '../store/useAppStore';
import type { ApiErrorShape } from '../types';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

type LoginForm = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { t } = useT();
  const navigate = useNavigate();
  const setUser = useAppStore((s) => s.setUser);
  const settings = useAppStore((s) => s.settings);
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (data: LoginForm) => {
    setSubmitting(true);
    try {
      const session = await api.login(data.email, data.password);
      setUser(session.user, session.token);
      toast.success(`Welcome back, ${session.user.name}!`);
      if (session.user.role === 'admin' || session.user.role === 'super_admin') {
        navigate('/admin');
      } else {
        navigate('/app');
      }
    } catch (err) {
      const apiErr = err as ApiErrorShape;
      toast.error(apiErr?.error?.message ?? 'Login failed');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (role: 'merchant' | 'admin') => {
    if (role === 'merchant') {
      setValue('email', 'merchant@demo.com', { shouldValidate: true });
      setValue('password', 'merchant123', { shouldValidate: true });
    } else {
      setValue('email', 'admin@demo.com', { shouldValidate: true });
      setValue('password', 'admin123', { shouldValidate: true });
    }
  };

  return (
    <div className="min-h-[calc(100vh-140px)] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-3">
          <div className="flex justify-center">
            <Logo size="lg" name={settings.brandName} />
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">{t.auth.loginTitle}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t.auth.loginSub}</p>
        </div>

        <Card padding="lg" className="space-y-5">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <Input
              label={t.auth.email}
              type="email"
              placeholder="merchant@demo.com"
              leftIcon={<Mail className="h-4 w-4" />}
              error={errors.email?.message}
              {...register('email')}
            />
            <Input
              label={t.auth.password}
              type="password"
              placeholder="••••••••"
              leftIcon={<Lock className="h-4 w-4" />}
              error={errors.password?.message}
              {...register('password')}
            />

            <div className="flex justify-end">
              <Link to="/forgot-password" className="text-xs font-semibold text-blue-600 dark:text-cyan-400 hover:underline">
                {t.auth.forgotLink}
              </Link>
            </div>

            <Button type="submit" fullWidth loading={submitting}>
              {t.auth.loginBtn}
            </Button>
          </form>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
            <p className="text-xs font-semibold text-slate-400 text-center mb-3">{t.auth.demoAccounts}</p>
            <div className="grid grid-cols-2 gap-2.5">
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<UserIcon className="h-3.5 w-3.5" />}
                onClick={() => fillDemo('merchant')}
              >
                {t.auth.fillMerchant}
              </Button>
              <Button
                variant="outline"
                size="sm"
                leftIcon={<ShieldCheck className="h-3.5 w-3.5" />}
                onClick={() => fillDemo('admin')}
              >
                {t.auth.fillAdmin}
              </Button>
            </div>
          </div>
        </Card>

        <p className="text-center text-sm text-slate-600 dark:text-slate-400">
          {t.auth.noAccount}{' '}
          <Link to="/register" className="font-bold text-blue-600 dark:text-cyan-400 hover:underline">
            {t.nav.signup}
          </Link>
        </p>
      </div>
    </div>
  );
}
