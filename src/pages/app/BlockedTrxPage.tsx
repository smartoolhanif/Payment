import React, { useCallback, useEffect, useState } from 'react';
import { Ban, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  Badge,
  Button,
  Card,
  ConfirmModal,
  EmptyState,
  Input,
  Modal,
  TableWrap,
  Td,
  Th,
} from '../../components/ui';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { BlockedTrx } from '../../types';
import { formatShortDate } from '../../utils/format';

export function BlockedTrxPage() {
  const user = useAppStore((s) => s.user);
  const [items, setItems] = useState<BlockedTrx[]>([]);
  const [addOpen, setAddOpen] = useState(false);
  const [bulkMode, setBulkMode] = useState(false);
  const [trxInput, setTrxInput] = useState('');
  const [reason, setReason] = useState('');
  const [removeTarget, setRemoveTarget] = useState<BlockedTrx | null>(null);

  const loadData = useCallback(async () => {
    if (!user) return;
    setItems(await api.getBlockedTrx(user.id));
  }, [user]);

  useEffect(() => {
    loadData().catch(() => {});
  }, [loadData]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !trxInput.trim()) return;
    const ids = bulkMode
      ? trxInput.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean)
      : [trxInput.trim()];
    const added = await api.addBlockedTrx(
      user.id,
      user.name,
      ids.map((trxId) => ({ trxId, reason })),
    );
    toast.success(`Blocked ${added.length} TrxID(s)`);
    setTrxInput('');
    setReason('');
    setAddOpen(false);
    loadData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">Blocked TrxID</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            A blocked TrxID can never complete any payment on your account.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            size="md"
            variant="outline"
            onClick={() => {
              setBulkMode(true);
              setAddOpen(true);
            }}
          >
            Bulk Add
          </Button>
          <Button
            size="md"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => {
              setBulkMode(false);
              setAddOpen(true);
            }}
          >
            Block TrxID
          </Button>
        </div>
      </div>

      <Card padding="none">
        {items.length === 0 ? (
          <EmptyState
            icon={<Ban className="h-6 w-6" />}
            title="No blocked TrxIDs"
            description="Block suspicious or disputed transaction IDs to prevent reuse."
          />
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <Th>TrxID</Th>
                <Th>Reason</Th>
                <Th>Scope</Th>
                <Th>Added By</Th>
                <Th>Date</Th>
                <Th>Action</Th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <Td className="font-mono font-bold text-rose-600 dark:text-rose-400">{item.trxId}</Td>
                  <Td className="text-sm">{item.reason}</Td>
                  <Td>
                    <Badge tone={item.scope === 'global' ? 'purple' : 'neutral'} className="capitalize">
                      {item.scope}
                    </Badge>
                  </Td>
                  <Td className="text-xs">{item.addedBy}</Td>
                  <Td className="text-xs text-slate-500">{formatShortDate(item.createdAt)}</Td>
                  <Td>
                    {item.scope === 'merchant' ? (
                      <Button
                        size="sm"
                        variant="outline"
                        leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                        onClick={() => setRemoveTarget(item)}
                      >
                        Unblock
                      </Button>
                    ) : (
                      <span className="text-xs text-slate-400">Managed by Admin</span>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Card>

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title={bulkMode ? 'Bulk Block TrxIDs' : 'Block Single TrxID'}
        maxWidth="sm"
      >
        <form onSubmit={handleAdd} className="space-y-4">
          {bulkMode ? (
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                TrxIDs (one per line or comma-separated)
              </label>
              <textarea
                rows={4}
                value={trxInput}
                onChange={(e) => setTrxInput(e.target.value)}
                placeholder={'BK12345678\nNG87654321'}
                className="w-full p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-sm"
                required
              />
            </div>
          ) : (
            <Input
              label="TrxID"
              placeholder="e.g. BK49003973"
              value={trxInput}
              onChange={(e) => setTrxInput(e.target.value.toUpperCase())}
              required
            />
          )}
          <Input
            label="Reason"
            placeholder="Disputed payment / fraud attempt"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="md" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" size="md">
              Block Now
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        onConfirm={async () => {
          if (!removeTarget || !user) return;
          await api.removeBlockedTrx(removeTarget.id, user.name);
          toast.success(`${removeTarget.trxId} unblocked`);
          setRemoveTarget(null);
          loadData();
        }}
        title="Unblock TrxID?"
        description={`${removeTarget?.trxId} will be allowed to verify future payments again.`}
        confirmLabel="Unblock"
      />
    </div>
  );
}
