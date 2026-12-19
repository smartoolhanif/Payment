import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Copy,
  Crown,
  Plus,
  RotateCcw,
  Users,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button, Card, ConfirmModal, Input, Modal, Select, TableWrap, Td, Th, Toggle } from '../../components/ui';
import { userHasPermission } from '../../config/permissions';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { AdminUserRow, Plan, PlanOrder } from '../../types';
import { classNames, formatBdt, formatShortDate } from '../../utils/format';

interface PlanFormState {
  id: string;
  nameEn: string;
  nameBn: string;
  description: string;
  priceBdt: string;
  priceUsd: string;
  billingCycle: Plan['billingCycle'];
  durationDays: string;
  trialDays: string;
  gracePeriodDays: string;
  maxBrands: string;
  maxDevices: string;
  maxWallets: string;
  maxMonthlyPayments: string;
  maxPaymentLinks: string;
  apiRpm: string;
  webhookRetries: string;
  smsRetentionDays: string;
  removeBranding: boolean;
  prioritySupport: boolean;
  customLogo: boolean;
  binanceTab: boolean;
  multiDeviceFailover: boolean;
  customDomain: boolean;
  advancedAnalytics: boolean;
  badgeText: string;
  color: string;
  visibility: NonNullable<Plan['visibility']>;
  popular: boolean;
  active: boolean;
}

const EMPTY_FORM: PlanFormState = {
  id: '',
  nameEn: '',
  nameBn: '',
  description: '',
  priceBdt: '499',
  priceUsd: '5',
  billingCycle: 'monthly',
  durationDays: '30',
  trialDays: '0',
  gracePeriodDays: '3',
  maxBrands: '5',
  maxDevices: '5',
  maxWallets: '15',
  maxMonthlyPayments: '10000',
  maxPaymentLinks: '50',
  apiRpm: '120',
  webhookRetries: '5',
  smsRetentionDays: '90',
  removeBranding: false,
  prioritySupport: true,
  customLogo: true,
  binanceTab: true,
  multiDeviceFailover: false,
  customDomain: false,
  advancedAnalytics: true,
  badgeText: '',
  color: '#2563eb',
  visibility: 'public',
  popular: false,
  active: true,
};

export function AdminPlansPage() {
  const user = useAppStore((s) => s.user);
  const canEdit = userHasPermission(user, 'plans.edit');
  const canReviewOrders = userHasPermission(user, 'orders.review');

  const [tab, setTab] = useState<'plans' | 'orders'>('plans');
  const [plans, setPlans] = useState<Plan[]>([]);
  const [orders, setOrders] = useState<PlanOrder[]>([]);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<PlanFormState>(EMPTY_FORM);
  const [archiveTarget, setArchiveTarget] = useState<Plan | null>(null);

  const loadData = useCallback(async () => {
    const [p, o, u] = await Promise.all([
      api.adminGetAllPlans(),
      api.adminGetAllPlanOrders(),
      api.adminQueryUsers({ page: 1, pageSize: 1000 }),
    ]);
    setPlans(p);
    setOrders(o);
    setUsers(u.items);
  }, []);

  useEffect(() => {
    loadData().catch(() => toast.error('Failed to load plans'));
  }, [loadData]);

  const subscriberCount = (planId: string) => users.filter((u) => u.planId === planId).length;

  const openEdit = (p: Plan) => {
    setForm({
      id: p.id,
      nameEn: p.nameEn,
      nameBn: p.nameBn,
      description: p.description ?? '',
      priceBdt: String(p.priceBdt),
      priceUsd: String(p.priceUsd ?? 0),
      billingCycle: p.billingCycle,
      durationDays: String(p.durationDays),
      trialDays: String(p.trialDays ?? 0),
      gracePeriodDays: String(p.gracePeriodDays ?? 3),
      maxBrands: String(p.maxBrands),
      maxDevices: String(p.maxDevices),
      maxWallets: String(p.maxWallets),
      maxMonthlyPayments: String(p.maxMonthlyPayments),
      maxPaymentLinks: String(p.maxPaymentLinks ?? 10),
      apiRpm: String(p.apiRpm ?? 60),
      webhookRetries: String(p.webhookRetries ?? 3),
      smsRetentionDays: String(p.smsRetentionDays ?? 90),
      removeBranding: p.removeBranding,
      prioritySupport: p.prioritySupport,
      customLogo: Boolean(p.customLogo),
      binanceTab: Boolean(p.binanceTab),
      multiDeviceFailover: Boolean(p.multiDeviceFailover),
      customDomain: Boolean(p.customDomain),
      advancedAnalytics: Boolean(p.advancedAnalytics),
      badgeText: p.badgeText ?? '',
      color: p.color ?? '#2563eb',
      visibility: p.visibility ?? 'public',
      popular: p.popular,
      active: p.active,
    });
    setModalOpen(true);
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!form.nameEn.trim()) {
      toast.error('Plan name (English) is required');
      return;
    }
    await api.adminSavePlan(
      {
        id: form.id || undefined,
        nameEn: form.nameEn.trim(),
        nameBn: form.nameBn.trim() || form.nameEn.trim(),
        description: form.description.trim(),
        priceBdt: Number(form.priceBdt) || 0,
        priceUsd: Number(form.priceUsd) || 0,
        billingCycle: form.billingCycle,
        durationDays: Number(form.durationDays) || 30,
        trialDays: Number(form.trialDays) || 0,
        gracePeriodDays: Number(form.gracePeriodDays) || 0,
        maxBrands: Number(form.maxBrands) || 1,
        maxDevices: Number(form.maxDevices) || 1,
        maxWallets: Number(form.maxWallets) || 1,
        maxMonthlyPayments: Number(form.maxMonthlyPayments) || 100,
        maxPaymentLinks: Number(form.maxPaymentLinks) || 5,
        apiRpm: Number(form.apiRpm) || 30,
        webhookRetries: Number(form.webhookRetries) || 2,
        smsRetentionDays: Number(form.smsRetentionDays) || 30,
        removeBranding: form.removeBranding,
        prioritySupport: form.prioritySupport,
        customLogo: form.customLogo,
        binanceTab: form.binanceTab,
        multiDeviceFailover: form.multiDeviceFailover,
        customDomain: form.customDomain,
        advancedAnalytics: form.advancedAnalytics,
        badgeText: form.badgeText.trim(),
        color: form.color,
        visibility: form.visibility,
        popular: form.popular,
        active: form.active,
      },
      user.name,
    );
    toast.success('Plan saved');
    setModalOpen(false);
    loadData();
  };

  const movePlan = async (index: number, delta: -1 | 1) => {
    if (!user) return;
    const target = index + delta;
    if (target < 0 || target >= plans.length) return;
    const next = [...plans];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    await api.adminReorderPlans(next.map((p) => p.id), user.name);
    toast.success('Plan order updated');
    loadData();
  };

  const pendingCount = orders.filter((o) => o.status === 'pending').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Crown className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            <span>Plans & Orders</span>
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Configure pricing tiers, quotas, feature flags, visibility, and approve plan orders.
          </p>
        </div>
        {canEdit && (
          <Button
            size="md"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => {
              setForm(EMPTY_FORM);
              setModalOpen(true);
            }}
          >
            New Plan
          </Button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        <button
          type="button"
          onClick={() => setTab('plans')}
          className={classNames(
            'px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer',
            tab === 'plans' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800',
          )}
        >
          Subscription Plans ({plans.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('orders')}
          className={classNames(
            'px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5',
            tab === 'orders' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800',
          )}
        >
          Plan Orders ({orders.length})
          {pendingCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px]">{pendingCount}</span>
          )}
        </button>
      </div>

      {tab === 'plans' && (
        <Card padding="none">
          <TableWrap>
            <thead>
              <tr>
                <Th>Order</Th>
                <Th>Plan</Th>
                <Th>Price / Cycle</Th>
                <Th>Limits</Th>
                <Th>Subscribers</Th>
                <Th>Visibility</Th>
                <Th>Status</Th>
                <Th>Actions</Th>
              </tr>
            </thead>
            <tbody>
              {plans.map((p, idx) => {
                const count = subscriberCount(p.id);
                return (
                  <tr key={p.id} className={p.archived ? 'opacity-60' : undefined}>
                    <Td>
                      {canEdit ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => movePlan(idx, -1)}
                            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                            title="Move up"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === plans.length - 1}
                            onClick={() => movePlan(idx, 1)}
                            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                            title="Move down"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">#{p.sortOrder}</span>
                      )}
                    </Td>
                    <Td>
                      <div className="flex items-center gap-2">
                        <span className="h-3 w-3 rounded-full shrink-0" style={{ backgroundColor: p.color || '#2563eb' }} />
                        <div>
                          <div className="flex items-center gap-1.5">
                            <p className="font-bold text-slate-900 dark:text-white">{p.nameEn}</p>
                            {p.badgeText && <Badge tone="purple">{p.badgeText}</Badge>}
                          </div>
                          <p className="text-xs text-slate-400">{p.nameBn}</p>
                        </div>
                      </div>
                    </Td>
                    <Td className="text-xs">
                      <p className="font-bold tabular-nums text-slate-900 dark:text-white">
                        {formatBdt(p.priceBdt, 0)} {p.priceUsd ? `· $${p.priceUsd}` : ''}
                      </p>
                      <p className="text-slate-400 capitalize">
                        {p.billingCycle} · {p.durationDays}d (grace {p.gracePeriodDays ?? 3}d)
                      </p>
                    </Td>
                    <Td className="text-xs text-slate-500">
                      <div>{p.maxBrands} brands · {p.maxDevices} devices · {p.maxWallets} wallets</div>
                      <div>{p.maxMonthlyPayments.toLocaleString()} tx/mo · {p.apiRpm ?? 60} rpm</div>
                    </Td>
                    <Td>
                      <Link
                        to={`/admin/users?plan=${p.id}`}
                        className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                      >
                        <Users className="h-3.5 w-3.5" /> {count} subscribers
                      </Link>
                    </Td>
                    <Td>
                      <Badge tone={p.visibility === 'public' ? 'blue' : p.visibility === 'invite' ? 'orange' : 'neutral'} className="capitalize">
                        {p.visibility ?? 'public'}
                      </Badge>
                    </Td>
                    <Td>
                      {p.archived ? (
                        <Badge tone="neutral">Archived</Badge>
                      ) : (
                        <Badge tone={p.active ? 'green' : 'orange'}>{p.active ? 'Active' : 'Paused'}</Badge>
                      )}
                    </Td>
                    <Td>
                      {canEdit && (
                        <div className="flex items-center gap-1.5">
                          <Button size="sm" variant="outline" onClick={() => openEdit(p)}>
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            title="Duplicate"
                            onClick={async () => {
                              if (!user) return;
                              await api.adminDuplicatePlan(p.id, user.name);
                              toast.success(`Duplicated ${p.nameEn}`);
                              loadData();
                            }}
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </Button>
                          {p.archived ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              title="Restore"
                              onClick={async () => {
                                if (!user) return;
                                await api.adminArchivePlan(p.id, false, user.name);
                                toast.success(`Restored ${p.nameEn}`);
                                loadData();
                              }}
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="ghost"
                              title="Archive"
                              onClick={() => setArchiveTarget(p)}
                            >
                              <Archive className="h-3.5 w-3.5 text-rose-500" />
                            </Button>
                          )}
                        </div>
                      )}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </TableWrap>
        </Card>
      )}

      {tab === 'orders' && (
        <Card padding="none">
          <TableWrap>
            <thead>
              <tr>
                <Th>User</Th>
                <Th>Plan</Th>
                <Th>Method / TrxID</Th>
                <Th>Amount</Th>
                <Th>Date</Th>
                <Th>Status</Th>
                <Th>Review</Th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <Td className="font-semibold">
                    <Link to={`/admin/users/${o.userId}`} className="hover:text-indigo-600">
                      {o.userName}
                    </Link>
                  </Td>
                  <Td>{o.planName}</Td>
                  <Td className="text-xs">
                    <span className="uppercase font-bold">{o.method}</span> · <span className="font-mono">{o.trxId}</span>
                  </Td>
                  <Td className="font-bold tabular-nums">{formatBdt(o.amountBdt, 0)}</Td>
                  <Td className="text-xs text-slate-500">{formatShortDate(o.createdAt)}</Td>
                  <Td>
                    <Badge tone={o.status === 'approved' ? 'green' : o.status === 'rejected' ? 'red' : 'orange'} className="capitalize">
                      {o.status}
                    </Badge>
                  </Td>
                  <Td>
                    {o.status === 'pending' && canReviewOrders ? (
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                          onClick={async () => {
                            if (!user) return;
                            await api.adminReviewPlanOrder(o.id, 'approved', user.name);
                            toast.success(`Approved ${o.trxId}`);
                            loadData();
                          }}
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          leftIcon={<XCircle className="h-3.5 w-3.5" />}
                          onClick={async () => {
                            if (!user) return;
                            await api.adminReviewPlanOrder(o.id, 'rejected', user.name);
                            toast.success(`Rejected ${o.trxId}`);
                            loadData();
                          }}
                        >
                          Reject
                        </Button>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">Reviewed</span>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </Card>
      )}

      {/* Full Section 4.2 Plan CRUD Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={form.id ? 'Edit Plan' : 'Create Plan'} maxWidth="lg">
        <form onSubmit={handleSavePlan} className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Name (English)" value={form.nameEn} onChange={(e) => setForm((f) => ({ ...f, nameEn: e.target.value }))} required />
            <Input label="Name (Bangla)" value={form.nameBn} onChange={(e) => setForm((f) => ({ ...f, nameBn: e.target.value }))} />
          </div>
          <Input label="Short Description" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Input label="Price (BDT)" type="number" value={form.priceBdt} onChange={(e) => setForm((f) => ({ ...f, priceBdt: e.target.value }))} />
            <Input label="Price (USD)" type="number" value={form.priceUsd} onChange={(e) => setForm((f) => ({ ...f, priceUsd: e.target.value }))} />
            <Select
              label="Billing Cycle"
              value={form.billingCycle}
              onChange={(e) => setForm((f) => ({ ...f, billingCycle: e.target.value as Plan['billingCycle'] }))}
              options={[
                { value: 'trial', label: 'Trial' },
                { value: 'weekly', label: 'Weekly' },
                { value: 'monthly', label: 'Monthly' },
                { value: 'quarterly', label: 'Quarterly' },
                { value: 'yearly', label: 'Yearly' },
                { value: 'lifetime', label: 'Lifetime' },
                { value: 'custom', label: 'Custom' },
              ]}
            />
            <Input label="Duration (days)" type="number" value={form.durationDays} onChange={(e) => setForm((f) => ({ ...f, durationDays: e.target.value }))} />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Input label="Trial Days" type="number" value={form.trialDays} onChange={(e) => setForm((f) => ({ ...f, trialDays: e.target.value }))} />
            <Input label="Grace Period (d)" type="number" value={form.gracePeriodDays} onChange={(e) => setForm((f) => ({ ...f, gracePeriodDays: e.target.value }))} />
            <Input label="Max Brands" type="number" value={form.maxBrands} onChange={(e) => setForm((f) => ({ ...f, maxBrands: e.target.value }))} />
            <Input label="Max Devices" type="number" value={form.maxDevices} onChange={(e) => setForm((f) => ({ ...f, maxDevices: e.target.value }))} />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Input label="Max Wallets" type="number" value={form.maxWallets} onChange={(e) => setForm((f) => ({ ...f, maxWallets: e.target.value }))} />
            <Input label="Monthly Payments" type="number" value={form.maxMonthlyPayments} onChange={(e) => setForm((f) => ({ ...f, maxMonthlyPayments: e.target.value }))} />
            <Input label="Max Payment Links" type="number" value={form.maxPaymentLinks} onChange={(e) => setForm((f) => ({ ...f, maxPaymentLinks: e.target.value }))} />
            <Input label="API Rate (rpm)" type="number" value={form.apiRpm} onChange={(e) => setForm((f) => ({ ...f, apiRpm: e.target.value }))} />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Input label="Webhook Retries" type="number" value={form.webhookRetries} onChange={(e) => setForm((f) => ({ ...f, webhookRetries: e.target.value }))} />
            <Input label="SMS Retention (d)" type="number" value={form.smsRetentionDays} onChange={(e) => setForm((f) => ({ ...f, smsRetentionDays: e.target.value }))} />
            <Input label="Badge Text" placeholder="POPULAR" value={form.badgeText} onChange={(e) => setForm((f) => ({ ...f, badgeText: e.target.value }))} />
            <Select
              label="Visibility"
              value={form.visibility}
              onChange={(e) => setForm((f) => ({ ...f, visibility: e.target.value as NonNullable<Plan['visibility']> }))}
              options={[
                { value: 'public', label: 'Public' },
                { value: 'hidden', label: 'Hidden' },
                { value: 'invite', label: 'Invite Only' },
              ]}
            />
          </div>

          <div className="flex items-center gap-3">
            <label className="text-xs font-bold text-slate-600 dark:text-slate-300">Accent Color</label>
            <input
              type="color"
              value={form.color}
              onChange={(e) => setForm((f) => ({ ...f, color: e.target.value }))}
              className="h-8 w-12 rounded cursor-pointer border border-slate-200"
            />
            <span className="font-mono text-xs text-slate-500">{form.color}</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 text-xs">
            {[
              { key: 'removeBranding', label: 'Remove branding' },
              { key: 'prioritySupport', label: 'Priority support' },
              { key: 'customLogo', label: 'Custom checkout logo' },
              { key: 'binanceTab', label: 'Binance / Intl tab' },
              { key: 'multiDeviceFailover', label: 'Multi-device failover' },
              { key: 'customDomain', label: 'Custom domain' },
              { key: 'advancedAnalytics', label: 'Advanced analytics' },
              { key: 'popular', label: 'Popular highlight' },
              { key: 'active', label: 'Active (selectable)' },
            ].map((flag) => (
              <label key={flag.key} className="flex items-center gap-2">
                <Toggle
                  size="sm"
                  checked={Boolean(form[flag.key as keyof PlanFormState])}
                  onChange={(v) => setForm((f) => ({ ...f, [flag.key]: v }))}
                />
                <span>{flag.label}</span>
              </label>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button variant="outline" size="md" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="md">
              Save Plan
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={archiveTarget !== null}
        onClose={() => setArchiveTarget(null)}
        title={`Archive "${archiveTarget?.nameEn ?? ''}"?`}
        description="Archived plans are hidden from new signups while preserving all existing subscribers and historical records."
        confirmLabel="Archive Plan"
        destructive
        onConfirm={async () => {
          if (!user || !archiveTarget) return;
          await api.adminArchivePlan(archiveTarget.id, true, user.name);
          toast.success(`Archived ${archiveTarget.nameEn}`);
          setArchiveTarget(null);
          loadData();
        }}
      />
    </div>
  );
}
