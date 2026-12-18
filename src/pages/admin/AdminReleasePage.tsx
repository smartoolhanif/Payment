import React, { useEffect, useState } from 'react';
import { Save, Smartphone } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, Card, Input, Toggle } from '../../components/ui';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { AppRelease } from '../../types';

export function AdminReleasePage() {
  const user = useAppStore((s) => s.user);
  const [release, setRelease] = useState<AppRelease>({
    version: '1.0.0',
    minVersion: '1.0.0',
    sizeLabel: '0.4 MB',
    releasedAt: '2026-12-10',
    changelog: '',
    mandatory: false,
    downloadUrl: '/downloads/paynest-verify-v1.0.apk',
  });

  useEffect(() => {
    api.getAppRelease().then(setRelease).catch(() => {});
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    await api.adminUpdateAppRelease(release, user.name);
    toast.success(`Published release metadata v${release.version}`);
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex items-center gap-3">
        <div className="h-11 w-11 rounded-2xl pn-gradient-blue text-white inline-flex items-center justify-center">
          <Smartphone className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Android App Release</h1>
          <p className="text-sm text-slate-500">Metadata served to /device/config and the Devices App Setup card.</p>
        </div>
      </div>

      <Card padding="lg">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="Version" value={release.version} onChange={(e) => setRelease((r) => ({ ...r, version: e.target.value }))} />
            <Input label="Minimum Required Version" value={release.minVersion} onChange={(e) => setRelease((r) => ({ ...r, minVersion: e.target.value }))} />
            <Input label="APK Size Label" value={release.sizeLabel} onChange={(e) => setRelease((r) => ({ ...r, sizeLabel: e.target.value }))} />
            <Input label="Release Date" type="date" value={release.releasedAt} onChange={(e) => setRelease((r) => ({ ...r, releasedAt: e.target.value }))} />
          </div>
          <Input label="Download URL" value={release.downloadUrl} onChange={(e) => setRelease((r) => ({ ...r, downloadUrl: e.target.value }))} />
          <div>
            <label className="block text-sm font-medium mb-1.5">Changelog</label>
            <textarea
              rows={3}
              value={release.changelog}
              onChange={(e) => setRelease((r) => ({ ...r, changelog: e.target.value }))}
              className="w-full p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
          </div>
          <div className="flex items-center justify-between py-2">
            <div>
              <p className="text-sm font-bold">Force update (mandatory)</p>
              <p className="text-xs text-slate-500">Prompts Android app users to upgrade before syncing.</p>
            </div>
            <Toggle checked={release.mandatory} onChange={(v) => setRelease((r) => ({ ...r, mandatory: v }))} />
          </div>
          <Button type="submit" leftIcon={<Save className="h-4 w-4" />}>
            Save Release Metadata
          </Button>
        </form>
      </Card>
    </div>
  );
}
