import { useEffect, useState } from 'react';
import { Clock, MessageCircle, Save } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button, Card, Input, Toggle } from '../../components/ui';
import { userHasPermission } from '../../config/permissions';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { LiveChatSettings } from '../../types';

const DEFAULT_SETTINGS: LiveChatSettings = {
  enabled: true,
  telegramUrl: '',
  whatsappUrl: '',
  messengerUrl: '',
  onlineHours: 'Sat–Thu, 10:00 AM – 10:00 PM BST',
  offlineMessage: 'Our support team is offline right now. Leave a ticket or message us on Telegram.',
  showOnLanding: true,
  showOnDocs: true,
  showOnDashboard: true,
  showOnCheckout: false,
};

export function AdminLiveChatPage() {
  const user = useAppStore((s) => s.user);
  const canManage = userHasPermission(user, 'tickets.manage');

  const [form, setForm] = useState<LiveChatSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .adminGetLiveChatSettings()
      .then((res) => setForm({ ...DEFAULT_SETTINGS, ...res }))
      .catch(() => toast.error('Failed to load live chat settings'))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    if (!canManage) return;
    setSaving(true);
    try {
      const saved = await api.adminSaveLiveChatSettings(form, user?.name ?? 'Admin');
      setForm(saved);
      toast.success('Live chat settings saved');
    } catch {
      toast.error('Failed to save live chat settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Live Chat Settings</h1>
            <Badge tone={form.enabled ? 'green' : 'neutral'}>{form.enabled ? 'Enabled' : 'Disabled'}</Badge>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Configure the floating support bubble, chat channel links, online hours, and page-level visibility.
          </p>
        </div>
        {canManage && (
          <Button size="md" loading={saving} leftIcon={<Save className="h-4 w-4" />} onClick={handleSave}>
            Save Settings
          </Button>
        )}
      </div>

      {loading ? (
        <Card className="p-10 text-center text-sm text-slate-500">Loading live chat settings...</Card>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
          <div className="xl:col-span-2 space-y-6">
            <Card className="p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">Floating Support Bubble</h2>
                  <p className="text-xs text-slate-500 mt-0.5">Master toggle for the public and dashboard chat widget.</p>
                </div>
                <Toggle
                  checked={form.enabled}
                  onChange={(checked) => setForm({ ...form, enabled: checked })}
                  disabled={!canManage}
                />
              </div>

              <div className="grid grid-cols-1 gap-4">
                <Input
                  label="Telegram Support URL"
                  placeholder="https://t.me/paynest_support"
                  value={form.telegramUrl}
                  onChange={(e) => setForm({ ...form, telegramUrl: e.target.value })}
                  disabled={!canManage}
                />
                <Input
                  label="WhatsApp URL"
                  placeholder="https://wa.me/8801700000000"
                  value={form.whatsappUrl}
                  onChange={(e) => setForm({ ...form, whatsappUrl: e.target.value })}
                  disabled={!canManage}
                />
                <Input
                  label="Messenger URL"
                  placeholder="https://m.me/paynestbd"
                  value={form.messengerUrl}
                  onChange={(e) => setForm({ ...form, messengerUrl: e.target.value })}
                  disabled={!canManage}
                />
              </div>
            </Card>

            <Card className="p-5 sm:p-6 space-y-4">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Availability &amp; Messaging</h2>
              <Input
                label="Online Hours"
                leftIcon={<Clock className="h-4 w-4" />}
                value={form.onlineHours}
                onChange={(e) => setForm({ ...form, onlineHours: e.target.value })}
                disabled={!canManage}
              />
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                  Offline Fallback Message
                </label>
                <textarea
                  rows={3}
                  value={form.offlineMessage}
                  onChange={(e) => setForm({ ...form, offlineMessage: e.target.value })}
                  disabled={!canManage}
                  className="w-full rounded-2xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 px-4 py-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-4 focus:border-blue-500 focus:ring-blue-500/15 disabled:opacity-60"
                />
              </div>
            </Card>

            <Card className="p-5 sm:p-6 space-y-4">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Per-Page Visibility</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
                  <Toggle
                    checked={form.showOnLanding}
                    onChange={(checked) => setForm({ ...form, showOnLanding: checked })}
                    label="Show on Landing Page"
                    disabled={!canManage}
                  />
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
                  <Toggle
                    checked={form.showOnDocs}
                    onChange={(checked) => setForm({ ...form, showOnDocs: checked })}
                    label="Show on API Docs"
                    disabled={!canManage}
                  />
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
                  <Toggle
                    checked={form.showOnDashboard}
                    onChange={(checked) => setForm({ ...form, showOnDashboard: checked })}
                    label="Show on Merchant Dashboard"
                    disabled={!canManage}
                  />
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
                  <Toggle
                    checked={form.showOnCheckout}
                    onChange={(checked) => setForm({ ...form, showOnCheckout: checked })}
                    label="Show on Hosted Checkout"
                    disabled={!canManage}
                  />
                </div>
              </div>
            </Card>
          </div>

          {/* Live Widget Preview */}
          <Card className="p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Widget Preview</h2>
            <div className="rounded-2xl bg-slate-100 dark:bg-slate-950 p-4 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">PayNest Support</p>
                  <Badge tone={form.enabled ? 'green' : 'neutral'}>{form.enabled ? 'Online' : 'Hidden'}</Badge>
                </div>
                <p className="text-[11px] text-slate-500">{form.onlineHours || 'Custom hours'}</p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/70 p-2.5 rounded-xl">
                  {form.offlineMessage || 'We reply quickly during business hours.'}
                </p>
                <div className="space-y-1.5">
                  {form.telegramUrl && (
                    <div className="px-3 py-2 rounded-xl bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 text-xs font-semibold">
                      Telegram Support
                    </div>
                  )}
                  {form.whatsappUrl && (
                    <div className="px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                      WhatsApp Chat
                    </div>
                  )}
                  {form.messengerUrl && (
                    <div className="px-3 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-xs font-semibold">
                      Messenger
                    </div>
                  )}
                  {!form.telegramUrl && !form.whatsappUrl && !form.messengerUrl && (
                    <p className="text-[11px] text-slate-400">Add a channel URL to show quick-launch buttons.</p>
                  )}
                </div>
              </div>
              <div className="flex justify-end">
                <div className="h-11 w-11 rounded-full bg-indigo-600 text-white shadow-lg flex items-center justify-center">
                  <MessageCircle className="h-5 w-5" />
                </div>
              </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
