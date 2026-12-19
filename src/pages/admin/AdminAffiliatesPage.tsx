import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, DollarSign, Save, Share2, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  Badge,
  Button,
  Card,
  ConfirmModal,
  Input,
  Select,
  Table,
  TBody,
  Tabs,
  Td,
  Th,
  THead,
  Toggle,
  Tr,
} from '../../components/ui';
import { userHasPermission } from '../../config/permissions';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type {
  AffiliateRecord,
  AffiliateSettings,
  CommissionRecord,
  PayoutRequestRecord,
  ReferralRecord,
} from '../../types';
import { formatBdt, formatDate } from '../../utils/format';

const PAYOUT_METHODS: Array<'bkash' | 'nagad' | 'rocket' | 'bank'> = ['bkash', 'nagad', 'rocket', 'bank'];

const DEFAULT_SETTINGS: AffiliateSettings = {
  enabled: true,
  commissionType: 'percent',
  commissionValue: 15,
  recurring: false,
  minPayoutBdt: 500,
  payoutMethods: ['bkash', 'nagad', 'rocket', 'bank'],
};

export function AdminAffiliatesPage() {
  const user = useAppStore((s) => s.user);
  const canManage = userHasPermission(user, 'affiliates.manage');

  const [tab, setTab] = useState('affiliates');
  const [settings, setSettings] = useState<AffiliateSettings>(DEFAULT_SETTINGS);
  const [affiliates, setAffiliates] = useState<AffiliateRecord[]>([]);
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [commissions, setCommissions] = useState<CommissionRecord[]>([]);
  const [payouts, setPayouts] = useState<PayoutRequestRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [payoutAction, setPayoutAction] = useState<{
    payout: PayoutRequestRecord;
    action: 'approve' | 'mark_paid' | 'reject';
  } | null>(null);
  const [payoutNote, setPayoutNote] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const data = await api.adminGetAffiliatesData();
      setSettings(data.settings);
      setAffiliates(data.affiliates);
      setReferrals(data.referrals);
      setCommissions(data.commissions);
      setPayouts(data.payouts);
    } catch {
      toast.error('Failed to load affiliate program data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleToggleAffiliate = async (aff: AffiliateRecord) => {
    if (!canManage) return;
    const next = aff.status === 'active' ? 'suspended' : 'active';
    try {
      await api.adminToggleAffiliateStatus(aff.userId, next, user?.name ?? 'Admin');
      setAffiliates((prev) => prev.map((a) => (a.userId === aff.userId ? { ...a, status: next } : a)));
      toast.success(`Affiliate ${next}`);
    } catch {
      toast.error('Failed to update affiliate');
    }
  };

  const handleCommissionAction = async (id: string, action: 'approve' | 'reject') => {
    if (!canManage) return;
    try {
      await api.adminActionCommission(id, action, user?.name ?? 'Admin');
      toast.success(`Commission ${action === 'approve' ? 'approved' : 'rejected'}`);
      await load();
    } catch {
      toast.error('Failed to update commission');
    }
  };

  const handlePayoutConfirm = async () => {
    if (!payoutAction) return;
    setSaving(true);
    try {
      await api.adminActionPayout(payoutAction.payout.id, payoutAction.action, payoutNote, user?.name ?? 'Admin');
      toast.success(`Payout marked as ${payoutAction.action.replace('_', ' ')}`);
      setPayoutAction(null);
      setPayoutNote('');
      await load();
    } catch {
      toast.error('Failed to process payout');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSettings = async () => {
    if (!canManage) return;
    setSaving(true);
    try {
      const saved = await api.adminSaveAffiliateSettings(settings, user?.name ?? 'Admin');
      setSettings(saved);
      toast.success('Affiliate program settings saved');
    } catch {
      toast.error('Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const toggleMethod = (m: 'bkash' | 'nagad' | 'rocket' | 'bank') => {
    setSettings((s) => ({
      ...s,
      payoutMethods: s.payoutMethods.includes(m)
        ? s.payoutMethods.filter((x) => x !== m)
        : [...s.payoutMethods, m],
    }));
  };

  const totalEarned = affiliates.reduce((s, a) => s + a.totalEarned, 0);
  const pendingPayoutTotal = payouts.filter((p) => p.status === 'pending' || p.status === 'approved').reduce((s, p) => s + p.amount, 0);
  const flaggedCount = referrals.filter((r) => r.suspiciousFlag).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <Share2 className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            Affiliates &amp; Referrals
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Manage referral partners, self-referral fraud flags, commission ledger, payout requests, and program rules.
          </p>
        </div>
        <Badge tone={settings.enabled ? 'green' : 'neutral'}>
          Program {settings.enabled ? 'Active' : 'Paused'}
        </Badge>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500">Active Affiliates</p>
          <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">{affiliates.length}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500">Total Earned</p>
          <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">{formatBdt(totalEarned)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500">Pending Payouts</p>
          <p className="text-2xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-1 tabular-nums">{formatBdt(pendingPayoutTotal)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500">Flagged Referrals</p>
          <p className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-1 tabular-nums">{flaggedCount}</p>
        </Card>
      </div>

      <Tabs
        activeId={tab}
        onChange={setTab}
        tabs={[
          { id: 'affiliates', label: `Affiliates (${affiliates.length})` },
          { id: 'referrals', label: `Referrals & Fraud (${referrals.length})` },
          { id: 'commissions', label: `Commissions (${commissions.length})` },
          { id: 'payouts', label: `Payouts (${payouts.length})` },
          { id: 'settings', label: 'Program Settings' },
        ]}
      />

      {loading ? (
        <Card className="p-10 text-center text-sm text-slate-500">Loading affiliate data...</Card>
      ) : tab === 'affiliates' ? (
        <Card className="overflow-hidden">
          <Table>
            <THead>
              <Tr>
                <Th>Affiliate</Th>
                <Th>Referral Code</Th>
                <Th>Referrals</Th>
                <Th>Total Earned</Th>
                <Th>Available</Th>
                <Th>Status</Th>
                <Th className="text-right">Action</Th>
              </Tr>
            </THead>
            <TBody>
              {affiliates.map((a) => (
                <Tr key={a.userId}>
                  <Td>
                    <p className="font-semibold text-slate-900 dark:text-white">{a.userName}</p>
                    <p className="text-xs text-slate-500">{a.userEmail}</p>
                  </Td>
                  <Td className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">{a.code}</Td>
                  <Td className="tabular-nums font-semibold">{a.totalReferrals}</Td>
                  <Td className="tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">{formatBdt(a.totalEarned)}</Td>
                  <Td className="tabular-nums">{formatBdt(a.availableBalance)}</Td>
                  <Td>
                    <Badge tone={a.status === 'active' ? 'green' : 'red'}>{a.status}</Badge>
                  </Td>
                  <Td className="text-right">
                    {canManage && (
                      <Button
                        size="sm"
                        variant={a.status === 'active' ? 'danger' : 'secondary'}
                        onClick={() => handleToggleAffiliate(a)}
                      >
                        {a.status === 'active' ? 'Suspend' : 'Reactivate'}
                      </Button>
                    )}
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </Card>
      ) : tab === 'referrals' ? (
        <Card className="overflow-hidden">
          <Table>
            <THead>
              <Tr>
                <Th>Referrer</Th>
                <Th>Referred Merchant</Th>
                <Th>Signup IP / Device</Th>
                <Th>Fraud Check</Th>
                <Th>Status</Th>
                <Th>Date</Th>
              </Tr>
            </THead>
            <TBody>
              {referrals.map((r) => (
                <Tr key={r.id}>
                  <Td className="font-semibold text-xs">{r.affiliateName}</Td>
                  <Td>
                    <p className="font-semibold text-xs">{r.referredName}</p>
                    <p className="text-[11px] text-slate-500">{r.referredEmail}</p>
                  </Td>
                  <Td className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                    <div>{r.signupIp}</div>
                    <div className="text-slate-400">{r.deviceFingerprint}</div>
                  </Td>
                  <Td className="whitespace-normal max-w-xs">
                    {r.suspiciousFlag ? (
                      <div className="flex items-start gap-1.5 text-xs text-rose-600 dark:text-rose-400">
                        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                        <span>{r.flagReason || 'Self-referral pattern detected'}</span>
                      </div>
                    ) : (
                      <Badge tone="green">Clean</Badge>
                    )}
                  </Td>
                  <Td>
                    <Badge tone={r.status === 'converted' ? 'green' : r.status === 'flagged' ? 'red' : 'orange'}>
                      {r.status}
                    </Badge>
                  </Td>
                  <Td className="text-xs text-slate-500">{formatDate(r.createdAt)}</Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </Card>
      ) : tab === 'commissions' ? (
        <Card className="overflow-hidden">
          <Table>
            <THead>
              <Tr>
                <Th>Affiliate</Th>
                <Th>Order</Th>
                <Th>Order Amount</Th>
                <Th>Rate</Th>
                <Th>Commission</Th>
                <Th>Status</Th>
                <Th className="text-right">Actions</Th>
              </Tr>
            </THead>
            <TBody>
              {commissions.map((c) => (
                <Tr key={c.id}>
                  <Td className="font-semibold text-xs">{c.affiliateName}</Td>
                  <Td className="font-mono text-xs">{c.orderId}</Td>
                  <Td className="tabular-nums text-xs">{formatBdt(c.orderAmount)}</Td>
                  <Td className="text-xs">{c.rateLabel}</Td>
                  <Td className="tabular-nums font-bold text-emerald-600 dark:text-emerald-400">{formatBdt(c.amount)}</Td>
                  <Td>
                    <Badge tone={c.status === 'approved' ? 'green' : c.status === 'rejected' ? 'red' : 'orange'}>
                      {c.status}
                    </Badge>
                  </Td>
                  <Td className="text-right">
                    {canManage && c.status === 'pending' && (
                      <div className="inline-flex items-center gap-1.5">
                        <Button size="sm" variant="secondary" onClick={() => handleCommissionAction(c.id, 'approve')}>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        </Button>
                        <Button size="sm" variant="danger" onClick={() => handleCommissionAction(c.id, 'reject')}>
                          <XCircle className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </Card>
      ) : tab === 'payouts' ? (
        <Card className="overflow-hidden">
          <Table>
            <THead>
              <Tr>
                <Th>Affiliate</Th>
                <Th>Amount</Th>
                <Th>Method / Account</Th>
                <Th>Status</Th>
                <Th>Note</Th>
                <Th className="text-right">Actions</Th>
              </Tr>
            </THead>
            <TBody>
              {payouts.map((p) => (
                <Tr key={p.id}>
                  <Td>
                    <p className="font-semibold text-xs">{p.affiliateName}</p>
                    <p className="text-[11px] text-slate-500">{p.affiliateEmail}</p>
                  </Td>
                  <Td className="tabular-nums font-bold">{formatBdt(p.amount)}</Td>
                  <Td className="text-xs">
                    <span className="uppercase font-bold text-indigo-600 dark:text-indigo-400">{p.method}</span>
                    <span className="ml-2 font-mono text-slate-600 dark:text-slate-300">{p.accountNumber}</span>
                  </Td>
                  <Td>
                    <Badge tone={p.status === 'paid' ? 'green' : p.status === 'approved' ? 'blue' : p.status === 'rejected' ? 'red' : 'orange'}>
                      {p.status}
                    </Badge>
                  </Td>
                  <Td className="whitespace-normal max-w-xs text-xs text-slate-500">{p.note || '—'}</Td>
                  <Td className="text-right">
                    {canManage && (p.status === 'pending' || p.status === 'approved') && (
                      <div className="inline-flex items-center gap-1.5">
                        {p.status === 'pending' && (
                          <Button size="sm" variant="outline" onClick={() => setPayoutAction({ payout: p, action: 'approve' })}>
                            Approve
                          </Button>
                        )}
                        <Button
                          size="sm"
                          leftIcon={<DollarSign className="h-3.5 w-3.5" />}
                          onClick={() => setPayoutAction({ payout: p, action: 'mark_paid' })}
                        >
                          Mark Paid
                        </Button>
                        <Button size="sm" variant="danger" onClick={() => setPayoutAction({ payout: p, action: 'reject' })}>
                          Reject
                        </Button>
                      </div>
                    )}
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </Card>
      ) : (
        <Card className="p-6 max-w-2xl space-y-5">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Affiliate Commission Rules</h2>
              <p className="text-xs text-slate-500">Configure default rates, recurrence, and payout thresholds.</p>
            </div>
            <Toggle
              checked={settings.enabled}
              onChange={(checked) => setSettings({ ...settings, enabled: checked })}
              disabled={!canManage}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Commission Type"
              value={settings.commissionType}
              onChange={(e) => setSettings({ ...settings, commissionType: e.target.value as 'percent' | 'fixed' })}
              options={[
                { value: 'percent', label: 'Percentage (%)' },
                { value: 'fixed', label: 'Fixed Amount (BDT)' },
              ]}
              disabled={!canManage}
            />
            <Input
              label={settings.commissionType === 'percent' ? 'Commission Rate (%)' : 'Commission Amount (৳)'}
              type="number"
              min={1}
              value={settings.commissionValue}
              onChange={(e) => setSettings({ ...settings, commissionValue: Number(e.target.value) })}
              disabled={!canManage}
            />
            <Input
              label="Minimum Payout (৳)"
              type="number"
              min={50}
              value={settings.minPayoutBdt}
              onChange={(e) => setSettings({ ...settings, minPayoutBdt: Number(e.target.value) })}
              disabled={!canManage}
            />
            <div className="flex items-end pb-2">
              <Toggle
                checked={settings.recurring}
                onChange={(checked) => setSettings({ ...settings, recurring: checked })}
                label="Recurring on renewals"
                disabled={!canManage}
              />
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">Enabled Payout Methods</p>
            <div className="flex flex-wrap gap-2">
              {PAYOUT_METHODS.map((m) => {
                const active = settings.payoutMethods.includes(m);
                return (
                  <button
                    key={m}
                    type="button"
                    disabled={!canManage}
                    onClick={() => toggleMethod(m)}
                    className={`px-3.5 py-2 rounded-xl border text-xs font-bold uppercase cursor-pointer transition ${
                      active
                        ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    {m}
                  </button>
                );
              })}
            </div>
          </div>

          {canManage && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end">
              <Button size="md" loading={saving} leftIcon={<Save className="h-4 w-4" />} onClick={handleSaveSettings}>
                Save Settings
              </Button>
            </div>
          )}
        </Card>
      )}

      <ConfirmModal
        open={Boolean(payoutAction)}
        onClose={() => { setPayoutAction(null); setPayoutNote(''); }}
        onConfirm={handlePayoutConfirm}
        loading={saving}
        destructive={payoutAction?.action === 'reject'}
        title={`Confirm payout action: ${payoutAction?.action.replace('_', ' ')}`}
        description={`Process ${formatBdt(payoutAction?.payout.amount ?? 0)} to ${payoutAction?.payout.affiliateName ?? ''} (${payoutAction?.payout.method.toUpperCase()} ${payoutAction?.payout.accountNumber ?? ''}).`}
        confirmLabel="Confirm"
      />
    </div>
  );
}
