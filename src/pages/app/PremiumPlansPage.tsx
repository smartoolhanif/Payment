import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Check,
  CheckCircle2,
  CreditCard,
  Crown,
  ExternalLink,
  ShieldCheck,
  Tag,
  Wallet as WalletIcon,
  X,
} from 'lucide-react';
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
  Toggle,
} from '../../components/ui';
import { useT } from '../../i18n';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type {
  PaymentMethod,
  Plan,
  PlanOrder,
  PlatformGatewaySettings,
  PlatformWallet,
} from '../../types';
import { formatBdt, formatShortDate } from '../../utils/format';

const FALLBACK_WALLETS: Record<PaymentMethod | 'bank', string> = {
  bkash: '01700001122 (Personal)',
  nagad: '01800001122 (Personal)',
  rocket: '01700001133-1',
  upay: '01900001122',
  binance: 'Pay ID: 90112233',
  bank: 'City Bank · A/C 1234567890',
};

const DEFAULT_GATEWAY: PlatformGatewaySettings = {
  modeAutoVerify: true,
  modeManualVerify: true,
  modeWalletCredit: true,
  rotation: 'round_robin',
  invoiceExpiryMinutes: 30,
  taxPercent: 0,
  taxLabel: 'VAT',
  currency: 'BDT',
  invoicePrefix: 'PINV',
  instructionsEn: 'Send the exact amount shown above, then enter your TrxID.',
  instructionsBn: 'উপরে দেখানো সঠিক পরিমাণ টাকা পাঠিয়ে আপনার TrxID দিন।',
  companyName: 'PayNest',
  companyAddress: 'Dhaka, Bangladesh',
  companyBinTin: '',
  allowedMethods: ['bkash', 'nagad', 'rocket', 'upay', 'binance'],
  testModeEnabled: true,
};

function orderStatusTone(status: PlanOrder['status']): 'green' | 'red' | 'orange' | 'blue' | 'purple' | 'neutral' {
  if (status === 'paid' || status === 'approved') return 'green';
  if (status === 'rejected') return 'red';
  if (status === 'refunded') return 'purple';
  if (status === 'awaiting_verification') return 'blue';
  if (status === 'pending') return 'orange';
  return 'neutral';
}

export function PremiumPlansPage() {
  const { lang } = useT();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const user = useAppStore((s) => s.user);
  const setUser = useAppStore((s) => s.setUser);

  const [plans, setPlans] = useState<Plan[]>([]);
  const [orders, setOrders] = useState<PlanOrder[]>([]);
  const [platformWallets, setPlatformWallets] = useState<PlatformWallet[]>([]);
  const [gateway, setGateway] = useState<PlatformGatewaySettings>(DEFAULT_GATEWAY);
  const [paidBanner, setPaidBanner] = useState(false);

  const [buyingPlan, setBuyingPlan] = useState<Plan | null>(null);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discountBdt: number } | null>(null);
  const [validatingCoupon, setValidatingCoupon] = useState(false);
  const [useCredit, setUseCredit] = useState(false);
  const [paymentMode, setPaymentMode] = useState<'auto' | 'manual'>('auto');
  const [payMethod, setPayMethod] = useState<PaymentMethod | 'bank'>('bkash');
  const [trxId, setTrxId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    const [p, o] = await Promise.all([api.getPublicPlans(), api.getPlanOrders(user.id)]);
    setPlans(p);
    setOrders(o);
    try {
      const [w, g] = await Promise.all([
        api.adminGetPlatformWallets(),
        api.adminGetPlatformGatewaySettings(),
      ]);
      setPlatformWallets(w.filter((x) => x.active));
      if (g) setGateway(g);
    } catch {
      // keep defaults when non-admin hits live backend
    }
  }, [user]);

  useEffect(() => {
    loadData().catch(() => {});
  }, [loadData]);

  useEffect(() => {
    if (searchParams.get('paid') === '1') {
      setPaidBanner(true);
      toast.success('Payment verified! Your subscription is now active.');
      const next = new URLSearchParams(searchParams);
      next.delete('paid');
      setSearchParams(next, { replace: true });
      loadData().catch(() => {});
    }
  }, [searchParams, setSearchParams, loadData]);

  const currentPlan = plans.find((p) => p.id === user?.planId);
  const daysLeft = user?.planExpiresAt
    ? Math.max(0, Math.ceil((new Date(user.planExpiresAt).getTime() - Date.now()) / 86400000))
    : 0;

  const openOrderModal = (plan: Plan) => {
    setBuyingPlan(plan);
    setCouponInput('');
    setAppliedCoupon(null);
    setUseCredit(false);
    setTrxId('');
    const defaultMode: 'auto' | 'manual' = gateway.modeAutoVerify ? 'auto' : 'manual';
    setPaymentMode(defaultMode);
    const firstMethod = gateway.allowedMethods?.[0] ?? 'bkash';
    setPayMethod(firstMethod);
  };

  const pricing = useMemo(() => {
    const subtotal = buyingPlan?.priceBdt ?? 0;
    const discount = Math.min(subtotal, appliedCoupon?.discountBdt ?? 0);
    const taxable = Math.max(0, subtotal - discount);
    const tax = Math.round(((taxable * (gateway.taxPercent || 0)) / 100) * 100) / 100;
    const gross = taxable + tax;
    const availableCredit = gateway.modeWalletCredit ? Math.max(0, user?.walletBalance ?? 0) : 0;
    const creditUsed = useCredit ? Math.min(availableCredit, gross) : 0;
    const totalDue = Math.max(0, Math.round((gross - creditUsed) * 100) / 100);
    return { subtotal, discount, tax, gross, availableCredit, creditUsed, totalDue };
  }, [buyingPlan, appliedCoupon, gateway.taxPercent, gateway.modeWalletCredit, user?.walletBalance, useCredit]);

  const handleApplyCoupon = async () => {
    if (!buyingPlan || !couponInput.trim()) return;
    setValidatingCoupon(true);
    try {
      const res = await api.validateCoupon(couponInput.trim(), buyingPlan.id);
      setAppliedCoupon({ code: res.code, discountBdt: res.discountBdt });
      toast.success(`Coupon ${res.code} applied (-${formatBdt(res.discountBdt, 0)})`);
    } catch (err) {
      setAppliedCoupon(null);
      toast.error(err instanceof Error ? err.message : 'Invalid coupon code.');
    } finally {
      setValidatingCoupon(false);
    }
  };

  const selectedWalletDisplay = useMemo(() => {
    const found = platformWallets.find((w) => w.method === payMethod);
    if (found) {
      return found.bankDetails
        ? `${found.number} · ${found.bankDetails}`
        : `${found.number} (${found.type})`;
    }
    return FALLBACK_WALLETS[payMethod] ?? FALLBACK_WALLETS.bkash;
  }, [platformWallets, payMethod]);

  const methodOptions = useMemo(() => {
    const labels: Record<PaymentMethod | 'bank', string> = {
      bkash: 'bKash',
      nagad: 'Nagad',
      rocket: 'Rocket',
      upay: 'Upay',
      binance: 'Binance Pay',
      bank: 'Bank Transfer',
    };
    const allowed = gateway.allowedMethods?.length
      ? gateway.allowedMethods
      : (['bkash', 'nagad', 'rocket', 'upay', 'binance'] as Array<PaymentMethod | 'bank'>);
    return allowed.map((m) => ({ value: m, label: labels[m] ?? m }));
  }, [gateway.allowedMethods]);

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !buyingPlan) return;

    const isCreditOnly = pricing.totalDue === 0 && useCredit;
    if (!isCreditOnly && paymentMode === 'manual' && trxId.trim().length < 6) {
      toast.error('Please enter a valid TrxID (at least 6 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.createBillingOrder({
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
        planId: buyingPlan.id,
        couponCode: appliedCoupon?.code,
        useCredit,
        paymentMode: isCreditOnly ? 'credit' : paymentMode,
        method: payMethod,
        trxId: paymentMode === 'manual' ? trxId.trim().toUpperCase() : undefined,
      });

      if (res.updatedUser) {
        setUser(res.updatedUser);
        toast.success(`Paid with wallet credit! ${buyingPlan.nameEn} is now active.`);
        setBuyingPlan(null);
        await loadData();
        return;
      }

      if (res.paymentPath) {
        toast.success(`Invoice ${res.invoiceNumber} created — redirecting to checkout.`);
        setBuyingPlan(null);
        navigate(res.paymentPath);
        return;
      }

      toast.success(`Order ${res.invoiceNumber} submitted! Admin will verify shortly.`);
      setBuyingPlan(null);
      setTrxId('');
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create order.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {paidBanner && (
        <div className="flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200">
          <div className="flex items-center gap-2.5 text-sm font-semibold">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>Your plan payment has been verified and your subscription is updated.</span>
          </div>
          <button
            type="button"
            onClick={() => setPaidBanner(false)}
            className="p-1 rounded-lg hover:bg-emerald-100 dark:hover:bg-emerald-900/50 cursor-pointer"
            aria-label="Dismiss"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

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
        <div className="flex flex-wrap items-center gap-2">
          {(user?.walletBalance ?? 0) > 0 && (
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-emerald-500/25 border border-white/25 text-xs font-bold">
              <WalletIcon className="h-3.5 w-3.5" />
              Credit: {formatBdt(user?.walletBalance ?? 0, 0)}
            </span>
          )}
          {currentPlan && (
            <>
              <span className="px-3.5 py-1.5 rounded-full bg-white/20 text-xs font-bold">
                {currentPlan.maxBrands} brands
              </span>
              <span className="px-3.5 py-1.5 rounded-full bg-white/20 text-xs font-bold">
                {currentPlan.maxDevices} devices
              </span>
              <span className="px-3.5 py-1.5 rounded-full bg-white/20 text-xs font-bold">
                {currentPlan.maxMonthlyPayments.toLocaleString()} payments/mo
              </span>
            </>
          )}
        </div>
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
                  onClick={() => openOrderModal(plan)}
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
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">Plan Invoice History</h3>
          <span className="text-xs text-slate-500">{orders.length} orders</span>
        </div>
        <TableWrap>
          <thead>
            <tr>
              <Th>Invoice / Plan</Th>
              <Th>Method</Th>
              <Th>TrxID</Th>
              <Th>Breakdown</Th>
              <Th>Total Paid</Th>
              <Th>Date</Th>
              <Th>Status</Th>
            </tr>
          </thead>
          <tbody>
            {orders.length === 0 ? (
              <tr>
                <Td colSpan={7} className="text-center py-8 text-sm text-slate-500">
                  No plan orders yet.
                </Td>
              </tr>
            ) : (
              orders.map((o) => (
                <tr key={o.id}>
                  <Td>
                    <p className="font-semibold text-slate-900 dark:text-white">{o.planName}</p>
                    {o.invoicePublicId && (
                      <p className="text-[11px] font-mono text-slate-400">{o.invoicePublicId}</p>
                    )}
                  </Td>
                  <Td className="capitalize">{o.method}</Td>
                  <Td className="font-mono text-xs">{o.trxId}</Td>
                  <Td className="text-[11px] text-slate-500 space-y-0.5">
                    {o.couponCode && (
                      <div className="text-emerald-600 dark:text-emerald-400 font-semibold">
                        Coupon {o.couponCode} (-{formatBdt(o.discountBdt ?? 0, 0)})
                      </div>
                    )}
                    {(o.taxBdt ?? 0) > 0 && <div>Tax: +{formatBdt(o.taxBdt ?? 0, 0)}</div>}
                    {(o.creditUsedBdt ?? 0) > 0 && <div>Credit: -{formatBdt(o.creditUsedBdt ?? 0, 0)}</div>}
                    {!o.couponCode && !(o.taxBdt ?? 0) && !(o.creditUsedBdt ?? 0) && <span>—</span>}
                  </Td>
                  <Td className="font-bold tabular-nums">{formatBdt(o.amountBdt, 0)}</Td>
                  <Td className="text-xs text-slate-500">{formatShortDate(o.createdAt)}</Td>
                  <Td>
                    <Badge tone={orderStatusTone(o.status)} className="capitalize">
                      {o.status.replace(/_/g, ' ')}
                    </Badge>
                  </Td>
                </tr>
              ))
            )}
          </tbody>
        </TableWrap>
      </Card>

      {/* Order Summary & Checkout Modal */}
      <Modal
        open={Boolean(buyingPlan)}
        onClose={() => setBuyingPlan(null)}
        title={`Order Summary · ${buyingPlan?.nameEn ?? ''}`}
        maxWidth="lg"
      >
        {buyingPlan && (
          <form onSubmit={handleCheckoutSubmit} className="space-y-5">
            {/* Summary Breakdown */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-300">
                  {buyingPlan.nameEn} ({buyingPlan.durationDays} days)
                </span>
                <span className="font-semibold tabular-nums text-slate-900 dark:text-white">
                  {formatBdt(pricing.subtotal)}
                </span>
              </div>
              {pricing.discount > 0 && (
                <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400">
                  <span>Coupon ({appliedCoupon?.code})</span>
                  <span className="font-semibold tabular-nums">-{formatBdt(pricing.discount)}</span>
                </div>
              )}
              {pricing.tax > 0 && (
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span>
                    {gateway.taxLabel || 'VAT'} ({gateway.taxPercent}%)
                  </span>
                  <span className="font-semibold tabular-nums">+{formatBdt(pricing.tax)}</span>
                </div>
              )}
              {pricing.creditUsed > 0 && (
                <div className="flex items-center justify-between text-indigo-600 dark:text-indigo-400">
                  <span>Wallet Credit Applied</span>
                  <span className="font-semibold tabular-nums">-{formatBdt(pricing.creditUsed)}</span>
                </div>
              )}
              <div className="pt-2 mt-2 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between">
                <span className="font-bold text-slate-900 dark:text-white">Total Due</span>
                <span className="text-2xl font-extrabold text-blue-600 dark:text-cyan-400 tabular-nums">
                  {formatBdt(pricing.totalDue)}
                </span>
              </div>
            </div>

            {/* Coupon Apply */}
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Tag className="h-3.5 w-3.5" />
                Coupon Code
              </label>
              <div className="flex gap-2">
                <div className="flex-1">
                  <Input
                    placeholder="e.g. WELCOME20, SAVE100, YEARLY15"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  loading={validatingCoupon}
                  onClick={handleApplyCoupon}
                >
                  Apply
                </Button>
                {appliedCoupon && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="md"
                    onClick={() => {
                      setAppliedCoupon(null);
                      setCouponInput('');
                    }}
                  >
                    Remove
                  </Button>
                )}
              </div>
            </div>

            {/* Wallet Credit Toggle */}
            {pricing.availableCredit > 0 && (
              <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/60 dark:bg-indigo-950/30">
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">Use Wallet Credit</p>
                  <p className="text-xs text-slate-500">
                    Available balance: {formatBdt(pricing.availableCredit)}
                  </p>
                </div>
                <Toggle checked={useCredit} onChange={setUseCredit} label="Use wallet credit" />
              </div>
            )}

            {/* Payment Mode & Method */}
            {pricing.totalDue > 0 ? (
              <div className="space-y-4">
                {gateway.modeAutoVerify && gateway.modeManualVerify && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setPaymentMode('auto')}
                      className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                        paymentMode === 'auto'
                          ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/40 ring-2 ring-blue-500/20'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
                        <ShieldCheck className="h-4 w-4 text-blue-600 dark:text-cyan-400" />
                        Auto Checkout
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        Instant verification on hosted checkout page.
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMode('manual')}
                      className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                        paymentMode === 'manual'
                          ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/40 ring-2 ring-blue-500/20'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
                        <CreditCard className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                        Manual TrxID
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        Send money and submit TrxID for admin review.
                      </p>
                    </button>
                  </div>
                )}

                {paymentMode === 'auto' && gateway.testModeEnabled && (
                  <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl px-3.5 py-2.5">
                    Sandbox Test Mode is enabled: enter any TrxID starting with <strong className="font-mono">TEST</strong> (e.g. <strong className="font-mono">TEST1234</strong>) on the checkout page to simulate instant payment.
                  </p>
                )}

                {paymentMode === 'manual' && (
                  <div className="space-y-3">
                    <Select
                      label="Payment Method"
                      value={payMethod}
                      onChange={(e) => setPayMethod(e.target.value as PaymentMethod | 'bank')}
                      options={methodOptions}
                    />
                    <CopyBox label="Send money to Platform Wallet" value={selectedWalletDisplay} />
                    <p className="text-xs text-slate-500">
                      {lang === 'bn' ? gateway.instructionsBn : gateway.instructionsEn}
                    </p>
                    <Input
                      label="Transaction ID (TrxID)"
                      placeholder="e.g. DK49X8P2Q1"
                      value={trxId}
                      onChange={(e) => setTrxId(e.target.value.toUpperCase())}
                      required
                    />
                  </div>
                )}
              </div>
            ) : (
              <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                Your wallet credit covers the full order amount. Confirm below to activate instantly.
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="md" onClick={() => setBuyingPlan(null)}>
                Cancel
              </Button>
              <Button type="submit" size="md" loading={submitting}>
                {pricing.totalDue === 0 && useCredit ? (
                  'Activate with Credit'
                ) : paymentMode === 'auto' ? (
                  <>
                    Proceed to Checkout
                    <ExternalLink className="h-4 w-4 ml-1" />
                  </>
                ) : (
                  'Submit TrxID'
                )}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
