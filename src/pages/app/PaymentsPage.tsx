import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Download,
  RefreshCw,
  Search,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  Badge,
  Button,
  Card,
  ConfirmModal,
  CopyBox,
  Drawer,
  EmptyState,
  Input,
  Select,
  TableWrap,
  Td,
  Th,
} from '../../components/ui';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { Brand, Invoice, InvoiceStatus, WebhookDelivery } from '../../types';
import { formatBdt, formatShortDate, maskPhone } from '../../utils/format';

const STATUS_TONE: Record<InvoiceStatus, 'green' | 'orange' | 'neutral' | 'red'> = {
  completed: 'green',
  pending: 'orange',
  expired: 'neutral',
  cancelled: 'neutral',
  blocked: 'red',
};

const PAGE_SIZE = 12;

export function PaymentsPage() {
  const user = useAppStore((s) => s.user);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [methodFilter, setMethodFilter] = useState('all');
  const [brandFilter, setBrandFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);

  const [selected, setSelected] = useState<Invoice | null>(null);
  const [webhooks, setWebhooks] = useState<WebhookDelivery[]>([]);
  const [resending, setResending] = useState(false);

  const [confirmAction, setConfirmAction] = useState<{
    type: 'approve' | 'cancel' | 'block';
    invoice: Invoice;
  } | null>(null);

  const loadData = useCallback(async () => {
    if (!user) return;
    const [inv, br] = await Promise.all([api.getInvoices(user.id), api.getBrands(user.id)]);
    setInvoices(inv);
    setBrands(br);
  }, [user]);

  useEffect(() => {
    loadData().catch(() => {});
  }, [loadData]);

  useEffect(() => {
    if (!selected) {
      setWebhooks([]);
      return;
    }
    api.getWebhookDeliveries(selected.id).then(setWebhooks).catch(() => {});
  }, [selected]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (statusFilter !== 'all' && inv.status !== statusFilter) return false;
      if (methodFilter !== 'all' && inv.method !== methodFilter) return false;
      if (brandFilter !== 'all' && inv.brandId !== brandFilter) return false;
      if (dateFrom && inv.createdAt.slice(0, 10) < dateFrom) return false;
      if (dateTo && inv.createdAt.slice(0, 10) > dateTo) return false;
      if (q) {
        const hay = `${inv.publicId} ${inv.customerName} ${inv.trxId ?? ''} ${inv.orderId} ${inv.senderNumber ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [invoices, search, statusFilter, methodFilter, brandFilter, dateFrom, dateTo]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const handleExportCsv = () => {
    const headers = ['InvoiceID', 'OrderID', 'Brand', 'Customer', 'Method', 'Wallet', 'TrxID', 'Amount', 'Status', 'CreatedAt'];
    const rows = filtered.map((i) => [
      i.publicId,
      i.orderId,
      `"${i.brandName}"`,
      `"${i.customerName}"`,
      i.method ?? '',
      i.walletNumber ?? '',
      i.trxId ?? '',
      i.amount.toFixed(2),
      i.status,
      i.createdAt,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `paynest-payments-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filtered.length} rows to CSV`);
  };

  const executeConfirm = async () => {
    if (!confirmAction || !user) return;
    try {
      const { type, invoice } = confirmAction;
      if (type === 'approve') {
        const updated = await api.approveInvoiceManually(invoice.id, user.name);
        setSelected(updated);
        toast.success(`${invoice.publicId} approved manually`);
      } else if (type === 'cancel') {
        const updated = await api.cancelInvoice(invoice.id, user.name);
        setSelected(updated);
        toast.success(`${invoice.publicId} cancelled`);
      } else if (type === 'block') {
        if (!invoice.trxId) {
          toast.error('This invoice has no TrxID to block.');
        } else {
          await api.addBlockedTrx(user.id, user.name, [{ trxId: invoice.trxId, reason: `Blocked from ${invoice.publicId}` }]);
          toast.success(`TrxID ${invoice.trxId} blocked`);
        }
      }
      await loadData();
    } finally {
      setConfirmAction(null);
    }
  };

  const handleResendWebhook = async () => {
    if (!selected) return;
    setResending(true);
    try {
      const entry = await api.resendWebhook(selected.id);
      setWebhooks((prev) => [entry, ...prev]);
      toast.success('Webhook resent (200 OK)');
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">Payments</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {filtered.length} matching invoices across your brands
          </p>
        </div>
        <Button variant="outline" size="md" leftIcon={<Download className="h-4 w-4" />} onClick={handleExportCsv}>
          Export CSV
        </Button>
      </div>

      {/* Filters */}
      <Card padding="md" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="lg:col-span-2">
          <Input
            placeholder="Search invoice, customer, TrxID..."
            leftIcon={<Search className="h-4 w-4" />}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <Select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          options={[
            { value: 'all', label: 'All statuses' },
            { value: 'completed', label: 'Completed' },
            { value: 'pending', label: 'Pending' },
            { value: 'expired', label: 'Expired' },
            { value: 'cancelled', label: 'Cancelled' },
            { value: 'blocked', label: 'Blocked' },
          ]}
        />
        <Select
          value={methodFilter}
          onChange={(e) => {
            setMethodFilter(e.target.value);
            setPage(1);
          }}
          options={[
            { value: 'all', label: 'All methods' },
            { value: 'bkash', label: 'bKash' },
            { value: 'nagad', label: 'Nagad' },
            { value: 'rocket', label: 'Rocket' },
            { value: 'upay', label: 'Upay' },
            { value: 'binance', label: 'Binance Pay' },
          ]}
        />
        <Select
          value={brandFilter}
          onChange={(e) => {
            setBrandFilter(e.target.value);
            setPage(1);
          }}
          options={[
            { value: 'all', label: 'All brands' },
            ...brands.map((b) => ({ value: b.id, label: b.name })),
          ]}
        />
        <div className="flex gap-2">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
            aria-label="From date"
            className="w-full h-12 px-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(1);
            }}
            aria-label="To date"
            className="w-full h-12 px-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200"
          />
        </div>
      </Card>

      {/* Table */}
      <Card padding="none">
        {paged.length === 0 ? (
          <EmptyState
            icon={<Search className="h-6 w-6" />}
            title="No payments match your filters"
            description="Try clearing the search query or widening the date range."
          />
        ) : (
          <>
            <TableWrap>
              <thead>
                <tr>
                  <Th>Invoice</Th>
                  <Th>Customer</Th>
                  <Th>Brand</Th>
                  <Th>Method</Th>
                  <Th>TrxID</Th>
                  <Th>Amount</Th>
                  <Th>Date</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {paged.map((inv) => (
                  <tr
                    key={inv.id}
                    onClick={() => setSelected(inv)}
                    className="hover:bg-blue-50/50 dark:hover:bg-slate-800/60 cursor-pointer transition-colors"
                  >
                    <Td className="font-mono text-xs font-bold text-blue-600 dark:text-cyan-400">{inv.publicId}</Td>
                    <Td>
                      <p className="font-semibold text-slate-900 dark:text-white">{inv.customerName}</p>
                      <p className="text-xs text-slate-400">{maskPhone(inv.senderNumber)}</p>
                    </Td>
                    <Td className="text-xs">{inv.brandName}</Td>
                    <Td className="capitalize">{inv.method ?? '—'}</Td>
                    <Td className="font-mono text-xs">{inv.trxId ?? '—'}</Td>
                    <Td className="font-bold tabular-nums">{formatBdt(inv.amount)}</Td>
                    <Td className="text-xs text-slate-500">{formatShortDate(inv.createdAt)}</Td>
                    <Td>
                      <div className="flex items-center gap-1.5">
                        <Badge tone={STATUS_TONE[inv.status]} className="capitalize">
                          {inv.status}
                        </Badge>
                        {inv.mismatchReason === 'amount_mismatch' && (
                          <Badge tone="orange" className="text-[10px]">
                            Mismatch
                          </Badge>
                        )}
                      </div>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>

            <div className="px-6 py-4 flex items-center justify-between border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500">
              <span>
                Page {page} of {totalPages}
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>

      {/* Detail Drawer */}
      <Drawer open={Boolean(selected)} onClose={() => setSelected(null)} title={selected?.publicId ?? 'Payment Detail'}>
        {selected && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-400 uppercase font-bold">Amount</p>
                <p className="text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                  {formatBdt(selected.amount)}
                </p>
              </div>
              <Badge tone={STATUS_TONE[selected.status]} className="capitalize text-sm px-4 py-1.5">
                {selected.status}
              </Badge>
            </div>

            {selected.mismatchReason === 'amount_mismatch' && (
              <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
                Amount mismatch detected: expected {formatBdt(selected.amount)}, received{' '}
                {formatBdt(selected.receivedAmount ?? 0)}. Review and approve manually if valid.
              </div>
            )}

            <div className="space-y-2.5 text-sm divide-y divide-slate-100 dark:divide-slate-800">
              {[
                ['Brand', selected.brandName],
                ['Order ID', selected.orderId],
                ['Customer', selected.customerName],
                ['Method', selected.method ?? '—'],
                ['Wallet Number', selected.walletNumber ?? '—'],
                ['Sender Number', maskPhone(selected.senderNumber)],
                ['SMS ID', selected.smsId ?? '—'],
                ['Created', new Date(selected.createdAt).toLocaleString()],
                ['Completed', selected.completedAt ? new Date(selected.completedAt).toLocaleString() : '—'],
              ].map(([k, v]) => (
                <div key={k} className="pt-2.5 flex items-center justify-between gap-3">
                  <span className="text-slate-400">{k}</span>
                  <span className="font-semibold text-slate-900 dark:text-white text-right capitalize">{v}</span>
                </div>
              ))}
            </div>

            {selected.trxId && <CopyBox label="TrxID" value={selected.trxId} />}

            {/* Actions */}
            <div className="grid grid-cols-1 gap-2">
              {selected.status !== 'completed' && (
                <Button
                  size="md"
                  leftIcon={<CheckCircle2 className="h-4 w-4" />}
                  onClick={() => setConfirmAction({ type: 'approve', invoice: selected })}
                >
                  Approve manually
                </Button>
              )}
              {selected.status === 'pending' && (
                <Button
                  size="md"
                  variant="outline"
                  leftIcon={<XCircle className="h-4 w-4" />}
                  onClick={() => setConfirmAction({ type: 'cancel', invoice: selected })}
                >
                  Cancel invoice
                </Button>
              )}
              {selected.trxId && selected.status !== 'blocked' && (
                <Button
                  size="md"
                  variant="danger"
                  leftIcon={<Ban className="h-4 w-4" />}
                  onClick={() => setConfirmAction({ type: 'block', invoice: selected })}
                >
                  Block TrxID
                </Button>
              )}
            </div>

            {/* Webhook Delivery Log */}
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">Webhook Delivery Log</h4>
                <Button
                  size="sm"
                  variant="secondary"
                  loading={resending}
                  leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                  onClick={handleResendWebhook}
                >
                  Resend
                </Button>
              </div>
              {webhooks.length === 0 ? (
                <p className="text-xs text-slate-400">No webhook attempts logged yet.</p>
              ) : (
                <div className="space-y-2">
                  {webhooks.map((wh) => (
                    <div
                      key={wh.id}
                      className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <Badge tone={wh.delivered ? 'green' : 'red'}>
                          HTTP {wh.statusCode ?? 'ERR'} · Attempt #{wh.attempt}
                        </Badge>
                        <span className="text-slate-400">{formatShortDate(wh.createdAt)}</span>
                      </div>
                      <p className="font-mono text-[11px] text-slate-500 truncate">{wh.url}</p>
                      <p className="font-mono text-[11px] text-slate-600 dark:text-slate-300">{wh.responseSnippet}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Drawer>

      <ConfirmModal
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        onConfirm={executeConfirm}
        destructive={confirmAction?.type !== 'approve'}
        title={
          confirmAction?.type === 'approve'
            ? 'Approve payment manually?'
            : confirmAction?.type === 'block'
              ? 'Block this TrxID?'
              : 'Cancel this invoice?'
        }
        description={
          confirmAction?.type === 'approve'
            ? `Mark ${confirmAction.invoice.publicId} (${formatBdt(confirmAction.invoice.amount)}) as Completed and update balance.`
            : confirmAction?.type === 'block'
              ? `TrxID ${confirmAction?.invoice.trxId} will never be accepted for any future payment.`
              : `Invoice ${confirmAction?.invoice.publicId} will be marked as Cancelled.`
        }
        confirmLabel={
          confirmAction?.type === 'approve' ? 'Approve' : confirmAction?.type === 'block' ? 'Block TrxID' : 'Cancel Invoice'
        }
      />
    </div>
  );
}
