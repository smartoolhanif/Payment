import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Plus, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button, Card, Input, Modal, TableWrap, Td, Th, Toggle } from '../../components/ui';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { Plan, PlanOrder } from '../../types';
import { formatBdt, formatShortDate } from '../../utils/format';

export function AdminPlansPage() {
  const user = useAppStore((s) => s.user);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [orders, setOrders] = useState<PlanOrder[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    id: '',
    nameEn: '',
    nameBn: '',
    priceBdt: '299',
    durationDays: '30',
    maxBrands: '3',
    maxDevices: '3',
    maxMonthlyPayments: '2500',
    removeBranding: false,
    popular: false,
    active: true,
  });

  const loadData = useCallback(async () => {
    const [p, o] = await Promise.all([api.adminGetAllPlans(), api.adminGetAllPlanOrders()]);
    setPlans(p);
    setOrders(o);
  }, []);

  useEffect(() => {
    loadData().catch(() => {});
  }, [loadData]);

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    await api.adminSavePlan(
      {
        id: form.id || undefined,
        nameEn: form.nameEn,
        nameBn: form.nameBn || form.nameEn,
        priceBdt: Number(form.priceBdt) || 0,
        durationDays: Number(form.durationDays) || 30,
        maxBrands: Number(form.maxBrands) || 1,
        maxDevices: Number(form.maxDevices) || 1,
        maxMonthlyPayments: Number(form.maxMonthlyPayments) || 500,
        removeBranding: form.removeBranding,
        popular: form.popular,
        active: form.active,
      },
      user.name,
    );
    toast.success('Plan saved');
    setModalOpen(false);
    loadData();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Plans & Orders</h1>
        <Button
          size="md"
          leftIcon={<Plus className="h-4 w-4" />}
          onClick={() => {
            setForm({
              id: '',
              nameEn: '',
              nameBn: '',
              priceBdt: '499',
              durationDays: '30',
              maxBrands: '5',
              maxDevices: '5',
              maxMonthlyPayments: '10000',
              removeBranding: false,
              popular: false,
              active: true,
            });
            setModalOpen(true);
          }}
        >
          New Plan
        </Button>
      </div>

      {/* Plans Table */}
      <Card padding="none">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Subscription Plans</h2>
        </div>
        <TableWrap>
          <thead>
            <tr>
              <Th>Plan</Th>
              <Th>Price</Th>
              <Th>Limits</Th>
              <Th>Branding</Th>
              <Th>Status</Th>
              <Th>Action</Th>
            </tr>
          </thead>
          <tbody>
            {plans.map((p) => (
              <tr key={p.id}>
                <Td>
                  <p className="font-bold text-slate-900 dark:text-white">{p.nameEn}</p>
                  <p className="text-xs text-slate-400">{p.nameBn}</p>
                </Td>
                <Td className="font-bold tabular-nums">
                  {formatBdt(p.priceBdt, 0)} / {p.durationDays}d
                </Td>
                <Td className="text-xs text-slate-500">
                  {p.maxBrands} brands · {p.maxDevices} devices · {p.maxMonthlyPayments.toLocaleString()} tx/mo
                </Td>
                <Td>{p.removeBranding ? <Badge tone="purple">White-label</Badge> : 'PayNest'}</Td>
                <Td>
                  <Badge tone={p.active ? 'green' : 'neutral'}>{p.active ? 'Active' : 'Hidden'}</Badge>
                </Td>
                <Td>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setForm({
                        id: p.id,
                        nameEn: p.nameEn,
                        nameBn: p.nameBn,
                        priceBdt: String(p.priceBdt),
                        durationDays: String(p.durationDays),
                        maxBrands: String(p.maxBrands),
                        maxDevices: String(p.maxDevices),
                        maxMonthlyPayments: String(p.maxMonthlyPayments),
                        removeBranding: p.removeBranding,
                        popular: p.popular,
                        active: p.active,
                      });
                      setModalOpen(true);
                    }}
                  >
                    Edit
                  </Button>
                </Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      </Card>

      {/* Plan Orders Approval */}
      <Card padding="none">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Plan Orders (TrxID Approvals)</h2>
        </div>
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
                <Td className="font-semibold">{o.userName}</Td>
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
                  {o.status === 'pending' ? (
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={form.id ? 'Edit Plan' : 'Create Plan'}>
        <form onSubmit={handleSavePlan} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Name (English)" value={form.nameEn} onChange={(e) => setForm((f) => ({ ...f, nameEn: e.target.value }))} required />
            <Input label="Name (Bangla)" value={form.nameBn} onChange={(e) => setForm((f) => ({ ...f, nameBn: e.target.value }))} />
            <Input label="Price (BDT)" type="number" value={form.priceBdt} onChange={(e) => setForm((f) => ({ ...f, priceBdt: e.target.value }))} />
            <Input label="Duration (days)" type="number" value={form.durationDays} onChange={(e) => setForm((f) => ({ ...f, durationDays: e.target.value }))} />
            <Input label="Max Brands" type="number" value={form.maxBrands} onChange={(e) => setForm((f) => ({ ...f, maxBrands: e.target.value }))} />
            <Input label="Max Devices" type="number" value={form.maxDevices} onChange={(e) => setForm((f) => ({ ...f, maxDevices: e.target.value }))} />
          </div>
          <Input label="Monthly Payment Limit" type="number" value={form.maxMonthlyPayments} onChange={(e) => setForm((f) => ({ ...f, maxMonthlyPayments: e.target.value }))} />
          <div className="flex flex-wrap gap-5 pt-1 text-sm">
            <label className="flex items-center gap-2">
              <Toggle size="sm" checked={form.removeBranding} onChange={(v) => setForm((f) => ({ ...f, removeBranding: v }))} />
              <span>Remove branding</span>
            </label>
            <label className="flex items-center gap-2">
              <Toggle size="sm" checked={form.popular} onChange={(v) => setForm((f) => ({ ...f, popular: v }))} />
              <span>Popular badge</span>
            </label>
            <label className="flex items-center gap-2">
              <Toggle size="sm" checked={form.active} onChange={(v) => setForm((f) => ({ ...f, active: v }))} />
              <span>Active</span>
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="md" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" size="md">Save Plan</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
