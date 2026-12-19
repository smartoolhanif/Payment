import { useCallback, useEffect, useMemo, useState } from 'react';
import { Ban, Download, History } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button, Card, ConfirmModal, Input, Select, TableWrap, Td, Th } from '../../components/ui';
import { userHasPermission } from '../../config/permissions';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { LoginHistoryItem } from '../../types';
import { downloadCsv } from '../../utils/csv';
import { formatDateTime } from '../../utils/format';

export function AdminLoginHistoryPage() {
  const user = useAppStore((s) => s.user);
  const canBlock = userHasPermission(user, 'blocklist.manage');

  const [items, setItems] = useState<LoginHistoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [page, setPage] = useState(1);
  const [blockTarget, setBlockTarget] = useState<LoginHistoryItem | null>(null);
  const [blocking, setBlocking] = useState(false);
  const pageSize = 20;

  const load = useCallback(async () => {
    const res = await api.adminQueryLoginHistory({ q, status, page, pageSize });
    setItems(res.items);
    setTotal(res.total);
  }, [q, status, page]);

  useEffect(() => {
    load().catch(() => toast.error('Failed to load login history'));
  }, [load]);

  const filteredItems = useMemo(() => {
    if (!roleFilter) return items;
    if (roleFilter === 'admin') return items.filter((x) => x.role === 'admin' || x.role === 'super_admin');
    return items.filter((x) => x.role === 'user');
  }, [items, roleFilter]);

  const successCount = filteredItems.filter((x) => x.status === 'success').length;
  const failedCount = filteredItems.filter((x) => x.status === 'failed').length;
  const blockedCount = filteredItems.filter((x) => x.status === 'blocked').length;

  const handleExport = async () => {
    const all = await api.adminQueryLoginHistory({ q, status, page: 1, pageSize: 500 });
    downloadCsv(
      'login-history.csv',
      ['Timestamp', 'Email', 'Role', 'IP Address', 'Device', 'Location', 'Status', 'Reason'],
      all.items.map((x) => [x.createdAt, x.email, x.role, x.ipAddress, x.device, x.location, x.status, x.reason ?? '']),
    );
    toast.success('Login history CSV exported');
  };

  const handleBlockIp = async () => {
    if (!blockTarget) return;
    setBlocking(true);
    try {
      await api.adminSaveBlocklistEntry(
        {
          type: 'ip',
          value: blockTarget.ipAddress,
          reason: `Blocked from login history (${blockTarget.email} · ${blockTarget.status})`,
          active: true,
        },
        user?.name ?? 'Admin',
      );
      toast.success(`IP ${blockTarget.ipAddress} added to blocklist`);
      setBlockTarget(null);
    } catch {
      toast.error('Could not block IP');
    } finally {
      setBlocking(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <History className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            Login History
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Track successful, failed, and blocked sign-in attempts across admins and merchants with one-click IP blocking.
          </p>
        </div>
        <Button variant="secondary" size="sm" leftIcon={<Download className="h-4 w-4" />} onClick={handleExport}>
          Export CSV
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500">Successful (this page)</p>
          <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">{successCount}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500">Failed Attempts</p>
          <p className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-1 tabular-nums">{failedCount}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500">Blocked Attempts</p>
          <p className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-1 tabular-nums">{blockedCount}</p>
        </Card>
      </div>

      <Card padding="none" className="overflow-hidden">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input
            placeholder="Search email, IP address, device, or location..."
            value={q}
            onChange={(e) => { setQ(e.target.value); setPage(1); }}
          />
          <Select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            options={[
              { value: '', label: 'All Account Types' },
              { value: 'admin', label: 'Admins & Staff' },
              { value: 'user', label: 'Merchants Only' },
            ]}
          />
          <Select
            value={status}
            onChange={(e) => { setStatus(e.target.value); setPage(1); }}
            options={[
              { value: '', label: 'All Statuses' },
              { value: 'success', label: 'Success' },
              { value: 'failed', label: 'Failed' },
              { value: 'blocked', label: 'Blocked' },
            ]}
          />
        </div>

        <TableWrap>
          <thead>
            <tr>
              <Th>Timestamp</Th>
              <Th>Account</Th>
              <Th>IP Address</Th>
              <Th>Device</Th>
              <Th>Location</Th>
              <Th>Status</Th>
              <Th className="text-right">Action</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredItems.length === 0 ? (
              <tr>
                <Td colSpan={7} className="text-center py-8 text-slate-500">No login records found.</Td>
              </tr>
            ) : (
              filteredItems.map((item) => (
                <tr key={item.id}>
                  <Td className="text-xs text-slate-500 whitespace-nowrap">{formatDateTime(item.createdAt)}</Td>
                  <Td>
                    <p className="font-semibold text-sm">{item.email}</p>
                    <p className="text-[11px] text-slate-400 uppercase">{item.role}</p>
                  </Td>
                  <Td className="font-mono text-xs">{item.ipAddress}</Td>
                  <Td className="text-xs text-slate-500 max-w-xs truncate">{item.device}</Td>
                  <Td className="text-xs text-slate-500">{item.location}</Td>
                  <Td>
                    <Badge tone={item.status === 'success' ? 'green' : item.status === 'blocked' ? 'red' : 'orange'}>
                      {item.status}{item.reason ? ` · ${item.reason}` : ''}
                    </Badge>
                  </Td>
                  <Td className="text-right">
                    {canBlock && item.ipAddress && item.ipAddress !== 'unknown' && (
                      <Button
                        size="sm"
                        variant="outline"
                        leftIcon={<Ban className="h-3.5 w-3.5 text-rose-500" />}
                        onClick={() => setBlockTarget(item)}
                      >
                        Block IP
                      </Button>
                    )}
                  </Td>
                </tr>
              ))
            )}
          </tbody>
        </TableWrap>

        <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
          <span>Showing {filteredItems.length} of {total} events</span>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Prev</Button>
            <span>Page {page} / {totalPages}</span>
            <Button size="sm" variant="secondary" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
          </div>
        </div>
      </Card>

      <ConfirmModal
        open={Boolean(blockTarget)}
        onClose={() => setBlockTarget(null)}
        onConfirm={handleBlockIp}
        loading={blocking}
        destructive
        title={`Block IP ${blockTarget?.ipAddress ?? ''}?`}
        description="This IP will be added to the global blocklist and blocked from login, registration, and checkout."
        confirmLabel="Block IP"
      />
    </div>
  );
}
