import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Eye, FileText, Mail, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button, Card, Input, Modal, Select, TableWrap, Td, Th } from '../../components/ui';
import { api } from '../../services/api';
import type { PlatformGatewaySettings, PlatformInvoice } from '../../types';
import { downloadCsv } from '../../utils/csv';
import { formatBdt, formatShortDate } from '../../utils/format';

function invTone(status: PlatformInvoice['status']): 'green' | 'orange' | 'red' | 'neutral' {
  if (status === 'paid') return 'green';
  if (status === 'pending') return 'orange';
  if (status === 'failed' || status === 'expired') return 'red';
  return 'neutral';
}

export function AdminPlatformInvoicesPage() {
  const [items, setItems] = useState<PlatformInvoice[]>([]);
  const [total, setTotal] = useState(0);
  const [gwSettings, setGwSettings] = useState<PlatformGatewaySettings | null>(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [preview, setPreview] = useState<PlatformInvoice | null>(null);
  const pageSize = 15;

  const loadData = useCallback(async () => {
    const [res, s] = await Promise.all([
      api.adminQueryPlatformInvoices({ q, status, page, pageSize }),
      api.adminGetPlatformGatewaySettings(),
    ]);
    setItems(res.items);
    setTotal(res.total);
    setGwSettings(s);
  }, [q, status, page, pageSize]);

  useEffect(() => {
    loadData().catch(() => toast.error('Failed to load platform invoices'));
  }, [loadData]);

  const handleDownloadHtmlReceipt = (inv: PlatformInvoice) => {
    const company = gwSettings?.companyName ?? 'PayNest Technologies Ltd.';
    const address = gwSettings?.companyAddress ?? '';
    const bin = gwSettings?.companyBinTin ?? '';
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${inv.invoiceNumber}</title>
<style>body{font-family:Inter,system-ui,sans-serif;max-width:680px;margin:40px auto;color:#0f172a;padding:24px;border:1px solid #e2e8f0;border-radius:16px}
h1{font-size:22px;margin:0}table{width:100%;border-collapse:collapse;margin-top:20px}td,th{padding:10px;border-bottom:1px solid #e2e8f0;text-align:left;font-size:14px}
.right{text-align:right}.total{font-weight:800;font-size:16px;background:#f8fafc}</style></head>
<body><div style="display:flex;justify-content:space-between;align-items:flex-start">
<div><h1>${company}</h1><p style="font-size:12px;color:#64748b;margin:4px 0">${address}<br>${bin}</p></div>
<div style="text-align:right"><strong>INVOICE</strong><br><span style="font-family:monospace">${inv.invoiceNumber}</span><br><small>${inv.status.toUpperCase()}</small></div></div>
<p style="margin-top:24px;font-size:13px"><strong>Billed to:</strong> ${inv.userName} (${inv.userEmail})<br><strong>Date:</strong> ${formatShortDate(inv.createdAt)}</p>
<table><tr><th>Description</th><th class="right">Amount</th></tr>
<tr><td>${inv.planName} Subscription</td><td class="right">৳${inv.subtotalBdt.toFixed(2)}</td></tr>
<tr><td>Discount</td><td class="right">-৳${inv.discountBdt.toFixed(2)}</td></tr>
<tr><td>Tax / VAT</td><td class="right">৳${inv.taxBdt.toFixed(2)}</td></tr>
<tr><td>Wallet Credit Applied</td><td class="right">-৳${inv.creditUsedBdt.toFixed(2)}</td></tr>
<tr class="total"><td>Total Due</td><td class="right">৳${inv.totalBdt.toFixed(2)}</td></tr></table>
<p style="margin-top:24px;font-size:12px;color:#64748b">Thank you for choosing ${company}.</p></body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${inv.invoiceNumber}.html`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Downloaded ${inv.invoiceNumber}.html`);
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <FileText className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            <span>Platform Invoices</span>
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">Receipts generated for merchant plan subscriptions and renewals.</p>
        </div>
        <Button
          size="sm"
          variant="outline"
          leftIcon={<Download className="h-4 w-4" />}
          onClick={() => {
            downloadCsv(
              'paynest-platform-invoices.csv',
              ['Invoice #', 'Merchant', 'Email', 'Plan', 'Subtotal', 'Discount', 'Tax', 'Credit', 'Total BDT', 'Status', 'Date'],
              items.map((i) => [
                i.invoiceNumber,
                i.userName,
                i.userEmail,
                i.planName,
                i.subtotalBdt,
                i.discountBdt,
                i.taxBdt,
                i.creditUsedBdt,
                i.totalBdt,
                i.status,
                formatShortDate(i.createdAt),
              ]),
            );
            toast.success('Invoices exported');
          }}
        >
          Export CSV
        </Button>
      </div>

      <Card padding="md">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input placeholder="Search invoice #, merchant, email..." leftIcon={<Search className="h-4 w-4" />} value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
          <Select
            value={status}
            onChange={(e) => { setStatus(e.target.value); setPage(1); }}
            options={[
              { value: '', label: 'All Statuses' },
              { value: 'paid', label: 'Paid' },
              { value: 'pending', label: 'Pending' },
              { value: 'failed', label: 'Failed' },
              { value: 'refunded', label: 'Refunded' },
            ]}
          />
        </div>
      </Card>

      <Card padding="none">
        <TableWrap>
          <thead>
            <tr>
              <Th>Invoice #</Th>
              <Th>Merchant</Th>
              <Th>Plan</Th>
              <Th>Total</Th>
              <Th>Date</Th>
              <Th>Status</Th>
              <Th>Actions</Th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <Td colSpan={7} className="text-center py-8 text-slate-400">No platform invoices found.</Td>
              </tr>
            ) : (
              items.map((i) => (
                <tr key={i.id}>
                  <Td className="font-mono text-xs font-bold">{i.invoiceNumber}</Td>
                  <Td>
                    <Link to={`/admin/users/${i.userId}`} className="font-bold text-slate-900 dark:text-white hover:text-indigo-600">{i.userName}</Link>
                    <p className="text-xs text-slate-400">{i.userEmail}</p>
                  </Td>
                  <Td className="font-semibold">{i.planName}</Td>
                  <Td className="font-bold tabular-nums">{formatBdt(i.totalBdt)}</Td>
                  <Td className="text-xs text-slate-500">{formatShortDate(i.createdAt)}</Td>
                  <Td><Badge tone={invTone(i.status)} className="capitalize">{i.status}</Badge></Td>
                  <Td>
                    <div className="flex items-center gap-1.5">
                      <Button size="sm" variant="outline" leftIcon={<Eye className="h-3.5 w-3.5" />} onClick={() => setPreview(i)}>
                        Receipt
                      </Button>
                      <Button size="sm" variant="ghost" title="Download HTML" onClick={() => handleDownloadHtmlReceipt(i)}>
                        <Download className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="sm" variant="ghost" title="Resend Email" onClick={() => toast.success(`Receipt email queued for ${i.userEmail}`)}>
                        <Mail className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </Td>
                </tr>
              ))
            )}
          </tbody>
        </TableWrap>
      </Card>

      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>Page {page} of {totalPages} · {total} total</span>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      </div>

      <Modal open={preview !== null} onClose={() => setPreview(null)} title={`Receipt · ${preview?.invoiceNumber ?? ''}`} maxWidth="md">
        {preview && (
          <div className="space-y-4 text-sm">
            <div className="flex justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <p className="font-extrabold text-slate-900 dark:text-white">{gwSettings?.companyName}</p>
                <p className="text-xs text-slate-500">{gwSettings?.companyAddress}</p>
                <p className="text-xs text-slate-400">{gwSettings?.companyBinTin}</p>
              </div>
              <Badge tone={invTone(preview.status)} className="capitalize">{preview.status}</Badge>
            </div>
            <div className="text-xs space-y-1">
              <p><strong>Billed to:</strong> {preview.userName} ({preview.userEmail})</p>
              <p><strong>Date:</strong> {formatShortDate(preview.createdAt)}</p>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 space-y-2 text-xs">
              <div className="flex justify-between"><span>{preview.planName}</span><span>{formatBdt(preview.subtotalBdt)}</span></div>
              <div className="flex justify-between text-emerald-600"><span>Discount</span><span>-{formatBdt(preview.discountBdt)}</span></div>
              <div className="flex justify-between"><span>{gwSettings?.taxLabel ?? 'VAT'}</span><span>{formatBdt(preview.taxBdt)}</span></div>
              <div className="flex justify-between text-indigo-600"><span>Credit Used</span><span>-{formatBdt(preview.creditUsedBdt)}</span></div>
              <div className="flex justify-between font-extrabold text-sm pt-2 border-t border-slate-200 dark:border-slate-700">
                <span>Total</span><span>{formatBdt(preview.totalBdt)}</span>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setPreview(null)}>Close</Button>
              <Button size="sm" leftIcon={<Download className="h-3.5 w-3.5" />} onClick={() => handleDownloadHtmlReceipt(preview)}>
                Download Receipt
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
