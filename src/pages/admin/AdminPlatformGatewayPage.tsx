import React, { useCallback, useEffect, useState } from 'react';
import {
  FlaskConical,
  Landmark,
  Plus,
  Settings2,
  Smartphone,
  Trash2,
  Wallet,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button, Card, ConfirmModal, Input, Modal, Select, TableWrap, Td, Th, Toggle } from '../../components/ui';
import { userHasPermission } from '../../config/permissions';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { Device, PlanOrder, PlatformGatewaySettings, PlatformWallet } from '../../types';
import { classNames, formatBdt } from '../../utils/format';

type GwTab = 'wallets' | 'devices' | 'modes' | 'checkout' | 'test';

const TABS: Array<{ key: GwTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { key: 'wallets', label: 'Wallets', icon: Wallet },
  { key: 'devices', label: 'Devices', icon: Smartphone },
  { key: 'modes', label: 'Payment Modes', icon: Landmark },
  { key: 'checkout', label: 'Checkout Settings', icon: Settings2 },
  { key: 'test', label: 'Test Mode', icon: FlaskConical },
];

export function AdminPlatformGatewayPage() {
  const user = useAppStore((s) => s.user);
  const canEdit = userHasPermission(user, 'gateway.edit');

  const [tab, setTab] = useState<GwTab>('wallets');
  const [wallets, setWallets] = useState<PlatformWallet[]>([]);
  const [devices, setDevices] = useState<Device[]>([]);
  const [settings, setSettings] = useState<PlatformGatewaySettings | null>(null);
  const [pendingOrders, setPendingOrders] = useState<PlanOrder[]>([]);

  const [walletModal, setWalletModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PlatformWallet | null>(null);
  const [wForm, setWForm] = useState({
    id: '',
    method: 'bkash' as PlatformWallet['method'],
    type: 'personal' as PlatformWallet['type'],
    number: '',
    label: '',
    minAmount: '10',
    maxAmount: '50000',
    priority: '1',
    dailyLimit: '250000',
    bankDetails: '',
    active: true,
  });

  const loadData = useCallback(async () => {
    const [w, s, o, d] = await Promise.all([
      api.adminGetPlatformWallets(),
      api.adminGetPlatformGatewaySettings(),
      api.adminQueryPlanOrders({ status: 'pending', pageSize: 50 }),
      api.getDevices(user?.id ?? 'usr_merchant_1'),
    ]);
    setWallets(w);
    setSettings(s);
    setPendingOrders(o.items);
    setDevices(d);
  }, [user?.id]);

  useEffect(() => {
    loadData().catch(() => toast.error('Failed to load platform gateway'));
  }, [loadData]);

  const handleSaveWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !wForm.number.trim() || !wForm.label.trim()) {
      toast.error('Label and wallet number are required');
      return;
    }
    await api.adminSavePlatformWallet(
      {
        id: wForm.id || undefined,
        method: wForm.method,
        type: wForm.type,
        number: wForm.number.trim(),
        label: wForm.label.trim(),
        minAmount: Number(wForm.minAmount) || 10,
        maxAmount: Number(wForm.maxAmount) || 50000,
        priority: Number(wForm.priority) || 1,
        dailyLimit: Number(wForm.dailyLimit) || 250000,
        bankDetails: wForm.bankDetails.trim(),
        active: wForm.active,
      },
      user.name,
    );
    toast.success('Platform wallet saved');
    setWalletModal(false);
    loadData();
  };

  const handleSaveSettings = async () => {
    if (!user || !settings) return;
    await api.adminSavePlatformGatewaySettings(settings, user.name);
    toast.success('Gateway settings updated');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Landmark className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            <span>Platform Gateway</span>
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Receive merchant plan payments through the dog-fooded system brand and hosted checkout.
          </p>
        </div>
        {tab === 'wallets' && canEdit && (
          <Button
            size="md"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => {
              setWForm({
                id: '',
                method: 'bkash',
                type: 'personal',
                number: '',
                label: '',
                minAmount: '10',
                maxAmount: '50000',
                priority: '1',
                dailyLimit: '250000',
                bankDetails: '',
                active: true,
              });
              setWalletModal(true);
            }}
          >
            Add Receiving Wallet
          </Button>
        )}
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1 border-b border-slate-200 dark:border-slate-800">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={classNames(
                'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer',
                active
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800',
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Wallets Tab */}
      {tab === 'wallets' && (
        <Card padding="none">
          <TableWrap>
            <thead>
              <tr>
                <Th>Label</Th>
                <Th>Method / Type</Th>
                <Th>Number / ID</Th>
                <Th>Limits</Th>
                <Th>Priority</Th>
                <Th>Status</Th>
                <Th>Actions</Th>
              </tr>
            </thead>
            <tbody>
              {wallets.map((w) => (
                <tr key={w.id}>
                  <Td className="font-bold text-slate-900 dark:text-white">{w.label}</Td>
                  <Td className="text-xs uppercase font-bold">
                    {w.method} <span className="text-slate-400 font-normal">({w.type})</span>
                  </Td>
                  <Td className="font-mono text-xs">{w.number}</Td>
                  <Td className="text-xs text-slate-500">
                    <div>{formatBdt(w.minAmount, 0)} – {formatBdt(w.maxAmount, 0)}</div>
                    <div>Daily cap: {formatBdt(w.dailyLimit, 0)}</div>
                  </Td>
                  <Td className="font-bold tabular-nums">#{w.priority}</Td>
                  <Td>
                    <Badge tone={w.active ? 'green' : 'neutral'}>{w.active ? 'Active' : 'Disabled'}</Badge>
                  </Td>
                  <Td>
                    {canEdit && (
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setWForm({
                              id: w.id,
                              method: w.method,
                              type: w.type,
                              number: w.number,
                              label: w.label,
                              minAmount: String(w.minAmount),
                              maxAmount: String(w.maxAmount),
                              priority: String(w.priority),
                              dailyLimit: String(w.dailyLimit),
                              bankDetails: w.bankDetails ?? '',
                              active: w.active,
                            });
                            setWalletModal(true);
                          }}
                        >
                          Edit
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setDeleteTarget(w)}>
                          <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                        </Button>
                      </div>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </Card>
      )}

      {/* Devices Tab */}
      {tab === 'devices' && (
        <Card padding="lg" className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold">Admin Receiving Devices</h2>
              <p className="text-xs text-slate-500">Pair the Android Verify App using the same HMAC device key flow to auto-verify plan purchases.</p>
            </div>
            <Badge tone="blue">{devices.length} linked</Badge>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {devices.length === 0 ? (
              <p className="text-xs text-slate-400">No admin devices paired yet. Use the Merchant Devices page or backend API to generate a device key.</p>
            ) : (
              devices.map((d) => (
                <div key={d.id} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-sm text-slate-900 dark:text-white">{d.name}</p>
                    <p className="text-xs font-mono text-slate-400">{d.deviceKey}</p>
                    <p className="text-xs text-slate-500 mt-1">
                      {d.androidVersion ?? 'Android'} · Battery {d.batteryPct ?? '—'}% · {d.smsCount} SMS synced
                    </p>
                  </div>
                  <Badge tone={d.online ? 'green' : 'orange'}>{d.online ? 'Online' : 'Offline'}</Badge>
                </div>
              ))
            )}
          </div>
        </Card>
      )}

      {/* Payment Modes Tab */}
      {tab === 'modes' && settings && (
        <Card padding="lg" className="space-y-5">
          <h2 className="text-base font-bold">Accepted Payment Modes & Wallet Rotation</h2>
          <div className="space-y-4">
            <label className="flex items-start justify-between gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
              <div>
                <p className="font-bold text-sm">Auto-verify via SMS (Hosted Checkout)</p>
                <p className="text-xs text-slate-500">Creates a system-brand invoice and redirects merchants to `/pay/?id=PINV-...`.</p>
              </div>
              <Toggle checked={settings.modeAutoVerify} onChange={(v) => setSettings({ ...settings, modeAutoVerify: v })} disabled={!canEdit} />
            </label>
            <label className="flex items-start justify-between gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
              <div>
                <p className="font-bold text-sm">Manual Verification Queue</p>
                <p className="text-xs text-slate-500">Merchants submit TrxID manually; staff review and approve inside Plan Orders.</p>
              </div>
              <Toggle checked={settings.modeManualVerify} onChange={(v) => setSettings({ ...settings, modeManualVerify: v })} disabled={!canEdit} />
            </label>
            <label className="flex items-start justify-between gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
              <div>
                <p className="font-bold text-sm">Wallet Credit Balance</p>
                <p className="text-xs text-slate-500">Allow merchants to apply available account credit towards plan purchases.</p>
              </div>
              <Toggle checked={settings.modeWalletCredit} onChange={(v) => setSettings({ ...settings, modeWalletCredit: v })} disabled={!canEdit} />
            </label>
          </div>
          <div className="max-w-xs">
            <Select
              label="Wallet Rotation Strategy"
              value={settings.rotation}
              onChange={(e) => setSettings({ ...settings, rotation: e.target.value as PlatformGatewaySettings['rotation'] })}
              disabled={!canEdit}
              options={[
                { value: 'round_robin', label: 'Round-Robin (priority order)' },
                { value: 'random', label: 'Random Active Wallet' },
              ]}
            />
          </div>
          {canEdit && (
            <div className="flex justify-end">
              <Button size="md" onClick={handleSaveSettings}>Save Payment Modes</Button>
            </div>
          )}
        </Card>
      )}

      {/* Checkout Settings Tab */}
      {tab === 'checkout' && settings && (
        <Card padding="lg" className="space-y-4">
          <h2 className="text-base font-bold">Checkout & Invoice Branding</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Invoice Expiry (minutes)"
              type="number"
              value={String(settings.invoiceExpiryMinutes)}
              onChange={(e) => setSettings({ ...settings, invoiceExpiryMinutes: Number(e.target.value) || 30 })}
              disabled={!canEdit}
            />
            <Input
              label="Tax / VAT (%)"
              type="number"
              value={String(settings.taxPercent)}
              onChange={(e) => setSettings({ ...settings, taxPercent: Number(e.target.value) || 0 })}
              disabled={!canEdit}
            />
            <Input
              label="Invoice Prefix"
              value={settings.invoicePrefix}
              onChange={(e) => setSettings({ ...settings, invoicePrefix: e.target.value.toUpperCase() })}
              disabled={!canEdit}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Legal Company Name"
              value={settings.companyName}
              onChange={(e) => setSettings({ ...settings, companyName: e.target.value })}
              disabled={!canEdit}
            />
            <Input
              label="BIN / TIN Number"
              value={settings.companyBinTin}
              onChange={(e) => setSettings({ ...settings, companyBinTin: e.target.value })}
              disabled={!canEdit}
            />
          </div>
          <Input
            label="Company Address (printed on receipts)"
            value={settings.companyAddress}
            onChange={(e) => setSettings({ ...settings, companyAddress: e.target.value })}
            disabled={!canEdit}
          />
          <Input
            label="Checkout Instructions (English)"
            value={settings.instructionsEn}
            onChange={(e) => setSettings({ ...settings, instructionsEn: e.target.value })}
            disabled={!canEdit}
          />
          <Input
            label="Checkout Instructions (Bangla)"
            value={settings.instructionsBn}
            onChange={(e) => setSettings({ ...settings, instructionsBn: e.target.value })}
            disabled={!canEdit}
          />
          {canEdit && (
            <div className="flex justify-end">
              <Button size="md" onClick={handleSaveSettings}>Save Checkout Settings</Button>
            </div>
          )}
        </Card>
      )}

      {/* Test Mode Tab */}
      {tab === 'test' && settings && (
        <div className="space-y-4">
          <Card padding="lg" className="space-y-3 border-amber-200 dark:border-amber-800/60">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-amber-800 dark:text-amber-300">Sandbox Test Mode</h2>
                <p className="text-xs text-slate-500">
                  When enabled in non-production environments, any TrxID starting with <code className="font-mono font-bold">TEST</code> auto-verifies platform invoices, or click Simulate Paid below.
                </p>
              </div>
              <Toggle
                checked={settings.testModeEnabled}
                onChange={async (v) => {
                  const next = { ...settings, testModeEnabled: v };
                  setSettings(next);
                  if (user) {
                    await api.adminSavePlatformGatewaySettings(next, user.name);
                    toast.success(v ? 'Test mode enabled' : 'Test mode disabled');
                  }
                }}
                disabled={!canEdit}
              />
            </div>
          </Card>

          <Card padding="none">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold">Pending Platform Orders ({pendingOrders.length})</h3>
            </div>
            <TableWrap>
              <thead>
                <tr>
                  <Th>Invoice</Th>
                  <Th>Merchant</Th>
                  <Th>Plan</Th>
                  <Th>Amount</Th>
                  <Th>Action</Th>
                </tr>
              </thead>
              <tbody>
                {pendingOrders.length === 0 ? (
                  <tr>
                    <Td colSpan={5} className="text-center py-6 text-slate-400">No pending platform orders to simulate.</Td>
                  </tr>
                ) : (
                  pendingOrders.map((o) => (
                    <tr key={o.id}>
                      <Td className="font-mono text-xs">{o.invoicePublicId ?? o.id}</Td>
                      <Td className="font-semibold">{o.userName}</Td>
                      <Td>{o.planName}</Td>
                      <Td className="font-bold tabular-nums">{formatBdt(o.amountBdt, 0)}</Td>
                      <Td>
                        <Button
                          size="sm"
                          disabled={!settings.testModeEnabled || !canEdit}
                          onClick={async () => {
                            if (!user) return;
                            await api.adminSimulatePlatformPayment(o.id, user.name);
                            toast.success(`Simulated payment for ${o.invoicePublicId ?? o.id}`);
                            loadData();
                          }}
                        >
                          Simulate Paid
                        </Button>
                      </Td>
                    </tr>
                  ))
                )}
              </tbody>
            </TableWrap>
          </Card>
        </div>
      )}

      {/* Add/Edit Wallet Modal */}
      <Modal open={walletModal} onClose={() => setWalletModal(false)} title={wForm.id ? 'Edit Platform Wallet' : 'Add Platform Wallet'} maxWidth="md">
        <form onSubmit={handleSaveWallet} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Display Label" placeholder="Primary bKash Personal" value={wForm.label} onChange={(e) => setWForm((f) => ({ ...f, label: e.target.value }))} required />
            <Select
              label="Method"
              value={wForm.method}
              onChange={(e) => setWForm((f) => ({ ...f, method: e.target.value as PlatformWallet['method'] }))}
              options={[
                { value: 'bkash', label: 'bKash' },
                { value: 'nagad', label: 'Nagad' },
                { value: 'rocket', label: 'Rocket' },
                { value: 'upay', label: 'Upay' },
                { value: 'binance', label: 'Binance Pay' },
                { value: 'bank', label: 'Bank Transfer' },
              ]}
            />
            <Select
              label="Account Type"
              value={wForm.type}
              onChange={(e) => setWForm((f) => ({ ...f, type: e.target.value as PlatformWallet['type'] }))}
              options={[
                { value: 'personal', label: 'Personal' },
                { value: 'agent', label: 'Agent' },
                { value: 'payment', label: 'Merchant / Payment' },
                { value: 'pay_id', label: 'Binance Pay ID' },
                { value: 'bank', label: 'Bank Account' },
              ]}
            />
            <Input label="Number / Pay ID" value={wForm.number} onChange={(e) => setWForm((f) => ({ ...f, number: e.target.value }))} required />
            <Input label="Min Amount (BDT)" type="number" value={wForm.minAmount} onChange={(e) => setWForm((f) => ({ ...f, minAmount: e.target.value }))} />
            <Input label="Max Amount (BDT)" type="number" value={wForm.maxAmount} onChange={(e) => setWForm((f) => ({ ...f, maxAmount: e.target.value }))} />
            <Input label="Priority (1 = first)" type="number" value={wForm.priority} onChange={(e) => setWForm((f) => ({ ...f, priority: e.target.value }))} />
            <Input label="Daily Limit (BDT)" type="number" value={wForm.dailyLimit} onChange={(e) => setWForm((f) => ({ ...f, dailyLimit: e.target.value }))} />
          </div>
          {wForm.method === 'bank' && (
            <Input label="Bank Transfer Details" placeholder="Bank name, branch, account holder, routing no." value={wForm.bankDetails} onChange={(e) => setWForm((f) => ({ ...f, bankDetails: e.target.value }))} />
          )}
          <label className="flex items-center gap-2 text-sm">
            <Toggle size="sm" checked={wForm.active} onChange={(v) => setWForm((f) => ({ ...f, active: v }))} />
            <span>Active (shown on checkout)</span>
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setWalletModal(false)}>Cancel</Button>
            <Button type="submit" size="sm">Save Wallet</Button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Delete platform wallet?"
        description={`Remove ${deleteTarget?.label} (${deleteTarget?.number}) from platform receiving wallets?`}
        confirmLabel="Delete Wallet"
        destructive
        onConfirm={async () => {
          if (!user || !deleteTarget) return;
          await api.adminDeletePlatformWallet(deleteTarget.id, user.name);
          toast.success('Wallet deleted');
          setDeleteTarget(null);
          loadData();
        }}
      />
    </div>
  );
}
