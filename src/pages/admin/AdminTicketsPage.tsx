import { useEffect, useMemo, useState } from 'react';
import { LifeBuoy, Lock, MessageSquare, Search, Send, Star } from 'lucide-react';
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
import type { SupportTicket } from '../../types';
import { formatDateTime } from '../../utils/format';

const STATUS_FILTER_OPTIONS = [
  { value: 'all', label: 'All Statuses' },
  { value: 'open', label: 'Open' },
  { value: 'pending', label: 'Pending' },
  { value: 'solved', label: 'Solved' },
  { value: 'closed', label: 'Closed' },
];

const PRIORITY_FILTER_OPTIONS = [
  { value: 'all', label: 'All Priorities' },
  { value: 'urgent', label: 'Urgent' },
  { value: 'high', label: 'High' },
  { value: 'normal', label: 'Normal' },
  { value: 'low', label: 'Low' },
];

const CATEGORY_FILTER_OPTIONS = [
  { value: 'all', label: 'All Categories' },
  { value: 'billing', label: 'Billing' },
  { value: 'technical', label: 'Technical' },
  { value: 'device', label: 'Device' },
  { value: 'general', label: 'General' },
];

const ASSIGNEE_OPTIONS = [
  { value: 'Unassigned', label: 'Unassigned' },
  { value: 'Super Admin', label: 'Super Admin' },
  { value: 'Support Agent', label: 'Support Agent' },
  { value: 'Finance Lead', label: 'Finance Lead' },
];

const CANNED_REPLIES = [
  {
    label: 'TrxID Approved',
    text: 'We have verified your TrxID and activated your plan order. Please refresh your billing page to confirm.',
  },
  {
    label: 'Android Permissions',
    text: 'Please ensure Battery Optimization is disabled for PayNest Forwarder and SMS Reading permission is enabled.',
  },
  {
    label: 'Request Screenshot',
    text: 'Could you share the exact SMS text or a screenshot of the error banner so we can investigate immediately?',
  },
];

const STATUS_BADGE: Record<SupportTicket['status'], 'orange' | 'blue' | 'green' | 'neutral'> = {
  open: 'orange',
  pending: 'blue',
  solved: 'green',
  closed: 'neutral',
};

const PRIORITY_BADGE: Record<SupportTicket['priority'], 'red' | 'orange' | 'blue' | 'neutral'> = {
  urgent: 'red',
  high: 'orange',
  normal: 'blue',
  low: 'neutral',
};

export function AdminTicketsPage() {
  const user = useAppStore((s) => s.user);
  const canManage = userHasPermission(user, 'tickets.manage');

  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const [activeTicket, setActiveTicket] = useState<SupportTicket | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replyRole, setReplyRole] = useState<'admin' | 'note'>('admin');
  const [nextStatus, setNextStatus] = useState<SupportTicket['status']>('pending');
  const [nextAssignee, setNextAssignee] = useState('Unassigned');
  const [sending, setSending] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      setTickets(await api.adminGetTickets());
    } catch {
      toast.error('Failed to load support tickets');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (q) {
        const hay = `${t.id} ${t.subject} ${t.userName} ${t.userEmail}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tickets, search, statusFilter, priorityFilter, categoryFilter]);

  const openTicket = (t: SupportTicket) => {
    setActiveTicket(t);
    setNextStatus(t.status);
    setNextAssignee(t.assignedTo || 'Unassigned');
    setReplyText('');
    setReplyRole('admin');
  };

  const handleSendReply = async () => {
    if (!activeTicket || !canManage) return;
    if (!replyText.trim()) {
      toast.error('Enter a reply or internal note');
      return;
    }
    setSending(true);
    try {
      const updated = await api.adminReplyTicket(
        activeTicket.id,
        {
          body: replyText.trim(),
          role: replyRole,
          status: nextStatus,
          assignedTo: nextAssignee,
        },
        user?.name ?? 'Admin',
      );
      setTickets((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setActiveTicket({ ...updated });
      setReplyText('');
      toast.success(replyRole === 'note' ? 'Internal note added' : 'Reply sent to merchant');
    } catch {
      toast.error('Failed to update ticket');
    } finally {
      setSending(false);
    }
  };

  const openCount = tickets.filter((t) => t.status === 'open').length;
  const urgentCount = tickets.filter((t) => t.priority === 'urgent' || t.priority === 'high').length;
  const rated = tickets.filter((t) => typeof t.rating === 'number');
  const avgRating = rated.length ? (rated.reduce((s, t) => s + (t.rating ?? 0), 0) / rated.length).toFixed(1) : '—';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Support Tickets</h1>
        <p className="text-sm text-slate-500 mt-1">
          Respond to merchant inquiries, add internal staff notes, assign owners, and track SLA satisfaction.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500">Open Tickets</p>
          <p className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-1 tabular-nums">{openCount}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500">High / Urgent Priority</p>
          <p className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-1 tabular-nums">{urgentCount}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500">Avg. CSAT Rating</p>
          <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums flex items-center gap-1.5">
            {avgRating} {avgRating !== '—' && <Star className="h-5 w-5 fill-amber-400 text-amber-400" />}
          </p>
        </Card>
      </div>

      <Card className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Input
          placeholder="Search ticket ID, user, subject..."
          leftIcon={<Search className="h-4 w-4" />}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} options={STATUS_FILTER_OPTIONS} />
        <Select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} options={PRIORITY_FILTER_OPTIONS} />
        <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} options={CATEGORY_FILTER_OPTIONS} />
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading tickets...</div>
        ) : filtered.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={<LifeBuoy className="h-6 w-6" />}
              title="No matching tickets"
              description="Try clearing filters to inspect the full support queue."
            />
          </div>
        ) : (
          <Table>
            <THead>
              <Tr>
                <Th>Ticket</Th>
                <Th>Merchant</Th>
                <Th>Category</Th>
                <Th>Priority</Th>
                <Th>Status</Th>
                <Th>Assignee</Th>
                <Th>Rating</Th>
                <Th className="text-right">Action</Th>
              </Tr>
            </THead>
            <TBody>
              {filtered.map((t) => (
                <Tr key={t.id}>
                  <Td>
                    <p className="font-mono text-[11px] font-bold text-indigo-600 dark:text-indigo-400">{t.id}</p>
                    <p className="font-semibold text-slate-900 dark:text-white line-clamp-1 max-w-xs">{t.subject}</p>
                  </Td>
                  <Td>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">{t.userName}</p>
                    <p className="text-[11px] text-slate-500">{t.userEmail}</p>
                  </Td>
                  <Td>
                    <Badge tone="neutral">{t.category}</Badge>
                  </Td>
                  <Td>
                    <Badge tone={PRIORITY_BADGE[t.priority]}>{t.priority}</Badge>
                  </Td>
                  <Td>
                    <Badge tone={STATUS_BADGE[t.status]}>{t.status}</Badge>
                  </Td>
                  <Td className="text-xs text-slate-600 dark:text-slate-300">{t.assignedTo || 'Unassigned'}</Td>
                  <Td>
                    {typeof t.rating === 'number' ? (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-600 dark:text-amber-400">
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                        {t.rating}/5
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">—</span>
                    )}
                  </Td>
                  <Td className="text-right">
                    <Button variant="outline" size="sm" onClick={() => openTicket(t)}>
                      Open Thread
                    </Button>
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
      </Card>

      <Modal
        open={Boolean(activeTicket)}
        onClose={() => setActiveTicket(null)}
        title={activeTicket ? `${activeTicket.id} · ${activeTicket.subject}` : 'Ticket'}
        maxWidth="lg"
      >
        {activeTicket && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={PRIORITY_BADGE[activeTicket.priority]}>{activeTicket.priority}</Badge>
                <Badge tone={STATUS_BADGE[activeTicket.status]}>{activeTicket.status}</Badge>
                <span className="text-xs text-slate-500">
                  {activeTicket.userName} ({activeTicket.userEmail})
                </span>
              </div>
              <span className="text-[11px] text-slate-500">SLA due {formatDateTime(activeTicket.slaDueAt)}</span>
            </div>

            {/* Thread messages */}
            <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
              {activeTicket.messages.map((m) => {
                const isNote = m.senderRole === 'note';
                const isAdmin = m.senderRole === 'admin';
                return (
                  <div
                    key={m.id}
                    className={`p-3.5 rounded-2xl border text-xs space-y-1 ${
                      isNote
                        ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/60'
                        : isAdmin
                          ? 'bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800/60'
                          : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                        {isNote && <Lock className="h-3 w-3 text-amber-600" />}
                        {!isNote && isAdmin && <MessageSquare className="h-3 w-3 text-indigo-600" />}
                        {m.senderName}
                        {isNote && (
                          <span className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-400">
                            Internal Note
                          </span>
                        )}
                      </span>
                      <span className="text-[10px] text-slate-500">{formatDateTime(m.createdAt)}</span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">{m.body}</p>
                  </div>
                );
              })}
            </div>

            {canManage && (
              <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Select
                    label="Update Status"
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value as SupportTicket['status'])}
                    options={[
                      { value: 'open', label: 'Open' },
                      { value: 'pending', label: 'Pending' },
                      { value: 'solved', label: 'Solved' },
                      { value: 'closed', label: 'Closed' },
                    ]}
                  />
                  <Select
                    label="Assign To"
                    value={nextAssignee}
                    onChange={(e) => setNextAssignee(e.target.value)}
                    options={ASSIGNEE_OPTIONS}
                  />
                </div>

                {/* Reply mode switcher + canned replies */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setReplyRole('admin')}
                      className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                        replyRole === 'admin' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Public Reply
                    </button>
                    <button
                      type="button"
                      onClick={() => setReplyRole('note')}
                      className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1 cursor-pointer ${
                        replyRole === 'note' ? 'bg-amber-500 text-slate-950 shadow-xs' : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Lock className="h-3 w-3" />
                      Internal Note
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {CANNED_REPLIES.map((cr) => (
                      <button
                        key={cr.label}
                        type="button"
                        onClick={() => setReplyText(cr.text)}
                        className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-indigo-50 hover:text-indigo-700 cursor-pointer"
                      >
                        + {cr.label}
                      </button>
                    ))}
                  </div>
                </div>

                <textarea
                  rows={3}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={
                    replyRole === 'note'
                      ? 'Add a private note visible only to PayNest staff...'
                      : 'Write a helpful reply to the merchant...'
                  }
                  className="w-full rounded-2xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 px-4 py-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-4 focus:border-blue-500 focus:ring-blue-500/15"
                />

                <div className="flex justify-end gap-2">
                  <Button variant="outline" size="md" onClick={() => setActiveTicket(null)}>
                    Close
                  </Button>
                  <Button
                    size="md"
                    loading={sending}
                    leftIcon={<Send className="h-4 w-4" />}
                    onClick={handleSendReply}
                  >
                    {replyRole === 'note' ? 'Save Internal Note' : 'Send Reply'}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
