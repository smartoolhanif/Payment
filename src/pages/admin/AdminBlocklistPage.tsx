import { useEffect, useMemo, useState } from 'react';
import { Ban, Pencil, Plus, Search, Trash2 } from 'lucide-react';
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
import type { BlocklistItem, BlocklistType } from '../../types';
import { formatDate } from '../../utils/format';

const TYPE_OPTIONS = [
  { value: 'ip', label: 'IP Address' },
  { value: 'cidr', label: 'CIDR Range' },
  { value: 'phone', label: 'Phone Number' },
  { value: 'email', label: 'Email Address' },
  { value: 'domain', label: 'Email Domain' },
  { value: 'device', label: 'Device Fingerprint' },
];

const TYPE_FILTER_OPTIONS = [{ value: 'all', label: 'All Types' }, ...TYPE_OPTIONS];

const TYPE_BADGE: Record<BlocklistType, 'red' | 'orange' | 'purple' | 'blue' | 'cyan' | 'neutral'> = {
  ip: 'red',
  cidr: 'orange',
  phone: 'purple',
  email: 'blue',
  domain: 'cyan',
  device: 'neutral',
};

const PLACEHOLDERS: Record<BlocklistType, string> = {
  ip: '185.220.101.44',
  cidr: '45.125.221.0/24',
  phone: '01900001122',
  email: 'abuser@example.com',
  domain: 'mailinator.com',
  device: 'fp_99f1c2ab3300',
};

interface FormState {
  id?: string;
  type: BlocklistType;
  value: string;
  reason: string;
  expiresAt: string;
  active: boolean;
}

const DEFAULT_FORM: FormState = {
  type: 'ip',
  value: '',
  reason: '',
  expiresAt: '',
  active: true,
};

export function AdminBlocklistPage() {
  const user = useAppStore((s) => s.user);
  const canManage = userHasPermission(user, 'blocklist.manage');

  const [items, setItems] = useState<BlocklistItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<FormState>(DEFAULT_FORM);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<BlocklistItem | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      setItems(await api.adminGetBlocklist());
    } catch {
      toast.error('Failed to load blocklist');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((b) => {
      if (typeFilter !== 'all' && b.type !== typeFilter) return false;
      if (q && !`${b.value} ${b.reason} ${b.createdBy}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, search, typeFilter]);

  const openCreate = () => {
    setForm(DEFAULT_FORM);
    setModalOpen(true);
  };

  const openEdit = (item: BlocklistItem) => {
    setForm({
      id: item.id,
      type: item.type,
      value: item.value,
      reason: item.reason,
      expiresAt: item.expiresAt ? item.expiresAt.slice(0, 10) : '',
      active: item.active,
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!form.value.trim()) {
      toast.error('Value is required');
      return;
    }
    setSaving(true);
    try {
      await api.adminSaveBlocklistEntry(
        {
          id: form.id,
          type: form.type,
          value: form.value.trim(),
          reason: form.reason.trim(),
          expiresAt: form.expiresAt ? new Date(form.expiresAt).toISOString() : null,
          active: form.active,
        },
        user?.name ?? 'Admin',
      );
      toast.success(form.id ? 'Blocklist entry updated' : 'Added to blocklist');
      setModalOpen(false);
      await load();
    } catch {
      toast.error('Failed to save blocklist entry');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (item: BlocklistItem) => {
    if (!canManage) return;
    try {
      await api.adminSaveBlocklistEntry(
        {
          id: item.id,
          type: item.type,
          value: item.value,
          reason: item.reason,
          expiresAt: item.expiresAt ?? null,
          active: !item.active,
        },
        user?.name ?? 'Admin',
      );
      setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, active: !x.active } : x)));
      toast.success(!item.active ? 'Rule enabled' : 'Rule paused');
    } catch {
      toast.error('Could not toggle rule');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await api.adminDeleteBlocklistEntry(deleteTarget.id, user?.name ?? 'Admin');
      setItems((prev) => prev.filter((x) => x.id !== deleteTarget.id));
      toast.success('Blocklist rule removed');
      setDeleteTarget(null);
    } catch {
      toast.error('Failed to remove rule');
    } finally {
      setSaving(false);
    }
  };

  const totalHits = items.reduce((s, b) => s + b.hits, 0);
  const activeCount = items.filter((b) => b.active).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <Ban className="h-6 w-6 text-rose-600 dark:text-rose-400" />
            IP &amp; Number Blocklist
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Enforce hard blocks on registration, login, invoice creation, and payment submission across IPs, CIDRs, phones, emails, domains, and devices.
          </p>
        </div>
        {canManage && (
          <Button size="md" leftIcon={<Plus className="h-4 w-4" />} onClick={openCreate}>
            Add Rule
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500">Total Rules</p>
          <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">{items.length}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500">Active Rules</p>
          <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">{activeCount}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500">Blocked Attempts</p>
          <p className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-1 tabular-nums">{totalHits}</p>
        </Card>
      </div>

      <Card className="p-4 flex flex-col sm:flex-row gap-3">
        <div className="flex-1">
          <Input
            placeholder="Search IP, domain, email, phone, reason..."
            leftIcon={<Search className="h-4 w-4" />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="w-full sm:w-52">
          <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} options={TYPE_FILTER_OPTIONS} />
        </div>
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading blocklist...</div>
        ) : filtered.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={<Ban className="h-6 w-6" />}
              title="No blocklist rules"
              description="Add an IP address, CIDR range, phone number, or disposable email domain to block abusive traffic."
            />
          </div>
        ) : (
          <Table>
            <THead>
              <Tr>
                <Th>Type</Th>
                <Th>Value</Th>
                <Th>Reason</Th>
                <Th>Hits</Th>
                <Th>Expires</Th>
                <Th>Active</Th>
                <Th className="text-right">Actions</Th>
              </Tr>
            </THead>
            <TBody>
              {filtered.map((item) => (
                <Tr key={item.id}>
                  <Td>
                    <Badge tone={TYPE_BADGE[item.type]}>{item.type.toUpperCase()}</Badge>
                  </Td>
                  <Td className="font-mono text-xs font-bold text-slate-900 dark:text-white">{item.value}</Td>
                  <Td className="whitespace-normal max-w-xs text-xs text-slate-600 dark:text-slate-300">
                    {item.reason || '—'}
                  </Td>
                  <Td className="text-xs font-semibold tabular-nums">{item.hits}</Td>
                  <Td className="text-xs text-slate-500">{item.expiresAt ? formatDate(item.expiresAt) : 'Never'}</Td>
                  <Td>
                    <Toggle
                      size="sm"
                      checked={item.active}
                      onChange={() => handleToggle(item)}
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
                          aria-label="Edit rule"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          aria-label="Delete rule"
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={form.id ? 'Edit Blocklist Rule' : 'Add Blocklist Rule'} maxWidth="md">
        <div className="space-y-4">
          <Select
            label="Identifier Type"
            value={form.type}
            onChange={(e) => setForm({ ...form, type: e.target.value as BlocklistType })}
            options={TYPE_OPTIONS}
          />
          <Input
            label="Value to Block"
            placeholder={PLACEHOLDERS[form.type]}
            value={form.value}
            onChange={(e) => setForm({ ...form, value: e.target.value })}
          />
          <Input
            label="Reason"
            placeholder="Why is this identifier being blocked?"
            value={form.reason}
            onChange={(e) => setForm({ ...form, reason: e.target.value })}
          />
          <Input
            label="Expiration Date (optional)"
            type="date"
            value={form.expiresAt}
            onChange={(e) => setForm({ ...form, expiresAt: e.target.value })}
          />
          <Toggle
            checked={form.active}
            onChange={(checked) => setForm({ ...form, active: checked })}
            label="Rule active immediately"
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="md" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button size="md" loading={saving} onClick={handleSave}>Save Rule</Button>
          </div>
        </div>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={saving}
        destructive
        title="Remove blocklist rule?"
        description={`${deleteTarget?.type.toUpperCase()}: ${deleteTarget?.value} will no longer be blocked.`}
        confirmLabel="Remove"
      />
    </div>
  );
}
