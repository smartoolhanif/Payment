import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Download, Eye, RefreshCw, RotateCw, Webhook, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  Badge,
  Button,
  Card,
  Input,
  Modal,
  Select,
  StatCard,
  TableWrap,
  Td,
  Th,
} from '../../components/ui';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { AdminWebhookRow } from '../../types';
import { formatShortDate } from '../../utils/format';

export function AdminWebhooksMonitorPage() {
  const user = useAppStore((s) => s.user);

  const [items, setItems] = useState<AdminWebhookRow[]>([]);
  const [total, setTotal] = useState(0);
  const [successRate, setSuccessRate] = useState(100);
  const [failedCount, setFailedCount] = useState(0);
  const [slowest, setSlowest] = useState<Array<{ url: string; avgMs: number; failures: number }>>([]);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [retrying, setRetrying] = useState(false);
  const [inspectItem, setInspectItem] = useState<AdminWebhookRow | null>(null);

  const load = useCallback(async () => {
    const res = await api.adminQueryWebhooks({ q, status, page, pageSize: 15 });
    setItems(res.items);
    setTotal(res.total);
    setSuccessRate(res.successRate);
    setFailedCount(res.failedCount);
    setSlowest(res.slowest);
  }, [q, status, page]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const handleRetryOne = async (id: string) => {
    if (!user) return;
    try {
      await api.adminRetryWebhook(id, user.name);
      toast.success('Webhook retried and delivered (HTTP 200).');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Retry failed.');
    }
  };

  const handleBulkRetry = async () => {
    if (!user) return;
    setRetrying(true);
    try {
      const count = await api.adminRetryFailedWebhooks(user.name);
      toast.success(`Bulk retried ${count} failed webhook(s).`);
      await load();
    } finally {
      setRetrying(false);
    }
  };

  const exportCsv = () => {
    const header = ['Invoice', 'Merchant', 'URL', 'Status Code', 'Attempt', 'Delivered', 'Latency ms', 'Time'];
    const rows = items.map((w) => [
      w.invoicePublicId,
      w.merchantName,
      w.url,
      String(w.statusCode ?? ''),
      String(w.attempt),
      w.delivered ? 'yes' : 'no',
      String(w.durationMs),
      w.createdAt,
    ]);
    const csv = [header, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `paynest-webhooks-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Exported webhook log CSV.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Webhook Monitor</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Global delivery log, endpoint latency ranking, payload inspection, and bulk retries.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => load()}>
            <RefreshCw className="h-4 w-4 mr-1" />
            Refresh
          </Button>
          {failedCount > 0 && (
            <Button size="sm" onClick={handleBulkRetry} loading={retrying}>
              <RotateCw className="h-4 w-4 mr-1.5" />
              Retry Failed ({failedCount})
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={exportCsv}>
            <Download className="h-4 w-4 mr-1.5" />
            CSV
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Success Rate" value={`${successRate}%`} caption="Across all recorded deliveries" gradient="green" icon={<CheckCircle2 className="h-5 w-5" />} />
        <StatCard label="Failed Deliveries" value={String(failedCount)} caption="Queued for retry" gradient="red" icon={<XCircle className="h-5 w-5" />} />
        <StatCard label="Total Logs" value={String(total)} caption="Filtered webhook entries" gradient="purple" icon={<Webhook className="h-5 w-5" />} />
      </div>

      {/* Slowest Endpoints */}
      {slowest.length > 0 && (
        <Card padding="md" className="space-y-2.5">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Slowest Endpoints</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {slowest.map((ep) => (
              <div key={ep.url} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <p className="font-mono text-[11px] text-slate-700 dark:text-slate-200 truncate">{ep.url}</p>
                <div className="flex items-center justify-between mt-1.5 text-xs">
                  <span className="font-bold tabular-nums text-indigo-600 dark:text-indigo-400">{ep.avgMs} ms avg</span>
                  <Badge tone={ep.failures > 0 ? 'red' : 'green'}>{ep.failures} fails</Badge>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card padding="md" className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="md:col-span-2">
          <Input
            label="Search"
            placeholder="URL, invoice ID, merchant, response..."
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <Select
          label="Status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          options={[
            { value: '', label: 'All deliveries' },
            { value: 'delivered', label: 'Delivered (2xx)' },
            { value: 'failed', label: 'Failed' },
          ]}
        />
      </Card>

      <Card padding="none">
        <TableWrap>
          <thead>
            <tr>
              <Th>Invoice / Merchant</Th>
              <Th>Endpoint URL</Th>
              <Th>Status</Th>
              <Th>Latency</Th>
              <Th>Attempt</Th>
              <Th>Time</Th>
              <Th>Actions</Th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <Td colSpan={7} className="text-center py-8 text-sm text-slate-500">No webhook logs found.</Td>
              </tr>
            ) : (
              items.map((w) => (
                <tr key={w.id}>
                  <Td>
                    <p className="font-mono text-xs font-semibold">{w.invoicePublicId}</p>
                    <p className="text-[11px] text-slate-400">{w.merchantName}</p>
                  </Td>
                  <Td className="font-mono text-[11px] max-w-[260px] truncate">{w.url}</Td>
                  <Td>
                    <Badge tone={w.delivered ? 'green' : 'red'}>
                      {w.statusCode ?? 'ERR'} {w.delivered ? 'OK' : 'FAIL'}
                    </Badge>
                  </Td>
                  <Td className="text-xs tabular-nums">{w.durationMs} ms</Td>
                  <Td className="text-xs tabular-nums">#{w.attempt}</Td>
                  <Td className="text-xs text-slate-500">{formatShortDate(w.createdAt)}</Td>
                  <Td>
                    <div className="flex items-center gap-1.5">
                      <Button variant="outline" size="sm" onClick={() => setInspectItem(w)} title="Inspect payload">
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                      {!w.delivered && (
                        <Button size="sm" onClick={() => handleRetryOne(w.id)} title="Retry delivery">
                          <RotateCw className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </Td>
                </tr>
              ))
            )}
          </tbody>
        </TableWrap>
        <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
          <span>{total} deliveries total</span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Prev</Button>
            <Button variant="outline" size="sm" disabled={page * 15 >= total} onClick={() => setPage((p) => p + 1)}>Next</Button>
          </div>
        </div>
      </Card>

      <Modal open={Boolean(inspectItem)} onClose={() => setInspectItem(null)} title={`Webhook Payload · ${inspectItem?.invoicePublicId ?? ''}`} maxWidth="lg">
        {inspectItem && (
          <div className="space-y-4">
            <div className="text-xs space-y-1">
              <p><span className="font-semibold text-slate-500">URL:</span> <span className="font-mono">{inspectItem.url}</span></p>
              <p><span className="font-semibold text-slate-500">Response:</span> <span className="font-mono">{inspectItem.responseSnippet}</span></p>
            </div>
            <div>
              <p className="text-xs font-bold uppercase text-slate-500 mb-1.5">Payload JSON</p>
              <pre className="p-3.5 rounded-xl bg-slate-950 text-emerald-300 text-xs overflow-x-auto font-mono">
                {(() => {
                  try {
                    return JSON.stringify(JSON.parse(inspectItem.payloadJson), null, 2);
                  } catch {
                    return inspectItem.payloadJson;
                  }
                })()}
              </pre>
            </div>
            <div className="flex justify-end gap-2">
              {!inspectItem.delivered && (
                <Button
                  size="sm"
                  onClick={async () => {
                    await handleRetryOne(inspectItem.id);
                    setInspectItem(null);
                  }}
                >
                  Retry Now
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => setInspectItem(null)}>Close</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
