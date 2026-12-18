import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  BatteryCharging,
  Calendar,
  CheckCircle2,
  Clock,
  MessageSquareWarning,
  Smartphone,
  TrendingUp,
  Wallet,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { Badge, Card, Skeleton, StatCard, TableWrap, Td, Th } from '../../components/ui';
import { useT } from '../../i18n';
import { api, type DashboardSummary } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import { formatBdt, formatDateLong, formatTimeAgo, METHOD_META } from '../../utils/format';

const METHOD_COLORS: Record<string, string> = {
  bkash: '#E2136E',
  nagad: '#EA580C',
  rocket: '#7C3AED',
  upay: '#2563EB',
  binance: '#CA8A04',
  other: '#64748B',
};

const STATUS_TONE = {
  completed: 'green' as const,
  pending: 'orange' as const,
  expired: 'neutral' as const,
  cancelled: 'neutral' as const,
  blocked: 'red' as const,
};

export function DashboardPage() {
  const { lang } = useT();
  const user = useAppStore((s) => s.user);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);

  useEffect(() => {
    if (!user) return;
    api.getDashboardSummary(user.id).then(setSummary).catch(() => {});
  }, [user]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Welcome back, {user?.name ?? 'Merchant'}!
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Here is what is happening with your payments today.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 shadow-xs shrink-0 self-start">
          <Calendar className="h-4 w-4 text-blue-500" />
          <span>{formatDateLong(new Date('2026-12-18T12:00:00Z'), lang)}</span>
        </div>
      </div>

      {!summary ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-44 rounded-[24px]" />
          ))}
        </div>
      ) : (
        <>
          {/* Stat Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
            <StatCard
              label="Wallet Balance"
              value={formatBdt(summary.walletBalance)}
              caption="Tracked across all brands"
              gradient="purple"
              icon={<Wallet className="h-6 w-6" />}
            />
            <StatCard
              label="Today Completed"
              value={formatBdt(summary.todayCompleted)}
              caption={`${summary.todayCount} verified today`}
              pillText={`Total ${formatBdt(summary.totalCollected)}`}
              pillTone="blue"
              gradient="blue"
              icon={<CheckCircle2 className="h-6 w-6" />}
            />
            <StatCard
              label="This Month"
              value={formatBdt(summary.thisMonthCollected)}
              caption="December 2026"
              pillText={`${summary.thisMonthCount} payments`}
              pillTone="cyan"
              gradient="teal"
              icon={<TrendingUp className="h-6 w-6" />}
            />
            <StatCard
              label="Pending Amount"
              value={formatBdt(summary.pendingAmount)}
              caption="Awaiting completion"
              pillText={`Today ${formatBdt(summary.pendingTodayAmount)}`}
              pillTone="orange"
              gradient="orange"
              icon={<Clock className="h-6 w-6" />}
            />
            <StatCard
              label="Unused SMS"
              value={String(summary.unusedSmsCount)}
              caption="SMS records not used yet"
              gradient="red"
              icon={<MessageSquareWarning className="h-6 w-6" />}
            />
          </div>

          {/* Device Status Strip */}
          <Card padding="md">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2">
                <Smartphone className="h-5 w-5 text-blue-600" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Connected Devices</h3>
              </div>
              <Link to="/app/devices" className="text-xs font-semibold text-blue-600 dark:text-cyan-400 hover:underline inline-flex items-center gap-1">
                <span>Manage devices</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {summary.devices.map((dev) => (
                <div
                  key={dev.id}
                  className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`h-10 w-10 rounded-xl inline-flex items-center justify-center shrink-0 ${
                        dev.online
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                          : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {dev.online ? <Wifi className="h-5 w-5" /> : <WifiOff className="h-5 w-5" />}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{dev.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {formatTimeAgo(dev.lastSeenAt, lang)} · {dev.smsCount} SMS
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {dev.batteryPct !== null && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                        <BatteryCharging className="h-3.5 w-3.5 text-emerald-500" />
                        {dev.batteryPct}%
                      </span>
                    )}
                    <Badge tone={dev.online ? 'green' : 'neutral'}>{dev.online ? 'Online' : 'Offline'}</Badge>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Card padding="md" className="lg:col-span-8">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Last 30 days collected</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Daily verified volume (BDT)</p>
                </div>
              </div>
              <div className="h-72 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={summary.dailySeries} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                    <defs>
                      <linearGradient id="pnCollectedGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2563eb" stopOpacity={0.32} />
                        <stop offset="95%" stopColor="#18dcff" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '14px',
                        border: '1px solid #e2e8f0',
                        boxShadow: '0 8px 24px rgba(15,23,42,0.1)',
                      }}
                      formatter={(val: unknown) => [formatBdt(Number(val)), 'Collected']}
                    />
                    <Area
                      type="monotone"
                      dataKey="amount"
                      stroke="#2563eb"
                      strokeWidth={2.5}
                      fill="url(#pnCollectedGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card padding="md" className="lg:col-span-4 flex flex-col">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">By method</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">Share of completed payments</p>
              <div className="h-52 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={summary.byMethod}
                      dataKey="amount"
                      nameKey="method"
                      innerRadius={55}
                      outerRadius={82}
                      paddingAngle={3}
                    >
                      {summary.byMethod.map((entry) => (
                        <Cell key={entry.method} fill={METHOD_COLORS[entry.method] ?? '#64748B'} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val: unknown) => formatBdt(Number(val))} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 space-y-2">
                {summary.byMethod.map((entry) => (
                  <div key={entry.method} className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200 capitalize">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: METHOD_COLORS[entry.method] ?? '#64748B' }}
                      />
                      {METHOD_META[entry.method as keyof typeof METHOD_META]?.label ?? entry.method}
                    </span>
                    <span className="tabular-nums text-slate-500 dark:text-slate-400">
                      {formatBdt(entry.amount, 0)} · {entry.count}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          {/* Recent Payments */}
          <Card padding="none">
            <div className="px-6 py-4 flex items-center justify-between border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Recent payments</h3>
              <Link to="/app/payments" className="text-xs font-semibold text-blue-600 dark:text-cyan-400 hover:underline inline-flex items-center gap-1">
                <span>View all</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <TableWrap>
              <thead>
                <tr>
                  <Th>Invoice</Th>
                  <Th>Customer</Th>
                  <Th>Method</Th>
                  <Th>TrxID</Th>
                  <Th>Amount</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {summary.recentInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <Td className="font-mono text-xs font-semibold">{inv.publicId}</Td>
                    <Td>
                      <p className="font-semibold text-slate-900 dark:text-white">{inv.customerName}</p>
                      <p className="text-xs text-slate-400">{inv.brandName}</p>
                    </Td>
                    <Td className="capitalize">{inv.method ?? '—'}</Td>
                    <Td className="font-mono text-xs">{inv.trxId ?? '—'}</Td>
                    <Td className="font-bold tabular-nums">{formatBdt(inv.amount)}</Td>
                    <Td>
                      <Badge tone={STATUS_TONE[inv.status]} className="capitalize">
                        {inv.status}
                      </Badge>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          </Card>
        </>
      )}
    </div>
  );
}
