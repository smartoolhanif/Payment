import React, { useCallback, useEffect, useState } from 'react';
import { BarChart3, Download, Plus, TicketPercent, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button, Card, ConfirmModal, Input, Modal, Select, TableWrap, Td, Th, Toggle } from '../../components/ui';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { Coupon, CouponRedemption, Plan } from '../../types';
import { downloadCsv } from '../../utils/csv';
import { formatBdt, formatShortDate } from '../../utils/format';

export function AdminCouponsPage() {
  const user = useAppStore((s) => s.user);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Coupon | null>(null);
  const [reportTarget, setReportTarget] = useState<Coupon | null>(null);
  const [redemptions, setRedemptions] = useState<CouponRedemption[]>([]);

  const [form, setForm] = useState({
    id: '',
    code: '',
    type: 'percent' as 'percent' | 'fixed',
    value: '20',
    maxDiscount: '500',
    minAmount: '100',
    usageLimitTotal: '100',
    usageLimitPerUser: '1',
    validTo: '',
    applicablePlanIds: [] as string[],
    newUsersOnly: false,
    stackable: false,
    active: true,
  });

  const loadData = useCallback(async () => {
    const [c, p] = await Promise.all([api.adminGetCoupons(), api.adminGetAllPlans()]);
    setCoupons(c);
    setPlans(p);
  }, []);

  useEffect(() => {
    loadData().catch(() => toast.error('Failed to load coupons'));
  }, [loadData]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !form.code.trim()) {
      toast.error('Coupon code is required');
      return;
    }
    try {
      await api.adminSaveCoupon(
        {
          id: form.id || undefined,
          code: form.code.trim().toUpperCase(),
          type: form.type,
          value: Number(form.value) || 10,
          maxDiscount: form.maxDiscount ? Number(form.maxDiscount) : null,
          minAmount: Number(form.minAmount) || 0,
          usageLimitTotal: form.usageLimitTotal ? Number(form.usageLimitTotal) : null,
          usageLimitPerUser: form.usageLimitPerUser ? Number(form.usageLimitPerUser) : null,
          validTo: form.validTo ? new Date(form.validTo).toISOString() : null,
          applicablePlanIds: form.applicablePlanIds,
          newUsersOnly: form.newUsersOnly,
          stackable: form.stackable,
          active: form.active,
        },
        user.name,
      );
      toast.success('Coupon saved');
      setModalOpen(false);
      loadData();
    } catch (err) {
      const msg = (err as { error?: { message?: string } })?.error?.message ?? 'Failed to save coupon';
      toast.error(msg);
    }
  };

  const openReport = async (c: Coupon) => {
    setReportTarget(c);
    const list = await api.adminGetCouponRedemptions(c.id);
    setRedemptions(list);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <TicketPercent className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            <span>Coupons</span>
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Create discount codes, usage limits, plan restrictions, and track redemptions.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            leftIcon={<Download className="h-4 w-4" />}
            onClick={() => {
              downloadCsv(
                'paynest-coupons.csv',
                ['Code', 'Type', 'Value', 'Max Discount', 'Min Amount', 'Used', 'Limit', 'Active'],
                coupons.map((c) => [c.code, c.type, c.value, c.maxDiscount ?? '', c.minAmount, c.usedCount, c.usageLimitTotal ?? '∞', c.active ? 'Yes' : 'No']),
              );
              toast.success('Coupons exported');
            }}
          >
            Export CSV
          </Button>
          <Button
            size="md"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => {
              setForm({
                id: '',
                code: '',
                type: 'percent',
                value: '15',
                maxDiscount: '500',
                minAmount: '100',
                usageLimitTotal: '100',
                usageLimitPerUser: '1',
                validTo: '',
                applicablePlanIds: [],
                newUsersOnly: false,
                stackable: false,
                active: true,
              });
              setModalOpen(true);
            }}
          >
            New Coupon
          </Button>
        </div>
      </div>

      <Card padding="none">
        <TableWrap>
          <thead>
            <tr>
              <Th>Code</Th>
              <Th>Discount</Th>
              <Th>Usage</Th>
              <Th>Min Order</Th>
              <Th>Valid Until</Th>
              <Th>Status</Th>
              <Th>Actions</Th>
            </tr>
          </thead>
          <tbody>
            {coupons.map((c) => (
              <tr key={c.id}>
                <Td className="font-mono font-bold text-indigo-600 dark:text-indigo-400">{c.code}</Td>
                <Td className="text-xs font-semibold">
                  {c.type === 'percent' ? `${c.value}%` : formatBdt(c.value, 0)}
                  {c.maxDiscount ? <span className="text-slate-400"> (cap {formatBdt(c.maxDiscount, 0)})</span> : null}
                </Td>
                <Td className="text-xs tabular-nums">
                  <strong>{c.usedCount}</strong> / {c.usageLimitTotal ?? '∞'}
                </Td>
                <Td className="text-xs tabular-nums">{formatBdt(c.minAmount, 0)}</Td>
                <Td className="text-xs text-slate-500">{c.validTo ? formatShortDate(c.validTo) : 'No expiry'}</Td>
                <Td><Badge tone={c.active ? 'green' : 'neutral'}>{c.active ? 'Active' : 'Paused'}</Badge></Td>
                <Td>
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setForm({
                          id: c.id,
                          code: c.code,
                          type: c.type,
                          value: String(c.value),
                          maxDiscount: c.maxDiscount ? String(c.maxDiscount) : '',
                          minAmount: String(c.minAmount),
                          usageLimitTotal: c.usageLimitTotal ? String(c.usageLimitTotal) : '',
                          usageLimitPerUser: c.usageLimitPerUser ? String(c.usageLimitPerUser) : '',
                          validTo: c.validTo ? c.validTo.slice(0, 10) : '',
                          applicablePlanIds: c.applicablePlanIds,
                          newUsersOnly: c.newUsersOnly,
                          stackable: c.stackable,
                          active: c.active,
                        });
                        setModalOpen(true);
                      }}
                    >
                      Edit
                    </Button>
                    <Button size="sm" variant="ghost" title="Usage report" onClick={() => openReport(c)}>
                      <BarChart3 className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="sm" variant="ghost" title="Delete" onClick={() => setDeleteTarget(c)}>
                      <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                    </Button>
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      </Card>

      {/* Create/Edit Coupon Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={form.id ? 'Edit Coupon' : 'Create Coupon'} maxWidth="md">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Coupon Code" placeholder="SAVE20" value={form.code} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))} required />
            <Select
              label="Discount Type"
              value={form.type}
              onChange={(e) => setForm((f) => ({ ...f, type: e.target.value as 'percent' | 'fixed' }))}
              options={[
                { value: 'percent', label: 'Percentage (%)' },
                { value: 'fixed', label: 'Fixed Amount (BDT)' },
              ]}
            />
            <Input label="Value" type="number" value={form.value} onChange={(e) => setForm((f) => ({ ...f, value: e.target.value }))} required />
            <Input label="Max Discount Cap (BDT)" type="number" value={form.maxDiscount} onChange={(e) => setForm((f) => ({ ...f, maxDiscount: e.target.value }))} />
            <Input label="Minimum Order (BDT)" type="number" value={form.minAmount} onChange={(e) => setForm((f) => ({ ...f, minAmount: e.target.value }))} />
            <Input label="Valid Until" type="date" value={form.validTo} onChange={(e) => setForm((f) => ({ ...f, validTo: e.target.value }))} />
            <Input label="Total Usage Limit" type="number" value={form.usageLimitTotal} onChange={(e) => setForm((f) => ({ ...f, usageLimitTotal: e.target.value }))} />
            <Input label="Per-User Limit" type="number" value={form.usageLimitPerUser} onChange={(e) => setForm((f) => ({ ...f, usageLimitPerUser: e.target.value }))} />
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-bold text-slate-600 dark:text-slate-300">Applicable Plans (leave empty for all)</p>
            <div className="flex flex-wrap gap-2">
              {plans.map((p) => {
                const checked = form.applicablePlanIds.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        applicablePlanIds: checked ? f.applicablePlanIds.filter((x) => x !== p.id) : [...f.applicablePlanIds, p.id],
                      }))
                    }
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                      checked ? 'bg-indigo-600 text-white border-indigo-600' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {p.nameEn}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex flex-wrap gap-4 text-xs">
            <label className="flex items-center gap-2"><Toggle size="sm" checked={form.newUsersOnly} onChange={(v) => setForm((f) => ({ ...f, newUsersOnly: v }))} /><span>New users only</span></label>
            <label className="flex items-center gap-2"><Toggle size="sm" checked={form.stackable} onChange={(v) => setForm((f) => ({ ...f, stackable: v }))} /><span>Stackable</span></label>
            <label className="flex items-center gap-2"><Toggle size="sm" checked={form.active} onChange={(v) => setForm((f) => ({ ...f, active: v }))} /><span>Active</span></label>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" size="sm">Save Coupon</Button>
          </div>
        </form>
      </Modal>

      {/* Usage Report Modal */}
      <Modal open={reportTarget !== null} onClose={() => setReportTarget(null)} title={`Redemptions · ${reportTarget?.code ?? ''}`} maxWidth="md">
        <TableWrap>
          <thead>
            <tr>
              <Th>Merchant</Th>
              <Th>Discount</Th>
              <Th>Date</Th>
            </tr>
          </thead>
          <tbody>
            {redemptions.length === 0 ? (
              <tr><Td colSpan={3} className="text-center py-6 text-slate-400">No redemptions recorded.</Td></tr>
            ) : (
              redemptions.map((r) => (
                <tr key={r.id}>
                  <Td><p className="font-bold text-xs">{r.userName}</p><p className="text-[11px] text-slate-400">{r.userEmail}</p></Td>
                  <Td className="font-bold text-emerald-600 tabular-nums">{formatBdt(r.discountAmount)}</Td>
                  <Td className="text-xs text-slate-500">{formatShortDate(r.createdAt)}</Td>
                </tr>
              ))
            )}
          </tbody>
        </TableWrap>
      </Modal>

      <ConfirmModal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title={`Delete coupon "${deleteTarget?.code ?? ''}"?`}
        description="Existing order records retain their discount totals, but the code can no longer be redeemed."
        confirmLabel="Delete Coupon"
        destructive
        onConfirm={async () => {
          if (!user || !deleteTarget) return;
          await api.adminDeleteCoupon(deleteTarget.id, user.name);
          toast.success(`Deleted ${deleteTarget.code}`);
          setDeleteTarget(null);
          loadData();
        }}
      />
    </div>
  );
}
