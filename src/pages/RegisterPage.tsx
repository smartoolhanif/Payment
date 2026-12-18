import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Lock, Mail, Phone, User as UserIcon } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, Card, Input, Logo } from '../components/ui';
import { useT } from '../i18n';
import { api } from '../services/api';
import { useAppStore } from '../store/useAppStore';
import type { ApiErrorShape } from '../types';
import { isValidBdPhone } from '../utils/format';

const registerSchema = z
  .object({
    name: z.string().min(2, 'Enter your full name'),
    email: z.string().email('Enter a valid email address'),
    phone: z.string().refine(isValidBdPhone, 'Enter a valid BD number (01XXXXXXXXX)'),
    password: z.string().min(6, 'Password must be at least 6 characters'),
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type RegisterForm = z.infer<typeof registerSchema>;

export function RegisterPage() {
  const { t } = useT();
  const navigate = useNavigate();
  const setUser = useAppStore((s) => s.setUser);
  const settings = useAppStore((s) => s.settings);
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (data: RegisterForm) => {
    setSubmitting(true);
    try {
      const session = await api.register({
        name: data.name,
        email: data.email,
        phone: data.phone,
        password: data.password,
      });
      setUser(session.user, session.token);
      toast.success('Account created! Free trial activated.');
      navigate('/app');
    } catch (err) {
      const apiErr = err as ApiErrorShape;
      toast.error(apiErr?.error?.message ?? 'Registration failed');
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
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">{t.auth.registerTitle}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t.auth.registerSub}</p>
        </div>

        <Card padding="lg">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <Input
              label={t.auth.name}
              placeholder="Rafiqul Islam"
              leftIcon={<UserIcon className="h-4 w-4" />}
              error={errors.name?.message}
              {...register('name')}
            />
            <Input
              label={t.auth.email}
              type="email"
              placeholder="you@store.com"
              leftIcon={<Mail className="h-4 w-4" />}
              error={errors.email?.message}
              {...register('email')}
            />
            <Input
              label={t.auth.phone}
              placeholder="01711223344"
              leftIcon={<Phone className="h-4 w-4" />}
              error={errors.phone?.message}
              {...register('phone')}
            />
            <Input
              label={t.auth.password}
              type="password"
              placeholder="••••••••"
              leftIcon={<Lock className="h-4 w-4" />}
              error={errors.password?.message}
              {...register('password')}
            />
            <Input
              label={t.auth.confirmPassword}
              type="password"
              placeholder="••••••••"
              leftIcon={<Lock className="h-4 w-4" />}
              error={errors.confirmPassword?.message}
              {...register('confirmPassword')}
            />
            <Button type="submit" fullWidth loading={submitting}>
              {t.auth.registerBtn}
            </Button>
          </form>
        </Card>

        <p className="text-center text-sm text-slate-600 dark:text-slate-400">
          {t.auth.haveAccount}{' '}
          <Link to="/login" className="font-bold text-blue-600 dark:text-cyan-400 hover:underline">
            {t.nav.login}
          </Link>
        </p>
      </div>
    </div>
  );
}
