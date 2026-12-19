import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Crown,
  Flag,
  MessageSquareWarning,
  RefreshCw,
  ShoppingBag,
  Smartphone,
  TrendingUp,
  Users,
  Wallet,
  Webhook,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  Badge,
  Button,
  Card,
  Input,
  Skeleton,
  StatCard,
  TableWrap,
  Td,
  Th,
} from '../../components/ui';
import { userHasPermission } from '../../config/permissions';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { AdminDashboardData } from '../../types';
import { formatBdt, formatShortDate } from '../../utils/format';

type RangePreset = 'today' | '7d' | '30d' | 'month' | 'custom';

export function AdminOverviewPage() {
  const user = useAppStore((s) => s.user);
  const canReview = userHasPermission(user, 'orders.review');

  const [range, setRange] = useState<RangePreset>('30d');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [actingOrderId, setActingOrderId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.adminGetDashboard({ range, from: from || undefined, to: to || undefined });
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [range, from, to]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const handleOrderAction = async (orderId: string, action: 'approve' | 'reject') => {
    if (!user) return;
    setActingOrderId(orderId);
    try {
      if (action === 'approve') {
        await api.adminApprovePlanOrder(orderId, user.name, 'Approved inline from Dashboard');
        toast.success('Order approved & plan activated.');
      } else {
        await api.adminRejectPlanOrder(orderId, 'Rejected from Dashboard', user.name);
        toast.success('Order rejected.');
      }
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setActingOrderId(null);
    }
  };

  if (!data && loading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-14 rounded-2xl" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <Skeleton key={i} className="h-32 rounded-[24px]" />
          ))}
        </div>
      </div>
    );
  }

  if (!data) return null;
  const { kpis } = data;

  return (
    <div className="space-y-6">
      {/* Header + Date Range Picker */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Admin Dashboard</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Live platform KPIs, MRR, device health, webhook status, and inline plan order review.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {([
            { id: 'today', label: 'Today' },
            { id: '7d', label: '7d' },
            { id: '30d', label: '30d' },
            { id: 'month', label: 'This Month' },
            { id: 'custom', label: 'Custom' },
          ] as Array<{ id: RangePreset; label: string }>).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setRange(p.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                range === p.id
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {p.label}
            </button>
          ))}
          <Button variant="outline" size="sm" onClick={() => load()} loading={loading}>
            <RefreshCw className="h-3.5 w-3.5 mr-1" />
            Refresh
          </Button>
        </div>
      </div>

      {range === 'custom' && (
        <Card padding="sm" className="flex flex-wrap items-end gap-3">
          <div className="w-44">
            <Input label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="w-44">
            <Input label="To" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <Button size="sm" onClick={() => load()}>Apply</Button>
        </Card>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="MRR"
          value={formatBdt(kpis.mrr, 0)}
          caption={`${kpis.activeSubs} active subscriptions`}
          gradient="purple"
          icon={<Crown className="h-5 w-5" />}
        />
        <StatCard
          label="Plan Revenue"
          value={formatBdt(kpis.revenuePeriod, 0)}
          caption={`All-time: ${formatBdt(kpis.revenueAllTime, 0)}`}
          gradient="green"
          icon={<Wallet className="h-5 w-5" />}
        />
        <StatCard
          label="Total Users"
          value={String(kpis.totalUsers)}
          caption={`+${kpis.newUsers} in selected range`}
          gradient="blue"
          icon={<Users className="h-5 w-5" />}
        />
        <StatCard
          label="Merchant Payments"
          value={String(kpis.merchantPaymentsCount)}
          caption={`Vol ${formatBdt(kpis.merchantPaymentsVolume, 0)}`}
          gradient="teal"
          icon={<CheckCircle2 className="h-5 w-5" />}
        />
        <StatCard
          label="Expiring in 7 Days"
          value={String(kpis.expiringIn7d)}
          caption="Subscriptions due soon"
          gradient="orange"
          icon={<CalendarClock className="h-5 w-5" />}
        />
        <StatCard
          label="Devices Online / Offline"
          value={`${kpis.onlineDevices} / ${kpis.offlineDevices}`}
          caption="Live Android SMS relays"
          gradient="blue"
          icon={<Smartphone className="h-5 w-5" />}
        />
        <StatCard
          label="Pending Plan Orders"
          value={String(kpis.pendingOrders)}
          caption="Awaiting review"
          gradient="orange"
          icon={<ShoppingBag className="h-5 w-5" />}
        />
        <StatCard
          label="Failed Webhooks (24h)"
          value={String(kpis.failedWebhooks24h)}
          caption={`${kpis.flaggedPayments} flagged · ${kpis.openTickets} tickets`}
          gradient="red"
          icon={<Webhook className="h-5 w-5" />}
        />
      </div>

      {/* Compact Secondary Status Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card padding="sm" className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Flag className="h-4 w-4 text-rose-500" />
            <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">Flagged Payments</span>
          </div>
          <Badge tone={kpis.flaggedPayments > 0 ? 'red' : 'green'}>{kpis.flaggedPayments}</Badge>
        </Card>
        <Card padding="sm" className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <MessageSquareWarning className="h-4 w-4 text-indigo-500" />
            <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">Open Support Tickets</span>
          </div>
          <Badge tone={kpis.openTickets > 0 ? 'orange' : 'neutral'}>{kpis.openTickets}</Badge>
        </Card>
        <Card padding="sm" className="flex items-center justify-between">
          <Link to="/admin/analytics" className="flex items-center justify-between w-full text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
            <span>Open Full Analytics & Reports</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Card>
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card padding="md" className="lg:col-span-6">
          <div className="flex items-center gap-2 mb-4">
            <TrendingUp className="h-4 w-4 text-indigo-600" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Signups Trend</h2>
          </div>
          <div className="h-60 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.signupsSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <Tooltip />
                <Line type="monotone" dataKey="signups" stroke="#4f46e5" strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card padding="md" className="lg:col-span-6">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-4">Revenue by Day (BDT)</h2>
          <div className="h-60 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.revenueByDay}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <Tooltip />
                <Bar dataKey="revenue" fill="#10b981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card padding="md" className="lg:col-span-4">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-4">Revenue by Plan</h2>
          <div className="h-60 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data.revenueByPlan} dataKey="value" nameKey="name" innerRadius={52} outerRadius={80} paddingAngle={3}>
                  {data.revenueByPlan.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card padding="md" className="lg:col-span-8">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-4">Payment Volume by Method</h2>
          <div className="h-60 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.volumeByMethod}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="bkash" stackId="a" fill="#e11d48" />
                <Bar dataKey="nagad" stackId="a" fill="#f97316" />
                <Bar dataKey="rocket" stackId="a" fill="#7c3aed" />
                <Bar dataKey="upay" stackId="a" fill="#0ea5e9" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Charts Row 3 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card padding="md" className="lg:col-span-6">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-4">Plan Distribution (Users)</h2>
          <div className="h-56 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.planDistribution} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 11, fill: '#94a3b8' }} />
                <Tooltip />
                <Bar dataKey="users" fill="#6366f1" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card padding="md" className="lg:col-span-6">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-4">New Subscriptions vs Churn</h2>
          <div className="h-56 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.churnVsNew}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="newSubs" name="New" fill="#10b981" radius={[6, 6, 0, 0]} />
                <Bar dataKey="churned" name="Churned" fill="#ef4444" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Widgets Row: Alerts + Latest Orders */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card padding="md" className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              Operational Alerts
            </h2>
            <Badge tone={data.alerts.length > 0 ? 'orange' : 'green'}>{data.alerts.length}</Badge>
          </div>
          {data.alerts.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">All systems healthy. No active alerts.</p>
          ) : (
            <div className="space-y-2">
              {data.alerts.map((a) => (
                <Link
                  key={a.id}
                  to={a.to}
                  className="block p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-slate-900 dark:text-white">{a.title}</p>
                    <Badge tone={a.severity}>{a.severity}</Badge>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">{a.detail}</p>
                </Link>
              ))}
            </div>
          )}
        </Card>

        <Card padding="none" className="lg:col-span-7 flex flex-col">
          <div className="px-5 py-4 flex items-center justify-between border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Latest Plan Orders</h2>
            <Link to="/admin/plan-orders" className="text-xs font-semibold text-indigo-600 hover:underline">
              Review all
            </Link>
          </div>
          <TableWrap>
            <thead>
              <tr>
                <Th>Merchant / Plan</Th>
                <Th>Amount</Th>
                <Th>TrxID</Th>
                <Th>Status</Th>
                <Th>Action</Th>
              </tr>
            </thead>
            <tbody>
              {data.latestOrders.map((o) => {
                const actionable = o.status === 'pending' || o.status === 'awaiting_verification';
                return (
                  <tr key={o.id}>
                    <Td>
                      <p className="font-semibold text-xs text-slate-900 dark:text-white">{o.userName}</p>
                      <p className="text-[11px] text-slate-400">{o.planName}</p>
                    </Td>
                    <Td className="font-bold text-xs tabular-nums">{formatBdt(o.amountBdt, 0)}</Td>
                    <Td className="font-mono text-xs">{o.trxId}</Td>
                    <Td>
                      <Badge
                        tone={
                          o.status === 'paid' || o.status === 'approved'
                            ? 'green'
                            : o.status === 'rejected'
                              ? 'red'
                              : 'orange'
                        }
                        className="capitalize"
                      >
                        {o.status.replace(/_/g, ' ')}
                      </Badge>
                    </Td>
                    <Td>
                      {actionable && canReview ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={actingOrderId === o.id}
                            onClick={() => handleOrderAction(o.id, 'approve')}
                            className="h-7 w-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 inline-flex items-center justify-center hover:bg-emerald-100 cursor-pointer"
                            title="Approve"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={actingOrderId === o.id}
                            onClick={() => handleOrderAction(o.id, 'reject')}
                            className="h-7 w-7 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 inline-flex items-center justify-center hover:bg-rose-100 cursor-pointer"
                            title="Reject"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </TableWrap>
        </Card>
      </div>

      {/* Widgets Row 2: Latest Signups + Top 10 Merchants */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card padding="none" className="lg:col-span-6">
          <div className="px-5 py-4 flex items-center justify-between border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Latest Signups</h2>
            <Link to="/admin/users" className="text-xs font-semibold text-indigo-600 hover:underline">
              All users
            </Link>
          </div>
          <TableWrap>
            <thead>
              <tr>
                <Th>Merchant</Th>
                <Th>Plan</Th>
                <Th>Joined</Th>
              </tr>
            </thead>
            <tbody>
              {data.latestSignups.map((u) => (
                <tr key={u.id}>
                  <Td>
                    <Link to={`/admin/users/${u.id}`} className="font-semibold text-xs text-indigo-600 dark:text-indigo-400 hover:underline">
                      {u.name}
                    </Link>
                    <p className="text-[11px] text-slate-400">{u.email}</p>
                  </Td>
                  <Td><Badge tone="blue">{u.planName}</Badge></Td>
                  <Td className="text-xs text-slate-500">{formatShortDate(u.createdAt)}</Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </Card>

        <Card padding="none" className="lg:col-span-6">
          <div className="px-5 py-4 flex items-center justify-between border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Top 10 Merchants by Volume</h2>
            <span className="text-[11px] text-slate-400">Completed payments</span>
          </div>
          <TableWrap>
            <thead>
              <tr>
                <Th>Merchant</Th>
                <Th>Payments</Th>
                <Th>Volume</Th>
              </tr>
            </thead>
            <tbody>
              {data.topMerchants.map((m) => (
                <tr key={m.id}>
                  <Td>
                    <Link to={`/admin/users/${m.id}`} className="font-semibold text-xs text-slate-900 dark:text-white hover:text-indigo-600">
                      {m.name}
                    </Link>
                    <p className="text-[11px] text-slate-400">{m.email}</p>
                  </Td>
                  <Td className="text-xs tabular-nums">{m.payments}</Td>
                  <Td className="text-xs font-bold tabular-nums">{formatBdt(m.volume, 0)}</Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </Card>
      </div>
    </div>
  );
}
