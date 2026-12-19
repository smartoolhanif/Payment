import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowUpDown,
  Download,
  Eye,
  Search,
  UserCheck,
  Users,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button, Card, ConfirmModal, Input, Modal, Select, TableWrap, Td, Th } from '../../components/ui';
import { userHasPermission } from '../../config/permissions';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { AdminUserRow, Plan, SubscriptionStatus } from '../../types';
import { downloadCsv } from '../../utils/csv';
import { formatBdt, formatShortDate } from '../../utils/format';

function planStatusTone(status: SubscriptionStatus): 'green' | 'blue' | 'orange' | 'red' | 'neutral' {
  if (status === 'active') return 'green';
  if (status === 'trial') return 'blue';
  if (status === 'expired') return 'red';
  if (status === 'cancelled') return 'orange';
  return 'neutral';
}

function accountStatusTone(status: AdminUserRow['status']): 'green' | 'orange' | 'red' {
  if (status === 'active') return 'green';
  if (status === 'suspended') return 'orange';
  return 'red';
}

function formatDaysLeft(daysLeft: number | null, status: SubscriptionStatus): string {
  if (status === 'none' || daysLeft === null) return '—';
  if (daysLeft < 0) return `${Math.abs(daysLeft)}d ago`;
  if (daysLeft === 0) return 'Today';
  return `${daysLeft}d left`;
}

export function AdminUsersPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentUser = useAppStore((s) => s.user);
  const startImpersonation = useAppStore((s) => s.startImpersonation);

  const [rows, setRows] = useState<AdminUserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState(searchParams.get('q') ?? '');
  const [planFilter, setPlanFilter] = useState(searchParams.get('plan') ?? '');
  const [planStatusFilter, setPlanStatusFilter] = useState(searchParams.get('planStatus') ?? '');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') ?? '');
  const [expiringFilter, setExpiringFilter] = useState<'' | '3' | '7' | '30' | 'expired' | 'never'>('');
  const [sort, setSort] = useState<'name' | 'createdAt' | 'lastLoginAt' | 'totalCollected' | 'daysLeft'>('createdAt');
  const [dir, setDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [selected, setSelected] = useState<string[]>([]);
  const [bulkPlanModal, setBulkPlanModal] = useState(false);
  const [bulkPlanId, setBulkPlanId] = useState('');
  const [bulkExtendDays, setBulkExtendDays] = useState('30');
  const [bulkReason, setBulkReason] = useState('Admin bulk update');
  const [bulkConfirmSuspend, setBulkConfirmSuspend] = useState(false);

  const canSuspend = userHasPermission(currentUser, 'users.suspend');
  const canManageSubs = userHasPermission(currentUser, 'subscriptions.manage');
  const canImpersonate = userHasPermission(currentUser, 'users.impersonate');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [userRes, planList] = await Promise.all([
        api.adminQueryUsers({
          q,
          plan: planFilter,
          planStatus: planStatusFilter,
          status: statusFilter,
          expiring: expiringFilter,
          sort,
          dir,
          page,
          pageSize,
        }),
        api.adminGetAllPlans(),
      ]);
      setRows(userRes.items);
      setTotal(userRes.total);
      setPlans(planList);
      if (!bulkPlanId && planList.length > 0) setBulkPlanId(planList[0].id);
    } finally {
      setLoading(false);
    }
  }, [q, planFilter, planStatusFilter, statusFilter, expiringFilter, sort, dir, page, pageSize, bulkPlanId]);

  useEffect(() => {
    loadData().catch(() => toast.error('Failed to load users'));
  }, [loadData]);

  useEffect(() => {
    const paramPlan = searchParams.get('plan');
    if (paramPlan !== null && paramPlan !== planFilter) {
      setPlanFilter(paramPlan);
      setPage(1);
    }
  }, [searchParams, planFilter]);

  const toggleSort = (col: typeof sort) => {
    if (sort === col) setDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSort(col);
      setDir('desc');
    }
    setPage(1);
  };

  const toggleAll = () => {
    if (selected.length === rows.length) setSelected([]);
    else setSelected(rows.map((r) => r.id));
  };

  const toggleOne = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleExportCsv = async () => {
    const all = await api.adminQueryUsers({
      q,
      plan: planFilter,
      planStatus: planStatusFilter,
      status: statusFilter,
      expiring: expiringFilter,
      sort,
      dir,
      page: 1,
      pageSize: 1000,
    });
    downloadCsv(
      'paynest-users.csv',
      ['Name', 'Email', 'Phone', 'Role', 'Plan', 'Plan Status', 'Expiry', 'Brands', 'Devices', 'Wallets', 'Collected BDT', 'Status', 'Joined', 'Last Login'],
      all.items.map((u) => [
        u.name,
        u.email,
        u.phone,
        u.role,
        u.planName,
        u.planStatus,
        u.planExpiresAt ? formatShortDate(u.planExpiresAt) : '—',
        `${u.brandsUsed}/${u.brandsLimit}`,
        `${u.devicesUsed}/${u.devicesLimit}`,
        `${u.walletsUsed}/${u.walletsLimit}`,
        u.totalCollected,
        u.status,
        formatShortDate(u.createdAt),
        u.lastLoginAt ? formatShortDate(u.lastLoginAt) : 'Never',
      ]),
    );
    toast.success(`Exported ${all.items.length} users`);
  };

  const handleImpersonate = async (target: AdminUserRow) => {
    if (!currentUser) return;
    await api.adminRecordImpersonation(target, currentUser.name);
    startImpersonation(target);
    toast.success(`Now impersonating ${target.name}`);
    navigate('/app');
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            <span>Users</span>
            <span className="text-sm font-semibold text-slate-400">({total})</span>
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Monitor merchant plans, usage quotas, expiry windows, and account access.
          </p>
        </div>
        <Button size="sm" variant="outline" leftIcon={<Download className="h-4 w-4" />} onClick={handleExportCsv}>
          Export CSV
        </Button>
      </div>

      {/* Filters */}
      <Card padding="md">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <Input
            placeholder="Search name, email, phone, tag..."
            leftIcon={<Search className="h-4 w-4" />}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
          <Select
            value={planFilter}
            onChange={(e) => {
              const val = e.target.value;
              setPlanFilter(val);
              setPage(1);
              const next = new URLSearchParams(searchParams);
              if (val) next.set('plan', val);
              else next.delete('plan');
              setSearchParams(next, { replace: true });
            }}
            options={[
              { value: '', label: 'All Plans' },
              ...plans.map((p) => ({ value: p.id, label: p.nameEn })),
            ]}
          />
          <Select
            value={planStatusFilter}
            onChange={(e) => {
              setPlanStatusFilter(e.target.value);
              setPage(1);
            }}
            options={[
              { value: '', label: 'All Plan Status' },
              { value: 'active', label: 'Active' },
              { value: 'trial', label: 'Trial' },
              { value: 'expired', label: 'Expired' },
              { value: 'cancelled', label: 'Cancelled' },
              { value: 'none', label: 'Never Purchased' },
            ]}
          />
          <Select
            value={expiringFilter}
            onChange={(e) => {
              setExpiringFilter(e.target.value as typeof expiringFilter);
              setPage(1);
            }}
            options={[
              { value: '', label: 'Any Expiry Window' },
              { value: '3', label: 'Expiring in 3 days' },
              { value: '7', label: 'Expiring in 7 days' },
              { value: '30', label: 'Expiring in 30 days' },
              { value: 'expired', label: 'Already Expired' },
              { value: 'never', label: 'No Plan Assigned' },
            ]}
          />
          <Select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            options={[
              { value: '', label: 'All Account Status' },
              { value: 'active', label: 'Active' },
              { value: 'suspended', label: 'Suspended' },
              { value: 'banned', label: 'Banned' },
            ]}
          />
        </div>

        {/* Bulk action bar */}
        {selected.length > 0 && (
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
              {selected.length} selected
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {canManageSubs && (
                <Button size="sm" onClick={() => setBulkPlanModal(true)}>
                  Assign / Extend Plan
                </Button>
              )}
              {canSuspend && (
                <Button size="sm" variant="danger" onClick={() => setBulkConfirmSuspend(true)}>
                  Suspend Selected
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => setSelected([])}>
                Clear
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Desktop Table */}
      <Card padding="none" className="hidden lg:block">
        <TableWrap>
          <thead>
            <tr>
              <Th className="w-10">
                <input
                  type="checkbox"
                  checked={rows.length > 0 && selected.length === rows.length}
                  onChange={toggleAll}
                  className="rounded border-slate-300"
                />
              </Th>
              <Th>
                <button type="button" onClick={() => toggleSort('name')} className="inline-flex items-center gap-1 cursor-pointer">
                  User <ArrowUpDown className="h-3 w-3" />
                </button>
              </Th>
              <Th>Current Plan</Th>
              <Th>
                <button type="button" onClick={() => toggleSort('daysLeft')} className="inline-flex items-center gap-1 cursor-pointer">
                  Expiry <ArrowUpDown className="h-3 w-3" />
                </button>
              </Th>
              <Th>Usage vs Limit</Th>
              <Th>
                <button type="button" onClick={() => toggleSort('totalCollected')} className="inline-flex items-center gap-1 cursor-pointer">
                  Collected <ArrowUpDown className="h-3 w-3" />
                </button>
              </Th>
              <Th>
                <button type="button" onClick={() => toggleSort('createdAt')} className="inline-flex items-center gap-1 cursor-pointer">
                  Joined / Login <ArrowUpDown className="h-3 w-3" />
                </button>
              </Th>
              <Th>Status</Th>
              <Th>Actions</Th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <Td colSpan={9} className="text-center py-8 text-slate-400">
                  Loading users...
                </Td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <Td colSpan={9} className="text-center py-8 text-slate-400">
                  No users match the current filters.
                </Td>
              </tr>
            ) : (
              rows.map((u) => {
                const initials = u.name
                  .split(' ')
                  .map((p) => p[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase();
                return (
                  <tr key={u.id}>
                    <Td>
                      <input
                        type="checkbox"
                        checked={selected.includes(u.id)}
                        onChange={() => toggleOne(u.id)}
                        className="rounded border-slate-300"
                      />
                    </Td>
                    <Td>
                      <Link to={`/admin/users/${u.id}`} className="flex items-center gap-2.5 group">
                        <div className="h-9 w-9 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-xs font-bold flex items-center justify-center shrink-0">
                          {initials}
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 truncate">
                            {u.name}
                          </p>
                          <p className="text-xs text-slate-400 truncate">
                            {u.email} · {u.phone}
                          </p>
                        </div>
                      </Link>
                    </Td>
                    <Td>
                      <div className="flex flex-col items-start gap-1">
                        <span
                          className="px-2 py-0.5 rounded-md text-[11px] font-bold text-white"
                          style={{ backgroundColor: u.planColor || '#64748b' }}
                        >
                          {u.planName}
                        </span>
                        <Badge tone={planStatusTone(u.planStatus)} className="capitalize">
                          {u.planStatus}
                        </Badge>
                      </div>
                    </Td>
                    <Td className="text-xs">
                      <p className="font-semibold text-slate-800 dark:text-slate-200">
                        {u.planExpiresAt ? formatShortDate(u.planExpiresAt) : '—'}
                      </p>
                      <p
                        className={
                          u.daysLeft !== null && u.daysLeft <= 7
                            ? 'text-rose-600 dark:text-rose-400 font-bold'
                            : 'text-slate-400'
                        }
                      >
                        {formatDaysLeft(u.daysLeft, u.planStatus)}
                      </p>
                    </Td>
                    <Td className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                      <div>B: {u.brandsUsed}/{u.brandsLimit} · D: {u.devicesUsed}/{u.devicesLimit}</div>
                      <div className="text-slate-400">W: {u.walletsUsed}/{u.walletsLimit}</div>
                    </Td>
                    <Td className="font-bold tabular-nums">{formatBdt(u.totalCollected, 0)}</Td>
                    <Td className="text-xs text-slate-500">
                      <div>Joined {formatShortDate(u.createdAt)}</div>
                      <div className="text-slate-400">
                        Seen {u.lastLoginAt ? formatShortDate(u.lastLoginAt) : 'Never'}
                      </div>
                    </Td>
                    <Td>
                      <Badge tone={accountStatusTone(u.status)} className="capitalize">
                        {u.status}
                      </Badge>
                    </Td>
                    <Td>
                      <div className="flex items-center gap-1.5">
                        <Link
                          to={`/admin/users/${u.id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                        >
                          <Eye className="h-3.5 w-3.5" /> View
                        </Link>
                        {canImpersonate && u.role === 'user' && (
                          <Button
                            size="sm"
                            variant="outline"
                            leftIcon={<UserCheck className="h-3.5 w-3.5" />}
                            onClick={() => handleImpersonate(u)}
                          >
                            Login as
                          </Button>
                        )}
                      </div>
                    </Td>
                  </tr>
                );
              })
            )}
          </tbody>
        </TableWrap>
      </Card>

      {/* Mobile Cards */}
      <div className="lg:hidden space-y-3">
        {rows.map((u) => (
          <Card key={u.id} padding="md" className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <input
                  type="checkbox"
                  checked={selected.includes(u.id)}
                  onChange={() => toggleOne(u.id)}
                  className="rounded border-slate-300"
                />
                <div className="min-w-0">
                  <Link to={`/admin/users/${u.id}`} className="font-bold text-slate-900 dark:text-white truncate block">
                    {u.name}
                  </Link>
                  <p className="text-xs text-slate-400 truncate">{u.email}</p>
                </div>
              </div>
              <Badge tone={accountStatusTone(u.status)} className="capitalize">
                {u.status}
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className="px-2 py-0.5 rounded-md font-bold text-white"
                style={{ backgroundColor: u.planColor || '#64748b' }}
              >
                {u.planName}
              </span>
              <Badge tone={planStatusTone(u.planStatus)} className="capitalize">
                {u.planStatus}
              </Badge>
              <span className="text-slate-500">{formatDaysLeft(u.daysLeft, u.planStatus)}</span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/60 p-2.5 rounded-xl">
              <div>B: {u.brandsUsed}/{u.brandsLimit}</div>
              <div>D: {u.devicesUsed}/{u.devicesLimit}</div>
              <div className="font-bold text-slate-900 dark:text-white text-right">{formatBdt(u.totalCollected, 0)}</div>
            </div>
            <div className="flex gap-2">
              <Link
                to={`/admin/users/${u.id}`}
                className="flex-1 text-center py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700"
              >
                View Details
              </Link>
              {canImpersonate && u.role === 'user' && (
                <Button size="sm" variant="outline" onClick={() => handleImpersonate(u)}>
                  Impersonate
                </Button>
              )}
            </div>
          </Card>
        ))}
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>
          Page {page} of {totalPages} · {total} total
        </span>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
            Previous
          </Button>
          <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
            Next
          </Button>
        </div>
      </div>

      {/* Bulk Assign/Extend Plan Modal */}
      <Modal open={bulkPlanModal} onClose={() => setBulkPlanModal(false)} title={`Bulk Plan Update (${selected.length} users)`} maxWidth="md">
        <div className="space-y-4">
          <Select
            label="Assign Plan (optional if extending only)"
            value={bulkPlanId}
            onChange={(e) => setBulkPlanId(e.target.value)}
            options={plans.map((p) => ({ value: p.id, label: `${p.nameEn} (${formatBdt(p.priceBdt, 0)})` }))}
          />
          <Input
            label="Duration / Extend Days"
            type="number"
            value={bulkExtendDays}
            onChange={(e) => setBulkExtendDays(e.target.value)}
          />
          <Input
            label="Reason (recorded in audit log)"
            value={bulkReason}
            onChange={(e) => setBulkReason(e.target.value)}
          />
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setBulkPlanModal(false)}>
              Cancel
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={async () => {
                if (!currentUser) return;
                await api.adminBulkUsers(selected, 'extend', { days: Number(bulkExtendDays) || 7, reason: bulkReason }, currentUser.name);
                toast.success(`Extended ${selected.length} users by ${bulkExtendDays} days`);
                setSelected([]);
                setBulkPlanModal(false);
                loadData();
              }}
            >
              Extend Days Only
            </Button>
            <Button
              size="sm"
              onClick={async () => {
                if (!currentUser) return;
                await api.adminBulkUsers(selected, 'assign_plan', { planId: bulkPlanId, days: Number(bulkExtendDays) || 30, reason: bulkReason }, currentUser.name);
                toast.success(`Assigned plan to ${selected.length} users`);
                setSelected([]);
                setBulkPlanModal(false);
                loadData();
              }}
            >
              Assign Plan
            </Button>
          </div>
        </div>
      </Modal>

      <ConfirmModal
        open={bulkConfirmSuspend}
        onClose={() => setBulkConfirmSuspend(false)}
        title="Suspend selected users?"
        description={`This will immediately suspend ${selected.length} selected account(s) and block their login until reactivated.`}
        confirmLabel="Suspend All"
        destructive
        onConfirm={async () => {
          if (!currentUser) return;
          await api.adminBulkUsers(selected, 'suspend', {}, currentUser.name);
          toast.success(`Suspended ${selected.length} users`);
          setSelected([]);
          setBulkConfirmSuspend(false);
          loadData();
        }}
      />
    </div>
  );
}
