import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  IndianRupee,
  Loader2,
  Lock,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button, Input, Modal } from '../components/ui';
import { api } from '../services/api';
import type { ApiErrorShape, Brand, Invoice, PaymentLink, Wallet } from '../types';
import { classNames, formatBdt, formatShortDate, METHOD_META } from '../utils/format';

type CheckoutTab = 'mfs' | 'international' | 'upi';
type VerifyPhase = 'idle' | 'waiting' | 'matching' | 'verified' | 'failed';

interface HostedPaymentPageProps {
  demo?: boolean;
}

export function HostedPaymentPage({ demo = false }: HostedPaymentPageProps) {
  const [searchParams] = useSearchParams();
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();

  const invoiceIdParam = searchParams.get('id');

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [brand, setBrand] = useState<Brand | null>(null);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [removeBranding, setRemoveBranding] = useState(false);
  const [paymentLink, setPaymentLink] = useState<PaymentLink | null>(null);

  // Open amount step for payment links
  const [openAmountStep, setOpenAmountStep] = useState(false);
  const [customAmount, setCustomAmount] = useState('');
  const [customerNameInput, setCustomerNameInput] = useState('');

  // Method selection
  const [tab, setTab] = useState<CheckoutTab>('mfs');
  const [selectedWallet, setSelectedWallet] = useState<Wallet | null>(null);
  const [step, setStep] = useState<'select' | 'instruct'>('select');

  // Modals
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);

  // Instruction / verify state
  const [secondsLeft, setSecondsLeft] = useState(15 * 60);
  const [trxId, setTrxId] = useState('');
  const [senderNumber, setSenderNumber] = useState('');
  const [verifyPhase, setVerifyPhase] = useState<VerifyPhase>('idle');
  const [failureInfo, setFailureInfo] = useState<{
    reason: string;
    expectedAmount?: number;
    receivedAmount?: number;
  } | null>(null);
  const [redirectCountdown, setRedirectCountdown] = useState(5);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    api
      .getHostedPaymentContext({
        id: invoiceIdParam,
        slug: slug ?? null,
        demo: demo || (!invoiceIdParam && !slug),
      })
      .then((ctx) => {
        if (!active) return;
        setInvoice(ctx.invoice);
        setBrand(ctx.brand);
        setWallets(ctx.wallets);
        setRemoveBranding(ctx.removeBranding);
        setPaymentLink(ctx.paymentLink ?? null);
        if (ctx.paymentLink && ctx.paymentLink.amountMode === 'open') {
          setOpenAmountStep(true);
          setCustomAmount(String(ctx.paymentLink.minAmount));
        }
        const remaining = Math.max(
          0,
          Math.floor((new Date(ctx.invoice.expiresAt).getTime() - Date.now()) / 1000),
        );
        setSecondsLeft(remaining > 0 ? remaining : 15 * 60);
        if (ctx.invoice.status === 'completed') {
          setVerifyPhase('verified');
          setStep('instruct');
        }
      })
      .catch((err) => {
        if (!active) return;
        const apiErr = err as ApiErrorShape;
        setLoadError(apiErr?.error?.message ?? 'Payment session could not be loaded.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [demo, invoiceIdParam, slug]);

  // Countdown timer
  useEffect(() => {
    if (step !== 'instruct' || verifyPhase === 'verified' || loading) return;
    if (secondsLeft <= 0) {
      setVerifyPhase('failed');
      setFailureInfo({ reason: 'expired' });
      return;
    }
    const timer = window.setInterval(() => {
      setSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [step, verifyPhase, secondsLeft, loading]);

  // Auto-redirect after verified
  useEffect(() => {
    if (verifyPhase !== 'verified' || !invoice) return;
    if (redirectCountdown <= 0) {
      if (invoice.source === 'demo') {
        navigate('/');
      } else {
        const target = invoice.successUrl || '/';
        if (target.startsWith('http')) {
          const sep = target.includes('?') ? '&' : '?';
          window.location.href = `${target}${sep}invoice=${encodeURIComponent(invoice.publicId)}&status=completed`;
        } else {
          navigate(target);
        }
      }
      return;
    }
    const t = window.setTimeout(() => setRedirectCountdown((c) => c - 1), 1000);
    return () => window.clearTimeout(t);
  }, [verifyPhase, redirectCountdown, invoice, navigate]);

  const tabWallets = useMemo(() => {
    if (tab === 'mfs') return wallets.filter((w) => w.method !== 'binance');
    if (tab === 'international') return wallets.filter((w) => w.method === 'binance');
    return [];
  }, [tab, wallets]);

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const isUrgent = secondsLeft < 60;

  const handleOpenAmountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentLink) return;
    const amt = Number(customAmount);
    if (!Number.isFinite(amt) || amt < paymentLink.minAmount || amt > paymentLink.maxAmount) {
      toast.error(`Amount must be between ${formatBdt(paymentLink.minAmount, 0)} and ${formatBdt(paymentLink.maxAmount, 0)}`);
      return;
    }
    const created = await api.createInvoiceFromHostedLink(paymentLink.id, amt, customerNameInput);
    setInvoice(created);
    setOpenAmountStep(false);
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invoice || !selectedWallet) return;
    const cleanTrx = trxId.trim().toUpperCase();
    if (!/^[A-Z0-9]{8,12}$/.test(cleanTrx)) {
      toast.error('TrxID অবশ্যই ৮–১২ অক্ষরের ইংরেজি ও সংখ্যা হতে হবে।');
      return;
    }

    setFailureInfo(null);
    setVerifyPhase('waiting');

    // Brief realistic polling transition: Waiting -> Matching -> Server result
    const matchTimer = window.setTimeout(() => setVerifyPhase('matching'), 650);
    try {
      const res = await api.verifyHostedPayment({
        invoiceId: invoice.id,
        publicId: invoice.publicId,
        method: selectedWallet.method,
        trxId: cleanTrx,
        senderNumber: senderNumber.trim() || undefined,
        isDemo: invoice.source === 'demo',
        expectedAmount: invoice.amount,
      });
      window.clearTimeout(matchTimer);
      if (res.status === 'completed') {
        setVerifyPhase('verified');
        setRedirectCountdown(5);
        toast.success('পেমেন্ট সফলভাবে ভেরিফাই হয়েছে!');
      } else {
        setVerifyPhase('failed');
        setFailureInfo({
          reason: res.reason ?? 'invalid_trx',
          expectedAmount: res.expectedAmount,
          receivedAmount: res.receivedAmount,
        });
      }
    } catch {
      window.clearTimeout(matchTimer);
      setVerifyPhase('failed');
      setFailureInfo({ reason: 'invalid_trx' });
    }
  };

  const handleCancelConfirm = async () => {
    setCancelOpen(false);
    if (invoice && invoice.source !== 'demo') {
      await api.cancelInvoice(invoice.id, 'customer').catch(() => {});
    }
    const cancelUrl = invoice?.cancelUrl || brand?.cancelUrl || '/';
    if (cancelUrl.startsWith('http')) {
      window.location.href = cancelUrl;
    } else {
      navigate(cancelUrl);
    }
  };

  const actionLabelBn = (w: Wallet) => {
    if (w.method === 'binance') return 'Binance Pay';
    if (w.type === 'agent') return 'Cash Out';
    if (w.type === 'payment') return 'Payment';
    return 'Send Money';
  };

  const copyText = async (val: string, label: string) => {
    try {
      await navigator.clipboard.writeText(val);
      toast.success(`${label} কপি হয়েছে`);
    } catch {
      toast.error('কপি করা যায়নি');
    }
  };

  // Loading Screen (Section 7 #2)
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-[420px] pn-card-lg p-10 text-center space-y-5">
          <div className="mx-auto h-16 w-16 rounded-full pn-gradient-primary text-white inline-flex items-center justify-center shadow-lg">
            <Loader2 className="h-8 w-8 animate-spin" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">Loading Secure Payment…</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">Connecting to payment gateway…</p>
          </div>
          <div className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
            <Lock className="h-3.5 w-3.5" />
            <span>256-bit SSL Encrypted Connection</span>
          </div>
        </div>
      </div>
    );
  }

  if (loadError || !invoice || !brand) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-[420px] pn-card-lg p-8 text-center space-y-4">
          <div className="mx-auto h-14 w-14 rounded-2xl bg-rose-50 text-rose-500 inline-flex items-center justify-center">
            <XCircle className="h-7 w-7" />
          </div>
          <h1 className="text-lg font-extrabold text-slate-900 dark:text-white">Invoice unavailable</h1>
          <p className="text-sm text-slate-500">{loadError ?? 'Please return to the merchant site.'}</p>
          <Link to="/">
            <Button variant="outline" fullWidth>
              Return Home
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center px-4 pt-5 pb-28">
      <div className="w-full max-w-[480px] space-y-4">
        {/* Demo Banner (Section 7 #1) */}
        {invoice.source === 'demo' && (
          <div className="rounded-2xl bg-slate-900 text-white px-4 py-3 flex items-center justify-between gap-3 shadow-lg">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="px-2 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[10px] font-extrabold shrink-0">
                DEMO
              </span>
              <span className="text-xs font-medium truncate">এটা শুধু একটা নমুনা পেমেন্ট পেজ</span>
            </div>
            <Link
              to="/"
              className="text-xs font-semibold text-cyan-300 hover:underline whitespace-nowrap shrink-0 inline-flex items-center gap-1"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>হোম</span>
            </Link>
          </div>
        )}

        {/* Header Card (Section 7 #3) */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-[32px] p-6 shadow-xl shadow-slate-900/5 relative">
          <div className="flex items-center justify-between mb-2">
            <div
              className="h-9 w-9 rounded-full text-white text-sm font-extrabold inline-flex items-center justify-center"
              style={{ backgroundColor: brand.themeColor || '#2563eb' }}
            >
              {brand.name[0]?.toUpperCase()}
            </div>
            <button
              type="button"
              onClick={() => setCancelOpen(true)}
              aria-label="Cancel payment"
              className="h-9 w-9 rounded-full bg-rose-500 text-white inline-flex items-center justify-center shadow-md shadow-rose-500/30 hover:bg-rose-600 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="text-center space-y-2 pb-1">
            <div
              className="mx-auto h-16 w-16 rounded-full text-white text-2xl font-extrabold inline-flex items-center justify-center shadow-lg"
              style={{
                background: `linear-gradient(135deg, ${brand.themeColor || '#2563eb'} 0%, #18dcff 100%)`,
              }}
            >
              {brand.name[0]?.toUpperCase()}
            </div>
            <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">{brand.name}</h1>
            <button
              type="button"
              onClick={() => setDetailsOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700 cursor-pointer"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Details</span>
            </button>
          </div>
        </div>

        {/* Open Amount Step for Payment Links */}
        {openAmountStep && paymentLink ? (
          <form onSubmit={handleOpenAmountSubmit} className="pn-card p-6 space-y-4">
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">{paymentLink.title}</h2>
            {paymentLink.note && <p className="text-sm text-slate-500 dark:text-slate-400">{paymentLink.note}</p>}
            <Input
              label={`পরিমাণ লিখুন (${formatBdt(paymentLink.minAmount, 0)}–${formatBdt(paymentLink.maxAmount, 0)})`}
              type="number"
              min={paymentLink.minAmount}
              max={paymentLink.maxAmount}
              value={customAmount}
              onChange={(e) => setCustomAmount(e.target.value)}
              required
            />
            <Input
              label="আপনার নাম (ঐচ্ছিক)"
              placeholder="e.g. Tanvir Ahmed"
              value={customerNameInput}
              onChange={(e) => setCustomerNameInput(e.target.value)}
            />
            <Button type="submit" fullWidth>
              এগিয়ে যান
            </Button>
          </form>
        ) : step === 'select' ? (
          <>
            {/* Tabs (Section 7 #5) */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => {
                  setTab('mfs');
                  setSelectedWallet(null);
                }}
                className={classNames(
                  'h-10 px-4 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition',
                  tab === 'mfs'
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/25'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700',
                )}
              >
                Mobile Banking
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('international');
                  setSelectedWallet(null);
                }}
                className={classNames(
                  'h-10 px-4 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition',
                  tab === 'international'
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/25'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700',
                )}
              >
                International
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('upi');
                  setSelectedWallet(null);
                }}
                className={classNames(
                  'h-10 px-4 rounded-full text-xs font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-1 cursor-pointer transition',
                  tab === 'upi'
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/25'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700',
                )}
              >
                <IndianRupee className="h-3.5 w-3.5" />
                <span>UPI India</span>
              </button>
            </div>

            {/* Method Grid (Section 7 #6) */}
            {tabWallets.length === 0 ? (
              <div className="pn-card p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                {tab === 'upi'
                  ? 'এই মার্চেন্টের জন্য UPI India বর্তমানে চালু নেই।'
                  : 'এই ক্যাটাগরিতে কোনো পেমেন্ট মেথড সক্রিয় নেই।'}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3.5">
                {tabWallets.map((w) => {
                  const selected = selectedWallet?.id === w.id;
                  const meta = METHOD_META[w.method];
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setSelectedWallet(w)}
                      className={classNames(
                        'relative h-[108px] rounded-[22px] bg-white dark:bg-slate-900 border-2 flex flex-col items-center justify-center p-3 transition-all cursor-pointer shadow-sm',
                        selected
                          ? 'border-blue-500 ring-4 ring-blue-500/15'
                          : 'border-slate-200/80 dark:border-slate-800 hover:border-blue-300',
                      )}
                    >
                      <span className="absolute right-2 top-2">
                        <Badge tone="blue" className="px-2 py-0.5 text-[9px] uppercase">
                          {w.type === 'pay_id' ? 'PAY ID' : w.type}
                        </Badge>
                      </span>
                      {selected && (
                        <span className="absolute left-2 top-2 h-5 w-5 rounded-full bg-blue-600 text-white inline-flex items-center justify-center">
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                      <img
                        src={meta.svg}
                        alt={meta.label}
                        className="h-11 w-auto object-contain mt-2"
                        referrerPolicy="no-referrer"
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </>
        ) : verifyPhase === 'verified' ? (
          /* Success Screen */
          <div className="pn-card p-8 text-center space-y-5 pn-animate-fade-up">
            <div className="mx-auto h-20 w-20 rounded-full pn-gradient-green text-white inline-flex items-center justify-center shadow-xl shadow-emerald-500/30">
              <CheckCircle2 className="h-10 w-10" />
            </div>
            <div className="space-y-1">
              <h2 className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                Payment Verified!
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                আপনার {formatBdt(invoice.amount)} পেমেন্ট সফলভাবে সম্পন্ন হয়েছে।
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 text-xs space-y-1.5 text-left">
              <div className="flex justify-between">
                <span className="text-slate-400">Invoice ID</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">{invoice.publicId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">TrxID</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">{trxId.toUpperCase()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Method</span>
                <span className="font-bold uppercase text-slate-900 dark:text-white">
                  {selectedWallet?.method ?? invoice.method}
                </span>
              </div>
            </div>
            <p className="text-xs text-slate-400">
              {redirectCountdown} সেকেন্ডের মধ্যে মার্চেন্ট সাইটে ফিরে যাচ্ছে…
            </p>
            <Button
              fullWidth
              onClick={() => {
                if (invoice.source === 'demo') navigate('/');
                else window.location.href = invoice.successUrl || '/';
              }}
            >
              এখনই ফিরে যান
            </Button>
          </div>
        ) : (
          /* Instruction & Verification Step (Section 7 #8) */
          selectedWallet && (
            <div className="pn-card p-6 space-y-5 pn-animate-fade-up">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setStep('select');
                    setVerifyPhase('idle');
                    setFailureInfo(null);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 dark:text-cyan-400 hover:underline cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>মেথড পরিবর্তন</span>
                </button>
                <span
                  className={classNames(
                    'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold tabular-nums',
                    isUrgent
                      ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
                      : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
                  )}
                >
                  <Clock className="h-3.5 w-3.5" />
                  <span>
                    সময় বাকি {mm}:{ss}
                  </span>
                </span>
              </div>

              <div className="text-center py-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70">
                <p className="text-xs text-slate-400 font-semibold">সঠিক পরিমাণ পাঠান</p>
                <p className="text-4xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {formatBdt(invoice.amount)}
                </p>
                <div className="mt-2 flex items-center justify-center gap-2 text-xs text-slate-500">
                  <span className="font-mono">{invoice.publicId}</span>
                  <button
                    type="button"
                    onClick={() => copyText(invoice.publicId, 'Invoice ID')}
                    className="text-blue-600 cursor-pointer"
                    aria-label="Copy invoice ID"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Big Copyable Wallet Box */}
              <div className="p-4 rounded-2xl border-2 border-blue-200 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-blue-700 dark:text-blue-300">
                    {METHOD_META[selectedWallet.method].label} · {selectedWallet.type.toUpperCase()}
                  </span>
                  <Badge tone="blue">{actionLabelBn(selectedWallet)}</Badge>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-2xl font-mono font-extrabold text-slate-900 dark:text-white tracking-wide">
                    {selectedWallet.number}
                  </span>
                  <Button
                    size="sm"
                    leftIcon={<Copy className="h-3.5 w-3.5" />}
                    onClick={() => copyText(selectedWallet.number, 'নম্বর')}
                  >
                    কপি
                  </Button>
                </div>
              </div>

              {/* Bangla Instructions */}
              <ol className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 space-y-1.5 list-decimal list-inside bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl">
                <li>আপনার {METHOD_META[selectedWallet.method].label} অ্যাপ খুলুন।</li>
                <li>
                  <strong>{actionLabelBn(selectedWallet)}</strong> অপশনে যান এবং উপরের নম্বরটি দিন।
                </li>
                <li>
                  সঠিক পরিমাণ <strong>{formatBdt(invoice.amount)}</strong> লিখে পেমেন্ট সম্পন্ন করুন।
                </li>
                <li>SMS থেকে প্রাপ্ত <strong>TrxID</strong> কপি করে নিচে বসান।</li>
              </ol>

              {/* Status Feedback */}
              {(verifyPhase === 'waiting' || verifyPhase === 'matching') && (
                <div className="p-3.5 rounded-2xl bg-blue-50 dark:bg-blue-950/50 flex items-center gap-3 text-sm font-semibold text-blue-700 dark:text-blue-300">
                  <Loader2 className="h-5 w-5 animate-spin shrink-0" />
                  <span>
                    {verifyPhase === 'waiting' ? 'Waiting for payment…' : 'Matching TrxID & amount…'}
                  </span>
                </div>
              )}

              {verifyPhase === 'failed' && failureInfo && (
                <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 flex items-start gap-3 text-xs text-rose-700 dark:text-rose-200">
                  <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-bold text-sm">
                      {failureInfo.reason === 'amount_mismatch'
                        ? 'ভুল পরিমাণ টাকা পাওয়া গেছে'
                        : failureInfo.reason === 'duplicate_trx'
                          ? 'এই TrxID ইতিমধ্যে ব্যবহৃত হয়েছে'
                          : failureInfo.reason === 'blocked_trx'
                            ? 'এই TrxID ব্লক করা হয়েছে'
                            : failureInfo.reason === 'expired'
                              ? 'পেমেন্টের সময় শেষ হয়ে গেছে'
                              : failureInfo.reason === 'locked'
                                ? 'অনেকবার ভুল চেষ্টা করা হয়েছে (লক)'
                                : 'সঠিক TrxID পাওয়া যায়নি'}
                    </p>
                    {failureInfo.reason === 'amount_mismatch' && (
                      <p>
                        প্রত্যাশিত: <strong>{formatBdt(failureInfo.expectedAmount ?? invoice.amount)}</strong> · প্রাপ্ত:{' '}
                        <strong>{formatBdt(failureInfo.receivedAmount ?? 0)}</strong>
                      </p>
                    )}
                    <p>দয়া করে সঠিক TrxID যাচাই করে আবার চেষ্টা করুন।</p>
                  </div>
                </div>
              )}

              {/* Verify Form */}
              <form onSubmit={handleVerify} className="space-y-3.5">
                <Input
                  label="Transaction ID (TrxID)"
                  placeholder="e.g. DK49X8P2Q1"
                  className="font-mono uppercase tracking-wider"
                  value={trxId}
                  onChange={(e) => setTrxId(e.target.value.toUpperCase())}
                  required
                />
                <Input
                  label="আপনার নম্বর (ঐচ্ছিক)"
                  placeholder="01XXXXXXXXX"
                  value={senderNumber}
                  onChange={(e) => setSenderNumber(e.target.value)}
                />
                <Button
                  type="submit"
                  fullWidth
                  loading={verifyPhase === 'waiting' || verifyPhase === 'matching'}
                  leftIcon={<ShieldCheck className="h-4 w-4" />}
                >
                  Verify Payment
                </Button>
              </form>

              {invoice.source === 'demo' && (
                <div className="pt-1 flex flex-wrap items-center justify-center gap-2 text-[11px] text-slate-400">
                  <span>Demo test IDs:</span>
                  <button type="button" onClick={() => setTrxId('DK49X8P2Q1')} className="font-mono text-emerald-600 hover:underline cursor-pointer">
                    DK49X8P2Q1 (OK)
                  </button>
                  <button type="button" onClick={() => setTrxId('WRONG1234')} className="font-mono text-amber-600 hover:underline cursor-pointer">
                    WRONG1234
                  </button>
                  <button type="button" onClick={() => setTrxId('USED1234')} className="font-mono text-rose-600 hover:underline cursor-pointer">
                    USED1234
                  </button>
                  <button type="button" onClick={() => setTrxId('BLK12345')} className="font-mono text-rose-600 hover:underline cursor-pointer">
                    BLK12345
                  </button>
                </div>
              )}
            </div>
          )
        )}

        {/* Footer (Section 7 #9) */}
        {!removeBranding && (
          <div className="flex items-center justify-center gap-1.5 text-xs text-slate-400 pt-2">
            <Lock className="h-3.5 w-3.5" />
            <span>Powered by PayNest</span>
          </div>
        )}
      </div>

      {/* Sticky Bottom Bar on Method Selection (Section 7 #7) */}
      {!openAmountStep && step === 'select' && (
        <div className="fixed inset-x-0 bottom-0 z-30 bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl border-t border-slate-200/80 dark:border-slate-800 px-4 py-3 safe-pb">
          <div className="max-w-[480px] mx-auto">
            <button
              type="button"
              disabled={!selectedWallet}
              onClick={() => setStep('instruct')}
              className={classNames(
                'w-full h-13 rounded-full font-extrabold text-[15px] transition-all cursor-pointer',
                selectedWallet
                  ? 'pn-gradient-primary text-white shadow-lg shadow-blue-500/30 hover:brightness-105'
                  : 'bg-blue-100 dark:bg-slate-800 text-blue-400 dark:text-slate-500 cursor-not-allowed',
              )}
            >
              Pay {invoice.amount} {invoice.currency}
            </button>
          </div>
        </div>
      )}

      {/* Details Bottom Sheet / Modal */}
      <Modal open={detailsOpen} onClose={() => setDetailsOpen(false)} title="Payment Details" maxWidth="sm">
        <div className="space-y-2.5 text-sm divide-y divide-slate-100 dark:divide-slate-800">
          {[
            ['Amount', formatBdt(invoice.amount)],
            ['Merchant', brand.name],
            ['Invoice ID', invoice.publicId],
            ['Customer', invoice.customerName],
            ['Created', formatShortDate(invoice.createdAt)],
          ].map(([k, v]) => (
            <div key={k} className="pt-2.5 flex items-center justify-between gap-3">
              <span className="text-slate-400">{k}</span>
              <span className="font-semibold text-slate-900 dark:text-white">{v}</span>
            </div>
          ))}
        </div>
      </Modal>

      {/* Cancel Confirmation Modal (Section 7 #4) */}
      <Modal open={cancelOpen} onClose={() => setCancelOpen(false)} title="Cancel Payment?" maxWidth="sm">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Are you sure you want to cancel this payment? It will not be processed.
        </p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <Button variant="outline" size="md" onClick={() => setCancelOpen(false)}>
            No, Continue
          </Button>
          <Button variant="danger" size="md" onClick={handleCancelConfirm}>
            Yes, Cancel
          </Button>
        </div>
      </Modal>
    </div>
  );
}
