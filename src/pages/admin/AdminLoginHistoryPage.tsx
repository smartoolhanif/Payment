import { useCallback, useEffect, useState } from 'react';
import { Download, History } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button, Card, Input, Select, TableWrap, Td, Th } from '../../components/ui';
import { api } from '../../services/api';
import type { LoginHistoryItem } from '../../types';
import { downloadCsv } from '../../utils/csv';
import { formatShortDate } from '../../utils/format';

export function AdminLoginHistoryPage() {
  const [items, setItems] = useState<LoginHistoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const load = useCallback(async () => {
    const res = await api.adminQueryLoginHistory({ q, status, page, pageSize });
    setItems(res.items);
    setTotal(res.total);
  }, [q, status, page]);

  useEffect(() => {
    load().catch(() => toast.error('Failed to load login history'));
  }, [load]);

  const handleExport = async () => {
    const all = await api.adminQueryLoginHistory({ q, status, page: 1, pageSize: 500 });
    downloadCsv(
      'login-history.csv',
      ['Timestamp', 'Email', 'Role', 'IP Address', 'Device', 'Location', 'Status', 'Reason'],
      all.items.map((x) => [x.createdAt, x.email, x.role, x.ipAddress, x.device, x.location, x.status, x.reason ?? '']),
    );
    toast.success('Login history CSV exported');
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
            Track successful, failed, and blocked sign-in attempts across admins and merchants.
          </p>
        </div>
        <Button variant="secondary" size="sm" leftIcon={<Download className="h-4 w-4" />} onClick={handleExport}>
          Export CSV
        </Button>
      </div>

      <Card padding="none" className="overflow-hidden">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row gap-3">
          <div className="flex-1">
            <Input
              placeholder="Search email, IP address, device, or location..."
              value={q}
              onChange={(e) => { setQ(e.target.value); setPage(1); }}
            />
          </div>
          <div className="w-full sm:w-48">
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
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.length === 0 ? (
              <tr>
                <Td colSpan={6} className="text-center py-8 text-slate-500">No login records found.</Td>
              </tr>
            ) : (
              items.map((item) => (
                <tr key={item.id}>
                  <Td className="text-xs text-slate-500 whitespace-nowrap">{formatShortDate(item.createdAt)}</Td>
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
                </tr>
              ))
            )}
          </tbody>
        </TableWrap>

        <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
          <span>Showing {items.length} of {total} events</span>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Prev</Button>
            <span>Page {page} / {totalPages}</span>
            <Button size="sm" variant="secondary" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
