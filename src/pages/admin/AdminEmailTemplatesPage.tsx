import { useEffect, useMemo, useState } from 'react';
import { Code2, Eye, MailCheck, Save } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button, Card, Input, Modal } from '../../components/ui';
import { userHasPermission } from '../../config/permissions';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { EmailTemplateItem } from '../../types';
import { formatDateTime } from '../../utils/format';

export function AdminEmailTemplatesPage() {
  const user = useAppStore((s) => s.user);
  const canManage = userHasPermission(user, 'templates.manage');

  const [templates, setTemplates] = useState<EmailTemplateItem[]>([]);
  const [selectedKey, setSelectedKey] = useState<string>('');
  const [draft, setDraft] = useState<EmailTemplateItem | null>(null);
  const [previewMode, setPreviewMode] = useState<'html' | 'text'>('html');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [testModalOpen, setTestModalOpen] = useState(false);
  const [testEmail, setTestEmail] = useState(user?.email ?? 'admin@demo.com');
  const [testing, setTesting] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const list = await api.adminGetEmailTemplates();
      setTemplates(list);
      if (list[0]) {
        setSelectedKey(list[0].key);
        setDraft({ ...list[0] });
      }
    } catch {
      toast.error('Failed to load email templates');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const selectTemplate = (tpl: EmailTemplateItem) => {
    setSelectedKey(tpl.key);
    setDraft({ ...tpl });
  };

  const insertVariable = (v: string) => {
    if (!draft || !canManage) return;
    setDraft({
      ...draft,
      htmlBody: `${draft.htmlBody} {{${v}}}`,
      textBody: `${draft.textBody} {{${v}}}`,
    });
  };

  const handleSave = async () => {
    if (!draft || !canManage) return;
    setSaving(true);
    try {
      const updated = await api.adminSaveEmailTemplate(draft, user?.name ?? 'Admin');
      setTemplates((prev) => prev.map((t) => (t.key === updated.key ? updated : t)));
      setDraft({ ...updated });
      toast.success(`Saved template "${updated.name}"`);
    } catch {
      toast.error('Could not save template');
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async () => {
    if (!testEmail.trim()) {
      toast.error('Enter a recipient email');
      return;
    }
    setTesting(true);
    try {
      const res = await api.adminTestSmtp(testEmail.trim(), user?.name ?? 'Admin');
      if (res.ok) toast.success(res.message);
      else toast.error(res.message);
      setTestModalOpen(false);
    } catch {
      toast.error('Test email failed');
    } finally {
      setTesting(false);
    }
  };

  const sampleDoc = useMemo(() => {
    if (!draft) return '';
    const filled = draft.htmlBody
      .replace(/\{\{name\}\}/g, 'Rahim Uddin')
      .replace(/\{\{plan\}\}/g, 'Pro Monthly')
      .replace(/\{\{amount\}\}/g, '৳990')
      .replace(/\{\{invoice_id\}\}/g, 'PINV-2026-1042')
      .replace(/\{\{expiry\}\}/g, '2027-01-19')
      .replace(/\{\{otp\}\}/g, '482910')
      .replace(/\{\{device\}\}/g, 'Samsung A54 (SIM-1)');
    return `<!doctype html><html><head><meta charset="utf-8" /><style>body{font-family:system-ui,-apple-system,sans-serif;padding:20px;color:#0f172a;background:#f8fafc;line-height:1.6;margin:0}h1,h2,h3{color:#1e1b4b}a{color:#2563eb}.card{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:20px}</style></head><body><div class="card">${filled}</div></body></html>`;
  }, [draft]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Email Templates</h1>
          <p className="text-sm text-slate-500 mt-1">
            Customize transactional emails, insert dynamic placeholders, preview safely in sandbox mode, and send tests.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="md"
            leftIcon={<MailCheck className="h-4 w-4" />}
            onClick={() => setTestModalOpen(true)}
          >
            Send Test
          </Button>
          {canManage && draft && (
            <Button size="md" loading={saving} leftIcon={<Save className="h-4 w-4" />} onClick={handleSave}>
              Save Template
            </Button>
          )}
        </div>
      </div>

      {loading ? (
        <Card className="p-10 text-center text-sm text-slate-500">Loading templates...</Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
          {/* Sidebar list of templates */}
          <Card className="p-3 space-y-1">
            <p className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              System Templates ({templates.length})
            </p>
            {templates.map((tpl) => {
              const active = tpl.key === selectedKey;
              return (
                <button
                  key={tpl.key}
                  type="button"
                  onClick={() => selectTemplate(tpl)}
                  className={`w-full text-left px-3 py-2.5 rounded-xl transition cursor-pointer ${
                    active
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <p className="text-xs font-bold truncate">{tpl.name}</p>
                  <p className={`text-[10px] font-mono truncate mt-0.5 ${active ? 'text-indigo-100' : 'text-slate-400'}`}>
                    {tpl.key}
                  </p>
                </button>
              );
            })}
          </Card>

          {/* Editor + Preview */}
          {draft && (
            <div className="lg:col-span-3 space-y-6">
              <Card className="p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">{draft.name}</h2>
                    <p className="text-[11px] text-slate-500">Last updated {formatDateTime(draft.updatedAt)}</p>
                  </div>
                  <Badge tone="purple">{draft.key}</Badge>
                </div>

                <Input
                  label="Email Subject"
                  value={draft.subject}
                  onChange={(e) => setDraft({ ...draft, subject: e.target.value })}
                  disabled={!canManage}
                />

                {draft.variables.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Available Variables (click to append)
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {draft.variables.map((v) => (
                        <button
                          key={v}
                          type="button"
                          disabled={!canManage}
                          onClick={() => insertVariable(v)}
                          className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-mono text-[11px] font-semibold hover:bg-indigo-100 disabled:opacity-50 cursor-pointer"
                        >
                          {`{{${v}}}`}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                  <div>
                    <label className="flex items-center gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                      <Code2 className="h-4 w-4 text-slate-400" />
                      HTML Body
                    </label>
                    <textarea
                      rows={10}
                      value={draft.htmlBody}
                      onChange={(e) => setDraft({ ...draft, htmlBody: e.target.value })}
                      disabled={!canManage}
                      className="w-full font-mono text-xs rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-4 py-3 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-4 focus:border-blue-500 focus:ring-blue-500/15 disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                      Plain-Text Fallback
                    </label>
                    <textarea
                      rows={10}
                      value={draft.textBody}
                      onChange={(e) => setDraft({ ...draft, textBody: e.target.value })}
                      disabled={!canManage}
                      className="w-full font-mono text-xs rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-4 py-3 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-4 focus:border-blue-500 focus:ring-blue-500/15 disabled:opacity-60"
                    />
                  </div>
                </div>
              </Card>

              <Card className="p-5 sm:p-6 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Eye className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">Sandboxed Preview</h3>
                  </div>
                  <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setPreviewMode('html')}
                      className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                        previewMode === 'html' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500'
                      }`}
                    >
                      HTML
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewMode('text')}
                      className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                        previewMode === 'text' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500'
                      }`}
                    >
                      Plain Text
                    </button>
                  </div>
                </div>

                {previewMode === 'html' ? (
                  <iframe
                    title="Email template preview"
                    sandbox=""
                    srcDoc={sampleDoc}
                    className="w-full h-64 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50"
                  />
                ) : (
                  <pre className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                    {draft.textBody}
                  </pre>
                )}
              </Card>
            </div>
          )}
        </div>
      )}

      <Modal open={testModalOpen} onClose={() => setTestModalOpen(false)} title="Send Test Email" maxWidth="sm">
        <div className="space-y-4">
          <p className="text-xs text-slate-500">
            Dispatches a test message through your configured SMTP settings using the sample variables for &ldquo;{draft?.name}&rdquo;.
          </p>
          <Input
            label="Recipient Email"
            type="email"
            value={testEmail}
            onChange={(e) => setTestEmail(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="md" onClick={() => setTestModalOpen(false)}>Cancel</Button>
            <Button size="md" loading={testing} onClick={handleSendTest}>Send Test</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
