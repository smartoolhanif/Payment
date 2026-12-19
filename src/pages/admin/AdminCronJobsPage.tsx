import { useCallback, useEffect, useState } from 'react';
import { Clock, Play, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button, Card, TableWrap, Td, Th } from '../../components/ui';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { CronJobDef, CronRun } from '../../types';
import { formatShortDate } from '../../utils/format';

export function AdminCronJobsPage() {
  const user = useAppStore((s) => s.user);
  const [jobs, setJobs] = useState<Array<CronJobDef & { lastRun: CronRun | null }>>([]);
  const [history, setHistory] = useState<CronRun[]>([]);
  const [runningKey, setRunningKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await api.adminGetCronJobs();
    setJobs(res.jobs);
    setHistory(res.history);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const handleRunNow = async (key: string, name: string) => {
    if (!user) return;
    setRunningKey(key);
    try {
      const run = await api.adminRunCronJob(key, user.name);
      toast.success(`${name} finished: ${run.summary}`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Cron execution failed.');
    } finally {
      setRunningKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Cron Jobs</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Scheduled lifecycle automation tasks with status monitoring and manual Run Now controls.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => load()}>
          <RefreshCw className="h-4 w-4 mr-1" />
          Refresh
        </Button>
      </div>

      <Card padding="none">
        <TableWrap>
          <thead>
            <tr>
              <Th>Job</Th>
              <Th>Schedule</Th>
              <Th>Last Run</Th>
              <Th>Duration</Th>
              <Th>Status</Th>
              <Th>Action</Th>
            </tr>
          </thead>
          <tbody>
            {jobs.map((job) => (
              <tr key={job.key}>
                <Td>
                  <p className="font-semibold text-sm text-slate-900 dark:text-white">{job.name}</p>
                  <p className="text-[11px] text-slate-500">{job.description}</p>
                </Td>
                <Td>
                  <span className="inline-flex items-center gap-1 font-mono text-xs px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                    <Clock className="h-3 w-3 text-slate-400" />
                    {job.schedule}
                  </span>
                </Td>
                <Td className="text-xs text-slate-500">
                  {job.lastRun ? formatShortDate(job.lastRun.startedAt) : 'Never'}
                </Td>
                <Td className="text-xs tabular-nums">
                  {job.lastRun ? `${job.lastRun.durationMs} ms` : '—'}
                </Td>
                <Td>
                  {job.lastRun ? (
                    <Badge tone={job.lastRun.status === 'success' ? 'green' : 'red'}>
                      {job.lastRun.status}
                    </Badge>
                  ) : (
                    <Badge tone="neutral">Idle</Badge>
                  )}
                </Td>
                <Td>
                  <Button
                    size="sm"
                    loading={runningKey === job.key}
                    onClick={() => handleRunNow(job.key, job.name)}
                  >
                    <Play className="h-3.5 w-3.5 mr-1" />
                    Run now
                  </Button>
                </Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      </Card>

      <Card padding="none">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Execution History</h2>
        </div>
        <TableWrap>
          <thead>
            <tr>
              <Th>Time</Th>
              <Th>Job Key</Th>
              <Th>Status</Th>
              <Th>Duration</Th>
              <Th>Summary</Th>
            </tr>
          </thead>
          <tbody>
            {history.map((h) => (
              <tr key={h.id}>
                <Td className="text-xs text-slate-500">{formatShortDate(h.startedAt)}</Td>
                <Td className="font-mono text-xs font-semibold">{h.jobKey}</Td>
                <Td><Badge tone={h.status === 'success' ? 'green' : 'red'}>{h.status}</Badge></Td>
                <Td className="text-xs tabular-nums">{h.durationMs} ms</Td>
                <Td className="text-xs text-slate-600 dark:text-slate-300">{h.summary}</Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      </Card>
    </div>
  );
}
