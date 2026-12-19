import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Ban, CheckCircle2, Search, ShieldAlert, UserX } from 'lucide-react';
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
  Tr,
} from '../../components/ui';
import { userHasPermission } from '../../config/permissions';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { FraudFlagItem, FraudFlagType } from '../../types';
import { formatDateTime } from '../../utils/format';

const TYPE_LABELS: Record<FraudFlagType, string> = {
  repeated_wrong_trx: 'Repeated Wrong TrxID',
  cross_brand_trx: 'Cross-Brand TrxID',
  amount_mismatch_burst: 'Amount Mismatch Burst',
  unknown_sender_sms: 'Unknown Sender SMS',
  device_ip_change: 'Device IP Change',
  blocked_ip_invoice: 'Blocked IP Invoice',
  rapid_signups: 'Rapid Signups',
};

const STATUS_OPTIONS = [
  { value: 'all', label: 'All Statuses' },
  { value: 'open', label: 'Open Alerts' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'dismissed', label: 'Dismissed' },
];

const SEVERITY_OPTIONS = [
  { value: 'all', label: 'All Risk Levels' },
  { value: 'high', label: 'High Risk (75+)' },
  { value: 'medium', label: 'Medium Risk (50–74)' },
  { value: 'low', label: 'Low Risk (<50)' },
];

function scoreTone(score: number): 'red' | 'orange' | 'blue' {
  if (score >= 75) return 'red';
  if (score >= 50) return 'orange';
  return 'blue';
}

export function AdminFraudCenterPage() {
  const user = useAppStore((s) => s.user);
  const canManage = userHasPermission(user, 'fraud.manage');

  const [flags, setFlags] = useState<FraudFlagItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [severityFilter, setSeverityFilter] = useState('all');

  const [inspectFlag, setInspectFlag] = useState<FraudFlagItem | null>(null);
  const [note, setNote] = useState('');
  const [pendingAction, setPendingAction] = useState<{
    flag: FraudFlagItem;
    action: 'dismiss' | 'block_trx' | 'block_ip' | 'suspend_user';
    title: string;
    description: string;
    destructive?: boolean;
  } | null>(null);
  const [acting, setActing] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      setFlags(await api.adminGetFraudFlags());
    } catch {
      toast.error('Failed to load fraud alerts');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return flags.filter((f) => {
      if (statusFilter !== 'all' && f.status !== statusFilter) return false;
      if (severityFilter === 'high' && f.riskScore < 75) return false;
      if (severityFilter === 'medium' && (f.riskScore < 50 || f.riskScore >= 75)) return false;
      if (severityFilter === 'low' && f.riskScore >= 50) return false;
      if (q) {
        const hay = `${f.reason} ${f.trxId ?? ''} ${f.ipAddress ?? ''} ${f.phoneNumber ?? ''} ${f.userName ?? ''} ${f.brandName ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [flags, search, statusFilter, severityFilter]);

  const executeAction = async () => {
    if (!pendingAction) return;
    setActing(true);
    try {
      const updated = await api.adminActionFraudFlag(
        pendingAction.flag.id,
        pendingAction.action,
        note,
        user?.name ?? 'Admin',
      );
      setFlags((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
      if (inspectFlag?.id === updated.id) setInspectFlag(updated);
      toast.success(`Action completed: ${pendingAction.action.replace('_', ' ')}`);
      setPendingAction(null);
      setNote('');
    } catch {
      toast.error('Failed to execute fraud action');
    } finally {
      setActing(false);
    }
  };

  const openCount = flags.filter((f) => f.status === 'open').length;
  const highRiskCount = flags.filter((f) => f.status === 'open' && f.riskScore >= 75).length;
  const resolvedCount = flags.filter((f) => f.status === 'resolved').length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
          <ShieldAlert className="h-6 w-6 text-rose-600 dark:text-rose-400" />
          Fraud &amp; Risk Center
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Review flagged TrxID abuse, spoofed SMS senders, IP anomalies, and rapid signups with one-click mitigation.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500">Open Alerts</p>
          <p className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-1 tabular-nums">{openCount}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500">Critical / High Risk (75+)</p>
          <p className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-1 tabular-nums">{highRiskCount}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500">Resolved Threats</p>
          <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">{resolvedCount}</p>
        </Card>
      </div>

      <Card className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Input
          placeholder="Search TrxID, IP, phone, merchant..."
          leftIcon={<Search className="h-4 w-4" />}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} options={STATUS_OPTIONS} />
        <Select value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value)} options={SEVERITY_OPTIONS} />
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading risk feed...</div>
        ) : filtered.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={<AlertTriangle className="h-6 w-6" />}
              title="No matching fraud alerts"
              description="Everything looks clean under your current filter selection."
            />
          </div>
        ) : (
          <Table>
            <THead>
              <Tr>
                <Th>Risk</Th>
                <Th>Flag Type &amp; Reason</Th>
                <Th>Identifiers</Th>
                <Th>Merchant / Brand</Th>
                <Th>Status</Th>
                <Th>Detected</Th>
                <Th className="text-right">Action</Th>
              </Tr>
            </THead>
            <TBody>
              {filtered.map((f) => (
                <Tr key={f.id}>
                  <Td>
                    <Badge tone={scoreTone(f.riskScore)}>{f.riskScore} / 100</Badge>
                  </Td>
                  <Td className="whitespace-normal max-w-sm">
                    <p className="font-semibold text-slate-900 dark:text-white text-xs">{TYPE_LABELS[f.type]}</p>
                    <p className="text-xs text-slate-500 line-clamp-2 mt-0.5">{f.reason}</p>
                  </Td>
                  <Td className="text-xs font-mono text-slate-600 dark:text-slate-300">
                    {f.trxId && <div>Trx: {f.trxId}</div>}
                    {f.ipAddress && <div>IP: {f.ipAddress}</div>}
                    {f.phoneNumber && <div>Tel: {f.phoneNumber}</div>}
                  </Td>
                  <Td className="text-xs">
                    <p className="font-semibold text-slate-900 dark:text-white">{f.userName ?? 'Anonymous'}</p>
                    <p className="text-slate-500">{f.brandName ?? '—'}</p>
                  </Td>
                  <Td>
                    <Badge tone={f.status === 'open' ? 'orange' : f.status === 'resolved' ? 'green' : 'neutral'}>
                      {f.status}
                    </Badge>
                  </Td>
                  <Td className="text-xs text-slate-500">{formatDateTime(f.createdAt)}</Td>
                  <Td className="text-right">
                    <Button variant="outline" size="sm" onClick={() => { setInspectFlag(f); setNote(f.resolutionNote ?? ''); }}>
                      Review
                    </Button>
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
      </Card>

      <Modal
        open={Boolean(inspectFlag)}
        onClose={() => setInspectFlag(null)}
        title={inspectFlag ? TYPE_LABELS[inspectFlag.type] : 'Risk Alert'}
        maxWidth="lg"
      >
        {inspectFlag && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={scoreTone(inspectFlag.riskScore)}>Risk Score: {inspectFlag.riskScore}/100</Badge>
              <Badge tone={inspectFlag.status === 'open' ? 'orange' : inspectFlag.status === 'resolved' ? 'green' : 'neutral'}>
                {inspectFlag.status}
              </Badge>
              <span className="text-xs text-slate-500">{formatDateTime(inspectFlag.createdAt)}</span>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 space-y-2 text-xs">
              <p className="font-semibold text-slate-900 dark:text-white">{inspectFlag.reason}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 text-slate-600 dark:text-slate-300 font-mono">
                <div>TrxID: {inspectFlag.trxId ?? '—'}</div>
                <div>IP: {inspectFlag.ipAddress ?? '—'}</div>
                <div>Phone: {inspectFlag.phoneNumber ?? '—'}</div>
                <div>Brand: {inspectFlag.brandName ?? '—'}</div>
              </div>
            </div>

            {inspectFlag.resolvedBy && (
              <p className="text-xs text-slate-500">
                Handled by <strong>{inspectFlag.resolvedBy}</strong> on{' '}
                {inspectFlag.resolvedAt ? formatDateTime(inspectFlag.resolvedAt) : '—'}
                {inspectFlag.resolutionNote ? ` — "${inspectFlag.resolutionNote}"` : ''}
              </p>
            )}

            {canManage && inspectFlag.status === 'open' && (
              <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <Input
                  label="Resolution Note (optional)"
                  placeholder="Document why this alert was dismissed or blocked..."
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    leftIcon={<CheckCircle2 className="h-4 w-4" />}
                    onClick={() =>
                      setPendingAction({
                        flag: inspectFlag,
                        action: 'dismiss',
                        title: 'Dismiss fraud alert?',
                        description: 'Mark this event as benign without blocking any TrxID, IP, or account.',
                      })
                    }
                  >
                    Dismiss Alert
                  </Button>
                  {inspectFlag.trxId && (
                    <Button
                      variant="danger"
                      size="sm"
                      leftIcon={<Ban className="h-4 w-4" />}
                      onClick={() =>
                        setPendingAction({
                          flag: inspectFlag,
                          action: 'block_trx',
                          title: `Globally block TrxID ${inspectFlag.trxId}?`,
                          description: 'This TrxID will be added to the global blocked list and rejected on every brand.',
                          destructive: true,
                        })
                      }
                    >
                      Block TrxID
                    </Button>
                  )}
                  {(inspectFlag.ipAddress || inspectFlag.phoneNumber) && (
                    <Button
                      variant="danger"
                      size="sm"
                      leftIcon={<Ban className="h-4 w-4" />}
                      onClick={() =>
                        setPendingAction({
                          flag: inspectFlag,
                          action: 'block_ip',
                          title: `Block ${inspectFlag.ipAddress || inspectFlag.phoneNumber}?`,
                          description: 'Adds this identifier to the platform blocklist for registration, login, and checkout.',
                          destructive: true,
                        })
                      }
                    >
                      Block {inspectFlag.ipAddress ? 'IP' : 'Phone'}
                    </Button>
                  )}
                  {inspectFlag.userId && (
                    <Button
                      variant="danger"
                      size="sm"
                      leftIcon={<UserX className="h-4 w-4" />}
                      onClick={() =>
                        setPendingAction({
                          flag: inspectFlag,
                          action: 'suspend_user',
                          title: `Suspend ${inspectFlag.userName ?? 'merchant'}?`,
                          description: 'Suspends this user account immediately and logs the action in the audit trail.',
                          destructive: true,
                        })
                      }
                    >
                      Suspend User
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmModal
        open={Boolean(pendingAction)}
        onClose={() => setPendingAction(null)}
        onConfirm={executeAction}
        loading={acting}
        destructive={pendingAction?.destructive}
        title={pendingAction?.title ?? 'Confirm action'}
        description={pendingAction?.description ?? ''}
        confirmLabel="Confirm"
      />
    </div>
  );
}
