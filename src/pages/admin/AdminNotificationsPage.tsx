import { useEffect, useMemo, useState } from 'react';
import { Bell, Plus, Send } from 'lucide-react';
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
import type { AdminUserRow, NotificationItem } from '../../types';
import { formatDateTime } from '../../utils/format';

const TYPE_OPTIONS = [
  { value: 'all', label: 'All Types' },
  { value: 'payment', label: 'Payment' },
  { value: 'device', label: 'Device' },
  { value: 'plan', label: 'Plan' },
  { value: 'security', label: 'Security' },
];

const READ_OPTIONS = [
  { value: 'all', label: 'All States' },
  { value: 'unread', label: 'Unread Only' },
  { value: 'read', label: 'Read Only' },
];

const PUSH_TYPE_OPTIONS = [
  { value: 'plan', label: 'Plan / Offer' },
  { value: 'payment', label: 'Payment Alert' },
  { value: 'device', label: 'Device Notice' },
  { value: 'security', label: 'Security Warning' },
];

const TYPE_BADGE: Record<NotificationItem['type'], 'green' | 'cyan' | 'purple' | 'red'> = {
  payment: 'green',
  device: 'cyan',
  plan: 'purple',
  security: 'red',
};

export function AdminNotificationsPage() {
  const user = useAppStore((s) => s.user);
  const canManage = userHasPermission(user, 'campaigns.manage');

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [typeFilter, setTypeFilter] = useState('all');
  const [readFilter, setReadFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [targetUserId, setTargetUserId] = useState<string>('all');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [pushType, setPushType] = useState<NotificationItem['type']>('plan');
  const [sending, setSending] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [notifs, userRes] = await Promise.all([
        api.adminGetAllNotifications(),
        api.adminQueryUsers({ pageSize: 100 }),
      ]);
      setNotifications(notifs);
      setUsers(userRes.items);
    } catch {
      toast.error('Failed to load notifications');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const userNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of users) map.set(u.id, u.name);
    return map;
  }, [users]);

  const filtered = useMemo(() => {
    return notifications.filter((n) => {
      if (typeFilter !== 'all' && n.type !== typeFilter) return false;
      if (readFilter === 'unread' && n.read) return false;
      if (readFilter === 'read' && !n.read) return false;
      return true;
    });
  }, [notifications, typeFilter, readFilter]);

  const recipientOptions = useMemo(
    () => [
      { value: 'all', label: 'All Merchants (Broadcast)' },
      ...users.filter((u) => u.role === 'user').map((u) => ({ value: u.id, label: `${u.name} (${u.email})` })),
    ],
    [users],
  );

  const handlePush = async () => {
    if (!title.trim() || !body.trim()) {
      toast.error('Title and message are required');
      return;
    }
    setSending(true);
    try {
      const count = await api.adminPushNotification(
        { userId: targetUserId, title: title.trim(), body: body.trim(), type: pushType },
        user?.name ?? 'Admin',
      );
      toast.success(`Notification pushed to ${count} user(s)`);
      setModalOpen(false);
      setTitle('');
      setBody('');
      setTargetUserId('all');
      await load();
    } catch {
      toast.error('Failed to push notification');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Notifications Center</h1>
          <p className="text-sm text-slate-500 mt-1">
            Inspect delivered platform alerts and push targeted in-app notifications to any merchant or broadcast to all.
          </p>
        </div>
        {canManage && (
          <Button size="md" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setModalOpen(true)}>
            Push Notification
          </Button>
        )}
      </div>

      <Card className="p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="w-full sm:w-52">
          <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} options={TYPE_OPTIONS} />
        </div>
        <div className="w-full sm:w-48">
          <Select value={readFilter} onChange={(e) => setReadFilter(e.target.value)} options={READ_OPTIONS} />
        </div>
        <div className="sm:ml-auto text-xs font-medium text-slate-500">
          Showing {filtered.length} of {notifications.length}
        </div>
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading notifications...</div>
        ) : filtered.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={<Bell className="h-6 w-6" />}
              title="No matching notifications"
              description="Adjust your filters or push a new notification to merchants."
            />
          </div>
        ) : (
          <Table>
            <THead>
              <Tr>
                <Th>Recipient</Th>
                <Th>Notification</Th>
                <Th>Type</Th>
                <Th>State</Th>
                <Th>Created</Th>
              </Tr>
            </THead>
            <TBody>
              {filtered.map((n) => (
                <Tr key={n.id}>
                  <Td className="text-xs font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                    {userNameMap.get(n.userId) ?? n.userId}
                  </Td>
                  <Td>
                    <p className="font-semibold text-slate-900 dark:text-white">{n.title}</p>
                    <p className="text-xs text-slate-500 line-clamp-1 max-w-md">{n.body}</p>
                  </Td>
                  <Td>
                    <Badge tone={TYPE_BADGE[n.type]}>{n.type}</Badge>
                  </Td>
                  <Td>
                    <Badge tone={n.read ? 'neutral' : 'orange'}>{n.read ? 'Read' : 'Unread'}</Badge>
                  </Td>
                  <Td className="text-xs text-slate-500 whitespace-nowrap">{formatDateTime(n.createdAt)}</Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Push In-App Notification" maxWidth="md">
        <div className="space-y-4">
          <Select
            label="Recipient"
            value={targetUserId}
            onChange={(e) => setTargetUserId(e.target.value)}
            options={recipientOptions}
          />
          <Select
            label="Category"
            value={pushType}
            onChange={(e) => setPushType(e.target.value as NotificationItem['type'])}
            options={PUSH_TYPE_OPTIONS}
          />
          <Input
            label="Title"
            placeholder="e.g. Action required: Update Android forwarder"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">Message Body</label>
            <textarea
              rows={3}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write the alert shown inside the merchant bell dropdown..."
              className="w-full rounded-2xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 px-4 py-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-4 focus:border-blue-500 focus:ring-blue-500/15"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="md" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button size="md" loading={sending} leftIcon={<Send className="h-4 w-4" />} onClick={handlePush}>
              Send Push
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
