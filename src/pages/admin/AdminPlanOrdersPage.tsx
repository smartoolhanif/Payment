import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Download, Eye, RotateCcw, Search, ShoppingBag, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button, Card, ConfirmModal, Input, Modal, Select, TableWrap, Td, Th } from '../../components/ui';
import { userHasPermission } from '../../config/permissions';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { PlanOrder } from '../../types';
import { downloadCsv } from '../../utils/csv';
import { formatBdt, formatShortDate } from '../../utils/format';

function orderTone(status: PlanOrder['status']): 'green' | 'orange' | 'red' | 'blue' | 'neutral' {
  if (status === 'paid' || status === 'approved') return 'green';
  if (status === 'awaiting_verification') return 'blue';
  if (status === 'pending') return 'orange';
  if (status === 'refunded') return 'neutral';
  return 'red';
}

export function AdminPlanOrdersPage() {
  const user = useAppStore((s) => s.user);
  const canReview = userHasPermission(user, 'orders.review');

  const [items, setItems] = useState<PlanOrder[]>([]);
  const [total, setTotal] = useState(0);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const [detail, setDetail] = useState<PlanOrder | null>(null);
  const [rejectTarget, setRejectTarget] = useState<PlanOrder | null>(null);
  const [rejectReason, setRejectReason] = useState('TrxID could not be verified');
  const [refundTarget, setRefundTarget] = useState<PlanOrder | null>(null);

  const loadData = useCallback(async () => {
    const res = await api.adminQueryPlanOrders({ q, status, page, pageSize });
    setItems(res.items);
    setTotal(res.total);
  }, [q, status, page, pageSize]);

  useEffect(() => {
    loadData().catch(() => toast.error('Failed to load plan orders'));
  }, [loadData]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <ShoppingBag className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            <span>Plan Orders</span>
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Review pending plan purchases, approve manual TrxIDs, reject with reason, or refund to credit.
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          leftIcon={<Download className="h-4 w-4" />}
          onClick={() => {
            downloadCsv(
              'paynest-plan-orders.csv',
              ['Order ID', 'Invoice', 'User', 'Plan', 'Coupon', 'Subtotal', 'Discount', 'Tax', 'Credit', 'Amount BDT', 'Method', 'TrxID', 'Status', 'Date'],
              items.map((o) => [
                o.id,
                o.invoicePublicId ?? '',
                o.userName,
                o.planName,
                o.couponCode ?? '',
                o.subtotalBdt ?? o.amountBdt,
                o.discountBdt ?? 0,
                o.taxBdt ?? 0,
                o.creditUsedBdt ?? 0,
                o.amountBdt,
                o.method,
                o.trxId,
                o.status,
                formatShortDate(o.createdAt),
              ]),
            );
            toast.success('Orders exported');
          }}
        >
          Export CSV
        </Button>
      </div>

      <Card padding="md">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input placeholder="Search user, TrxID, coupon, invoice..." leftIcon={<Search className="h-4 w-4" />} value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
          <Select
            value={status}
            onChange={(e) => { setStatus(e.target.value); setPage(1); }}
            options={[
              { value: '', label: 'All Statuses' },
              { value: 'pending', label: 'Pending' },
              { value: 'awaiting_verification', label: 'Awaiting Verification' },
              { value: 'paid', label: 'Paid' },
              { value: 'approved', label: 'Approved' },
              { value: 'rejected', label: 'Rejected' },
              { value: 'refunded', label: 'Refunded' },
            ]}
          />
        </div>
      </Card>

      <Card padding="none">
        <TableWrap>
          <thead>
            <tr>
              <Th>Order / Invoice</Th>
              <Th>Merchant</Th>
              <Th>Plan</Th>
              <Th>Method / TrxID</Th>
              <Th>Amount</Th>
              <Th>Status</Th>
              <Th>Actions</Th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <Td colSpan={7} className="text-center py-8 text-slate-400">No plan orders found.</Td>
              </tr>
            ) : (
              items.map((o) => (
                <tr key={o.id}>
                  <Td className="text-xs">
                    <p className="font-mono font-bold text-slate-900 dark:text-white">{o.invoicePublicId ?? o.id}</p>
                    <p className="text-slate-400">{formatShortDate(o.createdAt)}</p>
                  </Td>
                  <Td>
                    <Link to={`/admin/users/${o.userId}`} className="font-bold text-slate-900 dark:text-white hover:text-indigo-600">{o.userName}</Link>
                    <p className="text-xs text-slate-400">{o.userEmail}</p>
                  </Td>
                  <Td>
                    <p className="font-semibold">{o.planName}</p>
                    {o.couponCode && <Badge tone="purple">{o.couponCode}</Badge>}
                  </Td>
                  <Td className="text-xs">
                    <span className="uppercase font-bold">{o.method}</span> · <span className="font-mono">{o.trxId}</span>
                  </Td>
                  <Td className="font-bold tabular-nums">{formatBdt(o.amountBdt)}</Td>
                  <Td><Badge tone={orderTone(o.status)} className="capitalize">{o.status.replace('_', ' ')}</Badge></Td>
                  <Td>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button size="sm" variant="outline" leftIcon={<Eye className="h-3.5 w-3.5" />} onClick={() => setDetail(o)}>
                        Details
                      </Button>
                      {canReview && (o.status === 'pending' || o.status === 'awaiting_verification') && (
                        <>
                          <Button
                            size="sm"
                            leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                            onClick={async () => {
                              if (!user) return;
                              await api.adminApprovePlanOrder(o.id, user.name);
                              toast.success(`Approved ${o.invoicePublicId ?? o.id}`);
                              loadData();
                            }}
                          >
                            Approve
                          </Button>
                          <Button size="sm" variant="danger" leftIcon={<XCircle className="h-3.5 w-3.5" />} onClick={() => { setRejectReason('TrxID not matched'); setRejectTarget(o); }}>
                            Reject
                          </Button>
                        </>
                      )}
                      {canReview && (o.status === 'paid' || o.status === 'approved') && o.amountBdt > 0 && (
                        <Button size="sm" variant="secondary" leftIcon={<RotateCcw className="h-3.5 w-3.5" />} onClick={() => setRefundTarget(o)}>
                          Refund
                        </Button>
                      )}
                    </div>
                  </Td>
                </tr>
              ))
            )}
          </tbody>
        </TableWrap>
      </Card>

      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>Page {page} of {totalPages} · {total} total</span>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      </div>

      {/* Order Detail Modal */}
      <Modal open={detail !== null} onClose={() => setDetail(null)} title={`Order · ${detail?.invoicePublicId ?? detail?.id ?? ''}`} maxWidth="md">
        {detail && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div><span className="text-slate-400">Merchant</span><p className="font-bold">{detail.userName}</p></div>
              <div><span className="text-slate-400">Plan</span><p className="font-bold">{detail.planName}</p></div>
              <div><span className="text-slate-400">Method</span><p className="font-bold uppercase">{detail.method}</p></div>
              <div><span className="text-slate-400">TrxID</span><p className="font-mono font-bold">{detail.trxId}</p></div>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 space-y-1.5 text-xs">
              <div className="flex justify-between"><span>Subtotal</span><span>{formatBdt(detail.subtotalBdt ?? detail.amountBdt)}</span></div>
              <div className="flex justify-between text-emerald-600"><span>Discount {detail.couponCode ? `(${detail.couponCode})` : ''}</span><span>-{formatBdt(detail.discountBdt ?? 0)}</span></div>
              <div className="flex justify-between"><span>Tax / VAT</span><span>{formatBdt(detail.taxBdt ?? 0)}</span></div>
              <div className="flex justify-between text-indigo-600"><span>Credit Used</span><span>-{formatBdt(detail.creditUsedBdt ?? 0)}</span></div>
              <div className="flex justify-between font-extrabold text-sm pt-2 border-t border-slate-200 dark:border-slate-700">
                <span>Total Due</span><span>{formatBdt(detail.amountBdt)}</span>
              </div>
            </div>
            {detail.rejectReason && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
                <strong>Reason:</strong> {detail.rejectReason}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => toast.success(`Receipt resent to ${detail.userEmail ?? detail.userName}`)}>
                Resend Receipt
              </Button>
              <Button size="sm" onClick={() => setDetail(null)}>Close</Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Reject Reason Modal */}
      <Modal open={rejectTarget !== null} onClose={() => setRejectTarget(null)} title="Reject Plan Order" maxWidth="sm">
        <div className="space-y-4">
          <Input label="Rejection Reason" value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} required />
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setRejectTarget(null)}>Cancel</Button>
            <Button
              variant="danger"
              size="sm"
              onClick={async () => {
                if (!user || !rejectTarget) return;
                await api.adminRejectPlanOrder(rejectTarget.id, rejectReason, user.name);
                toast.success('Order rejected');
                setRejectTarget(null);
                loadData();
              }}
            >
              Confirm Reject
            </Button>
          </div>
        </div>
      </Modal>

      <ConfirmModal
        open={refundTarget !== null}
        onClose={() => setRefundTarget(null)}
        title="Refund order to merchant credit?"
        description={`This will mark ${refundTarget?.invoicePublicId ?? refundTarget?.id} as refunded and credit ${formatBdt(refundTarget?.amountBdt ?? 0)} to ${refundTarget?.userName}'s wallet balance.`}
        confirmLabel="Issue Refund Credit"
        destructive
        onConfirm={async () => {
          if (!user || !refundTarget) return;
          await api.adminRefundPlanOrder(refundTarget.id, 'Refunded by admin to wallet credit', user.name);
          toast.success('Order refunded to wallet credit');
          setRefundTarget(null);
          loadData();
        }}
      />
    </div>
  );
}
