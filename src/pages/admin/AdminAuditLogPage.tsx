import { useCallback, useEffect, useState } from 'react';
import { Activity, ArrowUpDown, Download, Eye } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button, Card, Input, Modal, Select, TableWrap, Td, Th } from '../../components/ui';
import { api } from '../../services/api';
import type { AuditLog } from '../../types';
import { downloadCsv } from '../../utils/csv';
import { formatShortDate } from '../../utils/format';

function prettyJson(raw?: string | null): string {
  if (!raw) return '—';
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

export function AdminAuditLogPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [total, setTotal] = useState(0);
  const [q, setQ] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sort, setSort] = useState<'createdAt' | 'actor' | 'action' | 'target'>('createdAt');
  const [dir, setDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const pageSize = 15;
  const [diffLog, setDiffLog] = useState<AuditLog | null>(null);

  const load = useCallback(async () => {
    const res = await api.adminQueryAuditLogs({ q, action: actionFilter, from, to, sort, dir, page, pageSize });
    setLogs(res.items);
    setTotal(res.total);
  }, [q, actionFilter, from, to, sort, dir, page]);

  useEffect(() => {
    load().catch(() => toast.error('Failed to load audit logs'));
  }, [load]);

  const toggleSort = (col: 'createdAt' | 'actor' | 'action' | 'target') => {
    if (sort === col) {
      setDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSort(col);
      setDir('asc');
    }
    setPage(1);
  };

  const handleExport = async () => {
    const all = await api.adminQueryAuditLogs({ q, action: actionFilter, from, to, sort, dir, page: 1, pageSize: 500 });
    downloadCsv(
      'audit-logs.csv',
      ['ID', 'Timestamp', 'Actor', 'Role', 'Action', 'Target', 'IP Address', 'Before', 'After'],
      all.items.map((l) => [l.id, l.createdAt, l.actor, l.actorRole ?? '', l.action, l.target, l.ipAddress ?? '', l.beforeJson ?? '', l.afterJson ?? '']),
    );
    toast.success('Audit log CSV exported');
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Activity className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            Audit Logs
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Immutable history of sensitive platform actions with before/after JSON diffs.
          </p>
        </div>
        <Button variant="secondary" size="sm" leftIcon={<Download className="h-4 w-4" />} onClick={handleExport}>
          Export CSV
        </Button>
      </div>

      <Card padding="none" className="overflow-hidden">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <Input
            placeholder="Search actor, action, target..."
            value={q}
            onChange={(e) => { setQ(e.target.value); setPage(1); }}
          />
          <Select
            value={actionFilter}
            onChange={(e) => { setActionFilter(e.target.value); setPage(1); }}
            options={[
              { value: '', label: 'All Actions' },
              { value: 'settings.update', label: 'settings.update' },
              { value: 'role.create', label: 'role.create' },
              { value: 'role.update', label: 'role.update' },
              { value: 'admin.create', label: 'admin.create' },
              { value: 'admin.update', label: 'admin.update' },
              { value: 'blocked.trx.add', label: 'blocked.trx.add' },
              { value: 'parser.rule.update', label: 'parser.rule.update' },
              { value: 'admin.plan_order.approved', label: 'admin.plan_order.approved' },
            ]}
          />
          <Input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} />
          <Input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} />
        </div>

        <TableWrap>
          <thead>
            <tr>
              <Th>
                <button type="button" onClick={() => toggleSort('createdAt')} className="inline-flex items-center gap-1 cursor-pointer">
                  Timestamp <ArrowUpDown className="h-3 w-3" />
                </button>
              </Th>
              <Th>
                <button type="button" onClick={() => toggleSort('actor')} className="inline-flex items-center gap-1 cursor-pointer">
                  Actor <ArrowUpDown className="h-3 w-3" />
                </button>
              </Th>
              <Th>
                <button type="button" onClick={() => toggleSort('action')} className="inline-flex items-center gap-1 cursor-pointer">
                  Action <ArrowUpDown className="h-3 w-3" />
                </button>
              </Th>
              <Th>
                <button type="button" onClick={() => toggleSort('target')} className="inline-flex items-center gap-1 cursor-pointer">
                  Target <ArrowUpDown className="h-3 w-3" />
                </button>
              </Th>
              <Th>IP</Th>
              <Th>Diff</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {logs.length === 0 ? (
              <tr>
                <Td colSpan={6} className="text-center py-8 text-slate-500">No audit entries matched your filters.</Td>
              </tr>
            ) : (
              logs.map((log) => (
                <tr key={log.id}>
                  <Td className="text-xs text-slate-500 whitespace-nowrap">{formatShortDate(log.createdAt)}</Td>
                  <Td>
                    <p className="font-semibold text-sm">{log.actor}</p>
                    {log.actorRole && <Badge tone="neutral" className="mt-0.5 text-[10px] py-0 px-2">{log.actorRole}</Badge>}
                  </Td>
                  <Td className="font-mono text-xs text-indigo-600 dark:text-cyan-400">{log.action}</Td>
                  <Td className="font-mono text-xs max-w-xs truncate">{log.target}</Td>
                  <Td className="font-mono text-xs text-slate-500">{log.ipAddress ?? '—'}</Td>
                  <Td>
                    {log.beforeJson || log.afterJson ? (
                      <Button size="sm" variant="secondary" leftIcon={<Eye className="h-3.5 w-3.5" />} onClick={() => setDiffLog(log)}>
                        View
                      </Button>
                    ) : (
                      <span className="text-xs text-slate-400">—</span>
                    )}
                  </Td>
                </tr>
              ))
            )}
          </tbody>
        </TableWrap>

        <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
          <span>Showing {logs.length} of {total} entries</span>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Prev</Button>
            <span>Page {page} / {totalPages}</span>
            <Button size="sm" variant="secondary" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
          </div>
        </div>
      </Card>

      <Modal open={Boolean(diffLog)} onClose={() => setDiffLog(null)} title={`Audit Diff · ${diffLog?.action ?? ''}`} maxWidth="lg">
        {diffLog && (
          <div className="space-y-4">
            <div className="text-xs text-slate-500 flex flex-wrap gap-3">
              <span><strong>Actor:</strong> {diffLog.actor}</span>
              <span><strong>Target:</strong> {diffLog.target}</span>
              <span><strong>IP:</strong> {diffLog.ipAddress ?? '—'}</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-rose-600 mb-1">Before</p>
                <pre className="p-3 rounded-xl bg-slate-950 text-rose-200 text-xs font-mono overflow-x-auto max-h-72">
                  {prettyJson(diffLog.beforeJson)}
                </pre>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-600 mb-1">After</p>
                <pre className="p-3 rounded-xl bg-slate-950 text-emerald-200 text-xs font-mono overflow-x-auto max-h-72">
                  {prettyJson(diffLog.afterJson)}
                </pre>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
