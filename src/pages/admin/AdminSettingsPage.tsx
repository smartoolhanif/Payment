import React, { useEffect, useState } from 'react';
import { RotateCcw, Save, Send, Settings } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, Card, ConfirmModal, Input, Select, Tabs, Toggle } from '../../components/ui';
import { userHasPermission } from '../../config/permissions';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { SiteSettings } from '../../types';

export function AdminSettingsPage() {
  const user = useAppStore((s) => s.user);
  const storeSettings = useAppStore((s) => s.settings);
  const setStoreSettings = useAppStore((s) => s.setSettings);
  const canEdit = userHasPermission(user, 'settings.edit');

  const [tab, setTab] = useState('general');
  const [form, setForm] = useState<SiteSettings>(storeSettings);
  const [smtpTestEmail, setSmtpTestEmail] = useState(user?.email ?? '');
  const [testingSmtp, setTestingSmtp] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);

  useEffect(() => {
    api.getSiteSettings().then((s) => {
      setForm(s);
      setStoreSettings(s);
    }).catch(() => {});
  }, [setStoreSettings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !canEdit) return;
    if (!form.brandName.trim()) {
      toast.error('Brand name is required');
      return;
    }
    const saved = await api.adminUpdateSiteSettings(form, user.name);
    setStoreSettings(saved);
    toast.success('Settings saved & audit logged');
  };

  const handleSmtpTest = async () => {
    if (!user || !smtpTestEmail.includes('@')) {
      toast.error('Enter a valid recipient email');
      return;
    }
    setTestingSmtp(true);
    try {
      const res = await api.adminTestSmtp(smtpTestEmail, user.name);
      toast.success(res.message);
    } catch {
      toast.error('SMTP test failed');
    } finally {
      setTestingSmtp(false);
    }
  };

  const handleResetDemo = async () => {
    await api.resetDemoData();
    const fresh = await api.getSiteSettings();
    setForm(fresh);
    setStoreSettings(fresh);
    setResetOpen(false);
    toast.success('Demo data reset to defaults');
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Settings className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            Site Settings
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Configure branding, registration, SMTP, maintenance, feature flags, and security limits.
          </p>
        </div>
      </div>

      <div className="overflow-x-auto pb-1">
        <Tabs
          tabs={[
            { id: 'general', label: 'General' },
            { id: 'auth', label: 'Registration & Security' },
            { id: 'payments', label: 'Payments & Support' },
            { id: 'smtp', label: 'SMTP & Storage' },
            { id: 'legal', label: 'Legal & Maintenance' },
            { id: 'flags', label: 'Feature Flags' },
            { id: 'custom', label: 'Custom CSS/JS' },
            { id: 'danger', label: 'Danger Zone' },
          ]}
          activeId={tab}
          onChange={setTab}
        />
      </div>

      <form onSubmit={handleSave} className="space-y-5">
        {tab === 'general' && (
          <Card padding="lg" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Brand / Site Name"
              value={form.brandName}
              onChange={(e) => setForm((f) => ({ ...f, brandName: e.target.value }))}
              disabled={!canEdit}
            />
            <Input
              label="Primary Accent Color"
              value={form.primaryColor ?? '#2563eb'}
              onChange={(e) => setForm((f) => ({ ...f, primaryColor: e.target.value }))}
              disabled={!canEdit}
            />
            <Input
              label="Logo URL"
              placeholder="https://..."
              value={form.logoUrl ?? ''}
              onChange={(e) => setForm((f) => ({ ...f, logoUrl: e.target.value }))}
              disabled={!canEdit}
            />
            <Input
              label="Favicon URL"
              placeholder="https://..."
              value={form.faviconUrl ?? ''}
              onChange={(e) => setForm((f) => ({ ...f, faviconUrl: e.target.value }))}
              disabled={!canEdit}
            />
            <Select
              label="Timezone"
              value={form.timezone ?? 'Asia/Dhaka'}
              onChange={(e) => setForm((f) => ({ ...f, timezone: e.target.value }))}
              disabled={!canEdit}
              options={[
                { value: 'Asia/Dhaka', label: 'Asia/Dhaka (GMT+6)' },
                { value: 'UTC', label: 'UTC' },
                { value: 'Asia/Kolkata', label: 'Asia/Kolkata (GMT+5:30)' },
              ]}
            />
            <Select
              label="Default Language"
              value={form.defaultLanguage ?? 'bn'}
              onChange={(e) => setForm((f) => ({ ...f, defaultLanguage: e.target.value as 'bn' | 'en' }))}
              disabled={!canEdit}
              options={[
                { value: 'bn', label: 'Bangla (বাংলা)' },
                { value: 'en', label: 'English' },
              ]}
            />
            <Select
              label="Currency"
              value={form.currency ?? 'BDT'}
              onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value as 'BDT' | 'USD' }))}
              disabled={!canEdit}
              options={[
                { value: 'BDT', label: 'BDT (৳)' },
                { value: 'USD', label: 'USD ($)' },
              ]}
            />
            <Input
              label="Date Format"
              value={form.dateFormat ?? 'DD MMM YYYY'}
              onChange={(e) => setForm((f) => ({ ...f, dateFormat: e.target.value }))}
              disabled={!canEdit}
            />
          </Card>
        )}

        {tab === 'auth' && (
          <Card padding="lg" className="space-y-4">
            <div className="space-y-3 divide-y divide-slate-100 dark:divide-slate-800">
              <div className="flex items-center justify-between pt-1">
                <div>
                  <p className="text-sm font-bold">Public Registration</p>
                  <p className="text-xs text-slate-500">Allow new merchants to sign up from /register.</p>
                </div>
                <Toggle checked={form.registrationOpen} onChange={(v) => canEdit && setForm((f) => ({ ...f, registrationOpen: v }))} />
              </div>
              <div className="flex items-center justify-between pt-3">
                <div>
                  <p className="text-sm font-bold">Require Email Verification</p>
                  <p className="text-xs text-slate-500">Hold API key activation until email is verified.</p>
                </div>
                <Toggle checked={Boolean(form.emailVerificationRequired)} onChange={(v) => canEdit && setForm((f) => ({ ...f, emailVerificationRequired: v }))} />
              </div>
              <div className="flex items-center justify-between pt-3">
                <div>
                  <p className="text-sm font-bold">Block Disposable Emails</p>
                  <p className="text-xs text-slate-500">Reject known throwaway domains during registration.</p>
                </div>
                <Toggle checked={Boolean(form.blockDisposableEmails)} onChange={(v) => canEdit && setForm((f) => ({ ...f, blockDisposableEmails: v }))} />
              </div>
              <div className="flex items-center justify-between pt-3">
                <div>
                  <p className="text-sm font-bold">Enable CAPTCHA on Auth Forms</p>
                  <p className="text-xs text-slate-500">Protect login, register, and forgot-password routes.</p>
                </div>
                <Toggle checked={Boolean(form.captchaEnabled)} onChange={(v) => canEdit && setForm((f) => ({ ...f, captchaEnabled: v }))} />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <Input
                label="Default Trial Days"
                type="number"
                value={String(form.trialDays ?? 14)}
                onChange={(e) => setForm((f) => ({ ...f, trialDays: Number(e.target.value) || 0 }))}
                disabled={!canEdit}
              />
              <Input
                label="Default Plan ID"
                value={form.defaultPlanId ?? 'plan_trial'}
                onChange={(e) => setForm((f) => ({ ...f, defaultPlanId: e.target.value }))}
                disabled={!canEdit}
              />
              <Select
                label="CAPTCHA Provider"
                value={form.captchaProvider ?? 'turnstile'}
                onChange={(e) => setForm((f) => ({ ...f, captchaProvider: e.target.value as 'turnstile' | 'hcaptcha' }))}
                disabled={!canEdit}
                options={[
                  { value: 'turnstile', label: 'Cloudflare Turnstile' },
                  { value: 'hcaptcha', label: 'hCaptcha' },
                ]}
              />
              <Input
                label="CAPTCHA Site Key"
                value={form.captchaSiteKey ?? ''}
                onChange={(e) => setForm((f) => ({ ...f, captchaSiteKey: e.target.value }))}
                disabled={!canEdit}
              />
              <Input
                label="Rate Limit: Public API (req/min)"
                type="number"
                value={String(form.rateLimitPublicPerMin ?? 120)}
                onChange={(e) => setForm((f) => ({ ...f, rateLimitPublicPerMin: Number(e.target.value) || 60 }))}
                disabled={!canEdit}
              />
              <Input
                label="Rate Limit: Auth Routes (req/min)"
                type="number"
                value={String(form.rateLimitAuthPerMin ?? 20)}
                onChange={(e) => setForm((f) => ({ ...f, rateLimitAuthPerMin: Number(e.target.value) || 10 }))}
                disabled={!canEdit}
              />
            </div>
          </Card>
        )}

        {tab === 'payments' && (
          <Card padding="lg" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Support Email"
              value={form.supportEmail}
              onChange={(e) => setForm((f) => ({ ...f, supportEmail: e.target.value }))}
              disabled={!canEdit}
            />
            <Input
              label="Telegram Support URL"
              value={form.supportTelegramUrl}
              onChange={(e) => setForm((f) => ({ ...f, supportTelegramUrl: e.target.value }))}
              disabled={!canEdit}
            />
            <Input
              label="WhatsApp Support URL"
              value={form.supportWhatsappUrl ?? ''}
              onChange={(e) => setForm((f) => ({ ...f, supportWhatsappUrl: e.target.value }))}
              disabled={!canEdit}
            />
            <Input
              label="Default Payment Timeout (min)"
              type="number"
              value={String(form.defaultPaymentTimeoutMinutes)}
              onChange={(e) => setForm((f) => ({ ...f, defaultPaymentTimeoutMinutes: Number(e.target.value) || 15 }))}
              disabled={!canEdit}
            />
            <Input
              label="SMS Retention Days"
              type="number"
              value={String(form.smsRetentionDays)}
              onChange={(e) => setForm((f) => ({ ...f, smsRetentionDays: Number(e.target.value) || 90 }))}
              disabled={!canEdit}
            />
            <Input
              label="Log Retention Days"
              type="number"
              value={String(form.logRetentionDays ?? 90)}
              onChange={(e) => setForm((f) => ({ ...f, logRetentionDays: Number(e.target.value) || 90 }))}
              disabled={!canEdit}
            />
          </Card>
        )}

        {tab === 'smtp' && (
          <Card padding="lg" className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="SMTP Host"
                value={form.smtpHost ?? ''}
                onChange={(e) => setForm((f) => ({ ...f, smtpHost: e.target.value }))}
                disabled={!canEdit}
              />
              <Input
                label="SMTP Port"
                type="number"
                value={String(form.smtpPort ?? 587)}
                onChange={(e) => setForm((f) => ({ ...f, smtpPort: Number(e.target.value) || 587 }))}
                disabled={!canEdit}
              />
              <Input
                label="SMTP Username"
                value={form.smtpUser ?? ''}
                onChange={(e) => setForm((f) => ({ ...f, smtpUser: e.target.value }))}
                disabled={!canEdit}
              />
              <Input
                label="From Address"
                value={form.smtpFrom ?? ''}
                onChange={(e) => setForm((f) => ({ ...f, smtpFrom: e.target.value }))}
                disabled={!canEdit}
              />
              <Select
                label="File Storage Driver"
                value={form.storageDriver ?? 'local'}
                onChange={(e) => setForm((f) => ({ ...f, storageDriver: e.target.value as 'local' | 's3' }))}
                disabled={!canEdit}
                options={[
                  { value: 'local', label: 'Local Disk' },
                  { value: 's3', label: 'S3-Compatible Object Storage' },
                ]}
              />
              <Input
                label="Telegram Admin Chat ID"
                value={form.telegramAdminChatId ?? ''}
                onChange={(e) => setForm((f) => ({ ...f, telegramAdminChatId: e.target.value }))}
                disabled={!canEdit}
              />
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
              <div>
                <p className="text-sm font-bold">Telegram Bot Alerts</p>
                <p className="text-xs text-slate-500">Bot token is configured securely via server env vars.</p>
              </div>
              <Toggle checked={Boolean(form.telegramBotEnabled)} onChange={(v) => canEdit && setForm((f) => ({ ...f, telegramBotEnabled: v }))} />
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 flex flex-col sm:flex-row sm:items-end gap-3">
              <div className="flex-1">
                <Input
                  label="Send SMTP Test Email"
                  type="email"
                  value={smtpTestEmail}
                  onChange={(e) => setSmtpTestEmail(e.target.value)}
                  disabled={!canEdit}
                />
              </div>
              <Button
                type="button"
                variant="secondary"
                leftIcon={<Send className="h-4 w-4" />}
                onClick={handleSmtpTest}
                loading={testingSmtp}
                disabled={!canEdit}
              >
                Send Test
              </Button>
            </div>
          </Card>
        )}

        {tab === 'legal' && (
          <Card padding="lg" className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Terms Version (re-prompts on bump)"
                value={form.termsVersion ?? '1.0'}
                onChange={(e) => setForm((f) => ({ ...f, termsVersion: e.target.value }))}
                disabled={!canEdit}
              />
              <Input
                label="Privacy Policy Version"
                value={form.privacyVersion ?? '1.0'}
                onChange={(e) => setForm((f) => ({ ...f, privacyVersion: e.target.value }))}
                disabled={!canEdit}
              />
            </div>
            <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
              <div>
                <p className="text-sm font-bold">Maintenance Mode</p>
                <p className="text-xs text-slate-500">Show maintenance banner to guests while admins bypass.</p>
              </div>
              <Toggle checked={form.maintenanceMode} onChange={(v) => canEdit && setForm((f) => ({ ...f, maintenanceMode: v }))} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Maintenance Message</label>
              <textarea
                rows={3}
                value={form.maintenanceMessage ?? ''}
                onChange={(e) => setForm((f) => ({ ...f, maintenanceMessage: e.target.value }))}
                disabled={!canEdit}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm"
              />
            </div>
          </Card>
        )}

        {tab === 'flags' && (
          <Card padding="lg" className="space-y-3 divide-y divide-slate-100 dark:divide-slate-800">
            {[
              { key: 'featureInternationalTab', title: 'International / Binance Pay Tab', desc: 'Show international payment option on hosted checkout.' },
              { key: 'featureUpiTab', title: 'UPI Tab', desc: 'Enable experimental UPI tab for cross-border merchants.' },
              { key: 'featureAffiliates', title: 'Affiliate & Referral Program', desc: 'Allow merchants to earn referral commissions.' },
              { key: 'featureCoupons', title: 'Discount Coupons', desc: 'Allow coupon codes during plan checkout.' },
              { key: 'featureBlog', title: 'Public Blog', desc: 'Display blog articles and sitemap entries.' },
            ].map((flag) => (
              <div key={flag.key} className="flex items-center justify-between pt-3 first:pt-0">
                <div>
                  <p className="text-sm font-bold">{flag.title}</p>
                  <p className="text-xs text-slate-500">{flag.desc}</p>
                </div>
                <Toggle
                  checked={Boolean(form[flag.key as keyof SiteSettings])}
                  onChange={(v) => canEdit && setForm((f) => ({ ...f, [flag.key]: v }))}
                />
              </div>
            ))}
          </Card>
        )}

        {tab === 'custom' && (
          <Card padding="lg" className="space-y-4">
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
              Admin-only customization. Carefully review any JavaScript snippet before saving.
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Custom CSS</label>
              <textarea
                rows={5}
                value={form.customCss ?? ''}
                onChange={(e) => setForm((f) => ({ ...f, customCss: e.target.value }))}
                disabled={!canEdit}
                className="w-full font-mono text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-950 text-emerald-300 p-3"
                placeholder="/* custom overrides */"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Custom Footer JS</label>
              <textarea
                rows={5}
                value={form.customJs ?? ''}
                onChange={(e) => setForm((f) => ({ ...f, customJs: e.target.value }))}
                disabled={!canEdit}
                className="w-full font-mono text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-950 text-sky-300 p-3"
                placeholder="// analytics or widget snippet"
              />
            </div>
          </Card>
        )}

        {tab === 'danger' && (
          <Card padding="lg" className="border-rose-200 dark:border-rose-900 space-y-4">
            <h3 className="text-base font-bold text-rose-600 dark:text-rose-400">Reset Demo Data</h3>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Restores seeded users, plans, invoices, roles, audit logs, and settings in non-production / mock mode.
            </p>
            <Button
              type="button"
              variant="danger"
              leftIcon={<RotateCcw className="h-4 w-4" />}
              disabled={!canEdit}
              onClick={() => setResetOpen(true)}
            >
              Reset Demo Data
            </Button>
          </Card>
        )}

        {tab !== 'danger' && canEdit && (
          <div className="flex justify-end">
            <Button type="submit" leftIcon={<Save className="h-4 w-4" />}>
              Save Settings
            </Button>
          </div>
        )}
      </form>

      <ConfirmModal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={handleResetDemo}
        title="Reset all demo data?"
        description="Local mock database changes will be reverted to the initial seeded state."
        confirmLabel="Reset Now"
        destructive
      />
    </div>
  );
}
