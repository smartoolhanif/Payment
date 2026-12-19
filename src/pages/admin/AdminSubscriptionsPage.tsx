import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, CreditCard, Download, Repeat, Search, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button, Card, ConfirmModal, Input, Select, TableWrap, Td, Th } from '../../components/ui';
import { userHasPermission } from '../../config/permissions';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { Plan, SubscriptionRecord } from '../../types';
import { downloadCsv } from '../../utils/csv';
import { formatBdt, formatShortDate } from '../../utils/format';

function subTone(status: SubscriptionRecord['status']): 'green' | 'blue' | 'orange' | 'red' {
  if (status === 'active') return 'green';
  if (status === 'trial') return 'blue';
  if (status === 'cancelled') return 'orange';
  return 'red';
}

export function AdminSubscriptionsPage() {
  const currentUser = useAppStore((s) => s.user);
  const canManage = userHasPermission(currentUser, 'subscriptions.manage');

  const [items, setItems] = useState<SubscriptionRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [kpis, setKpis] = useState({ active: 0, trial: 0, expired: 0, cancelled: 0, mrr: 0, expiring7d: 0 });
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [planId, setPlanId] = useState('');
  const [source, setSource] = useState('');
  const [expiring, setExpiring] = useState<'' | '7' | '30'>('');
  const [page, setPage] = useState(1);
  const pageSize = 12;

  const [selected, setSelected] = useState<string[]>([]);
  const [cancelConfirm, setCancelConfirm] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [res, planList] = await Promise.all([
        api.adminQuerySubscriptions({ q, status, planId, source, expiring, page, pageSize }),
        api.adminGetAllPlans(),
      ]);
      setItems(res.items);
      setTotal(res.total);
      setKpis(res.kpis);
      setPlans(planList);
    } finally {
      setLoading(false);
    }
  }, [q, status, planId, source, expiring, page, pageSize]);

  useEffect(() => {
    loadData().catch(() => toast.error('Failed to load subscriptions'));
  }, [loadData]);

  const toggleAll = () => {
    if (selected.length === items.length) setSelected([]);
    else setSelected(items.map((i) => i.id));
  };

  const toggleOne = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleExport = async () => {
    const all = await api.adminQuerySubscriptions({ q, status, planId, source, expiring, page: 1, pageSize: 1000 });
    downloadCsv(
      'paynest-subscriptions.csv',
      ['User', 'Email', 'Plan', 'Status', 'Source', 'Amount Paid BDT', 'Started', 'Expires', 'Auto Renew'],
      all.items.map((s) => [
        s.userName ?? '',
        s.userEmail ?? '',
        s.planName ?? s.planId,
        s.status,
        s.source,
        s.amountPaid,
        formatShortDate(s.startedAt),
        formatShortDate(s.expiresAt),
        s.autoRenew ? 'Yes' : 'No',
      ]),
    );
    toast.success(`Exported ${all.items.length} subscriptions`);
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Repeat className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            <span>Subscriptions</span>
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Track active plans, trials, renewals, cancellations, and recurring revenue.
          </p>
        </div>
        <Button size="sm" variant="outline" leftIcon={<Download className="h-4 w-4" />} onClick={handleExport}>
          Export CSV
        </Button>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        {[
          { label: 'Active', value: kpis.active, icon: Users, tone: 'text-emerald-600' },
          { label: 'Trial', value: kpis.trial, icon: CalendarClock, tone: 'text-blue-600' },
          { label: 'Expired', value: kpis.expired, icon: CalendarClock, tone: 'text-rose-600' },
          { label: 'Cancelled', value: kpis.cancelled, icon: CalendarClock, tone: 'text-amber-600' },
          { label: 'MRR (est.)', value: formatBdt(kpis.mrr, 0), icon: CreditCard, tone: 'text-indigo-600' },
          { label: 'Expiring 7d', value: kpis.expiring7d, icon: CalendarClock, tone: 'text-rose-600' },
        ].map((kpi) => (
          <Card key={kpi.label} padding="md" className="space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{kpi.label}</p>
            <p className={`text-xl font-extrabold tabular-nums ${kpi.tone}`}>{kpi.value}</p>
          </Card>
        ))}
      </div>

      {/* Filters */}
      <Card padding="md">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <Input
            placeholder="Search user, email, plan..."
            leftIcon={<Search className="h-4 w-4" />}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
          <Select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            options={[
              { value: '', label: 'All Statuses' },
              { value: 'active', label: 'Active' },
              { value: 'trial', label: 'Trial' },
              { value: 'expired', label: 'Expired' },
              { value: 'cancelled', label: 'Cancelled' },
            ]}
          />
          <Select
            value={planId}
            onChange={(e) => {
              setPlanId(e.target.value);
              setPage(1);
            }}
            options={[{ value: '', label: 'All Plans' }, ...plans.map((p) => ({ value: p.id, label: p.nameEn }))]}
          />
          <Select
            value={source}
            onChange={(e) => {
              setSource(e.target.value);
              setPage(1);
            }}
            options={[
              { value: '', label: 'All Sources' },
              { value: 'order', label: 'Manual Order' },
              { value: 'gateway', label: 'Platform Gateway' },
              { value: 'admin', label: 'Admin Assigned' },
              { value: 'trial', label: 'Free Trial' },
              { value: 'coupon', label: 'Coupon' },
            ]}
          />
          <Select
            value={expiring}
            onChange={(e) => {
              setExpiring(e.target.value as '' | '7' | '30');
              setPage(1);
            }}
            options={[
              { value: '', label: 'Any Expiry' },
              { value: '7', label: 'Expiring in 7 days' },
              { value: '30', label: 'Expiring in 30 days' },
            ]}
          />
        </div>

        {selected.length > 0 && canManage && (
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">{selected.length} selected</span>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                onClick={async () => {
                  if (!currentUser) return;
                  await api.adminBulkSubscriptions(selected, 'extend', 30, currentUser.name);
                  toast.success(`Extended ${selected.length} subscriptions by 30 days`);
                  setSelected([]);
                  loadData();
                }}
              >
                Extend +30d
              </Button>
              <Button size="sm" variant="danger" onClick={() => setCancelConfirm(true)}>
                Cancel Selected
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setSelected([])}>
                Clear
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Subscriptions Table */}
      <Card padding="none">
        <TableWrap>
          <thead>
            <tr>
              <Th className="w-10">
                <input
                  type="checkbox"
                  checked={items.length > 0 && selected.length === items.length}
                  onChange={toggleAll}
                  className="rounded border-slate-300"
                />
              </Th>
              <Th>Merchant</Th>
              <Th>Plan</Th>
              <Th>Status</Th>
              <Th>Source</Th>
              <Th>Amount Paid</Th>
              <Th>Started / Expires</Th>
              <Th>Auto-Renew</Th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <Td colSpan={8} className="text-center py-8 text-slate-400">
                  Loading subscriptions...
                </Td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <Td colSpan={8} className="text-center py-8 text-slate-400">
                  No subscriptions found.
                </Td>
              </tr>
            ) : (
              items.map((s) => (
                <tr key={s.id}>
                  <Td>
                    <input
                      type="checkbox"
                      checked={selected.includes(s.id)}
                      onChange={() => toggleOne(s.id)}
                      className="rounded border-slate-300"
                    />
                  </Td>
                  <Td>
                    <Link to={`/admin/users/${s.userId}`} className="font-bold text-slate-900 dark:text-white hover:text-indigo-600">
                      {s.userName}
                    </Link>
                    <p className="text-xs text-slate-400">{s.userEmail}</p>
                  </Td>
                  <Td className="font-semibold">{s.planName}</Td>
                  <Td>
                    <Badge tone={subTone(s.status)} className="capitalize">
                      {s.status}
                    </Badge>
                  </Td>
                  <Td className="text-xs uppercase font-semibold text-slate-500">{s.source}</Td>
                  <Td className="font-bold tabular-nums">{formatBdt(s.amountPaid, 0)}</Td>
                  <Td className="text-xs text-slate-500">
                    <div>Start: {formatShortDate(s.startedAt)}</div>
                    <div className="font-semibold text-slate-800 dark:text-slate-200">Exp: {formatShortDate(s.expiresAt)}</div>
                  </Td>
                  <Td className="text-xs">{s.autoRenew ? 'Yes' : 'No'}</Td>
                </tr>
              ))
            )}
          </tbody>
        </TableWrap>
      </Card>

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

      <ConfirmModal
        open={cancelConfirm}
        onClose={() => setCancelConfirm(false)}
        title="Cancel selected subscriptions?"
        description={`This marks ${selected.length} subscription(s) as cancelled and disables auto-renew.`}
        confirmLabel="Cancel Subscriptions"
        destructive
        onConfirm={async () => {
          if (!currentUser) return;
          await api.adminBulkSubscriptions(selected, 'cancel', 0, currentUser.name);
          toast.success(`Cancelled ${selected.length} subscriptions`);
          setSelected([]);
          setCancelConfirm(false);
          loadData();
        }}
      />
    </div>
  );
}
