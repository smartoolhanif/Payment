import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, TrendingUp } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button, Card, Skeleton, StatCard, TableWrap, Td, Th } from '../../components/ui';
import { api } from '../../services/api';
import type { AdminAnalyticsData } from '../../types';
import { formatBdt } from '../../utils/format';

export function AdminAnalyticsPage() {
  const [data, setData] = useState<AdminAnalyticsData | null>(null);

  useEffect(() => {
    api.adminGetAnalytics().then(setData).catch(() => {});
  }, []);

  const exportCsv = () => {
    if (!data) return;
    const rows = [
      ['Metric', 'Value'],
      ['MRR (BDT)', String(data.kpis.mrr)],
      ['ARR (BDT)', String(data.kpis.arr)],
      ['ARPU (BDT)', String(data.kpis.arpu)],
      ['Churn Rate (%)', String(data.kpis.churnRate)],
      ['Renewal Rate (%)', String(data.kpis.renewalRate)],
      ['Trial to Paid (%)', String(data.kpis.trialToPaidRate)],
      ['Payment Volume (BDT)', String(data.kpis.totalVolume)],
      ['Payment Success Rate (%)', String(data.kpis.successRate)],
      [],
      ['Plan', 'Revenue (BDT)', 'Active Subscribers'],
      ...data.revenueByPlan.map((p) => [p.plan, String(p.revenue), String(p.subscribers)]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `paynest-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Analytics report exported as CSV.');
  };

  if (!data) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-12 rounded-2xl" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-28 rounded-[24px]" />)}
        </div>
      </div>
    );
  }

  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const hours = ['09:00', '12:00', '15:00', '18:00', '21:00'];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Analytics & Reports</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            SaaS revenue metrics, cohort retention, conversion funnel, and peak payment hours.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            Print / PDF
          </Button>
          <Button size="sm" onClick={exportCsv}>
            <Download className="h-4 w-4 mr-1.5" />
            Export CSV
          </Button>
        </div>
      </div>

      {/* SaaS KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard label="MRR" value={formatBdt(data.kpis.mrr, 0)} caption={`ARR: ${formatBdt(data.kpis.arr, 0)}`} gradient="purple" icon={<TrendingUp className="h-5 w-5" />} />
        <StatCard label="ARPU" value={formatBdt(data.kpis.arpu, 0)} caption="Avg revenue per paid user" gradient="blue" icon={<TrendingUp className="h-5 w-5" />} />
        <StatCard label="Churn / Renewal" value={`${data.kpis.churnRate}%`} caption={`Renewal rate: ${data.kpis.renewalRate}%`} gradient="orange" icon={<TrendingUp className="h-5 w-5" />} />
        <StatCard label="Trial → Paid" value={`${data.kpis.trialToPaidRate}%`} caption={`Success rate: ${data.kpis.successRate}% · ~${data.kpis.avgCompletionSec}s`} gradient="green" icon={<TrendingUp className="h-5 w-5" />} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Revenue by Plan */}
        <Card padding="md" className="lg:col-span-6">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-4">Revenue by Plan</h2>
          <div className="h-60 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.revenueByPlan}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="plan" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} />
                <Tooltip />
                <Bar dataKey="revenue" fill="#4f46e5" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Funnel */}
        <Card padding="md" className="lg:col-span-6 space-y-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Activation Funnel</h2>
          <div className="space-y-2.5">
            {data.funnel.map((step) => (
              <div key={step.stage} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">{step.stage}</span>
                  <span className="tabular-nums text-slate-500">
                    {step.count} ({step.pct}%)
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-500"
                    style={{ width: `${Math.max(4, step.pct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Method & Coupon Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card padding="none" className="lg:col-span-6">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Payment Analytics by Method</h2>
          </div>
          <TableWrap>
            <thead>
              <tr>
                <Th>Method</Th>
                <Th>Payments</Th>
                <Th>Volume</Th>
              </tr>
            </thead>
            <tbody>
              {data.revenueByMethod.map((m) => (
                <tr key={m.method}>
                  <Td className="capitalize font-semibold">{m.method}</Td>
                  <Td className="tabular-nums">{m.count}</Td>
                  <Td className="font-bold tabular-nums">{formatBdt(m.volume, 0)}</Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </Card>

        <Card padding="none" className="lg:col-span-6">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Coupon Discount Impact</h2>
          </div>
          <TableWrap>
            <thead>
              <tr>
                <Th>Code</Th>
                <Th>Redemptions</Th>
                <Th>Total Discount</Th>
              </tr>
            </thead>
            <tbody>
              {data.revenueByCoupon.map((c) => (
                <tr key={c.code}>
                  <Td className="font-mono font-bold text-xs">{c.code}</Td>
                  <Td className="tabular-nums">{c.redemptions}</Td>
                  <Td className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                    -{formatBdt(c.discountTotal, 0)}
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </Card>
      </div>

      {/* Cohort Retention Table */}
      <Card padding="none">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Cohort Retention (%)</h2>
        </div>
        <TableWrap>
          <thead>
            <tr>
              <Th>Cohort</Th>
              <Th>Users</Th>
              <Th>Month 1</Th>
              <Th>Month 2</Th>
              <Th>Month 3</Th>
              <Th>Month 4</Th>
            </tr>
          </thead>
          <tbody>
            {data.cohortRetention.map((row) => (
              <tr key={row.cohort}>
                <Td className="font-semibold">{row.cohort}</Td>
                <Td className="tabular-nums">{row.size}</Td>
                {[row.m1, row.m2, row.m3, row.m4].map((val, i) => (
                  <Td key={i}>
                    {val > 0 ? (
                      <Badge tone={val >= 80 ? 'green' : val >= 70 ? 'blue' : 'orange'}>{val}%</Badge>
                    ) : (
                      <span className="text-xs text-slate-400">—</span>
                    )}
                  </Td>
                ))}
              </tr>
            ))}
          </tbody>
        </TableWrap>
      </Card>

      {/* Peak Hours Heatmap */}
      <Card padding="md" className="space-y-3">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">Peak Payment Hours Heatmap</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr>
                <th className="text-left py-2 pr-3 text-slate-400 font-semibold">Day</th>
                {hours.map((h) => (
                  <th key={h} className="text-center py-2 px-2 text-slate-400 font-semibold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {days.map((day) => (
                <tr key={day}>
                  <td className="py-1.5 pr-3 font-semibold text-slate-700 dark:text-slate-200">{day}</td>
                  {hours.map((hour) => {
                    const cell = data.peakHours.find((p) => p.day === day && p.hour === hour);
                    const count = cell?.count ?? 0;
                    const opacity = count > 24 ? 'bg-indigo-600 text-white' : count > 16 ? 'bg-indigo-400/80 text-white' : count > 10 ? 'bg-indigo-200 dark:bg-indigo-900/70 text-indigo-900 dark:text-indigo-200' : 'bg-slate-100 dark:bg-slate-800 text-slate-500';
                    return (
                      <td key={hour} className="p-1">
                        <div className={`rounded-lg py-2 text-center font-bold tabular-nums ${opacity}`}>
                          {count}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
