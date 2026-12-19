import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Battery,
  Download,
  KeyRound,
  Power,
  RefreshCw,
  Search,
  Smartphone,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  Badge,
  Button,
  Card,
  ConfirmModal,
  Input,
  Select,
  StatCard,
  TableWrap,
  Td,
  Th,
} from '../../components/ui';
import { userHasPermission } from '../../config/permissions';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { AdminDeviceRow } from '../../types';
import { formatShortDate } from '../../utils/format';

export function AdminDevicesMonitorPage() {
  const user = useAppStore((s) => s.user);
  const canManage = userHasPermission(user, 'devices.manage');

  const [items, setItems] = useState<AdminDeviceRow[]>([]);
  const [total, setTotal] = useState(0);
  const [onlineCount, setOnlineCount] = useState(0);
  const [offlineCount, setOfflineCount] = useState(0);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [offlineThresholdMin, setOfflineThresholdMin] = useState(30);
  const [rotateTarget, setRotateTarget] = useState<AdminDeviceRow | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.adminQueryDevices({ q, status, page, pageSize: 15 });
      setItems(res.items);
      setTotal(res.total);
      setOnlineCount(res.onlineCount);
      setOfflineCount(res.offlineCount);
    } finally {
      setLoading(false);
    }
  }, [q, status, page]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const handleToggle = async (d: AdminDeviceRow) => {
    if (!user) return;
    try {
      await api.adminToggleDevice(d.id, user.name);
      toast.success(`${d.name} ${d.active ? 'disabled' : 'enabled'}.`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to toggle device.');
    }
  };

  const handleRotateConfirm = async () => {
    if (!user || !rotateTarget) return;
    try {
      await api.adminRotateDeviceKey(rotateTarget.id, user.name);
      toast.success(`Rotated API key & secret for ${rotateTarget.name}.`);
      setRotateTarget(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Key rotation failed.');
    }
  };

  const exportCsv = () => {
    const header = ['Device', 'Owner', 'Email', 'Status', 'Battery %', 'App Version', 'SMS Today', 'Queue', 'Last Seen'];
    const rows = items.map((d) => [
      d.name,
      d.ownerName,
      d.ownerEmail,
      d.online ? 'online' : 'offline',
      String(d.batteryPct ?? ''),
      d.appVersion ?? '',
      String(d.smsToday),
      String(d.queueSize),
      d.lastSeenAt ?? '',
    ]);
    const csv = [header, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `paynest-devices-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Exported devices CSV.');
  };

  const offlineAlerts = items.filter((d) => !d.online && d.offlineMinutes >= offlineThresholdMin).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Devices Monitor</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Global health, battery, queue depth, and remote controls for all merchant Android relays.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => load()} loading={loading}>
            <RefreshCw className="h-4 w-4 mr-1" />
            Refresh
          </Button>
          <Button size="sm" onClick={exportCsv}>
            <Download className="h-4 w-4 mr-1.5" />
            CSV
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Online Devices" value={String(onlineCount)} caption="Heartbeats healthy" gradient="green" icon={<Smartphone className="h-5 w-5" />} />
        <StatCard label="Offline Devices" value={String(offlineCount)} caption={`Alert threshold: >${offlineThresholdMin}m`} gradient="orange" icon={<AlertTriangle className="h-5 w-5" />} />
        <StatCard label="Offline Alerts" value={String(offlineAlerts)} caption="Exceeding silence threshold" gradient="red" icon={<AlertTriangle className="h-5 w-5" />} />
      </div>

      <Card padding="md" className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
        <div className="md:col-span-2 relative">
          <Input
            label="Search"
            placeholder="Device name, owner, email, key, version..."
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
          <Search className="h-4 w-4 text-slate-400 absolute right-3 top-9 pointer-events-none" />
        </div>
        <Select
          label="Status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          options={[
            { value: '', label: 'All statuses' },
            { value: 'online', label: 'Online only' },
            { value: 'offline', label: 'Offline only' },
          ]}
        />
        <Input
          label="Offline Alert (min)"
          type="number"
          value={String(offlineThresholdMin)}
          onChange={(e) => setOfflineThresholdMin(Math.max(5, Number(e.target.value) || 30))}
        />
      </Card>

      <Card padding="none">
        <TableWrap>
          <thead>
            <tr>
              <Th>Device / Owner</Th>
              <Th>Status</Th>
              <Th>Battery</Th>
              <Th>App Ver</Th>
              <Th>SMS / Queue</Th>
              <Th>Last Seen</Th>
              <Th>Actions</Th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <Td colSpan={7} className="text-center py-8 text-sm text-slate-500">
                  No matching devices found.
                </Td>
              </tr>
            ) : (
              items.map((d) => {
                const isAlert = !d.online && d.offlineMinutes >= offlineThresholdMin;
                return (
                  <tr key={d.id}>
                    <Td>
                      <div className="flex items-center gap-2">
                        <p className="font-semibold text-xs text-slate-900 dark:text-white">{d.name}</p>
                        {!d.active && <Badge tone="red">Disabled</Badge>}
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {d.ownerName} · {d.ownerEmail}
                      </p>
                    </Td>
                    <Td>
                      <div className="flex items-center gap-1.5">
                        <Badge tone={d.online ? 'green' : isAlert ? 'red' : 'orange'}>
                          {d.online ? 'Online' : `Offline (${d.offlineMinutes}m)`}
                        </Badge>
                      </div>
                    </Td>
                    <Td>
                      <span className="inline-flex items-center gap-1 text-xs tabular-nums">
                        <Battery className={`h-3.5 w-3.5 ${(d.batteryPct ?? 100) < 25 ? 'text-rose-500' : 'text-emerald-500'}`} />
                        {d.batteryPct ?? '—'}%
                      </span>
                    </Td>
                    <Td>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs">{d.appVersion ?? '—'}</span>
                        {d.forceUpdate && <Badge tone="orange">Update req</Badge>}
                      </div>
                    </Td>
                    <Td className="text-xs tabular-nums">
                      <span>{d.smsToday} SMS</span>
                      <span className="text-slate-400"> · Q:{d.queueSize}</span>
                    </Td>
                    <Td className="text-xs text-slate-500">
                      {d.lastSeenAt ? formatShortDate(d.lastSeenAt) : 'Never'}
                    </Td>
                    <Td>
                      {canManage ? (
                        <div className="flex items-center gap-1.5">
                          <Button variant="outline" size="sm" onClick={() => handleToggle(d)} title={d.active ? 'Disable device' : 'Enable device'}>
                            <Power className="h-3.5 w-3.5" />
                          </Button>
                          <Button variant="outline" size="sm" onClick={() => setRotateTarget(d)} title="Rotate device key">
                            <KeyRound className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Read-only</span>
                      )}
                    </Td>
                  </tr>
                );
              })
            )}
          </tbody>
        </TableWrap>
        <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
          <span>{total} devices total</span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Prev</Button>
            <Button variant="outline" size="sm" disabled={page * 15 >= total} onClick={() => setPage((p) => p + 1)}>Next</Button>
          </div>
        </div>
      </Card>

      <ConfirmModal
        open={Boolean(rotateTarget)}
        onClose={() => setRotateTarget(null)}
        onConfirm={handleRotateConfirm}
        title="Rotate Device Keys?"
        description={`This will immediately invalidate the existing HMAC key & secret for "${rotateTarget?.name ?? ''}". The merchant will need to re-pair the Android app.`}
        confirmLabel="Rotate Keys"
        destructive
      />
    </div>
  );
}
