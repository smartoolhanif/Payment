import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  CheckCircle2,
  Crown,
  Smartphone,
  TrendingUp,
  Users,
  Webhook,
} from 'lucide-react';
import { Badge, Card, Skeleton, StatCard, TableWrap, Td, Th } from '../../components/ui';
import { api } from '../../services/api';
import type { PlanOrder } from '../../types';
import { formatBdt, formatShortDate } from '../../utils/format';

export function AdminOverviewPage() {
  const [data, setData] = useState<{
    totalUsers: number;
    activeDevices: number;
    todayPayments: number;
    totalPayments: number;
    totalVolume: number;
    planRevenue: number;
    failedWebhooks: number;
    pendingOrders: number;
    signupsSeries: Array<{ label: string; users: number }>;
    recentOrders: PlanOrder[];
  } | null>(null);

  useEffect(() => {
    api.getAdminOverview().then(setData).catch(() => {});
  }, []);

  if (!data) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <Skeleton key={i} className="h-36 rounded-[24px]" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Admin Overview</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Platform-wide metrics, plan revenue, device health, and pending approvals.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
        <StatCard
          label="Total Users"
          value={String(data.totalUsers)}
          caption="Registered merchant & admin accounts"
          gradient="purple"
          icon={<Users className="h-6 w-6" />}
        />
        <StatCard
          label="Active Devices"
          value={String(data.activeDevices)}
          caption="Android phones online now"
          gradient="blue"
          icon={<Smartphone className="h-6 w-6" />}
        />
        <StatCard
          label="Total Payments"
          value={String(data.totalPayments)}
          caption={`${data.todayPayments} verified today`}
          pillText={`Vol ${formatBdt(data.totalVolume, 0)}`}
          pillTone="cyan"
          gradient="teal"
          icon={<CheckCircle2 className="h-6 w-6" />}
        />
        <StatCard
          label="Plan Revenue"
          value={formatBdt(data.planRevenue, 0)}
          caption="Approved subscriptions"
          gradient="green"
          icon={<Crown className="h-6 w-6" />}
        />
        <StatCard
          label="Failed Webhooks"
          value={String(data.failedWebhooks)}
          caption="Queued for retry"
          gradient="orange"
          icon={<Webhook className="h-6 w-6" />}
        />
        <StatCard
          label="Pending Approvals"
          value={String(data.pendingOrders)}
          caption="Plan orders awaiting TrxID check"
          gradient="red"
          icon={<AlertTriangle className="h-6 w-6" />}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card padding="md" className="lg:col-span-7">
          <div className="flex items-center gap-2 mb-4">
            <TrendingUp className="h-5 w-5 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Monthly Signups</h2>
          </div>
          <div className="h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.signupsSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <Tooltip />
                <Bar dataKey="users" fill="#2563eb" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card padding="none" className="lg:col-span-5 flex flex-col">
          <div className="px-5 py-4 flex items-center justify-between border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Pending Plan Orders</h2>
            <Link to="/admin/plans" className="text-xs font-semibold text-blue-600 hover:underline">
              Review all
            </Link>
          </div>
          <TableWrap>
            <thead>
              <tr>
                <Th>User</Th>
                <Th>TrxID</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {data.recentOrders.map((o) => (
                <tr key={o.id}>
                  <Td>
                    <p className="font-semibold text-xs">{o.userName}</p>
                    <p className="text-[11px] text-slate-400">{o.planName}</p>
                  </Td>
                  <Td className="font-mono text-xs">{o.trxId}</Td>
                  <Td>
                    <Badge tone={o.status === 'approved' ? 'green' : o.status === 'rejected' ? 'red' : 'orange'} className="capitalize">
                      {o.status}
                    </Badge>
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
          <p className="px-5 py-3 text-[11px] text-slate-400 mt-auto">
            Last refreshed {formatShortDate(new Date())}
          </p>
        </Card>
      </div>
    </div>
  );
}
