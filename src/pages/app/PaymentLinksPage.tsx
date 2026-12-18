import React, { useCallback, useEffect, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { Copy, ExternalLink, Link2, Plus, QrCode, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  Badge,
  Button,
  Card,
  ConfirmModal,
  CopyBox,
  EmptyState,
  Input,
  Modal,
  Select,
  Toggle,
} from '../../components/ui';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { Brand, PaymentLink } from '../../types';
import { formatBdt } from '../../utils/format';

export function PaymentLinksPage() {
  const user = useAppStore((s) => s.user);
  const [links, setLinks] = useState<PaymentLink[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [qrLink, setQrLink] = useState<PaymentLink | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PaymentLink | null>(null);

  const [form, setForm] = useState({
    brandId: '',
    title: '',
    note: '',
    amountMode: 'fixed' as 'fixed' | 'open',
    fixedAmount: '500',
    minAmount: '100',
    maxAmount: '5000',
    redirectUrl: '',
    expiresAt: '',
  });

  const loadData = useCallback(async () => {
    if (!user) return;
    const [lnk, br] = await Promise.all([api.getPaymentLinks(user.id), api.getBrands(user.id)]);
    setLinks(lnk);
    setBrands(br);
    if (br[0]) setForm((f) => ({ ...f, brandId: f.brandId || br[0].id }));
  }, [user]);

  useEffect(() => {
    loadData().catch(() => {});
  }, [loadData]);

  const getPublicUrl = (slug: string) => `${window.location.origin}/l/${slug}`;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !form.title.trim() || !form.brandId) {
      toast.error('Please enter a title and choose a brand.');
      return;
    }
    await api.createPaymentLink(user.id, {
      brandId: form.brandId,
      title: form.title.trim(),
      note: form.note.trim(),
      amountMode: form.amountMode,
      fixedAmount: form.amountMode === 'fixed' ? Number(form.fixedAmount) || 500 : undefined,
      minAmount: Number(form.minAmount) || 10,
      maxAmount: Number(form.maxAmount) || 50000,
      redirectUrl: form.redirectUrl.trim(),
      expiresAt: form.expiresAt || null,
      active: true,
    });
    toast.success('Payment link created');
    setCreateOpen(false);
    setForm((f) => ({ ...f, title: '', note: '', redirectUrl: '', expiresAt: '' }));
    loadData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">Payment Links</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Collect money via link or QR code without needing a website.
          </p>
        </div>
        <Button size="md" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setCreateOpen(true)}>
          Create Link
        </Button>
      </div>

      {links.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Link2 className="h-6 w-6" />}
            title="No payment links yet"
            description="Create a fixed or open-amount link to share on Facebook, WhatsApp, or Telegram."
            action={
              <Button size="md" onClick={() => setCreateOpen(true)}>
                Create your first link
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {links.map((link) => {
            const url = getPublicUrl(link.slug);
            return (
              <Card key={link.id} padding="md" className="flex flex-col gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-lg font-extrabold text-slate-900 dark:text-white truncate">{link.title}</h3>
                      <Badge tone={link.active ? 'green' : 'neutral'}>{link.active ? 'Active' : 'Disabled'}</Badge>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{link.brandName}</p>
                  </div>
                  <Toggle
                    size="sm"
                    checked={link.active}
                    label="Toggle link active"
                    onChange={async (checked) => {
                      await api.togglePaymentLink(link.id, checked);
                      toast.success(checked ? 'Link enabled' : 'Link disabled');
                      loadData();
                    }}
                  />
                </div>

                {link.note && <p className="text-sm text-slate-600 dark:text-slate-300">{link.note}</p>}

                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="blue">
                    {link.amountMode === 'fixed'
                      ? `Fixed ${formatBdt(link.fixedAmount ?? 0, 0)}`
                      : `Open ${formatBdt(link.minAmount, 0)}–${formatBdt(link.maxAmount, 0)}`}
                  </Badge>
                  <Badge tone="cyan">{link.paymentCount} payments</Badge>
                  <Badge tone="purple">{formatBdt(link.totalCollected, 0)} collected</Badge>
                </div>

                <CopyBox value={url} label="Shareable URL" />

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button
                    size="sm"
                    variant="secondary"
                    leftIcon={<Copy className="h-3.5 w-3.5" />}
                    onClick={async () => {
                      await navigator.clipboard.writeText(url);
                      toast.success('Link copied');
                    }}
                  >
                    Copy
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    leftIcon={<QrCode className="h-3.5 w-3.5" />}
                    onClick={() => setQrLink(link)}
                  >
                    QR Code
                  </Button>
                  <a href={`/l/${link.slug}`} target="_blank" rel="noreferrer">
                    <Button size="sm" variant="outline" leftIcon={<ExternalLink className="h-3.5 w-3.5" />}>
                      Open
                    </Button>
                  </a>
                  <Button
                    size="sm"
                    variant="danger"
                    className="ml-auto"
                    leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                    onClick={() => setDeleteTarget(link)}
                  >
                    Delete
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Payment Link">
        <form onSubmit={handleCreate} className="space-y-4">
          <Select
            label="Brand"
            value={form.brandId}
            onChange={(e) => setForm((f) => ({ ...f, brandId: e.target.value }))}
            options={brands.map((b) => ({ value: b.id, label: b.name }))}
          />
          <Input
            label="Link Title"
            placeholder="e.g. Premium Subscription Fee"
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            required
          />
          <Select
            label="Amount Mode"
            value={form.amountMode}
            onChange={(e) => setForm((f) => ({ ...f, amountMode: e.target.value as 'fixed' | 'open' }))}
            options={[
              { value: 'fixed', label: 'Fixed Amount' },
              { value: 'open', label: 'Open Amount (customer enters)' },
            ]}
          />
          {form.amountMode === 'fixed' ? (
            <Input
              label="Fixed Amount (BDT)"
              type="number"
              value={form.fixedAmount}
              onChange={(e) => setForm((f) => ({ ...f, fixedAmount: e.target.value }))}
            />
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Min Amount"
                type="number"
                value={form.minAmount}
                onChange={(e) => setForm((f) => ({ ...f, minAmount: e.target.value }))}
              />
              <Input
                label="Max Amount"
                type="number"
                value={form.maxAmount}
                onChange={(e) => setForm((f) => ({ ...f, maxAmount: e.target.value }))}
              />
            </div>
          )}
          <Input
            label="Expiry Date (optional)"
            type="date"
            value={form.expiresAt}
            onChange={(e) => setForm((f) => ({ ...f, expiresAt: e.target.value }))}
          />
          <Input
            label="Success Redirect URL"
            placeholder="https://yoursite.example/thank-you"
            value={form.redirectUrl}
            onChange={(e) => setForm((f) => ({ ...f, redirectUrl: e.target.value }))}
          />
          <Input
            label="Note shown to customer"
            placeholder="Optional instructions"
            value={form.note}
            onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="md" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="md">
              Create Link
            </Button>
          </div>
        </form>
      </Modal>

      {/* QR Code Modal */}
      <Modal open={Boolean(qrLink)} onClose={() => setQrLink(null)} title={qrLink?.title ?? 'QR Code'} maxWidth="sm">
        {qrLink && (
          <div className="flex flex-col items-center gap-4 py-2">
            <div className="p-4 rounded-3xl bg-white border border-slate-200 shadow-sm">
              <QRCodeCanvas value={getPublicUrl(qrLink.slug)} size={200} />
            </div>
            <CopyBox value={getPublicUrl(qrLink.slug)} className="w-full" />
          </div>
        )}
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await api.deletePaymentLink(deleteTarget.id);
          toast.success('Payment link deleted');
          setDeleteTarget(null);
          loadData();
        }}
        title="Delete payment link?"
        description={`"${deleteTarget?.title}" will stop accepting new payments immediately.`}
        confirmLabel="Delete"
      />
    </div>
  );
}
