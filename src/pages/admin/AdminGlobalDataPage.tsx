import { useEffect, useState } from 'react';
import { Download, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button, Card, Input, TableWrap, Tabs, Td, Th } from '../../components/ui';
import { api } from '../../services/api';
import type { Invoice, SmsMessage } from '../../types';
import { formatBdt, formatShortDate, maskPhone } from '../../utils/format';

export function AdminGlobalDataPage() {
  const [tab, setTab] = useState('payments');
  const [search, setSearch] = useState('');
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [sms, setSms] = useState<SmsMessage[]>([]);

  useEffect(() => {
    api
      .adminGetGlobalData()
      .then((d) => {
        setInvoices(d.invoices);
        setSms(d.sms);
      })
      .catch(() => {});
  }, []);

  const q = search.trim().toLowerCase();
  const filteredInv = invoices.filter((i) => !q || `${i.publicId} ${i.brandName} ${i.trxId ?? ''}`.toLowerCase().includes(q));
  const filteredSms = sms.filter((s) => !q || `${s.sender} ${s.trxId ?? ''} ${s.body}`.toLowerCase().includes(q));

  const exportCsv = () => {
    const rows =
      tab === 'payments'
        ? [['InvoiceID', 'Brand', 'Method', 'TrxID', 'Amount', 'Status'], ...filteredInv.map((i) => [i.publicId, i.brandName, i.method ?? '', i.trxId ?? '', String(i.amount), i.status])]
        : [['Sender', 'Method', 'TrxID', 'Amount', 'Status', 'Device'], ...filteredSms.map((s) => [s.sender, s.method ?? '', s.trxId ?? '', String(s.amount ?? ''), s.status, s.deviceName])];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `admin-${tab}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${tab} CSV`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Global Payments & SMS</h1>
        <Button size="md" variant="outline" leftIcon={<Download className="h-4 w-4" />} onClick={exportCsv}>
          Export CSV
        </Button>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Tabs
          tabs={[
            { id: 'payments', label: `Payments (${filteredInv.length})` },
            { id: 'sms', label: `SMS Records (${filteredSms.length})` },
          ]}
          activeId={tab}
          onChange={setTab}
        />
        <div className="sm:w-72">
          <Input placeholder="Search TrxID, brand, sender..." leftIcon={<Search className="h-4 w-4" />} value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>

      <Card padding="none">
        {tab === 'payments' ? (
          <TableWrap>
            <thead>
              <tr>
                <Th>Invoice</Th>
                <Th>Brand</Th>
                <Th>Method</Th>
                <Th>TrxID</Th>
                <Th>Amount</Th>
                <Th>Date</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {filteredInv.slice(0, 30).map((i) => (
                <tr key={i.id}>
                  <Td className="font-mono text-xs font-bold">{i.publicId}</Td>
                  <Td>{i.brandName}</Td>
                  <Td className="capitalize">{i.method ?? '—'}</Td>
                  <Td className="font-mono text-xs">{i.trxId ?? '—'}</Td>
                  <Td className="font-bold tabular-nums">{formatBdt(i.amount)}</Td>
                  <Td className="text-xs text-slate-500">{formatShortDate(i.createdAt)}</Td>
                  <Td>
                    <Badge tone={i.status === 'completed' ? 'green' : i.status === 'blocked' ? 'red' : 'orange'} className="capitalize">
                      {i.status}
                    </Badge>
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <Th>Sender</Th>
                <Th>Method / TrxID</Th>
                <Th>Amount</Th>
                <Th>Counterparty</Th>
                <Th>Device</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {filteredSms.map((s) => (
                <tr key={s.id}>
                  <Td className="font-bold text-xs">{s.sender}</Td>
                  <Td className="text-xs">
                    {s.method?.toUpperCase() ?? '—'} · <span className="font-mono">{s.trxId ?? '—'}</span>
                  </Td>
                  <Td className="tabular-nums">{s.amount ? formatBdt(s.amount) : '—'}</Td>
                  <Td className="text-xs">{maskPhone(s.counterparty)}</Td>
                  <Td className="text-xs">{s.deviceName}</Td>
                  <Td>
                    <Badge tone={s.status === 'matched' ? 'green' : s.status === 'duplicate' ? 'red' : 'orange'} className="capitalize">
                      {s.status}
                    </Badge>
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Card>
    </div>
  );
}
