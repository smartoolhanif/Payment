import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, HelpCircle, Pencil, Plus, Quote, Star, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button, Card, ConfirmModal, EmptyState, Input, Modal, Tabs, Toggle } from '../../components/ui';
import { userHasPermission } from '../../config/permissions';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { FaqItem, TestimonialItem } from '../../types';

const EMPTY_FAQ: FaqItem = {
  id: '',
  questionEn: '',
  questionBn: '',
  answerEn: '',
  answerBn: '',
};

const EMPTY_TESTIMONIAL: TestimonialItem = {
  id: '',
  authorName: '',
  roleCompany: '',
  quoteEn: '',
  quoteBn: '',
  rating: 5,
  visible: true,
  sortOrder: 1,
};

export function AdminFaqsPage() {
  const user = useAppStore((s) => s.user);
  const canEdit = userHasPermission(user, 'content.edit');

  const [tab, setTab] = useState('faqs');
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [testimonials, setTestimonials] = useState<TestimonialItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [faqModal, setFaqModal] = useState(false);
  const [faqForm, setFaqForm] = useState<FaqItem>(EMPTY_FAQ);
  const [deleteFaq, setDeleteFaq] = useState<FaqItem | null>(null);

  const [tstModal, setTstModal] = useState(false);
  const [tstForm, setTstForm] = useState<TestimonialItem>(EMPTY_TESTIMONIAL);
  const [deleteTst, setDeleteTst] = useState<TestimonialItem | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const data = await api.adminGetFaqsAndTestimonials();
      setFaqs(data.faqs);
      setTestimonials(data.testimonials);
    } catch {
      toast.error('Failed to load FAQs and testimonials');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSaveFaq = async () => {
    if (!faqForm.questionEn.trim() || !faqForm.answerEn.trim()) {
      toast.error('English question and answer are required');
      return;
    }
    setSaving(true);
    try {
      const updated = await api.adminSaveFaq(
        {
          ...faqForm,
          questionEn: faqForm.questionEn.trim(),
          questionBn: faqForm.questionBn.trim(),
          answerEn: faqForm.answerEn.trim(),
          answerBn: faqForm.answerBn.trim(),
        },
        user?.name ?? 'Admin',
      );
      setFaqs(updated);
      setFaqModal(false);
      toast.success(faqForm.id ? 'FAQ updated' : 'FAQ added');
    } catch {
      toast.error('Failed to save FAQ');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteFaq = async () => {
    if (!deleteFaq) return;
    setSaving(true);
    try {
      setFaqs(await api.adminDeleteFaq(deleteFaq.id, user?.name ?? 'Admin'));
      toast.success('FAQ deleted');
      setDeleteFaq(null);
    } catch {
      toast.error('Failed to delete FAQ');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTestimonial = async () => {
    if (!tstForm.authorName.trim() || !tstForm.quoteEn.trim()) {
      toast.error('Author name and English quote are required');
      return;
    }
    setSaving(true);
    try {
      const updated = await api.adminSaveTestimonial(
        {
          ...tstForm,
          authorName: tstForm.authorName.trim(),
          roleCompany: tstForm.roleCompany.trim(),
          quoteEn: tstForm.quoteEn.trim(),
          quoteBn: tstForm.quoteBn.trim(),
          rating: Math.min(5, Math.max(1, Number(tstForm.rating) || 5)),
        },
        user?.name ?? 'Admin',
      );
      setTestimonials([...updated].sort((a, b) => a.sortOrder - b.sortOrder));
      setTstModal(false);
      toast.success(tstForm.id ? 'Testimonial updated' : 'Testimonial added');
    } catch {
      toast.error('Failed to save testimonial');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTestimonial = async () => {
    if (!deleteTst) return;
    setSaving(true);
    try {
      const updated = await api.adminDeleteTestimonial(deleteTst.id, user?.name ?? 'Admin');
      setTestimonials([...updated].sort((a, b) => a.sortOrder - b.sortOrder));
      toast.success('Testimonial deleted');
      setDeleteTst(null);
    } catch {
      toast.error('Failed to delete testimonial');
    } finally {
      setSaving(false);
    }
  };

  const toggleTestimonialVisibility = async (item: TestimonialItem) => {
    if (!canEdit) return;
    try {
      const updated = await api.adminSaveTestimonial({ ...item, visible: !item.visible }, user?.name ?? 'Admin');
      setTestimonials([...updated].sort((a, b) => a.sortOrder - b.sortOrder));
      toast.success(!item.visible ? 'Testimonial shown' : 'Testimonial hidden');
    } catch {
      toast.error('Could not update visibility');
    }
  };

  const moveTestimonial = async (index: number, direction: -1 | 1) => {
    if (!canEdit) return;
    const swapIdx = index + direction;
    if (swapIdx < 0 || swapIdx >= testimonials.length) return;
    const a = { ...testimonials[index], sortOrder: testimonials[swapIdx].sortOrder };
    const b = { ...testimonials[swapIdx], sortOrder: testimonials[index].sortOrder };
    if (a.sortOrder === b.sortOrder) {
      a.sortOrder = swapIdx + 1;
      b.sortOrder = index + 1;
    }
    try {
      await api.adminSaveTestimonial(a, user?.name ?? 'Admin');
      const updated = await api.adminSaveTestimonial(b, user?.name ?? 'Admin');
      setTestimonials([...updated].sort((x, y) => x.sortOrder - y.sortOrder));
    } catch {
      toast.error('Failed to reorder testimonials');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">FAQ &amp; Testimonials</h1>
          <p className="text-sm text-slate-500 mt-1">
            Manage bilingual FAQ entries and customer proof quotes displayed on the public landing page.
          </p>
        </div>
        {canEdit && (
          <Button
            size="md"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => {
              if (tab === 'faqs') {
                setFaqForm(EMPTY_FAQ);
                setFaqModal(true);
              } else {
                setTstForm({ ...EMPTY_TESTIMONIAL, sortOrder: testimonials.length + 1 });
                setTstModal(true);
              }
            }}
          >
            {tab === 'faqs' ? 'Add FAQ' : 'Add Testimonial'}
          </Button>
        )}
      </div>

      <Tabs
        activeId={tab}
        onChange={setTab}
        tabs={[
          { id: 'faqs', label: `FAQs (${faqs.length})` },
          { id: 'testimonials', label: `Testimonials (${testimonials.length})` },
        ]}
      />

      {loading ? (
        <Card className="p-10 text-center text-sm text-slate-500">Loading content...</Card>
      ) : tab === 'faqs' ? (
        faqs.length === 0 ? (
          <Card className="p-8">
            <EmptyState
              icon={<HelpCircle className="h-6 w-6" />}
              title="No FAQ items"
              description="Add bilingual frequently asked questions for prospective merchants."
            />
          </Card>
        ) : (
          <div className="space-y-3">
            {faqs.map((faq, idx) => (
              <Card key={faq.id} className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="h-6 w-6 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 text-xs font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">{faq.questionEn}</h3>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed pl-8">{faq.answerEn}</p>
                  {faq.questionBn && (
                    <div className="pl-8 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
                      <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">{faq.questionBn}</p>
                      <p className="text-xs text-slate-500">{faq.answerBn}</p>
                    </div>
                  )}
                </div>
                {canEdit && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setFaqForm(faq);
                        setFaqModal(true);
                      }}
                      className="p-2 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      aria-label="Edit FAQ"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteFaq(faq)}
                      className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      aria-label="Delete FAQ"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </Card>
            ))}
          </div>
        )
      ) : testimonials.length === 0 ? (
        <Card className="p-8">
          <EmptyState
            icon={<Quote className="h-6 w-6" />}
            title="No testimonials yet"
            description="Showcase feedback from trusted Bangladesh merchants."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {testimonials.map((item, idx) => (
            <Card key={item.id} className="p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">{item.authorName}</h3>
                    <p className="text-xs text-slate-500">{item.roleCompany}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge tone={item.visible ? 'green' : 'neutral'}>{item.visible ? 'Visible' : 'Hidden'}</Badge>
                  </div>
                </div>

                <div className="flex items-center gap-0.5 text-amber-400">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star
                      key={i}
                      className={`h-3.5 w-3.5 ${i < item.rating ? 'fill-amber-400' : 'text-slate-300 dark:text-slate-700'}`}
                    />
                  ))}
                </div>

                <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">&ldquo;{item.quoteEn}&rdquo;</p>
                {item.quoteBn && (
                  <p className="text-xs text-slate-500 leading-relaxed border-t border-slate-100 dark:border-slate-800 pt-2">
                    &ldquo;{item.quoteBn}&rdquo;
                  </p>
                )}
              </div>

              {canEdit && (
                <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <Toggle
                    size="sm"
                    checked={item.visible}
                    onChange={() => toggleTestimonialVisibility(item)}
                    label="Show on site"
                  />
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveTestimonial(idx, -1)}
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                      aria-label="Move up"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === testimonials.length - 1}
                      onClick={() => moveTestimonial(idx, 1)}
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                      aria-label="Move down"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTstForm(item);
                        setTstModal(true);
                      }}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      aria-label="Edit testimonial"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTst(item)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      aria-label="Delete testimonial"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      {/* FAQ Modal */}
      <Modal
        open={faqModal}
        onClose={() => setFaqModal(false)}
        title={faqForm.id ? 'Edit FAQ' : 'Add FAQ'}
        maxWidth="lg"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Input
              label="Question (English)"
              value={faqForm.questionEn}
              onChange={(e) => setFaqForm({ ...faqForm, questionEn: e.target.value })}
            />
            <Input
              label="Question (Bangla)"
              value={faqForm.questionBn}
              onChange={(e) => setFaqForm({ ...faqForm, questionBn: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">Answer (English)</label>
            <textarea
              rows={3}
              value={faqForm.answerEn}
              onChange={(e) => setFaqForm({ ...faqForm, answerEn: e.target.value })}
              className="w-full rounded-2xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 px-4 py-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-4 focus:border-blue-500 focus:ring-blue-500/15"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">Answer (Bangla)</label>
            <textarea
              rows={3}
              value={faqForm.answerBn}
              onChange={(e) => setFaqForm({ ...faqForm, answerBn: e.target.value })}
              className="w-full rounded-2xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 px-4 py-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-4 focus:border-blue-500 focus:ring-blue-500/15"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button variant="outline" size="md" onClick={() => setFaqModal(false)}>Cancel</Button>
            <Button size="md" loading={saving} onClick={handleSaveFaq}>Save FAQ</Button>
          </div>
        </div>
      </Modal>

      {/* Testimonial Modal */}
      <Modal
        open={tstModal}
        onClose={() => setTstModal(false)}
        title={tstForm.id ? 'Edit Testimonial' : 'Add Testimonial'}
        maxWidth="lg"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Author Name"
              value={tstForm.authorName}
              onChange={(e) => setTstForm({ ...tstForm, authorName: e.target.value })}
            />
            <Input
              label="Role & Company"
              value={tstForm.roleCompany}
              onChange={(e) => setTstForm({ ...tstForm, roleCompany: e.target.value })}
            />
            <Input
              label="Rating (1–5)"
              type="number"
              min={1}
              max={5}
              value={tstForm.rating}
              onChange={(e) => setTstForm({ ...tstForm, rating: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">Quote (English)</label>
            <textarea
              rows={3}
              value={tstForm.quoteEn}
              onChange={(e) => setTstForm({ ...tstForm, quoteEn: e.target.value })}
              className="w-full rounded-2xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 px-4 py-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-4 focus:border-blue-500 focus:ring-blue-500/15"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">Quote (Bangla)</label>
            <textarea
              rows={3}
              value={tstForm.quoteBn}
              onChange={(e) => setTstForm({ ...tstForm, quoteBn: e.target.value })}
              className="w-full rounded-2xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 px-4 py-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-4 focus:border-blue-500 focus:ring-blue-500/15"
            />
          </div>
          <Toggle
            checked={tstForm.visible}
            onChange={(checked) => setTstForm({ ...tstForm, visible: checked })}
            label="Visible on landing page"
          />
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button variant="outline" size="md" onClick={() => setTstModal(false)}>Cancel</Button>
            <Button size="md" loading={saving} onClick={handleSaveTestimonial}>Save Testimonial</Button>
          </div>
        </div>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteFaq)}
        onClose={() => setDeleteFaq(null)}
        onConfirm={handleDeleteFaq}
        loading={saving}
        destructive
        title="Delete FAQ item?"
        description={`"${deleteFaq?.questionEn ?? ''}" will be removed from the FAQ list.`}
        confirmLabel="Delete"
      />

      <ConfirmModal
        open={Boolean(deleteTst)}
        onClose={() => setDeleteTst(null)}
        onConfirm={handleDeleteTestimonial}
        loading={saving}
        destructive
        title="Delete testimonial?"
        description={`The quote from "${deleteTst?.authorName ?? ''}" will be permanently removed.`}
        confirmLabel="Delete"
      />
    </div>
  );
}
