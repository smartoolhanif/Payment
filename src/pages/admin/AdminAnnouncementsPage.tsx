import { useEffect, useState } from 'react';
import { Megaphone, Pencil, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  Badge,
  Button,
  Card,
  ConfirmModal,
  EmptyState,
  Input,
  Modal,
  Select,
  Table,
  TBody,
  Td,
  Th,
  THead,
  Toggle,
  Tr,
} from '../../components/ui';
import { userHasPermission } from '../../config/permissions';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { AnnouncementItem } from '../../types';
import { formatDate } from '../../utils/format';

const PLACEMENT_OPTIONS = [
  { value: 'topbar', label: 'Top Bar Banner' },
  { value: 'popup', label: 'Dashboard Popup Modal' },
];

const AUDIENCE_OPTIONS = [
  { value: 'all', label: 'All Users' },
  { value: 'plan_trial', label: 'Trial Plan Merchants' },
  { value: 'plan_pro', label: 'Pro Plan Merchants' },
  { value: 'plan_business', label: 'Business Plan Merchants' },
];

const TONE_OPTIONS = [
  { value: 'indigo', label: 'Indigo (Default)' },
  { value: 'blue', label: 'Blue (Info)' },
  { value: 'green', label: 'Green (Success)' },
  { value: 'orange', label: 'Orange (Warning)' },
  { value: 'red', label: 'Red (Urgent)' },
];

const TONE_BADGE: Record<AnnouncementItem['tone'], 'purple' | 'blue' | 'green' | 'orange' | 'red'> = {
  indigo: 'purple',
  blue: 'blue',
  green: 'green',
  orange: 'orange',
  red: 'red',
};

const TONE_BANNER: Record<AnnouncementItem['tone'], string> = {
  indigo: 'bg-indigo-600 text-white',
  blue: 'bg-blue-600 text-white',
  green: 'bg-emerald-600 text-white',
  orange: 'bg-amber-500 text-slate-950',
  red: 'bg-rose-600 text-white',
};

interface FormState {
  id?: string;
  title: string;
  message: string;
  placement: AnnouncementItem['placement'];
  audience: string;
  tone: AnnouncementItem['tone'];
  linkUrl: string;
  dismissible: boolean;
  active: boolean;
  startsAt: string;
  endsAt: string;
}

const DEFAULT_FORM: FormState = {
  title: '',
  message: '',
  placement: 'topbar',
  audience: 'all',
  tone: 'indigo',
  linkUrl: '',
  dismissible: true,
  active: true,
  startsAt: '',
  endsAt: '',
};

export function AdminAnnouncementsPage() {
  const user = useAppStore((s) => s.user);
  const canManage = userHasPermission(user, 'campaigns.manage');

  const [items, setItems] = useState<AnnouncementItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<FormState>(DEFAULT_FORM);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AnnouncementItem | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      setItems(await api.adminGetAnnouncements());
    } catch {
      toast.error('Failed to load announcements');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setForm(DEFAULT_FORM);
    setModalOpen(true);
  };

  const openEdit = (item: AnnouncementItem) => {
    setForm({
      id: item.id,
      title: item.title,
      message: item.message,
      placement: item.placement,
      audience: item.audience,
      tone: item.tone,
      linkUrl: item.linkUrl,
      dismissible: item.dismissible,
      active: item.active,
      startsAt: item.startsAt ? item.startsAt.slice(0, 10) : '',
      endsAt: item.endsAt ? item.endsAt.slice(0, 10) : '',
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!form.title.trim() || !form.message.trim()) {
      toast.error('Title and message are required');
      return;
    }
    setSaving(true);
    try {
      await api.adminSaveAnnouncement(
        {
          id: form.id,
          title: form.title.trim(),
          message: form.message.trim(),
          placement: form.placement,
          audience: form.audience,
          tone: form.tone,
          linkUrl: form.linkUrl.trim(),
          dismissible: form.dismissible,
          active: form.active,
          startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : null,
          endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null,
        },
        user?.name ?? 'Admin',
      );
      toast.success(form.id ? 'Announcement updated' : 'Announcement created');
      setModalOpen(false);
      await load();
    } catch {
      toast.error('Failed to save announcement');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (item: AnnouncementItem) => {
    if (!canManage) return;
    try {
      await api.adminSaveAnnouncement(
        { id: item.id, title: item.title, message: item.message, active: !item.active },
        user?.name ?? 'Admin',
      );
      setItems((prev) => prev.map((a) => (a.id === item.id ? { ...a, active: !a.active } : a)));
      toast.success(!item.active ? 'Announcement activated' : 'Announcement paused');
    } catch {
      toast.error('Failed to toggle announcement');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await api.adminDeleteAnnouncement(deleteTarget.id, user?.name ?? 'Admin');
      setItems((prev) => prev.filter((a) => a.id !== deleteTarget.id));
      toast.success('Announcement deleted');
      setDeleteTarget(null);
    } catch {
      toast.error('Failed to delete announcement');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Announcements</h1>
          <p className="text-sm text-slate-500 mt-1">
            Publish targeted topbar banners and popup alerts for merchant segments with scheduling and dismiss controls.
          </p>
        </div>
        {canManage && (
          <Button size="md" onClick={openCreate} leftIcon={<Plus className="h-4 w-4" />}>
            New Announcement
          </Button>
        )}
      </div>

      <Card className="overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading announcements...</div>
        ) : items.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={<Megaphone className="h-6 w-6" />}
              title="No announcements yet"
              description="Create a banner or modal alert to communicate maintenance windows, new features, or offers."
              action={canManage ? <Button size="sm" onClick={openCreate}>Create Announcement</Button> : undefined}
            />
          </div>
        ) : (
          <Table>
            <THead>
              <Tr>
                <Th>Announcement</Th>
                <Th>Placement</Th>
                <Th>Audience</Th>
                <Th>Tone</Th>
                <Th>Schedule</Th>
                <Th>Status</Th>
                <Th className="text-right">Actions</Th>
              </Tr>
            </THead>
            <TBody>
              {items.map((item) => (
                <Tr key={item.id}>
                  <Td>
                    <p className="font-semibold text-slate-900 dark:text-white">{item.title}</p>
                    <p className="text-xs text-slate-500 line-clamp-1 max-w-xs">{item.message}</p>
                  </Td>
                  <Td>
                    <Badge tone={item.placement === 'popup' ? 'purple' : 'blue'}>
                      {item.placement === 'popup' ? 'Popup' : 'Topbar'}
                    </Badge>
                  </Td>
                  <Td className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    {AUDIENCE_OPTIONS.find((o) => o.value === item.audience)?.label ?? item.audience}
                  </Td>
                  <Td>
                    <Badge tone={TONE_BADGE[item.tone]}>{item.tone}</Badge>
                  </Td>
                  <Td className="text-xs text-slate-500 whitespace-nowrap">
                    {item.startsAt || item.endsAt
                      ? `${item.startsAt ? formatDate(item.startsAt) : 'Now'} → ${item.endsAt ? formatDate(item.endsAt) : 'Always'}`
                      : 'Always on'}
                  </Td>
                  <Td>
                    <Toggle
                      size="sm"
                      checked={item.active}
                      onChange={() => handleToggleActive(item)}
                      disabled={!canManage}
                    />
                  </Td>
                  <Td className="text-right">
                    {canManage && (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          className="p-2 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          aria-label="Edit announcement"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          aria-label="Delete announcement"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? 'Edit Announcement' : 'New Announcement'}
        maxWidth="lg"
      >
        <div className="space-y-4">
          {/* Live Banner Preview */}
          <div className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 ${TONE_BANNER[form.tone]}`}>
            <span className="truncate">
              <strong>{form.title || 'Banner Title'}:</strong> {form.message || 'Your message preview appears here.'}
            </span>
            {form.dismissible && <span className="opacity-75 shrink-0">✕</span>}
          </div>

          <Input
            label="Title"
            placeholder="e.g. Scheduled bKash maintenance"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
          />
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">Message</label>
            <textarea
              rows={3}
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
              placeholder="Write a clear announcement message..."
              className="w-full rounded-2xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 px-4 py-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-4 focus:border-blue-500 focus:ring-blue-500/15"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select
              label="Placement"
              value={form.placement}
              onChange={(e) => setForm({ ...form, placement: e.target.value as AnnouncementItem['placement'] })}
              options={PLACEMENT_OPTIONS}
            />
            <Select
              label="Audience Segment"
              value={form.audience}
              onChange={(e) => setForm({ ...form, audience: e.target.value })}
              options={AUDIENCE_OPTIONS}
            />
            <Select
              label="Color Tone"
              value={form.tone}
              onChange={(e) => setForm({ ...form, tone: e.target.value as AnnouncementItem['tone'] })}
              options={TONE_OPTIONS}
            />
          </div>

          <Input
            label="Optional Action URL"
            placeholder="https://paynest.bd/app/plans"
            value={form.linkUrl}
            onChange={(e) => setForm({ ...form, linkUrl: e.target.value })}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Starts On (optional)"
              type="date"
              value={form.startsAt}
              onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
            />
            <Input
              label="Ends On (optional)"
              type="date"
              value={form.endsAt}
              onChange={(e) => setForm({ ...form, endsAt: e.target.value })}
            />
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-1">
            <Toggle
              checked={form.dismissible}
              onChange={(checked) => setForm({ ...form, dismissible: checked })}
              label="Allow users to dismiss"
            />
            <Toggle
              checked={form.active}
              onChange={(checked) => setForm({ ...form, active: checked })}
              label="Active immediately"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button variant="outline" size="md" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button size="md" loading={saving} onClick={handleSave}>
              {form.id ? 'Save Changes' : 'Publish Announcement'}
            </Button>
          </div>
        </div>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={saving}
        destructive
        title="Delete announcement?"
        description={`"${deleteTarget?.title ?? ''}" will be permanently removed and logged in the audit trail.`}
        confirmLabel="Delete"
      />
    </div>
  );
}
