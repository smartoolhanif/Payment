import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, CheckCircle2, Eye, History, RotateCcw, Save } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button, Card, ConfirmModal, Input, Toggle } from '../../components/ui';
import { userHasPermission } from '../../config/permissions';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { SiteContentData, SiteContentRevision } from '../../types';
import { formatDateTime } from '../../utils/format';

const SECTION_LABELS: Record<string, string> = {
  hero: 'Hero Banner',
  features: 'Core Features',
  pricing: 'Pricing & Plans',
  testimonials: 'Merchant Testimonials',
  faq: 'FAQ Accordion',
  cta: 'Bottom Call-to-Action',
};

const EMPTY_CONTENT: SiteContentData = {
  heroBadgeEn: '',
  heroBadgeBn: '',
  heroTitleEn: '',
  heroTitleBn: '',
  heroSubtitleEn: '',
  heroSubtitleBn: '',
  heroCtaEn: '',
  heroCtaBn: '',
  showPricingSection: true,
  showFaqSection: true,
  showTestimonialsSection: true,
  sectionOrder: ['hero', 'features', 'pricing', 'testimonials', 'faq', 'cta'],
  footerNoteEn: '',
  footerNoteBn: '',
};

export function AdminContentCmsPage() {
  const user = useAppStore((s) => s.user);
  const canEdit = userHasPermission(user, 'content.edit');

  const [revisions, setRevisions] = useState<SiteContentRevision[]>([]);
  const [draft, setDraft] = useState<SiteContentData>(EMPTY_CONTENT);
  const [note, setNote] = useState('');
  const [previewLang, setPreviewLang] = useState<'en' | 'bn'>('en');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState<SiteContentRevision | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const list = await api.adminGetContentRevisions();
      setRevisions(list);
      if (list[0]) {
        setDraft({
          ...EMPTY_CONTENT,
          ...list[0].data,
          sectionOrder: list[0].data.sectionOrder?.length
            ? [...list[0].data.sectionOrder]
            : [...EMPTY_CONTENT.sectionOrder],
        });
      }
    } catch {
      toast.error('Failed to load site content revisions');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const moveSection = (index: number, direction: -1 | 1) => {
    const next = [...draft.sectionOrder];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setDraft((d) => ({ ...d, sectionOrder: next }));
  };

  const handlePublish = async () => {
    if (!canEdit) return;
    if (!draft.heroTitleEn.trim()) {
      toast.error('English hero title is required');
      return;
    }
    setSaving(true);
    try {
      const rev = await api.adminSaveContent(draft, note.trim() || 'Content update', user?.name ?? 'Admin');
      setRevisions((prev) => [rev, ...prev]);
      setNote('');
      toast.success(`Published revision v${rev.version}`);
    } catch {
      toast.error('Could not publish content');
    } finally {
      setSaving(false);
    }
  };

  const handleRestore = async () => {
    if (!restoreTarget) return;
    setSaving(true);
    try {
      const rev = await api.adminSaveContent(
        restoreTarget.data,
        `Restored from v${restoreTarget.version}`,
        user?.name ?? 'Admin',
      );
      setDraft({
        ...EMPTY_CONTENT,
        ...rev.data,
        sectionOrder: rev.data.sectionOrder?.length ? [...rev.data.sectionOrder] : [...EMPTY_CONTENT.sectionOrder],
      });
      setRevisions((prev) => [rev, ...prev]);
      toast.success(`Restored v${restoreTarget.version} as v${rev.version}`);
      setRestoreTarget(null);
    } catch {
      toast.error('Failed to restore revision');
    } finally {
      setSaving(false);
    }
  };

  const currentVersion = revisions[0]?.version ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Pages &amp; Content CMS</h1>
            {currentVersion > 0 && <Badge tone="purple">v{currentVersion}</Badge>}
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Edit bilingual landing page copy, control section visibility and order, and manage versioned revisions.
          </p>
        </div>
        {canEdit && (
          <Button size="md" loading={saving} onClick={handlePublish} leftIcon={<Save className="h-4 w-4" />}>
            Publish Version
          </Button>
        )}
      </div>

      {loading ? (
        <Card className="p-10 text-center text-sm text-slate-500">Loading content revisions...</Card>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
          {/* Left 2 Columns: Editors */}
          <div className="xl:col-span-2 space-y-6">
            <Card className="p-5 sm:p-6 space-y-5">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Hero Banner Copy (EN / BN)</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input
                  label="Hero Badge (English)"
                  value={draft.heroBadgeEn}
                  onChange={(e) => setDraft({ ...draft, heroBadgeEn: e.target.value })}
                  disabled={!canEdit}
                />
                <Input
                  label="Hero Badge (Bangla)"
                  value={draft.heroBadgeBn}
                  onChange={(e) => setDraft({ ...draft, heroBadgeBn: e.target.value })}
                  disabled={!canEdit}
                />
                <Input
                  label="Hero Headline (English)"
                  value={draft.heroTitleEn}
                  onChange={(e) => setDraft({ ...draft, heroTitleEn: e.target.value })}
                  disabled={!canEdit}
                />
                <Input
                  label="Hero Headline (Bangla)"
                  value={draft.heroTitleBn}
                  onChange={(e) => setDraft({ ...draft, heroTitleBn: e.target.value })}
                  disabled={!canEdit}
                />
                <div className="w-full">
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                    Hero Subtitle (English)
                  </label>
                  <textarea
                    rows={3}
                    value={draft.heroSubtitleEn}
                    onChange={(e) => setDraft({ ...draft, heroSubtitleEn: e.target.value })}
                    disabled={!canEdit}
                    className="w-full rounded-2xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 px-4 py-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-4 focus:border-blue-500 focus:ring-blue-500/15 disabled:opacity-60"
                  />
                </div>
                <div className="w-full">
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                    Hero Subtitle (Bangla)
                  </label>
                  <textarea
                    rows={3}
                    value={draft.heroSubtitleBn}
                    onChange={(e) => setDraft({ ...draft, heroSubtitleBn: e.target.value })}
                    disabled={!canEdit}
                    className="w-full rounded-2xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 px-4 py-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-4 focus:border-blue-500 focus:ring-blue-500/15 disabled:opacity-60"
                  />
                </div>
                <Input
                  label="Primary CTA Label (English)"
                  value={draft.heroCtaEn}
                  onChange={(e) => setDraft({ ...draft, heroCtaEn: e.target.value })}
                  disabled={!canEdit}
                />
                <Input
                  label="Primary CTA Label (Bangla)"
                  value={draft.heroCtaBn}
                  onChange={(e) => setDraft({ ...draft, heroCtaBn: e.target.value })}
                  disabled={!canEdit}
                />
              </div>
            </Card>

            <Card className="p-5 sm:p-6 space-y-5">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Section Visibility &amp; Order</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
                <Toggle
                  checked={draft.showPricingSection}
                  onChange={(checked) => setDraft({ ...draft, showPricingSection: checked })}
                  label="Show Pricing"
                  disabled={!canEdit}
                />
                <Toggle
                  checked={draft.showTestimonialsSection}
                  onChange={(checked) => setDraft({ ...draft, showTestimonialsSection: checked })}
                  label="Show Testimonials"
                  disabled={!canEdit}
                />
                <Toggle
                  checked={draft.showFaqSection}
                  onChange={(checked) => setDraft({ ...draft, showFaqSection: checked })}
                  label="Show FAQ"
                  disabled={!canEdit}
                />
              </div>

              <div className="space-y-2">
                {draft.sectionOrder.map((key, idx) => {
                  const hidden =
                    (key === 'pricing' && !draft.showPricingSection) ||
                    (key === 'faq' && !draft.showFaqSection) ||
                    (key === 'testimonials' && !draft.showTestimonialsSection);
                  return (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="h-6 w-6 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 text-xs font-bold flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {SECTION_LABELS[key] ?? key}
                        </span>
                        {hidden && <Badge tone="neutral">Hidden</Badge>}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={!canEdit || idx === 0}
                          onClick={() => moveSection(idx, -1)}
                          className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                          aria-label={`Move ${key} up`}
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={!canEdit || idx === draft.sectionOrder.length - 1}
                          onClick={() => moveSection(idx, 1)}
                          className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                          aria-label={`Move ${key} down`}
                        >
                          <ArrowDown className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>

            <Card className="p-5 sm:p-6 space-y-4">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Footer Copy &amp; Release Note</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input
                  label="Footer Note (English)"
                  value={draft.footerNoteEn}
                  onChange={(e) => setDraft({ ...draft, footerNoteEn: e.target.value })}
                  disabled={!canEdit}
                />
                <Input
                  label="Footer Note (Bangla)"
                  value={draft.footerNoteBn}
                  onChange={(e) => setDraft({ ...draft, footerNoteBn: e.target.value })}
                  disabled={!canEdit}
                />
              </div>
              {canEdit && (
                <div className="pt-2 flex flex-col sm:flex-row gap-3 items-end">
                  <Input
                    label="Revision Note"
                    placeholder="e.g. Updated Eid campaign hero copy"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                  <Button size="md" loading={saving} onClick={handlePublish} leftIcon={<CheckCircle2 className="h-4 w-4" />}>
                    Save &amp; Publish
                  </Button>
                </div>
              )}
            </Card>
          </div>

          {/* Right Column: Live Preview & Revision History */}
          <div className="space-y-6">
            <Card className="p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Eye className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">Live Hero Preview</h2>
                </div>
                <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setPreviewLang('en')}
                    className={`px-2.5 py-1 rounded-lg cursor-pointer transition ${
                      previewLang === 'en' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500'
                    }`}
                  >
                    EN
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewLang('bn')}
                    className={`px-2.5 py-1 rounded-lg cursor-pointer transition ${
                      previewLang === 'bn' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500'
                    }`}
                  >
                    BN
                  </button>
                </div>
              </div>

              <div className="rounded-2xl bg-gradient-to-br from-[#16143b] via-indigo-950 to-slate-900 p-5 text-white space-y-3">
                <span className="inline-block px-2.5 py-1 rounded-md bg-indigo-500/25 border border-indigo-400/30 text-[11px] font-semibold text-indigo-200">
                  {previewLang === 'en' ? draft.heroBadgeEn || 'Badge text' : draft.heroBadgeBn || 'ব্যাজ টেক্সট'}
                </span>
                <h3 className="text-lg font-extrabold leading-snug">
                  {previewLang === 'en' ? draft.heroTitleEn || 'Hero Headline' : draft.heroTitleBn || 'শিরোনাম'}
                </h3>
                <p className="text-xs text-indigo-100/80 leading-relaxed">
                  {previewLang === 'en' ? draft.heroSubtitleEn || 'Hero subtitle copy' : draft.heroSubtitleBn || 'সাবটাইটেল'}
                </p>
                <div className="pt-1">
                  <span className="inline-flex items-center px-3.5 py-2 rounded-xl bg-blue-600 text-xs font-bold">
                    {previewLang === 'en' ? draft.heroCtaEn || 'Get Started' : draft.heroCtaBn || 'শুরু করুন'}
                  </span>
                </div>
                <div className="pt-3 border-t border-white/10 text-[10px] text-indigo-200/70">
                  {previewLang === 'en' ? draft.footerNoteEn || 'Footer note' : draft.footerNoteBn || 'ফুটার নোট'}
                </div>
              </div>
            </Card>

            <Card className="p-5 space-y-4">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-slate-500" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Revision History</h2>
              </div>
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                {revisions.map((rev, idx) => (
                  <div
                    key={rev.id}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold text-indigo-600 dark:text-indigo-400">
                          v{rev.version}
                        </span>
                        {idx === 0 && <Badge tone="green">Live</Badge>}
                      </div>
                      {idx > 0 && canEdit && (
                        <button
                          type="button"
                          onClick={() => setRestoreTarget(rev)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Restore
                        </button>
                      )}
                    </div>
                    <p className="text-xs font-medium text-slate-800 dark:text-slate-200">{rev.note}</p>
                    <p className="text-[11px] text-slate-500">
                      {rev.updatedBy} · {formatDateTime(rev.createdAt)}
                    </p>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(restoreTarget)}
        onClose={() => setRestoreTarget(null)}
        onConfirm={handleRestore}
        loading={saving}
        title={`Restore revision v${restoreTarget?.version ?? ''}?`}
        description="This publishes the selected revision as a new live version without deleting newer history."
        confirmLabel="Restore & Publish"
      />
    </div>
  );
}
