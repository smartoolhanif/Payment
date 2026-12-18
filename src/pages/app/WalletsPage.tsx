import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Save,
  Trash2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  Badge,
  Button,
  Card,
  ConfirmModal,
  Input,
  Select,
  Toggle,
} from '../../components/ui';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { Brand, Device, PaymentMethod, Wallet, WalletType } from '../../types';
import { classNames, formatBdt, isValidBdPhone, METHOD_META } from '../../utils/format';

const METHOD_LIST: PaymentMethod[] = ['bkash', 'nagad', 'rocket', 'upay', 'binance'];

export function WalletsPage() {
  const user = useAppStore((s) => s.user);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [devices, setDevices] = useState<Device[]>([]);
  const [wallets, setWallets] = useState<Wallet[]>([]);

  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod>('bkash');
  const [selectedBrandId, setSelectedBrandId] = useState<string>('');
  const [status, setStatus] = useState<'active' | 'inactive'>('active');
  const [types, setTypes] = useState<Record<'personal' | 'agent' | 'payment', { enabled: boolean; number: string }>>({
    personal: { enabled: true, number: '' },
    agent: { enabled: false, number: '' },
    payment: { enabled: false, number: '' },
  });
  const [binancePayId, setBinancePayId] = useState('');
  const [binanceNote, setBinanceNote] = useState('');
  const [minAmount, setMinAmount] = useState('10');
  const [maxAmount, setMaxAmount] = useState('25000');
  const [deviceId, setDeviceId] = useState<string>('any');
  const [deleteTarget, setDeleteTarget] = useState<Wallet | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);

  const loadData = useCallback(async () => {
    if (!user) return;
    const [br, dv, wa] = await Promise.all([
      api.getBrands(user.id),
      api.getDevices(user.id),
      api.getWallets(user.id),
    ]);
    setBrands(br);
    setDevices(dv);
    setWallets(wa);
    if (br[0]) setSelectedBrandId((prev) => prev || br[0].id);
  }, [user]);

  useEffect(() => {
    loadData().catch(() => {});
  }, [loadData]);

  // Hydrate setup form when method or brand changes
  useEffect(() => {
    const existing = wallets.filter((w) => w.brandId === selectedBrandId && w.method === selectedMethod);
    if (selectedMethod === 'binance') {
      const b = existing[0];
      setBinancePayId(b?.number ?? '');
      setBinanceNote(b?.note ?? '');
      setMinAmount(String(b?.minAmount ?? 100));
      setMaxAmount(String(b?.maxAmount ?? 100000));
      setStatus(b?.active === false ? 'inactive' : 'active');
      return;
    }
    const next = {
      personal: { enabled: false, number: '' },
      agent: { enabled: false, number: '' },
      payment: { enabled: false, number: '' },
    };
    existing.forEach((w) => {
      if (w.type === 'personal' || w.type === 'agent' || w.type === 'payment') {
        next[w.type] = { enabled: w.active, number: w.number };
      }
    });
    setTypes(next);
    if (existing[0]) {
      setMinAmount(String(existing[0].minAmount));
      setMaxAmount(String(existing[0].maxAmount));
      setDeviceId(existing[0].deviceId);
      setStatus(existing.some((e) => e.active) ? 'active' : 'inactive');
    } else {
      setMinAmount('10');
      setMaxAmount('25000');
      setDeviceId('any');
      setStatus('active');
    }
  }, [selectedBrandId, selectedMethod, wallets]);

  const currentBrand = brands.find((b) => b.id === selectedBrandId);
  const brandWallets = wallets.filter((w) => w.brandId === selectedBrandId);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !selectedBrandId) return;

    if (selectedMethod === 'binance') {
      if (!binancePayId.trim()) {
        toast.error('Enter your Binance Pay ID');
        return;
      }
      const existing = wallets.find(
        (w) => w.brandId === selectedBrandId && w.method === 'binance',
      );
      await api.saveWallet(user.id, {
        id: existing?.id,
        brandId: selectedBrandId,
        method: 'binance',
        type: 'pay_id',
        number: binancePayId.trim(),
        note: binanceNote.trim(),
        minAmount: Number(minAmount) || 100,
        maxAmount: Number(maxAmount) || 100000,
        deviceId: 'any',
        active: status === 'active',
      });
      toast.success('Binance Pay settings saved');
      loadData();
      return;
    }

    const enabledTypes = (['personal', 'agent', 'payment'] as const).filter((t) => types[t].enabled);
    if (enabledTypes.length === 0) {
      toast.error('Enable at least one payment type (Personal, Agent, or Payment).');
      return;
    }
    for (const t of enabledTypes) {
      if (!isValidBdPhone(types[t].number)) {
        toast.error(`Enter a valid BD number (01XXXXXXXXX) for ${t}.`);
        return;
      }
    }

    for (const t of ['personal', 'agent', 'payment'] as const) {
      const existing = wallets.find(
        (w) => w.brandId === selectedBrandId && w.method === selectedMethod && w.type === (t as WalletType),
      );
      if (types[t].enabled) {
        await api.saveWallet(user.id, {
          id: existing?.id,
          brandId: selectedBrandId,
          method: selectedMethod,
          type: t,
          number: types[t].number.trim(),
          minAmount: Number(minAmount) || 10,
          maxAmount: Number(maxAmount) || 25000,
          deviceId,
          active: status === 'active',
        });
      } else if (existing) {
        await api.saveWallet(user.id, { ...existing, active: false });
      }
    }
    toast.success(`${METHOD_META[selectedMethod].label} settings saved for ${currentBrand?.name}`);
    loadData();
  };

  return (
    <div className="space-y-6">
      {/* Method Chips Bar */}
      <Card padding="md" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white">Payment Methods</h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => scrollRef.current?.scrollBy({ left: -160, behavior: 'smooth' })}
              className="h-8 w-8 rounded-full bg-slate-100 dark:bg-slate-800 inline-flex items-center justify-center cursor-pointer"
              aria-label="Scroll left"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollRef.current?.scrollBy({ left: 160, behavior: 'smooth' })}
              className="h-8 w-8 rounded-full bg-slate-100 dark:bg-slate-800 inline-flex items-center justify-center cursor-pointer"
              aria-label="Scroll right"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div ref={scrollRef} className="flex items-center gap-2.5 overflow-x-auto pb-1">
          {METHOD_LIST.map((m) => {
            const active = selectedMethod === m;
            return (
              <button
                key={m}
                type="button"
                onClick={() => setSelectedMethod(m)}
                className={classNames(
                  'h-11 px-5 rounded-2xl text-sm font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer border',
                  active
                    ? 'pn-gradient-primary text-white border-transparent shadow-md shadow-blue-500/25'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100',
                )}
              >
                {METHOD_META[m].label}
              </button>
            );
          })}
        </div>
      </Card>

      {/* Brand Selector Bar */}
      <Card padding="sm" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5">
        <span className="text-sm font-semibold text-slate-600 dark:text-slate-300">Selected Brand</span>
        <div className="sm:w-72">
          <Select
            value={selectedBrandId}
            onChange={(e) => setSelectedBrandId(e.target.value)}
            options={brands.map((b) => ({ value: b.id, label: b.name }))}
          />
        </div>
      </Card>

      {/* Setup Card */}
      <Card padding="none" className="overflow-hidden">
        <div className="px-6 py-4 pn-gradient-primary text-white">
          <h3 className="text-lg font-extrabold">
            {METHOD_META[selectedMethod].label} Setup for {currentBrand?.name ?? 'Brand'}
          </h3>
        </div>
        <form onSubmit={handleSave} className="p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Status"
              value={status}
              onChange={(e) => setStatus(e.target.value as 'active' | 'inactive')}
              options={[
                { value: 'active', label: 'Active' },
                { value: 'inactive', label: 'Inactive' },
              ]}
            />
            {selectedMethod !== 'binance' && (
              <Select
                label="Device (phone with this SIM)"
                value={deviceId}
                onChange={(e) => setDeviceId(e.target.value)}
                options={[
                  { value: 'any', label: 'Any device' },
                  ...devices.map((d) => ({ value: d.id, label: d.name })),
                ]}
              />
            )}
          </div>

          {selectedMethod === 'binance' ? (
            <div className="space-y-4">
              <Input
                label="Binance Pay ID"
                placeholder="e.g. 284910384"
                value={binancePayId}
                onChange={(e) => setBinancePayId(e.target.value)}
              />
              <Input
                label="Note / Instructions"
                placeholder="Manual approval mode"
                value={binanceNote}
                onChange={(e) => setBinanceNote(e.target.value)}
              />
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100">Active Payment Type</p>
              <div className="space-y-3">
                {(['personal', 'agent', 'payment'] as const).map((t) => (
                  <div
                    key={t}
                    className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold capitalize text-slate-900 dark:text-white">{t}</span>
                      <Toggle
                        size="sm"
                        checked={types[t].enabled}
                        label={`Toggle ${t}`}
                        onChange={(checked) =>
                          setTypes((prev) => ({ ...prev, [t]: { ...prev[t], enabled: checked } }))
                        }
                      />
                    </div>
                    {types[t].enabled && (
                      <>
                        <Input
                          label={`${t[0].toUpperCase() + t.slice(1)} ${METHOD_META[selectedMethod].label} Number`}
                          placeholder="01XXXXXXXXX"
                          value={types[t].number}
                          onChange={(e) =>
                            setTypes((prev) => ({ ...prev, [t]: { ...prev[t], number: e.target.value } }))
                          }
                        />
                        {t === 'personal' && (
                          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
                            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                            <span>
                              Compliance notice: Personal accounts may not be permitted for commercial use by some MFS providers. Verify your provider terms.
                            </span>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Minimum Amount (৳)"
              type="number"
              value={minAmount}
              onChange={(e) => setMinAmount(e.target.value)}
            />
            <Input
              label="Maximum Amount (৳)"
              type="number"
              value={maxAmount}
              onChange={(e) => setMaxAmount(e.target.value)}
            />
          </div>

          <Button type="submit" leftIcon={<Save className="h-4 w-4" />}>
            Save Settings
          </Button>
        </form>
      </Card>

      {/* Existing wallets list */}
      <Card padding="md" className="space-y-4">
        <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
          Wallets of {currentBrand?.name ?? 'Brand'} ({brandWallets.length})
        </h3>
        <div className="space-y-2.5">
          {brandWallets.map((w) => (
            <div
              key={w.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700"
            >
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={METHOD_META[w.method].svg}
                  alt={METHOD_META[w.method].label}
                  className="h-9 w-auto object-contain shrink-0"
                  referrerPolicy="no-referrer"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">{w.number}</span>
                    <Badge tone="blue" className="uppercase text-[10px]">
                      {w.type}
                    </Badge>
                    <Badge tone={w.active ? 'green' : 'neutral'}>{w.active ? 'Active' : 'Off'}</Badge>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    Limit {formatBdt(w.minAmount, 0)}–{formatBdt(w.maxAmount, 0)} · Device:{' '}
                    {w.deviceId === 'any'
                      ? 'Any'
                      : devices.find((d) => d.id === w.deviceId)?.name ?? w.deviceId}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Toggle
                  size="sm"
                  checked={w.active}
                  onChange={async (checked) => {
                    if (!user) return;
                    await api.saveWallet(user.id, { ...w, active: checked });
                    toast.success(checked ? 'Wallet activated' : 'Wallet disabled');
                    loadData();
                  }}
                />
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => setDeleteTarget(w)}
                  leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                >
                  Delete
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await api.deleteWallet(deleteTarget.id);
          toast.success('Wallet deleted');
          setDeleteTarget(null);
          loadData();
        }}
        title="Delete wallet?"
        description={`Remove ${deleteTarget?.number} from this brand?`}
        confirmLabel="Delete"
      />
    </div>
  );
}
