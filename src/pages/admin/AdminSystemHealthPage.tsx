import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Cpu,
  Database,
  Download,
  HardDrive,
  Mail,
  RefreshCw,
  Server,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  Badge,
  Button,
  Card,
  Input,
  Select,
  Skeleton,
  StatCard,
  TableWrap,
  Td,
  Th,
} from '../../components/ui';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { CronRun, SystemErrorLog } from '../../types';
import { formatShortDate } from '../../utils/format';

function formatUptime(sec: number): string {
  const days = Math.floor(sec / 86400);
  const hrs = Math.floor((sec % 86400) / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  return `${days}d ${hrs}h ${mins}m`;
}

export function AdminSystemHealthPage() {
  const user = useAppStore((s) => s.user);
  const [data, setData] = useState<{
    version: string;
    uptimeSec: number;
    memoryUsedMb: number;
    memoryTotalMb: number;
    cpuPct: number;
    dbSizeBytes: number;
    storageUsedMb: number;
    queuePending: number;
    errorRatePct: number;
    lastCronRuns: CronRun[];
    errorLogs: SystemErrorLog[];
  } | null>(null);
  const [smtpTo, setSmtpTo] = useState(user?.email ?? 'admin@demo.com');
  const [testingSmtp, setTestingSmtp] = useState(false);
  const [levelFilter, setLevelFilter] = useState('');

  const load = useCallback(async () => {
    const res = await api.adminGetSystemHealth();
    setData(res);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const handleSmtpTest = async () => {
    if (!user || !smtpTo.includes('@')) {
      toast.error('Enter a valid recipient email.');
      return;
    }
    setTestingSmtp(true);
    try {
      await api.adminTestSmtp(smtpTo.trim(), user.name);
      toast.success(`SMTP test dispatched to ${smtpTo.trim()}.`);
      await load();
    } finally {
      setTestingSmtp(false);
    }
  };

  const downloadLogs = () => {
    if (!data) return;
    const content = data.errorLogs
      .map((l) => `[${l.createdAt}] [${l.level.toUpperCase()}] [${l.service}] ${l.message}`)
      .join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `paynest-system-${new Date().toISOString().slice(0, 10)}.log`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Downloaded error log file.');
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

  const filteredLogs = data.errorLogs.filter((l) => !levelFilter || l.level === levelFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">System Health</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Backend runtime v{data.version} · Uptime {formatUptime(data.uptimeSec)} · Queue, DB, SMTP diagnostics, and error logs.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => load()}>
          <RefreshCw className="h-4 w-4 mr-1" />
          Refresh
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Database Size"
          value={`${(data.dbSizeBytes / (1024 * 1024)).toFixed(2)} MB`}
          caption={`Storage used: ${data.storageUsedMb} MB`}
          gradient="blue"
          icon={<Database className="h-5 w-5" />}
        />
        <StatCard
          label="Memory Usage"
          value={`${data.memoryUsedMb} MB`}
          caption={`of ${data.memoryTotalMb} MB (${Math.round((data.memoryUsedMb / data.memoryTotalMb) * 100)}%)`}
          gradient="purple"
          icon={<Server className="h-5 w-5" />}
        />
        <StatCard
          label="CPU & Queue"
          value={`${data.cpuPct}%`}
          caption={`${data.queuePending} pending webhook retries`}
          gradient="teal"
          icon={<Cpu className="h-5 w-5" />}
        />
        <StatCard
          label="Error Rate"
          value={`${data.errorRatePct}%`}
          caption="Last 50 logged system events"
          gradient={data.errorRatePct > 15 ? 'orange' : 'green'}
          icon={<Activity className="h-5 w-5" />}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* SMTP Diagnostics */}
        <Card padding="md" className="lg:col-span-5 space-y-4">
          <div className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-indigo-600" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">SMTP Delivery Test</h2>
          </div>
          <p className="text-xs text-slate-500">
            Send a diagnostic email using your configured SMTP settings to verify outbound connectivity.
          </p>
          <div className="flex gap-2 items-end">
            <div className="flex-1">
              <Input label="Recipient Email" value={smtpTo} onChange={(e) => setSmtpTo(e.target.value)} />
            </div>
            <Button size="md" loading={testingSmtp} onClick={handleSmtpTest}>
              Send Test
            </Button>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <HardDrive className="h-3.5 w-3.5" /> Disk Storage Allocation
            </span>
            <Badge tone="green">Healthy ({data.storageUsedMb} MB)</Badge>
          </div>
        </Card>

        {/* Recent Cron Runs */}
        <Card padding="none" className="lg:col-span-7">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Recent Cron Executions</h2>
          </div>
          <TableWrap>
            <thead>
              <tr>
                <Th>Job</Th>
                <Th>Duration</Th>
                <Th>Status</Th>
                <Th>Summary</Th>
              </tr>
            </thead>
            <tbody>
              {data.lastCronRuns.map((c) => (
                <tr key={c.id}>
                  <Td className="font-mono text-xs font-semibold">{c.jobKey}</Td>
                  <Td className="text-xs tabular-nums">{c.durationMs} ms</Td>
                  <Td><Badge tone={c.status === 'success' ? 'green' : 'red'}>{c.status}</Badge></Td>
                  <Td className="text-xs text-slate-500">{c.summary}</Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </Card>
      </div>

      {/* Error Log Viewer */}
      <Card padding="none">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">System & Error Log Viewer</h2>
          <div className="flex items-center gap-2">
            <div className="w-36">
              <Select
                value={levelFilter}
                onChange={(e) => setLevelFilter(e.target.value)}
                options={[
                  { value: '', label: 'All levels' },
                  { value: 'error', label: 'Error' },
                  { value: 'warn', label: 'Warning' },
                  { value: 'info', label: 'Info' },
                ]}
              />
            </div>
            <Button variant="outline" size="sm" onClick={downloadLogs}>
              <Download className="h-4 w-4 mr-1" />
              Download .log
            </Button>
          </div>
        </div>
        <TableWrap>
          <thead>
            <tr>
              <Th>Time</Th>
              <Th>Level</Th>
              <Th>Service</Th>
              <Th>Message</Th>
            </tr>
          </thead>
          <tbody>
            {filteredLogs.map((l) => (
              <tr key={l.id}>
                <Td className="text-xs text-slate-500 whitespace-nowrap">{formatShortDate(l.createdAt)}</Td>
                <Td>
                  <Badge tone={l.level === 'error' ? 'red' : l.level === 'warn' ? 'orange' : 'blue'} className="uppercase">
                    {l.level}
                  </Badge>
                </Td>
                <Td className="font-mono text-xs">{l.service}</Td>
                <Td className="font-mono text-[11px] text-slate-700 dark:text-slate-300">{l.message}</Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      </Card>
    </div>
  );
}
