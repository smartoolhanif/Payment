import React, { useCallback, useEffect, useState } from 'react';
import { FlaskConical, Pencil, Plus } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button, Card, Input, Modal, Select, Toggle } from '../../components/ui';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { ParserRule, PaymentMethod } from '../../types';
import { parseSmsWithRules } from '../../utils/smsParser';

export function AdminParserRulesPage() {
  const user = useAppStore((s) => s.user);
  const [rules, setRules] = useState<ParserRule[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);

  const [form, setForm] = useState({
    id: '',
    name: '',
    method: 'bkash' as PaymentMethod,
    senderWhitelist: 'bKash',
    pattern: '',
    sampleSms: '',
    active: true,
  });

  const loadData = useCallback(async () => {
    setRules(await api.getParserRules());
  }, []);

  useEffect(() => {
    loadData().catch(() => {});
  }, [loadData]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    await api.adminSaveParserRule(
      {
        id: form.id || undefined,
        name: form.name,
        method: form.method,
        senderWhitelist: form.senderWhitelist.split(',').map((s) => s.trim()).filter(Boolean),
        pattern: form.pattern,
        sampleSms: form.sampleSms,
        active: form.active,
      },
      user.name,
    );
    toast.success('Parser rule saved (version bumped)');
    setModalOpen(false);
    loadData();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Parser Rules & Whitelist</h1>
          <p className="text-sm text-slate-500">Edit SMS regex rules and sender whitelists without redeploying.</p>
        </div>
        <Button
          size="md"
          leftIcon={<Plus className="h-4 w-4" />}
          onClick={() => {
            setForm({ id: '', name: '', method: 'bkash', senderWhitelist: 'bKash', pattern: '', sampleSms: '', active: true });
            setTestResult(null);
            setModalOpen(true);
          }}
        >
          Add Rule
        </Button>
      </div>

      <div className="space-y-4">
        {rules.map((r) => (
          <Card key={r.id} padding="md" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">{r.name}</h2>
                <Badge tone="blue" className="uppercase">{r.method}</Badge>
                <Badge tone="neutral">v{r.version}</Badge>
                <Badge tone={r.active ? 'green' : 'neutral'}>{r.active ? 'Active' : 'Disabled'}</Badge>
              </div>
              <div className="flex items-center gap-2">
                <Toggle
                  size="sm"
                  checked={r.active}
                  onChange={async (checked) => {
                    if (!user) return;
                    await api.adminSaveParserRule({ ...r, active: checked }, user.name);
                    toast.success(checked ? 'Rule enabled' : 'Rule disabled');
                    loadData();
                  }}
                />
                <Button
                  size="sm"
                  variant="outline"
                  leftIcon={<Pencil className="h-3.5 w-3.5" />}
                  onClick={() => {
                    setForm({
                      id: r.id,
                      name: r.name,
                      method: r.method,
                      senderWhitelist: r.senderWhitelist.join(', '),
                      pattern: r.pattern,
                      sampleSms: r.sampleSms,
                      active: r.active,
                    });
                    setTestResult(null);
                    setModalOpen(true);
                  }}
                >
                  Edit
                </Button>
              </div>
            </div>
            <p className="text-xs text-slate-500">
              Sender whitelist: <span className="font-mono font-bold text-slate-700 dark:text-slate-200">{r.senderWhitelist.join(', ')}</span>
            </p>
            <code className="block p-3 rounded-xl bg-slate-900 text-cyan-200 text-xs overflow-x-auto font-mono">
              /{r.pattern}/{r.flags}
            </code>
          </Card>
        ))}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={form.id ? 'Edit Parser Rule' : 'New Parser Rule'} maxWidth="lg">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Rule Name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required />
            <Select
              label="Method"
              value={form.method}
              onChange={(e) => setForm((f) => ({ ...f, method: e.target.value as PaymentMethod }))}
              options={[
                { value: 'bkash', label: 'bKash' },
                { value: 'nagad', label: 'Nagad' },
                { value: 'rocket', label: 'Rocket' },
                { value: 'upay', label: 'Upay' },
              ]}
            />
          </div>
          <Input label="Sender Whitelist (comma-separated)" value={form.senderWhitelist} onChange={(e) => setForm((f) => ({ ...f, senderWhitelist: e.target.value }))} />
          <div>
            <label className="block text-sm font-medium mb-1.5">Regex Pattern</label>
            <textarea
              rows={2}
              value={form.pattern}
              onChange={(e) => setForm((f) => ({ ...f, pattern: e.target.value }))}
              className="w-full p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1.5">Sample SMS for Testing</label>
            <textarea
              rows={2}
              value={form.sampleSms}
              onChange={(e) => setForm((f) => ({ ...f, sampleSms: e.target.value }))}
              className="w-full p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs"
            />
          </div>
          {testResult && (
            <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-mono whitespace-pre-wrap">
              {testResult}
            </div>
          )}
          <div className="flex items-center justify-between gap-2 pt-2">
            <Button
              variant="secondary"
              size="md"
              leftIcon={<FlaskConical className="h-4 w-4" />}
              onClick={() => {
                const tempRule: ParserRule = {
                  id: 'tmp',
                  method: form.method,
                  name: form.name || 'Draft',
                  senderWhitelist: form.senderWhitelist.split(',').map((s) => s.trim()),
                  pattern: form.pattern,
                  flags: 'i',
                  groups: { amount: 1, counterparty: 2, balance: 3, trxId: 4 },
                  sampleSms: form.sampleSms,
                  version: 1,
                  active: true,
                  updatedAt: '',
                };
                const res = parseSmsWithRules(form.sampleSms, tempRule.senderWhitelist[0] ?? '', form.method, [tempRule]);
                setTestResult(JSON.stringify({ senderValid: res.senderValid, amount: res.amount, trxId: res.trxId, counterparty: res.counterparty, errors: res.errors }, null, 2));
              }}
            >
              Test Pattern
            </Button>
            <div className="flex gap-2">
              <Button variant="outline" size="md" onClick={() => setModalOpen(false)}>Cancel</Button>
              <Button type="submit" size="md">Save Rule</Button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
