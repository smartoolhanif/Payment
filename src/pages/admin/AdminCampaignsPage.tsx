import { useEffect, useState } from 'react';
import { Calendar, Mail, Plus, Send } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  Select,
  Table,
  TBody,
  Td,
  Th,
  THead,
  Tr,
} from '../../components/ui';
import { userHasPermission } from '../../config/permissions';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { CampaignItem } from '../../types';
import { formatDateTime } from '../../utils/format';

const CHANNEL_OPTIONS = [
  { value: 'in_app', label: 'In-App Notification' },
  { value: 'email', label: 'Email Broadcast' },
  { value: 'telegram', label: 'Telegram Bot Message' },
  { value: 'sms', label: 'SMS Broadcast' },
];

const SEGMENT_OPTIONS = [
  { value: 'all', label: 'All Merchants' },
  { value: 'plan_trial', label: 'Trial Plan Users' },
  { value: 'expiring_7d', label: 'Expiring in 7 Days' },
  { value: 'active_paid', label: 'Active Paid Subscribers' },
];

const VARIABLES = ['{name}', '{plan}', '{expiry}'];

const CHANNEL_BADGE: Record<CampaignItem['channel'], 'blue' | 'purple' | 'cyan' | 'orange'> = {
  email: 'blue',
  in_app: 'purple',
  telegram: 'cyan',
  sms: 'orange',
};

const STATUS_BADGE: Record<CampaignItem['status'], 'green' | 'orange' | 'neutral'> = {
  sent: 'green',
  scheduled: 'orange',
  draft: 'neutral',
};

export function AdminCampaignsPage() {
  const user = useAppStore((s) => s.user);
  const canManage = userHasPermission(user, 'campaigns.manage');

  const [items, setItems] = useState<CampaignItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState('');
  const [channel, setChannel] = useState<CampaignItem['channel']>('in_app');
  const [segment, setSegment] = useState('all');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sendMode, setSendMode] = useState<'now' | 'schedule' | 'draft'>('now');
  const [scheduledAt, setScheduledAt] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      setItems(await api.adminGetCampaigns());
    } catch {
      toast.error('Failed to load campaigns');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const resetForm = () => {
    setName('');
    setChannel('in_app');
    setSegment('all');
    setSubject('');
    setBody('');
    setSendMode('now');
    setScheduledAt('');
  };

  const handleSubmit = async () => {
    if (!name.trim() || !body.trim()) {
      toast.error('Campaign name and message body are required');
      return;
    }
    if (sendMode === 'schedule' && !scheduledAt) {
      toast.error('Pick a schedule date and time');
      return;
    }
    setSaving(true);
    try {
      const created = await api.adminCreateCampaign(
        {
          name: name.trim(),
          channel,
          segment,
          subject: subject.trim(),
          body: body.trim(),
          sendNow: sendMode === 'now',
          scheduledAt: sendMode === 'schedule' ? new Date(scheduledAt).toISOString() : undefined,
        },
        user?.name ?? 'Admin',
      );
      setItems((prev) => [created, ...prev]);
      toast.success(
        sendMode === 'now'
          ? `Sent to ${created.recipientCount} recipient(s)`
          : sendMode === 'schedule'
            ? 'Campaign scheduled'
            : 'Draft saved',
      );
      setModalOpen(false);
      resetForm();
    } catch {
      toast.error('Could not create campaign');
    } finally {
      setSaving(false);
    }
  };

  const sentCount = items.filter((c) => c.status === 'sent').length;
  const totalDelivered = items.reduce((sum, c) => sum + c.deliveredCount, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Campaigns</h1>
          <p className="text-sm text-slate-500 mt-1">
            Broadcast targeted email, in-app, Telegram, or SMS campaigns with personalization variables.
          </p>
        </div>
        {canManage && (
          <Button
            size="md"
            onClick={() => {
              resetForm();
              setModalOpen(true);
            }}
            leftIcon={<Plus className="h-4 w-4" />}
          >
            New Campaign
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500">Total Campaigns</p>
          <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">{items.length}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500">Sent Campaigns</p>
          <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">{sentCount}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500">Messages Delivered</p>
          <p className="text-2xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-1 tabular-nums">{totalDelivered}</p>
        </Card>
      </div>

      <Card className="overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading campaign history...</div>
        ) : items.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={<Mail className="h-6 w-6" />}
              title="No campaigns created"
              description="Launch an upgrade reminder, announcement, or onboarding broadcast."
            />
          </div>
        ) : (
          <Table>
            <THead>
              <Tr>
                <Th>Campaign</Th>
                <Th>Channel</Th>
                <Th>Segment</Th>
                <Th>Status</Th>
                <Th>Delivery</Th>
                <Th>Timestamp</Th>
              </Tr>
            </THead>
            <TBody>
              {items.map((c) => {
                const rate = c.recipientCount > 0 ? Math.round((c.deliveredCount / c.recipientCount) * 100) : 0;
                return (
                  <Tr key={c.id}>
                    <Td>
                      <p className="font-semibold text-slate-900 dark:text-white">{c.name}</p>
                      <p className="text-xs text-slate-500 line-clamp-1 max-w-xs">{c.subject || c.body}</p>
                    </Td>
                    <Td>
                      <Badge tone={CHANNEL_BADGE[c.channel]}>{c.channel.replace('_', ' ')}</Badge>
                    </Td>
                    <Td className="text-xs text-slate-600 dark:text-slate-300">
                      {SEGMENT_OPTIONS.find((s) => s.value === c.segment)?.label ?? c.segment}
                    </Td>
                    <Td>
                      <Badge tone={STATUS_BADGE[c.status]}>{c.status}</Badge>
                    </Td>
                    <Td className="text-xs tabular-nums">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {c.deliveredCount}/{c.recipientCount}
                      </span>
                      <span className="text-slate-500 ml-1.5">({rate}%)</span>
                    </Td>
                    <Td className="text-xs text-slate-500 whitespace-nowrap">
                      {c.sentAt
                        ? `Sent ${formatDateTime(c.sentAt)}`
                        : c.scheduledAt
                          ? `Due ${formatDateTime(c.scheduledAt)}`
                          : formatDateTime(c.createdAt)}
                    </Td>
                  </Tr>
                );
              })}
            </TBody>
          </Table>
        )}
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Campaign" maxWidth="lg">
        <div className="space-y-4">
          <Input
            label="Campaign Name"
            placeholder="e.g. Trial Renewal Reminder"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Channel"
              value={channel}
              onChange={(e) => setChannel(e.target.value as CampaignItem['channel'])}
              options={CHANNEL_OPTIONS}
            />
            <Select
              label="Audience Segment"
              value={segment}
              onChange={(e) => setSegment(e.target.value)}
              options={SEGMENT_OPTIONS}
            />
          </div>
          <Input
            label="Subject / Title"
            placeholder="e.g. Hi {name}, keep your payment automation active"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
          />
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="text-sm font-medium text-slate-700 dark:text-slate-200">Message Body</label>
              <div className="flex items-center gap-1.5 flex-wrap">
                {VARIABLES.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setBody((prev) => `${prev}${prev ? ' ' : ''}${v}`)}
                    className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-mono text-[11px] font-semibold hover:bg-indigo-100 cursor-pointer"
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>
            <textarea
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write your message. Click variable chips above to insert personalization tags."
              className="w-full rounded-2xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 px-4 py-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-4 focus:border-blue-500 focus:ring-blue-500/15"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
            {(['now', 'schedule', 'draft'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setSendMode(m)}
                className={`px-3 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                  sendMode === m
                    ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {m === 'now' && <Send className="h-3.5 w-3.5" />}
                {m === 'schedule' && <Calendar className="h-3.5 w-3.5" />}
                {m === 'now' ? 'Send Immediately' : m === 'schedule' ? 'Schedule Later' : 'Save as Draft'}
              </button>
            ))}
          </div>

          {sendMode === 'schedule' && (
            <Input
              label="Schedule Date & Time"
              type="datetime-local"
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
            />
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button variant="outline" size="md" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button size="md" loading={saving} onClick={handleSubmit}>
              {sendMode === 'now' ? 'Send Campaign' : sendMode === 'schedule' ? 'Schedule Campaign' : 'Save Draft'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
