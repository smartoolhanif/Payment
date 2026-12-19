import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CreditCard,
  Crown,
  History,
  MessageSquareText,
  NotebookPen,
  ShieldAlert,
  Smartphone,
  Store,
  Trash2,
  UserCheck,
  Wallet,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button, Card, ConfirmModal, Input, Modal, Select, TableWrap, Td, Th, Toggle } from '../../components/ui';
import { userHasPermission } from '../../config/permissions';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { AdminUserDetail, LimitsOverride, Plan } from '../../types';
import { classNames, formatBdt, formatShortDate } from '../../utils/format';

type TabKey = 'overview' | 'plan' | 'assets' | 'payments' | 'billing' | 'activity' | 'notes';

const TABS: Array<{ key: TabKey; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { key: 'overview', label: 'Overview', icon: UserCheck },
  { key: 'plan', label: 'Plan & Subscription', icon: Crown },
  { key: 'assets', label: 'Brands / Wallets / Devices', icon: Store },
  { key: 'payments', label: 'Payments & SMS', icon: MessageSquareText },
  { key: 'billing', label: 'Billing & Credits', icon: CreditCard },
  { key: 'activity', label: 'Activity', icon: History },
  { key: 'notes', label: 'Notes', icon: NotebookPen },
];

export function AdminUserDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const currentUser = useAppStore((s) => s.user);
  const startImpersonation = useAppStore((s) => s.startImpersonation);

  const [detail, setDetail] = useState<AdminUserDetail | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [tab, setTab] = useState<TabKey>('overview');
  const [loading, setLoading] = useState(true);

  // Overview edit state
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editTags, setEditTags] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // Plan modal state
  const [planModal, setPlanModal] = useState<'assign' | 'extend' | null>(null);
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [planDays, setPlanDays] = useState('30');
  const [planReason, setPlanReason] = useState('');
  const [revokeConfirm, setRevokeConfirm] = useState(false);

  // Limits override state
  const [ovBrands, setOvBrands] = useState('');
  const [ovDevices, setOvDevices] = useState('');
  const [ovWallets, setOvWallets] = useState('');
  const [ovMonthly, setOvMonthly] = useState('');
  const [ovRemoveBrand, setOvRemoveBrand] = useState(false);

  // Credit modal state
  const [creditDelta, setCreditDelta] = useState('500');
  const [creditReason, setCreditReason] = useState('');

  // Delete confirm
  const [deleteConfirm, setDeleteConfirm] = useState(false);

  const canManageSubs = userHasPermission(currentUser, 'subscriptions.manage');
  const canEdit = userHasPermission(currentUser, 'users.edit');
  const canSuspend = userHasPermission(currentUser, 'users.suspend');
  const canImpersonate = userHasPermission(currentUser, 'users.impersonate');

  const loadData = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [d, p] = await Promise.all([api.adminGetUserDetail(id), api.adminGetAllPlans()]);
      setDetail(d);
      setPlans(p);
      setEditName(d.user.name);
      setEditPhone(d.user.phone);
      setEditTags((d.user.tags ?? []).join(', '));
      setEditNotes(d.user.internalNotes ?? '');
      setSelectedPlanId(d.user.planId || p[0]?.id || '');
      const ov = d.user.limitsOverride;
      setOvBrands(ov?.maxBrands !== undefined ? String(ov.maxBrands) : '');
      setOvDevices(ov?.maxDevices !== undefined ? String(ov.maxDevices) : '');
      setOvWallets(ov?.maxWallets !== undefined ? String(ov.maxWallets) : '');
      setOvMonthly(ov?.maxMonthlyPayments !== undefined ? String(ov.maxMonthlyPayments) : '');
      setOvRemoveBrand(ov?.removeBranding ?? d.effectiveLimits.removeBranding);
    } catch {
      toast.error('User not found');
      navigate('/admin/users');
    } finally {
      setLoading(false);
    }
  }, [id, navigate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (loading || !detail) {
    return (
      <Card padding="lg" className="text-center text-sm text-slate-500">
        Loading merchant profile...
      </Card>
    );
  }

  const { user, effectiveLimits } = detail;

  const saveProfile = async () => {
    if (!currentUser) return;
    await api.adminUpdateUserProfile(
      user.id,
      {
        name: editName.trim(),
        phone: editPhone.trim(),
        tags: editTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      },
      currentUser.name,
    );
    toast.success('Profile updated');
    loadData();
  };

  const saveNotes = async () => {
    if (!currentUser) return;
    await api.adminUpdateUserProfile(user.id, { internalNotes: editNotes }, currentUser.name);
    toast.success('Internal notes saved');
    loadData();
  };

  const saveOverrides = async () => {
    if (!currentUser) return;
    const override: LimitsOverride = {};
    if (ovBrands !== '') override.maxBrands = Number(ovBrands);
    if (ovDevices !== '') override.maxDevices = Number(ovDevices);
    if (ovWallets !== '') override.maxWallets = Number(ovWallets);
    if (ovMonthly !== '') override.maxMonthlyPayments = Number(ovMonthly);
    override.removeBranding = ovRemoveBrand;
    await api.adminUpdateUserProfile(
      user.id,
      { limitsOverride: Object.keys(override).length ? override : null },
      currentUser.name,
    );
    toast.success('Custom limit overrides saved');
    loadData();
  };

  const clearOverrides = async () => {
    if (!currentUser) return;
    await api.adminUpdateUserProfile(user.id, { limitsOverride: null }, currentUser.name);
    toast.success('Cleared custom overrides (reverted to plan defaults)');
    loadData();
  };

  const handleStatusChange = async (status: 'active' | 'suspended' | 'banned') => {
    if (!currentUser) return;
    await api.adminUpdateUserProfile(user.id, { status }, currentUser.name);
    toast.success(`Account marked ${status}`);
    loadData();
  };

  const meterPct = (used: number, max: number) => Math.min(100, Math.round((used / Math.max(1, max)) * 100));

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <Link to="/admin/users" className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Users
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">{user.name}</h1>
            <Badge tone={user.status === 'active' ? 'green' : user.status === 'suspended' ? 'orange' : 'red'} className="capitalize">
              {user.status}
            </Badge>
            <span
              className="px-2 py-0.5 rounded-md text-xs font-bold text-white"
              style={{ backgroundColor: user.planColor || '#64748b' }}
            >
              {user.planName}
            </span>
          </div>
          <p className="text-xs text-slate-500">
            {user.email} · {user.phone} · Joined {formatShortDate(user.createdAt)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canImpersonate && user.role === 'user' && (
            <Button
              size="sm"
              variant="outline"
              leftIcon={<UserCheck className="h-4 w-4" />}
              onClick={async () => {
                if (!currentUser) return;
                await api.adminRecordImpersonation(user, currentUser.name);
                startImpersonation(user);
                toast.success(`Impersonating ${user.name}`);
                navigate('/app');
              }}
            >
              Impersonate
            </Button>
          )}
          {canSuspend && user.status === 'active' && (
            <Button size="sm" variant="secondary" onClick={() => handleStatusChange('suspended')}>
              Suspend
            </Button>
          )}
          {canSuspend && user.status !== 'active' && (
            <Button size="sm" onClick={() => handleStatusChange('active')}>
              Activate
            </Button>
          )}
          {canSuspend && user.status !== 'banned' && (
            <Button size="sm" variant="danger" leftIcon={<ShieldAlert className="h-4 w-4" />} onClick={() => handleStatusChange('banned')}>
              Ban
            </Button>
          )}
          {canSuspend && (
            <Button size="sm" variant="danger" leftIcon={<Trash2 className="h-4 w-4" />} onClick={() => setDeleteConfirm(true)}>
              Delete
            </Button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 border-b border-slate-200 dark:border-slate-800">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={classNames(
                'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer',
                active
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800',
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Overview */}
      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <Card padding="lg" className="lg:col-span-2 space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Profile Details</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input label="Full Name" value={editName} onChange={(e) => setEditName(e.target.value)} disabled={!canEdit} />
              <Input label="Phone" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} disabled={!canEdit} />
            </div>
            <Input
              label="Tags (comma separated)"
              placeholder="VIP, high-volume, renewal-watch"
              value={editTags}
              onChange={(e) => setEditTags(e.target.value)}
              disabled={!canEdit}
            />
            {canEdit && (
              <div className="flex justify-end">
                <Button size="sm" onClick={saveProfile}>
                  Save Profile
                </Button>
              </div>
            )}
          </Card>

          <Card padding="lg" className="space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Account Snapshot</h2>
            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Wallet / Credit</span>
                <span className="font-bold tabular-nums">{formatBdt(user.walletBalance, 0)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Total Collected</span>
                <span className="font-bold tabular-nums">{formatBdt(user.totalCollected, 0)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Plan Status</span>
                <Badge tone={user.planStatus === 'active' ? 'green' : user.planStatus === 'trial' ? 'blue' : 'red'} className="capitalize">
                  {user.planStatus}
                </Badge>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Plan Expiry</span>
                <span className="font-semibold">{user.planExpiresAt ? formatShortDate(user.planExpiresAt) : '—'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">2FA Enabled</span>
                <span className="font-semibold">{user.twoFactorEnabled ? 'Yes' : 'No'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Last Login</span>
                <span className="font-semibold">{user.lastLoginAt ? formatShortDate(user.lastLoginAt) : 'Never'}</span>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 2: Plan & Subscription */}
      {tab === 'plan' && (
        <div className="space-y-5">
          <Card padding="lg" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Active Entitlement</h2>
                <p className="text-xs text-slate-500">
                  {user.planName} · Expires {user.planExpiresAt ? formatShortDate(user.planExpiresAt) : 'Not set'}
                </p>
              </div>
              {canManageSubs && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    onClick={() => {
                      setPlanDays(String(plans.find((p) => p.id === selectedPlanId)?.durationDays ?? 30));
                      setPlanReason('');
                      setPlanModal('assign');
                    }}
                  >
                    Assign / Change Plan
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setPlanDays('30');
                      setPlanReason('');
                      setPlanModal('extend');
                    }}
                  >
                    Extend Days
                  </Button>
                  {user.planId && (
                    <Button size="sm" variant="danger" onClick={() => setRevokeConfirm(true)}>
                      Revoke Plan
                    </Button>
                  )}
                </div>
              )}
            </div>

            {/* Usage Meters */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
              {[
                { label: 'Brands', used: user.brandsUsed, limit: effectiveLimits.maxBrands },
                { label: 'Devices', used: user.devicesUsed, limit: effectiveLimits.maxDevices },
                { label: 'Wallets', used: user.walletsUsed, limit: effectiveLimits.maxWallets },
                { label: 'Monthly Payments', used: user.paymentsThisMonth, limit: effectiveLimits.maxMonthlyPayments },
              ].map((m) => (
                <div key={m.label} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1.5">
                  <div className="flex justify-between text-xs font-bold">
                    <span className="text-slate-600 dark:text-slate-300">{m.label}</span>
                    <span className="tabular-nums">
                      {m.used} / {m.limit}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                    <div
                      className={classNames(
                        'h-full rounded-full',
                        meterPct(m.used, m.limit) >= 90 ? 'bg-rose-500' : 'bg-indigo-600',
                      )}
                      style={{ width: `${meterPct(m.used, m.limit)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* Manual Limits Override */}
          <Card padding="lg" className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Manual Limit Overrides</h2>
                <p className="text-xs text-slate-500">Leave blank to inherit from the assigned plan.</p>
              </div>
              {canManageSubs && user.limitsOverride && (
                <Button size="sm" variant="ghost" onClick={clearOverrides}>
                  Reset to Plan Defaults
                </Button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Input label="Max Brands" type="number" placeholder={String(detail.plan?.maxBrands ?? 1)} value={ovBrands} onChange={(e) => setOvBrands(e.target.value)} disabled={!canManageSubs} />
              <Input label="Max Devices" type="number" placeholder={String(detail.plan?.maxDevices ?? 1)} value={ovDevices} onChange={(e) => setOvDevices(e.target.value)} disabled={!canManageSubs} />
              <Input label="Max Wallets" type="number" placeholder={String(detail.plan?.maxWallets ?? 2)} value={ovWallets} onChange={(e) => setOvWallets(e.target.value)} disabled={!canManageSubs} />
              <Input label="Monthly Payments" type="number" placeholder={String(detail.plan?.maxMonthlyPayments ?? 100)} value={ovMonthly} onChange={(e) => setOvMonthly(e.target.value)} disabled={!canManageSubs} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-sm">
                <Toggle size="sm" checked={ovRemoveBrand} onChange={setOvRemoveBrand} disabled={!canManageSubs} />
                <span>Override: White-label checkout (remove branding)</span>
              </label>
              {canManageSubs && (
                <Button size="sm" onClick={saveOverrides}>
                  Save Overrides
                </Button>
              )}
            </div>
          </Card>

          {/* Plan History Timeline */}
          <Card padding="none">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Plan History Timeline</h2>
            </div>
            <TableWrap>
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Action</Th>
                  <Th>Transition</Th>
                  <Th>Reason</Th>
                  <Th>Actor</Th>
                </tr>
              </thead>
              <tbody>
                {detail.planHistory.length === 0 ? (
                  <tr>
                    <Td colSpan={5} className="text-center py-6 text-slate-400">
                      No plan changes recorded yet.
                    </Td>
                  </tr>
                ) : (
                  detail.planHistory.map((h) => (
                    <tr key={h.id}>
                      <Td className="text-xs text-slate-500">{formatShortDate(h.createdAt)}</Td>
                      <Td>
                        <Badge tone={h.action === 'revoke' ? 'red' : h.action === 'upgrade' ? 'green' : 'blue'} className="capitalize">
                          {h.action.replace('_', ' ')}
                        </Badge>
                      </Td>
                      <Td className="text-xs">
                        {h.fromPlanName || 'None'} → <strong>{h.toPlanName || 'None'}</strong>
                        {h.daysDelta ? ` (+${h.daysDelta}d)` : ''}
                      </Td>
                      <Td className="text-xs text-slate-600 dark:text-slate-300">{h.reason || '—'}</Td>
                      <Td className="text-xs font-semibold">{h.actorName}</Td>
                    </tr>
                  ))
                )}
              </tbody>
            </TableWrap>
          </Card>
        </div>
      )}

      {/* TAB 3: Brands / Wallets / Devices */}
      {tab === 'assets' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <Card padding="md" className="space-y-3">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Store className="h-4 w-4 text-indigo-600" /> Brands ({detail.brands.length})
            </h3>
            {detail.brands.length === 0 ? (
              <p className="text-xs text-slate-400">No brands configured.</p>
            ) : (
              detail.brands.map((b) => (
                <div key={b.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold truncate">{b.name}</p>
                    <p className="text-slate-400 truncate font-mono">{b.brandKey.slice(0, 14)}...</p>
                  </div>
                  <Badge tone={b.active ? 'green' : 'neutral'}>{b.active ? 'Active' : 'Disabled'}</Badge>
                </div>
              ))
            )}
          </Card>
          <Card padding="md" className="space-y-3">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Wallet className="h-4 w-4 text-indigo-600" /> Wallets ({detail.wallets.length})
            </h3>
            {detail.wallets.length === 0 ? (
              <p className="text-xs text-slate-400">No wallets configured.</p>
            ) : (
              detail.wallets.map((w) => (
                <div key={w.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold uppercase">{w.method} · {w.type}</p>
                    <p className="text-slate-400 font-mono">{w.number}</p>
                  </div>
                  <Badge tone={w.active ? 'green' : 'neutral'}>{w.active ? 'Active' : 'Disabled'}</Badge>
                </div>
              ))
            )}
          </Card>
          <Card padding="md" className="space-y-3">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-indigo-600" /> Devices ({detail.devices.length})
            </h3>
            {detail.devices.length === 0 ? (
              <p className="text-xs text-slate-400">No devices paired.</p>
            ) : (
              detail.devices.map((d) => (
                <div key={d.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold truncate">{d.name}</p>
                    <p className="text-slate-400">{d.smsCount} SMS · {d.batteryPct ?? '—'}% batt</p>
                  </div>
                  <Badge tone={d.online ? 'green' : 'orange'}>{d.online ? 'Online' : 'Offline'}</Badge>
                </div>
              ))
            )}
          </Card>
        </div>
      )}

      {/* TAB 4: Payments & SMS */}
      {tab === 'payments' && (
        <div className="space-y-5">
          <Card padding="none">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-base font-bold">Recent Invoices ({detail.invoices.length})</h2>
            </div>
            <TableWrap>
              <thead>
                <tr>
                  <Th>Invoice</Th>
                  <Th>Method / TrxID</Th>
                  <Th>Amount</Th>
                  <Th>Status</Th>
                  <Th>Date</Th>
                </tr>
              </thead>
              <tbody>
                {detail.invoices.length === 0 ? (
                  <tr>
                    <Td colSpan={5} className="text-center py-6 text-slate-400">
                      No invoices yet.
                    </Td>
                  </tr>
                ) : (
                  detail.invoices.map((inv) => (
                    <tr key={inv.id}>
                      <Td className="font-mono text-xs font-bold">{inv.publicId}</Td>
                      <Td className="text-xs">
                        <span className="uppercase font-bold">{inv.method || '—'}</span> · <span className="font-mono">{inv.trxId || '—'}</span>
                      </Td>
                      <Td className="font-bold tabular-nums">{formatBdt(inv.amount, 0)}</Td>
                      <Td>
                        <Badge tone={inv.status === 'completed' ? 'green' : inv.status === 'pending' ? 'orange' : 'red'} className="capitalize">
                          {inv.status}
                        </Badge>
                      </Td>
                      <Td className="text-xs text-slate-500">{formatShortDate(inv.createdAt)}</Td>
                    </tr>
                  ))
                )}
              </tbody>
            </TableWrap>
          </Card>

          <Card padding="none">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-base font-bold">Recent SMS Logs ({detail.smsMessages.length})</h2>
            </div>
            <TableWrap>
              <thead>
                <tr>
                  <Th>Sender</Th>
                  <Th>TrxID</Th>
                  <Th>Amount</Th>
                  <Th>Status</Th>
                  <Th>Date</Th>
                </tr>
              </thead>
              <tbody>
                {detail.smsMessages.length === 0 ? (
                  <tr>
                    <Td colSpan={5} className="text-center py-6 text-slate-400">
                      No SMS synced yet.
                    </Td>
                  </tr>
                ) : (
                  detail.smsMessages.map((s) => (
                    <tr key={s.id}>
                      <Td className="font-bold text-xs">{s.sender}</Td>
                      <Td className="font-mono text-xs">{s.trxId || '—'}</Td>
                      <Td className="tabular-nums text-xs">{s.amount ? formatBdt(s.amount, 0) : '—'}</Td>
                      <Td>
                        <Badge tone={s.status === 'matched' ? 'green' : s.status === 'unused' ? 'blue' : 'neutral'} className="capitalize">
                          {s.status}
                        </Badge>
                      </Td>
                      <Td className="text-xs text-slate-500">{formatShortDate(s.receivedAt)}</Td>
                    </tr>
                  ))
                )}
              </tbody>
            </TableWrap>
          </Card>
        </div>
      )}

      {/* TAB 5: Billing & Credits */}
      {tab === 'billing' && (
        <div className="space-y-5">
          {canManageSubs && (
            <Card padding="lg" className="space-y-3">
              <h2 className="text-base font-bold">Adjust Credit / Wallet Balance</h2>
              <p className="text-xs text-slate-500">Current balance: <strong>{formatBdt(user.walletBalance, 0)}</strong></p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <Input label="Amount (+ to add, - to deduct)" type="number" value={creditDelta} onChange={(e) => setCreditDelta(e.target.value)} />
                <Input label="Reason" placeholder="Bonus credit / refund adjustment" value={creditReason} onChange={(e) => setCreditReason(e.target.value)} />
                <Button
                  size="md"
                  onClick={async () => {
                    if (!currentUser) return;
                    const delta = Number(creditDelta);
                    if (!Number.isFinite(delta) || delta === 0) {
                      toast.error('Enter a non-zero amount');
                      return;
                    }
                    await api.adminAdjustUserCredit(user.id, delta, creditReason, currentUser.name);
                    toast.success('Credit balance updated');
                    setCreditReason('');
                    loadData();
                  }}
                >
                  Apply Adjustment
                </Button>
              </div>
            </Card>
          )}

          <Card padding="none">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-base font-bold">Credit Adjustment Ledger</h2>
            </div>
            <TableWrap>
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Delta</Th>
                  <Th>Balance After</Th>
                  <Th>Reason</Th>
                  <Th>Actor</Th>
                </tr>
              </thead>
              <tbody>
                {detail.creditsLedger.length === 0 ? (
                  <tr>
                    <Td colSpan={5} className="text-center py-6 text-slate-400">
                      No credit adjustments yet.
                    </Td>
                  </tr>
                ) : (
                  detail.creditsLedger.map((c) => (
                    <tr key={c.id}>
                      <Td className="text-xs text-slate-500">{formatShortDate(c.createdAt)}</Td>
                      <Td className={classNames('font-bold tabular-nums', c.delta >= 0 ? 'text-emerald-600' : 'text-rose-600')}>
                        {c.delta >= 0 ? `+${formatBdt(c.delta, 0)}` : formatBdt(c.delta, 0)}
                      </Td>
                      <Td className="font-semibold tabular-nums">{formatBdt(c.balanceAfter, 0)}</Td>
                      <Td className="text-xs">{c.reason}</Td>
                      <Td className="text-xs font-semibold">{c.actorName}</Td>
                    </tr>
                  ))
                )}
              </tbody>
            </TableWrap>
          </Card>
        </div>
      )}

      {/* TAB 6: Activity */}
      {tab === 'activity' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <Card padding="none">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-base font-bold">Login History</h2>
            </div>
            <TableWrap>
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>IP</Th>
                  <Th>Device</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {detail.loginHistory.length === 0 ? (
                  <tr>
                    <Td colSpan={4} className="text-center py-6 text-slate-400">No login records.</Td>
                  </tr>
                ) : (
                  detail.loginHistory.map((l) => (
                    <tr key={l.id}>
                      <Td className="text-xs text-slate-500">{formatShortDate(l.createdAt)}</Td>
                      <Td className="font-mono text-xs">{l.ipAddress}</Td>
                      <Td className="text-xs truncate max-w-[160px]">{l.device}</Td>
                      <Td>
                        <Badge tone={l.status === 'success' ? 'green' : 'red'} className="capitalize">
                          {l.status}
                        </Badge>
                      </Td>
                    </tr>
                  ))
                )}
              </tbody>
            </TableWrap>
          </Card>

          <Card padding="none">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-base font-bold">Audit Entries</h2>
            </div>
            <TableWrap>
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Action</Th>
                  <Th>Actor</Th>
                </tr>
              </thead>
              <tbody>
                {detail.auditLogs.length === 0 ? (
                  <tr>
                    <Td colSpan={3} className="text-center py-6 text-slate-400">No audit entries.</Td>
                  </tr>
                ) : (
                  detail.auditLogs.map((a) => (
                    <tr key={a.id}>
                      <Td className="text-xs text-slate-500">{formatShortDate(a.createdAt)}</Td>
                      <Td className="font-mono text-xs">{a.action}</Td>
                      <Td className="text-xs font-semibold">{a.actor}</Td>
                    </tr>
                  ))
                )}
              </tbody>
            </TableWrap>
          </Card>
        </div>
      )}

      {/* TAB 7: Internal Notes */}
      {tab === 'notes' && (
        <Card padding="lg" className="space-y-4">
          <h2 className="text-base font-bold">Internal Admin Notes</h2>
          <p className="text-xs text-slate-500">Visible only to staff members; never shown to the merchant.</p>
          <textarea
            rows={6}
            value={editNotes}
            onChange={(e) => setEditNotes(e.target.value)}
            disabled={!canEdit}
            placeholder="Record follow-ups, verification notes, or support context..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          {canEdit && (
            <div className="flex justify-end">
              <Button size="sm" onClick={saveNotes}>
                Save Notes
              </Button>
            </div>
          )}
        </Card>
      )}

      {/* Assign / Extend Plan Modal */}
      <Modal
        open={planModal !== null}
        onClose={() => setPlanModal(null)}
        title={planModal === 'assign' ? 'Assign / Change Plan' : 'Extend Plan Duration'}
        maxWidth="md"
      >
        <div className="space-y-4">
          {planModal === 'assign' && (
            <Select
              label="Target Plan"
              value={selectedPlanId}
              onChange={(e) => {
                setSelectedPlanId(e.target.value);
                const p = plans.find((x) => x.id === e.target.value);
                if (p) setPlanDays(String(p.durationDays));
              }}
              options={plans.map((p) => ({ value: p.id, label: `${p.nameEn} (${formatBdt(p.priceBdt, 0)} / ${p.durationDays}d)` }))}
            />
          )}
          <Input
            label={planModal === 'assign' ? 'Duration (days)' : 'Days to Add'}
            type="number"
            value={planDays}
            onChange={(e) => setPlanDays(e.target.value)}
          />
          <Input
            label="Reason (saved in history & audit log)"
            placeholder="e.g. Manual bank transfer / goodwill extension"
            value={planReason}
            onChange={(e) => setPlanReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setPlanModal(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={async () => {
                if (!currentUser || !planModal) return;
                await api.adminChangeUserPlan(
                  user.id,
                  {
                    action: planModal,
                    planId: selectedPlanId,
                    days: Number(planDays) || 30,
                    reason: planReason || `Admin ${planModal}`,
                    enforceDowngrade: true,
                  },
                  currentUser.name,
                );
                toast.success(planModal === 'assign' ? 'Plan updated' : `Extended by ${planDays} days`);
                setPlanModal(null);
                loadData();
              }}
            >
              Confirm
            </Button>
          </div>
        </div>
      </Modal>

      <ConfirmModal
        open={revokeConfirm}
        onClose={() => setRevokeConfirm(false)}
        title="Revoke merchant plan?"
        description="This removes the active plan immediately and soft-disables excess brands, devices, or wallets beyond the default tier."
        confirmLabel="Revoke Plan"
        destructive
        onConfirm={async () => {
          if (!currentUser) return;
          await api.adminChangeUserPlan(user.id, { action: 'revoke', reason: 'Revoked by admin', enforceDowngrade: true }, currentUser.name);
          toast.success('Plan revoked');
          setRevokeConfirm(false);
          loadData();
        }}
      />

      <ConfirmModal
        open={deleteConfirm}
        onClose={() => setDeleteConfirm(false)}
        title="Soft-delete user account?"
        description={`This archives ${user.email} and suspends login access. Historical invoices and audit records are preserved.`}
        confirmLabel="Delete User"
        destructive
        onConfirm={async () => {
          if (!currentUser) return;
          await api.adminSoftDeleteUser(user.id, currentUser.name);
          toast.success('User deleted');
          setDeleteConfirm(false);
          navigate('/admin/users');
        }}
      />
    </div>
  );
}
