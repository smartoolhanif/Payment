import React, { useCallback, useEffect, useState } from 'react';
import { Check, Crown } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  Badge,
  Button,
  Card,
  CopyBox,
  Input,
  Modal,
  Select,
  TableWrap,
  Td,
  Th,
} from '../../components/ui';
import { useT } from '../../i18n';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { PaymentMethod, Plan, PlanOrder } from '../../types';
import { formatBdt, formatShortDate } from '../../utils/format';

const ADMIN_WALLETS: Record<PaymentMethod, string> = {
  bkash: '01700001122 (Personal)',
  nagad: '01800001122 (Personal)',
  rocket: '01700001133-1',
  upay: '01900001122',
  binance: 'Pay ID: 90112233',
};

export function PremiumPlansPage() {
  const { lang } = useT();
  const user = useAppStore((s) => s.user);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [orders, setOrders] = useState<PlanOrder[]>([]);
  const [buyingPlan, setBuyingPlan] = useState<Plan | null>(null);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('bkash');
  const [trxId, setTrxId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    const [p, o] = await Promise.all([api.getPublicPlans(), api.getPlanOrders(user.id)]);
    setPlans(p);
    setOrders(o);
  }, [user]);

  useEffect(() => {
    loadData().catch(() => {});
  }, [loadData]);

  const currentPlan = plans.find((p) => p.id === user?.planId);
  const daysLeft = user?.planExpiresAt
    ? Math.max(0, Math.ceil((new Date(user.planExpiresAt).getTime() - Date.now()) / 86400000))
    : 0;

  const handleBuySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !buyingPlan || trxId.trim().length < 6) {
      toast.error('Please enter a valid TrxID.');
      return;
    }
    setSubmitting(true);
    try {
      await api.submitPlanOrder(user.id, user.name, buyingPlan.id, payMethod, trxId);
      toast.success('Order submitted! Admin will approve shortly.');
      setBuyingPlan(null);
      setTrxId('');
      loadData();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card padding="lg" className="pn-gradient-primary text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-wider text-blue-100">Current Plan</p>
          <h2 className="text-2xl font-extrabold text-white">
            {currentPlan ? (lang === 'bn' ? currentPlan.nameBn : currentPlan.nameEn) : 'Free Trial'}
          </h2>
          <p className="text-sm text-blue-50">
            Expires {user?.planExpiresAt ? formatShortDate(user.planExpiresAt) : '—'} · {daysLeft} days remaining
          </p>
        </div>
        {currentPlan && (
          <div className="flex flex-wrap gap-2">
            <span className="px-3.5 py-1.5 rounded-full bg-white/20 text-xs font-bold">
              {currentPlan.maxBrands} brands
            </span>
            <span className="px-3.5 py-1.5 rounded-full bg-white/20 text-xs font-bold">
              {currentPlan.maxDevices} devices
            </span>
            <span className="px-3.5 py-1.5 rounded-full bg-white/20 text-xs font-bold">
              {currentPlan.maxMonthlyPayments.toLocaleString()} payments/mo
            </span>
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
        {plans.map((plan) => {
          const isCurrent = plan.id === user?.planId;
          return (
            <Card key={plan.id} padding="lg" className={`flex flex-col justify-between ${plan.popular ? 'ring-2 ring-blue-500' : ''}`}>
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <div className="h-10 w-10 rounded-xl pn-gradient-purple text-white inline-flex items-center justify-center">
                      <Crown className="h-5 w-5" />
                    </div>
                    <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                      {lang === 'bn' ? plan.nameBn : plan.nameEn}
                    </h3>
                  </div>
                  {isCurrent && <Badge tone="green">Current</Badge>}
                </div>
                <p className="text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums mb-4">
                  {plan.priceBdt === 0 ? 'Free' : formatBdt(plan.priceBdt, 0)}
                  <span className="text-xs font-medium text-slate-400 ml-1">/ {plan.durationDays}d</span>
                </p>
                <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
                  {(lang === 'bn' ? plan.featuresBn : plan.featuresEn).map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mt-6">
                <Button
                  fullWidth
                  size="md"
                  variant={isCurrent ? 'outline' : 'primary'}
                  disabled={plan.priceBdt === 0}
                  onClick={() => setBuyingPlan(plan)}
                >
                  {isCurrent ? 'Renew Plan' : plan.priceBdt === 0 ? 'Default Trial' : 'Upgrade'}
                </Button>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Order History */}
      <Card padding="none">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">Plan Invoice History</h3>
        </div>
        <TableWrap>
          <thead>
            <tr>
              <Th>Plan</Th>
              <Th>Method</Th>
              <Th>TrxID</Th>
              <Th>Amount</Th>
              <Th>Date</Th>
              <Th>Status</Th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id}>
                <Td className="font-semibold">{o.planName}</Td>
                <Td className="capitalize">{o.method}</Td>
                <Td className="font-mono text-xs">{o.trxId}</Td>
                <Td className="font-bold tabular-nums">{formatBdt(o.amountBdt, 0)}</Td>
                <Td className="text-xs text-slate-500">{formatShortDate(o.createdAt)}</Td>
                <Td>
                  <Badge tone={o.status === 'approved' ? 'green' : o.status === 'rejected' ? 'red' : 'orange'} className="capitalize">
                    {o.status}
                  </Badge>
                </Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      </Card>

      <Modal open={Boolean(buyingPlan)} onClose={() => setBuyingPlan(null)} title={`Pay for ${buyingPlan?.nameEn ?? ''}`}>
        {buyingPlan && (
          <form onSubmit={handleBuySubmit} className="space-y-4">
            <div className="p-4 rounded-2xl bg-blue-50 dark:bg-blue-950/50 text-center">
              <p className="text-xs text-slate-500">Exact Amount to Send</p>
              <p className="text-3xl font-extrabold text-blue-600 dark:text-cyan-400 tabular-nums">
                {formatBdt(buyingPlan.priceBdt)}
              </p>
            </div>
            <Select
              label="Payment Method"
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
              options={[
                { value: 'bkash', label: 'bKash' },
                { value: 'nagad', label: 'Nagad' },
                { value: 'rocket', label: 'Rocket' },
                { value: 'upay', label: 'Upay' },
                { value: 'binance', label: 'Binance Pay' },
              ]}
            />
            <CopyBox label="Send money to Admin Wallet" value={ADMIN_WALLETS[payMethod]} />
            <Input
              label="Transaction ID (TrxID)"
              placeholder="e.g. DK49X8P2Q1"
              value={trxId}
              onChange={(e) => setTrxId(e.target.value.toUpperCase())}
              required
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="md" onClick={() => setBuyingPlan(null)}>
                Cancel
              </Button>
              <Button type="submit" size="md" loading={submitting}>
                Submit TrxID
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
