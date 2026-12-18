import React, { useCallback, useEffect, useState } from 'react';
import { Globe, MessageCircle, Pencil, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  Badge,
  Button,
  Card,
  ConfirmModal,
  Input,
  Modal,
  SecretBox,
  Toggle,
} from '../../components/ui';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { ApiErrorShape, Brand, Invoice, Wallet } from '../../types';
import { formatBdt } from '../../utils/format';

export function BrandsPage() {
  const user = useAppStore((s) => s.user);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Brand | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Brand | null>(null);
  const [regenTarget, setRegenTarget] = useState<Brand | null>(null);

  const [form, setForm] = useState({
    name: '',
    logoUrl: '',
    websiteUrl: '',
    contactNumber: '',
    webhookUrl: '',
    successUrl: '',
    cancelUrl: '',
    paymentTimeoutMinutes: '15',
    themeColor: '#2563eb',
  });

  const loadData = useCallback(async () => {
    if (!user) return;
    const [br, wa, inv] = await Promise.all([
      api.getBrands(user.id),
      api.getWallets(user.id),
      api.getInvoices(user.id),
    ]);
    setBrands(br);
    setWallets(wa);
    setInvoices(inv);
  }, [user]);

  useEffect(() => {
    loadData().catch(() => {});
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      logoUrl: '',
      websiteUrl: '',
      contactNumber: '',
      webhookUrl: '',
      successUrl: '',
      cancelUrl: '',
      paymentTimeoutMinutes: '15',
      themeColor: '#2563eb',
    });
    setModalOpen(true);
  };

  const openEdit = (brand: Brand) => {
    setEditing(brand);
    setForm({
      name: brand.name,
      logoUrl: brand.logoUrl ?? '',
      websiteUrl: brand.websiteUrl,
      contactNumber: brand.contactNumber,
      webhookUrl: brand.webhookUrl,
      successUrl: brand.successUrl,
      cancelUrl: brand.cancelUrl,
      paymentTimeoutMinutes: String(brand.paymentTimeoutMinutes),
      themeColor: brand.themeColor,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !form.name.trim()) return;
    try {
      await api.saveBrand(user.id, {
        id: editing?.id,
        name: form.name.trim(),
        logoUrl: form.logoUrl.trim(),
        websiteUrl: form.websiteUrl.trim(),
        contactNumber: form.contactNumber.trim(),
        webhookUrl: form.webhookUrl.trim(),
        successUrl: form.successUrl.trim(),
        cancelUrl: form.cancelUrl.trim(),
        paymentTimeoutMinutes: Number(form.paymentTimeoutMinutes) || 15,
        themeColor: form.themeColor,
      });
      toast.success(editing ? 'Brand updated' : 'Brand created');
      setModalOpen(false);
      loadData();
    } catch (err) {
      const apiErr = err as ApiErrorShape;
      toast.error(apiErr?.error?.message ?? 'Could not save brand');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">My Brands</h2>
          <Badge tone="blue">{brands.length}</Badge>
        </div>
        <Button variant="outline" size="md" leftIcon={<Plus className="h-4 w-4" />} onClick={openCreate}>
          Add new
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {brands.map((brand, idx) => {
          const walletCount = wallets.filter((w) => w.brandId === brand.id).length;
          const collected = invoices
            .filter((i) => i.brandId === brand.id && i.status === 'completed')
            .reduce((sum, i) => sum + i.amount, 0);

          return (
            <Card key={brand.id} padding="none" className="overflow-hidden flex flex-col">
              {/* Gradient Header */}
              <div
                className="relative h-24 px-6 flex items-start justify-between pt-4 text-white"
                style={{
                  background: `linear-gradient(135deg, ${brand.themeColor || '#2563eb'} 0%, #18dcff 100%)`,
                }}
              >
                <span className="inline-flex items-center gap-2 font-extrabold text-lg">
                  <span className="h-7 w-7 rounded-full bg-white/25 inline-flex items-center justify-center text-xs">
                    #{idx + 1}
                  </span>
                  <span>{brand.name}</span>
                </span>
                <Badge tone={brand.active ? 'green' : 'neutral'}>{brand.active ? 'Active' : 'Inactive'}</Badge>
              </div>

              {/* Overlapping Avatar */}
              <div className="px-6 -mt-8 flex items-end justify-between mb-3">
                <div className="h-16 w-16 rounded-full bg-white dark:bg-slate-900 p-1 shadow-md">
                  {brand.logoUrl ? (
                    <img
                      src={brand.logoUrl}
                      alt={brand.name}
                      className="h-full w-full rounded-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div
                      className="h-full w-full rounded-full text-white font-extrabold text-xl inline-flex items-center justify-center"
                      style={{ backgroundColor: brand.themeColor || '#2563eb' }}
                    >
                      {brand.name[0]?.toUpperCase()}
                    </div>
                  )}
                </div>
                <Toggle
                  size="sm"
                  checked={brand.active}
                  label="Toggle brand status"
                  onChange={async (checked) => {
                    if (!user) return;
                    await api.saveBrand(user.id, { id: brand.id, name: brand.name, active: checked });
                    toast.success(checked ? 'Brand activated' : 'Brand paused');
                    loadData();
                  }}
                />
              </div>

              <div className="px-6 pb-6 space-y-4 flex-1 flex flex-col">
                <div className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
                  <p className="flex items-center gap-2 truncate">
                    <Globe className="h-4 w-4 text-blue-500 shrink-0" />
                    <span className="truncate">{brand.websiteUrl || 'No website configured'}</span>
                  </p>
                  <p className="flex items-center gap-2">
                    <MessageCircle className="h-4 w-4 text-emerald-500 shrink-0" />
                    <span>{brand.contactNumber || 'No contact number'}</span>
                  </p>
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                    {walletCount} wallets · {formatBdt(collected)} collected
                  </p>
                </div>

                <SecretBox
                  label="Brand Key"
                  value={brand.brandKey}
                  onRegenerate={() => setRegenTarget(brand)}
                />

                <div className="mt-auto pt-2 grid grid-cols-2 gap-3">
                  <Button
                    size="md"
                    variant="primary"
                    leftIcon={<Pencil className="h-4 w-4" />}
                    onClick={() => openEdit(brand)}
                  >
                    Edit Brand
                  </Button>
                  <Button
                    size="md"
                    variant="danger"
                    leftIcon={<Trash2 className="h-4 w-4" />}
                    onClick={() => setDeleteTarget(brand)}
                  >
                    Delete
                  </Button>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Add/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Add New Brand'}
        maxWidth="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Brand Name"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              required
            />
            <Input
              label="Contact / WhatsApp Number"
              placeholder="017XXXXXXXX"
              value={form.contactNumber}
              onChange={(e) => setForm((f) => ({ ...f, contactNumber: e.target.value }))}
            />
            <Input
              label="Website URL"
              placeholder="https://example.com"
              value={form.websiteUrl}
              onChange={(e) => setForm((f) => ({ ...f, websiteUrl: e.target.value }))}
            />
            <Input
              label="Logo URL (optional)"
              placeholder="https://..."
              value={form.logoUrl}
              onChange={(e) => setForm((f) => ({ ...f, logoUrl: e.target.value }))}
            />
            <Input
              label="Webhook URL"
              placeholder="https://example.com/webhook"
              value={form.webhookUrl}
              onChange={(e) => setForm((f) => ({ ...f, webhookUrl: e.target.value }))}
            />
            <Input
              label="Payment Timeout (minutes)"
              type="number"
              min={5}
              max={60}
              value={form.paymentTimeoutMinutes}
              onChange={(e) => setForm((f) => ({ ...f, paymentTimeoutMinutes: e.target.value }))}
            />
            <Input
              label="Success Redirect URL"
              value={form.successUrl}
              onChange={(e) => setForm((f) => ({ ...f, successUrl: e.target.value }))}
            />
            <Input
              label="Cancel Redirect URL"
              value={form.cancelUrl}
              onChange={(e) => setForm((f) => ({ ...f, cancelUrl: e.target.value }))}
            />
          </div>
          <div className="flex items-center gap-3">
            <label className="text-sm font-medium text-slate-700 dark:text-slate-200">Theme Color</label>
            <input
              type="color"
              value={form.themeColor}
              onChange={(e) => setForm((f) => ({ ...f, themeColor: e.target.value }))}
              className="h-10 w-14 rounded-xl border border-slate-200 cursor-pointer"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="md" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="md">
              {editing ? 'Save Changes' : 'Create Brand'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(regenTarget)}
        onClose={() => setRegenTarget(null)}
        onConfirm={async () => {
          if (!regenTarget || !user) return;
          await api.regenerateBrandKey(regenTarget.id, user.name);
          toast.success('Brand Key regenerated');
          setRegenTarget(null);
          loadData();
        }}
        title="Regenerate Brand Key?"
        description="Your existing API integrations using the old key will stop working immediately until updated."
        confirmLabel="Regenerate"
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget || !user) return;
          await api.deleteBrand(deleteTarget.id, user.name);
          toast.success('Brand deleted');
          setDeleteTarget(null);
          loadData();
        }}
        title="Delete this brand?"
        description={`"${deleteTarget?.name}" and its linked wallets will be permanently removed.`}
        confirmLabel="Delete Brand"
      />
    </div>
  );
}
