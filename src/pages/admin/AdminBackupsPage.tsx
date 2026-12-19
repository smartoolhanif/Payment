import { useCallback, useEffect, useState } from 'react';
import { Database, Download, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  Badge,
  Button,
  Card,
  ConfirmModal,
  Input,
  TableWrap,
  Td,
  Th,
} from '../../components/ui';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { BackupRecord } from '../../types';
import { formatShortDate } from '../../utils/format';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AdminBackupsPage() {
  const user = useAppStore((s) => s.user);
  const [items, setItems] = useState<BackupRecord[]>([]);
  const [note, setNote] = useState('');
  const [retentionCount, setRetentionCount] = useState(14);
  const [creating, setCreating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<BackupRecord | null>(null);

  const load = useCallback(async () => {
    const res = await api.adminGetBackups();
    setItems(res);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const triggerDownload = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename.endsWith('.json') ? filename : `${filename}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateBackup = async () => {
    if (!user) return;
    setCreating(true);
    try {
      const res = await api.adminCreateBackup(note, user.name);
      triggerDownload(res.backup.filename, res.jsonDump);
      setNote('');
      toast.success(`Backup ${res.backup.filename} created & downloaded.`);
      await load();
    } finally {
      setCreating(false);
    }
  };

  const handleDownloadExisting = async (b: BackupRecord) => {
    const dump = await api.adminExportBackupJson();
    triggerDownload(b.filename, dump);
    toast.success(`Downloaded ${b.filename}.`);
  };

  const handleDeleteConfirm = async () => {
    if (!user || !deleteTarget) return;
    await api.adminDeleteBackup(deleteTarget.id, user.name);
    toast.success(`Deleted backup ${deleteTarget.filename}.`);
    setDeleteTarget(null);
    await load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Backups</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Create manual SQLite/JSON database snapshots, review automated retention, and follow restore procedures.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card padding="md" className="lg:col-span-7 space-y-4">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-indigo-600" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Create Manual Backup</h2>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 items-end">
            <div className="flex-1 w-full">
              <Input
                label="Backup Note"
                placeholder="e.g. Before plan pricing update"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
            <div className="w-full sm:w-32">
              <Input
                label="Retention"
                type="number"
                value={String(retentionCount)}
                onChange={(e) => setRetentionCount(Math.max(3, Number(e.target.value) || 14))}
              />
            </div>
            <Button size="md" loading={creating} onClick={handleCreateBackup}>
              <Plus className="h-4 w-4 mr-1" />
              Backup Now
            </Button>
          </div>
        </Card>

        <Card padding="md" className="lg:col-span-5 space-y-2">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Restore Instructions</h2>
          <ol className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 list-decimal list-inside">
            <li>Stop the backend process cleanly.</li>
            <li>Copy your downloaded backup file to <code className="font-mono text-[11px]">/backend/data/paynest.sqlite</code>.</li>
            <li>Set permissions <code className="font-mono text-[11px]">chmod 600 paynest.sqlite</code>.</li>
            <li>Restart the server and verify counts in System Health.</li>
          </ol>
        </Card>
      </div>

      <Card padding="none">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Backup History</h2>
          <span className="text-xs text-slate-500">Keeping latest {retentionCount} snapshots</span>
        </div>
        <TableWrap>
          <thead>
            <tr>
              <Th>Filename</Th>
              <Th>Source</Th>
              <Th>Size</Th>
              <Th>Created By</Th>
              <Th>Date</Th>
              <Th>Actions</Th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <Td colSpan={6} className="text-center py-8 text-sm text-slate-500">No backups recorded yet.</Td>
              </tr>
            ) : (
              items.map((b) => (
                <tr key={b.id}>
                  <Td>
                    <p className="font-mono text-xs font-semibold text-slate-900 dark:text-white">{b.filename}</p>
                    <p className="text-[11px] text-slate-400">{b.note}</p>
                  </Td>
                  <Td>
                    <Badge tone={b.source === 'scheduled' ? 'blue' : 'purple'} className="capitalize">
                      {b.source}
                    </Badge>
                  </Td>
                  <Td className="text-xs tabular-nums">{formatBytes(b.sizeBytes)}</Td>
                  <Td className="text-xs">{b.createdBy}</Td>
                  <Td className="text-xs text-slate-500">{formatShortDate(b.createdAt)}</Td>
                  <Td>
                    <div className="flex items-center gap-1.5">
                      <Button variant="outline" size="sm" onClick={() => handleDownloadExisting(b)} title="Download">
                        <Download className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => setDeleteTarget(b)} title="Delete backup">
                        <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                      </Button>
                    </div>
                  </Td>
                </tr>
              ))
            )}
          </tbody>
        </TableWrap>
      </Card>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteConfirm}
        title="Delete Backup Snapshot?"
        description={`Are you sure you want to permanently remove "${deleteTarget?.filename ?? ''}" from backup history?`}
        confirmLabel="Delete"
        destructive
      />
    </div>
  );
}
