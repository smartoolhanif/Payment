import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RefreshCcw, Save, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  Button,
  Card,
  ConfirmModal,
  Input,
  Select,
  Toggle,
} from '../../components/ui';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { ApiErrorShape } from '../../types';

export function SettingsPage() {
  const navigate = useNavigate();
  const user = useAppStore((s) => s.user);
  const setUser = useAppStore((s) => s.setUser);
  const logout = useAppStore((s) => s.logout);
  const lang = useAppStore((s) => s.lang);
  const setLang = useAppStore((s) => s.setLang);
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);

  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [timeoutMin, setTimeoutMin] = useState(String(user?.defaultTimeoutMinutes ?? 15));
  const [ipList, setIpList] = useState((user?.apiIpAllowList ?? []).join(', '));
  const [telegramChatId, setTelegramChatId] = useState(user?.telegramChatId ?? '');
  const [notifyEmail, setNotifyEmail] = useState(user?.notifyEmail ?? true);
  const [notifyTelegram, setNotifyTelegram] = useState(user?.notifyTelegram ?? false);
  const [twoFactor, setTwoFactor] = useState(user?.twoFactorEnabled ?? false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const updated = await api.updateProfile(user.id, {
      name: name.trim(),
      phone: phone.trim(),
      defaultTimeoutMinutes: Number(timeoutMin) || 15,
      apiIpAllowList: ipList
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      telegramChatId: telegramChatId.trim(),
      notifyEmail,
      notifyTelegram,
      twoFactorEnabled: twoFactor,
    });
    setUser(updated);
    toast.success('Settings saved');
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (newPassword.length < 6) {
      toast.error('New password must be at least 6 characters.');
      return;
    }
    try {
      await api.changePassword(user.id, currentPassword, newPassword);
      toast.success('Password updated');
      setCurrentPassword('');
      setNewPassword('');
    } catch (err) {
      const apiErr = err as ApiErrorShape;
      toast.error(apiErr?.error?.message ?? 'Could not change password');
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <Card padding="lg">
        <h3 className="text-lg font-extrabold text-slate-900 dark:text-white mb-4">Profile & Preferences</h3>
        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="Full Name" value={name} onChange={(e) => setName(e.target.value)} />
            <Input label="Phone Number" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <Select
              label="Language"
              value={lang}
              onChange={(e) => setLang(e.target.value as 'bn' | 'en')}
              options={[
                { value: 'bn', label: 'বাংলা (Bangla)' },
                { value: 'en', label: 'English' },
              ]}
            />
            <Select
              label="Theme"
              value={theme}
              onChange={(e) => setTheme(e.target.value as 'light' | 'dark')}
              options={[
                { value: 'light', label: 'Light Mode' },
                { value: 'dark', label: 'Dark Mode' },
              ]}
            />
            <Input
              label="Default Payment Timeout (minutes)"
              type="number"
              min={5}
              max={60}
              value={timeoutMin}
              onChange={(e) => setTimeoutMin(e.target.value)}
            />
            <Input
              label="Telegram Chat ID"
              placeholder="e.g. 583920144"
              value={telegramChatId}
              onChange={(e) => setTelegramChatId(e.target.value)}
            />
          </div>
          <Input
            label="API IP Allow-list (comma-separated)"
            placeholder="e.g. 103.42.12.5, 198.51.100.10"
            value={ipList}
            onChange={(e) => setIpList(e.target.value)}
          />

          <div className="pt-2 space-y-3 divide-y divide-slate-100 dark:divide-slate-800">
            <div className="flex items-center justify-between pt-2">
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">Two-Factor Authentication (2FA)</p>
                <p className="text-xs text-slate-500">Protect dashboard logins with a TOTP authenticator app.</p>
              </div>
              <Toggle checked={twoFactor} onChange={setTwoFactor} label="Toggle 2FA" />
            </div>
            <div className="flex items-center justify-between pt-3">
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">Email notifications</p>
                <p className="text-xs text-slate-500">Receive daily summaries and security alerts.</p>
              </div>
              <Toggle checked={notifyEmail} onChange={setNotifyEmail} label="Toggle Email Notifications" />
            </div>
            <div className="flex items-center justify-between pt-3">
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">Telegram notifications</p>
                <p className="text-xs text-slate-500">Instant payment verified alerts on Telegram.</p>
              </div>
              <Toggle checked={notifyTelegram} onChange={setNotifyTelegram} label="Toggle Telegram Notifications" />
            </div>
          </div>

          <Button type="submit" leftIcon={<Save className="h-4 w-4" />}>
            Save Settings
          </Button>
        </form>
      </Card>

      <Card padding="lg">
        <h3 className="text-lg font-extrabold text-slate-900 dark:text-white mb-4">Change Password</h3>
        <form onSubmit={handlePasswordChange} className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
          <Input
            label="Current Password"
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
          />
          <Input
            label="New Password"
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
          <div className="sm:col-span-2">
            <Button type="submit" variant="secondary" size="md">
              Update Password
            </Button>
          </div>
        </form>
      </Card>

      <Card padding="lg" className="border-rose-200 dark:border-rose-900/70 space-y-4">
        <h3 className="text-lg font-extrabold text-rose-600 dark:text-rose-400">Danger Zone</h3>
        <div className="flex flex-wrap gap-3">
          <Button
            variant="outline"
            size="md"
            leftIcon={<RefreshCcw className="h-4 w-4" />}
            onClick={async () => {
              await api.resetDemoData();
              toast.success('Demo mock data restored to defaults.');
            }}
          >
            Reset Demo Data
          </Button>
          <Button
            variant="danger"
            size="md"
            leftIcon={<Trash2 className="h-4 w-4" />}
            onClick={() => setDeleteOpen(true)}
          >
            Delete Account
          </Button>
        </div>
      </Card>

      <ConfirmModal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => {
          setDeleteOpen(false);
          logout();
          toast.success('Account session cleared.');
          navigate('/');
        }}
        title="Delete account?"
        description="This will remove your active merchant session. In production backend mode, all account records will be erased."
        confirmLabel="Delete Account"
      />
    </div>
  );
}
