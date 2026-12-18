import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button, Card, ConfirmModal, Input, Modal, TableWrap, Td, Th } from '../../components/ui';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { BlockedTrx } from '../../types';
import { formatShortDate } from '../../utils/format';

export function AdminBlockedTrxPage() {
  const user = useAppStore((s) => s.user);
  const [items, setItems] = useState<BlockedTrx[]>([]);
  const [addOpen, setAddOpen] = useState(false);
  const [trxId, setTrxId] = useState('');
  const [reason, setReason] = useState('');
  const [target, setTarget] = useState<BlockedTrx | null>(null);

  const loadData = useCallback(async () => {
    setItems(await api.adminGetAllBlockedTrx());
  }, []);

  useEffect(() => {
    loadData().catch(() => {});
  }, [loadData]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !trxId.trim()) return;
    await api.addBlockedTrx(user.id, user.name, [{ trxId, reason }], 'global');
    toast.success(`Globally blocked ${trxId.toUpperCase()}`);
    setTrxId('');
    setReason('');
    setAddOpen(false);
    loadData();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Global Blocked TrxID</h1>
        <Button size="md" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setAddOpen(true)}>
          Add Global Block
        </Button>
      </div>

      <Card padding="none">
        <TableWrap>
          <thead>
            <tr>
              <Th>TrxID</Th>
              <Th>Scope</Th>
              <Th>Reason</Th>
              <Th>Added By</Th>
              <Th>Date</Th>
              <Th>Action</Th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <Td className="font-mono font-bold text-rose-600">{item.trxId}</Td>
                <Td><Badge tone={item.scope === 'global' ? 'purple' : 'neutral'} className="capitalize">{item.scope}</Badge></Td>
                <Td>{item.reason}</Td>
                <Td className="text-xs">{item.addedBy}</Td>
                <Td className="text-xs text-slate-500">{formatShortDate(item.createdAt)}</Td>
                <Td>
                  <Button size="sm" variant="outline" leftIcon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => setTarget(item)}>
                    Remove
                  </Button>
                </Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      </Card>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Block TrxID Globally" maxWidth="sm">
        <form onSubmit={handleAdd} className="space-y-4">
          <Input label="TrxID" value={trxId} onChange={(e) => setTrxId(e.target.value.toUpperCase())} required />
          <Input label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} required />
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="md" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button type="submit" variant="danger" size="md">Block Globally</Button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(target)}
        onClose={() => setTarget(null)}
        onConfirm={async () => {
          if (!target || !user) return;
          await api.removeBlockedTrx(target.id, user.name);
          toast.success('Block removed');
          setTarget(null);
          loadData();
        }}
        title="Remove blocked TrxID?"
        description={`${target?.trxId} will no longer be blocked.`}
        confirmLabel="Remove"
      />
    </div>
  );
}
