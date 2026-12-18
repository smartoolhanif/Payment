import { useCallback, useEffect, useMemo, useState } from 'react';
import { Ban, MessageSquareText, RefreshCw, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button, Card, EmptyState, Input, Select, TableWrap, Td, Th } from '../../components/ui';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { SmsMessage, SmsStatus } from '../../types';
import { formatBdt, formatShortDate, maskPhone } from '../../utils/format';

const SMS_TONE: Record<SmsStatus, 'green' | 'orange' | 'neutral' | 'red'> = {
  matched: 'green',
  unused: 'orange',
  ignored: 'neutral',
  duplicate: 'red',
};

export function SmsInboxPage() {
  const user = useAppStore((s) => s.user);
  const [messages, setMessages] = useState<SmsMessage[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [rerunning, setRerunning] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    const data = await api.getSmsMessages(user.id);
    setMessages(data);
  }, [user]);

  useEffect(() => {
    loadData().catch(() => {});
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return messages.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (q) {
        const hay = `${s.trxId ?? ''} ${s.sender} ${s.body} ${s.deviceName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [messages, search, statusFilter]);

  const handleRerun = async () => {
    if (!user) return;
    setRerunning(true);
    try {
      const res = await api.rerunSmsMatching(user.id);
      toast.success(res.matchedCount > 0 ? `Matched ${res.matchedCount} payment(s)!` : 'No new matches found.');
      await loadData();
    } finally {
      setRerunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">SMS Inbox</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            All whitelisted MFS confirmation SMS uploaded by your Android devices.
          </p>
        </div>
        <Button size="md" loading={rerunning} leftIcon={<RefreshCw className="h-4 w-4" />} onClick={handleRerun}>
          Re-run matching
        </Button>
      </div>

      <Card padding="md" className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2">
          <Input
            placeholder="Search TrxID, sender, device, or SMS text..."
            leftIcon={<Search className="h-4 w-4" />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          options={[
            { value: 'all', label: 'All statuses' },
            { value: 'unused', label: 'Unused' },
            { value: 'matched', label: 'Matched' },
            { value: 'duplicate', label: 'Duplicate' },
            { value: 'ignored', label: 'Ignored' },
          ]}
        />
      </Card>

      <Card padding="none">
        {filtered.length === 0 ? (
          <EmptyState
            icon={<MessageSquareText className="h-6 w-6" />}
            title="No SMS records found"
            description="Adjust your filters or wait for your connected Android device to upload incoming SMS."
          />
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <Th>Sender & Body</Th>
                <Th>Parsed</Th>
                <Th>Device</Th>
                <Th>Received</Th>
                <Th>Status</Th>
                <Th>Action</Th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((sms) => (
                <tr key={sms.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <Td className="max-w-xs whitespace-normal">
                    <p className="text-xs font-bold text-slate-900 dark:text-white">{sms.sender}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">{sms.body}</p>
                  </Td>
                  <Td className="text-xs">
                    {sms.trxId ? (
                      <div className="space-y-0.5">
                        <p className="font-mono font-bold text-slate-900 dark:text-white">{sms.trxId}</p>
                        <p className="text-slate-500 tabular-nums">
                          {sms.method?.toUpperCase()} · {formatBdt(sms.amount ?? 0)}
                        </p>
                        <p className="text-slate-400">{maskPhone(sms.counterparty)}</p>
                      </div>
                    ) : (
                      <span className="text-slate-400">Not parsed</span>
                    )}
                  </Td>
                  <Td className="text-xs">{sms.deviceName}</Td>
                  <Td className="text-xs text-slate-500">{formatShortDate(sms.receivedAt)}</Td>
                  <Td>
                    <Badge tone={SMS_TONE[sms.status]} className="capitalize">
                      {sms.status}
                    </Badge>
                  </Td>
                  <Td>
                    {sms.status === 'unused' ? (
                      <Button
                        size="sm"
                        variant="outline"
                        leftIcon={<Ban className="h-3.5 w-3.5" />}
                        onClick={async () => {
                          await api.markSmsIgnored(sms.id);
                          toast.success('SMS marked as ignored');
                          loadData();
                        }}
                      >
                        Mark ignored
                      </Button>
                    ) : (
                      <span className="text-xs text-slate-400">—</span>
                    )}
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
