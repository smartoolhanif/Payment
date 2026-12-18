import React, { useCallback, useEffect, useState } from 'react';
import { Download, Plus, Power, RefreshCw, Smartphone, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  Badge,
  Button,
  Card,
  ConfirmModal,
  CopyBox,
  Input,
  Modal,
  SecretBox,
} from '../../components/ui';
import { useT } from '../../i18n';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { ApiErrorShape, AppRelease, Device } from '../../types';
import { formatTimeAgo } from '../../utils/format';

export function DevicesPage() {
  const { lang } = useT();
  const user = useAppStore((s) => s.user);
  const [devices, setDevices] = useState<Device[]>([]);
  const [release, setRelease] = useState<AppRelease | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [regenTarget, setRegenTarget] = useState<Device | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Device | null>(null);

  const loadData = useCallback(async () => {
    if (!user) return;
    const [devs, rel] = await Promise.all([api.getDevices(user.id), api.getAppRelease()]);
    setDevices(devs);
    setRelease(rel);
  }, [user]);

  useEffect(() => {
    loadData().catch(() => {});
  }, [loadData]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newName.trim()) return;
    try {
      await api.createDevice(user.id, newName.trim());
      toast.success('Device added');
      setNewName('');
      setAddOpen(false);
      loadData();
    } catch (err) {
      const apiErr = err as ApiErrorShape;
      toast.error(apiErr?.error?.message ?? 'Could not add device');
    }
  };

  const appDownloadLink = `${window.location.origin}${release?.downloadUrl ?? '/downloads/paynest-verify-v1.0.apk'}`;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">My Devices</h2>
          <Badge tone="blue">{devices.length}</Badge>
        </div>
        <Button variant="outline" size="md" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setAddOpen(true)}>
          Add new
        </Button>
      </div>

      {/* Device Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {devices.map((dev) => (
          <Card key={dev.id} padding="none" className="overflow-hidden">
            <div className="h-20 px-6 flex items-center justify-between pn-gradient-primary text-white">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-11 w-11 rounded-full bg-white/25 inline-flex items-center justify-center shrink-0">
                  <Smartphone className="h-5 w-5" />
                </div>
                <h3 className="text-base font-extrabold truncate">{dev.name}</h3>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Badge tone={dev.active ? 'green' : 'neutral'}>{dev.active ? 'Active' : 'Off'}</Badge>
                <Badge tone="cyan">{dev.smsCount} SMS</Badge>
              </div>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {dev.lastSeenAt
                  ? `Last seen ${formatTimeAgo(dev.lastSeenAt, lang)} · battery ${dev.batteryPct ?? '—'}% · ${dev.androidVersion ?? 'Android'}`
                  : 'No device connected yet'}
              </p>

              <SecretBox
                label="Device Key"
                value={dev.deviceKey}
                onRegenerate={() => setRegenTarget(dev)}
              />

              <div className="grid grid-cols-3 gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  leftIcon={<Power className="h-3.5 w-3.5" />}
                  onClick={async () => {
                    await api.updateDevice(dev.id, { active: !dev.active });
                    toast.success(dev.active ? 'Device turned off' : 'Device turned on');
                    loadData();
                  }}
                >
                  {dev.active ? 'Turn off' : 'Turn on'}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                  onClick={() => setRegenTarget(dev)}
                >
                  New key
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                  onClick={() => setDeleteTarget(dev)}
                >
                  Delete
                </Button>
              </div>
            </div>
          </Card>
        ))}
      </div>

      {/* App Setup Card */}
      <Card padding="lg" className="space-y-5">
        <div>
          <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">App Setup</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Follow these 4 steps on the Android phone that holds your MFS SIM card.
          </p>
        </div>

        <ol className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-slate-600 dark:text-slate-300">
          {[
            'Install the PayNest Verify app on the phone with the SIM card.',
            'Tap "Add new" above and copy your unique Device Key.',
            'Open the app, paste the Device Key, and tap Active.',
            'Keep SMS permission ON · Battery saver OFF · Xiaomi: Autostart ON.',
          ].map((step, i) => (
            <li key={step} className="flex items-start gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70">
              <span className="h-7 w-7 rounded-full pn-gradient-blue text-white text-xs font-extrabold inline-flex items-center justify-center shrink-0">
                {i + 1}
              </span>
              <span className="pt-0.5">{step}</span>
            </li>
          ))}
        </ol>

        <div className="flex flex-col sm:flex-row sm:items-center gap-4 pt-2">
          <Button
            size="lg"
            leftIcon={<Download className="h-4 w-4" />}
            onClick={() => toast.success(`APK v${release?.version ?? '1.0.0'} source is built in Phase 6 (/android-app).`)}
          >
            Download App
          </Button>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            v{release?.version ?? '1.0.0'} · {release?.sizeLabel ?? '0.4 MB'} · {release?.releasedAt ?? '2026-12-10'}
          </p>
        </div>

        <CopyBox label="App link (for another phone)" value={appDownloadLink} />
      </Card>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add New Device" maxWidth="sm">
        <form onSubmit={handleAdd} className="space-y-4">
          <Input
            label="Device Name"
            placeholder="e.g. Xiaomi Redmi Note 12 (SIM 1)"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="md" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="md">
              Add Device
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(regenTarget)}
        onClose={() => setRegenTarget(null)}
        onConfirm={async () => {
          if (!regenTarget) return;
          await api.regenerateDeviceKey(regenTarget.id);
          toast.success('Device Key regenerated');
          setRegenTarget(null);
          loadData();
        }}
        title="Generate a new Device Key?"
        description={`The Android app on "${regenTarget?.name}" will disconnect until you paste the new key.`}
        confirmLabel="Generate New Key"
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await api.deleteDevice(deleteTarget.id);
          toast.success('Device deleted');
          setDeleteTarget(null);
          loadData();
        }}
        title="Delete device?"
        description={`Remove "${deleteTarget?.name}" permanently from your account?`}
        confirmLabel="Delete"
      />
    </div>
  );
}
