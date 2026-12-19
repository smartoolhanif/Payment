import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  Badge,
  Button,
  Card,
  ConfirmModal,
  Input,
  Modal,
  Select,
  TableWrap,
  Td,
  Th,
  Toggle,
} from '../../components/ui';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { BlogCategory, BlogPost } from '../../types';
import { formatShortDate } from '../../utils/format';
import { evaluateSeoScore } from '../../utils/seoScore';

export function AdminBlogsPage() {
  const user = useAppStore((s) => s.user);
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [categories, setCategories] = useState<BlogCategory[]>([]);
  const [editing, setEditing] = useState<Partial<BlogPost> | null>(null);
  const [tagsText, setTagsText] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<BlogPost | null>(null);

  const load = useCallback(async () => {
    const res = await api.adminGetBlogs();
    setPosts(res.posts);
    setCategories(res.categories);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const openEditor = (post?: BlogPost) => {
    if (post) {
      setEditing({ ...post });
      setTagsText(post.tags.join(', '));
    } else {
      setEditing({
        title: '',
        slug: '',
        excerpt: '',
        content: '',
        categoryId: categories[0]?.id ?? null,
        featuredImage: '',
        authorName: user?.name ?? 'PayNest Team',
        status: 'draft',
        commentsEnabled: true,
        seoTitle: '',
        metaDescription: '',
        focusKeyword: '',
        schemaType: 'Article',
      });
      setTagsText('');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !editing?.title?.trim() || !editing?.slug?.trim()) {
      toast.error('Title and slug are required.');
      return;
    }
    const tags = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    await api.adminSaveBlog(
      {
        ...editing,
        title: editing.title.trim(),
        slug: editing.slug.trim(),
        tags,
      },
      user.name,
    );
    toast.success(`Saved blog post "${editing.title.trim()}".`);
    setEditing(null);
    await load();
  };

  const liveSeoScore = editing
    ? evaluateSeoScore({
        title: editing.seoTitle || editing.title || '',
        description: editing.metaDescription || editing.excerpt || '',
        slug: editing.slug || '',
        focusKeyword: editing.focusKeyword || '',
        wordCount: (editing.content ?? '').split(/\s+/).filter(Boolean).length,
        ogImage: editing.featuredImage,
        canonical: editing.slug ? `https://paynest.example/blog/${editing.slug}` : '',
      }).score
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Blogs</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Publish SEO-optimized tutorials and updates with categories, tags, scheduling, and live SEO score.
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="/blog">
            <Button variant="outline" size="sm">
              <ExternalLink className="h-3.5 w-3.5 mr-1" /> View Public Blog
            </Button>
          </Link>
          <Button size="sm" onClick={() => openEditor()}>
            <Plus className="h-4 w-4 mr-1" /> New Post
          </Button>
        </div>
      </div>

      <Card padding="none">
        <TableWrap>
          <thead>
            <tr>
              <Th>Title / Slug</Th>
              <Th>Category</Th>
              <Th>Status</Th>
              <Th>SEO Score</Th>
              <Th>Updated</Th>
              <Th>Actions</Th>
            </tr>
          </thead>
          <tbody>
            {posts.map((p) => {
              const cat = categories.find((c) => c.id === p.categoryId);
              const score = evaluateSeoScore({
                title: p.seoTitle,
                description: p.metaDescription,
                slug: p.slug,
                focusKeyword: p.focusKeyword,
                wordCount: p.content.split(/\s+/).filter(Boolean).length,
                ogImage: p.featuredImage,
                canonical: `https://paynest.example/blog/${p.slug}`,
              }).score;
              return (
                <tr key={p.id}>
                  <Td>
                    <p className="font-semibold text-sm text-slate-900 dark:text-white">{p.title}</p>
                    <p className="font-mono text-[11px] text-slate-400">/blog/{p.slug} · {p.readingTimeMin} min</p>
                  </Td>
                  <Td><Badge tone="purple">{cat?.name ?? 'General'}</Badge></Td>
                  <Td><Badge tone={p.status === 'published' ? 'green' : p.status === 'scheduled' ? 'blue' : 'orange'} className="capitalize">{p.status}</Badge></Td>
                  <Td><Badge tone={score >= 80 ? 'green' : score >= 60 ? 'blue' : 'red'}>{score} / 100</Badge></Td>
                  <Td className="text-xs text-slate-500">{formatShortDate(p.updatedAt)}</Td>
                  <Td>
                    <div className="flex items-center gap-1.5">
                      <Button variant="outline" size="sm" onClick={() => openEditor(p)}><Pencil className="h-3.5 w-3.5" /></Button>
                      <Button variant="outline" size="sm" onClick={() => setDeleteTarget(p)}><Trash2 className="h-3.5 w-3.5 text-rose-500" /></Button>
                    </div>
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </TableWrap>
      </Card>

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={editing?.id ? 'Edit Blog Post' : 'New Blog Post'} maxWidth="lg">
        {editing && (
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Input
                label="Title"
                value={editing.title ?? ''}
                onChange={(e) => {
                  const title = e.target.value;
                  setEditing((prev) => ({
                    ...prev,
                    title,
                    slug: prev?.id ? prev.slug : title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
                  }));
                }}
                required
              />
              <Input label="Slug" value={editing.slug ?? ''} onChange={(e) => setEditing({ ...editing, slug: e.target.value })} required />
              <Select
                label="Category"
                value={editing.categoryId ?? ''}
                onChange={(e) => setEditing({ ...editing, categoryId: e.target.value || null })}
                options={categories.map((c) => ({ value: c.id, label: c.name }))}
              />
              <Select
                label="Status"
                value={editing.status ?? 'draft'}
                onChange={(e) => setEditing({ ...editing, status: e.target.value as BlogPost['status'] })}
                options={[
                  { value: 'draft', label: 'Draft' },
                  { value: 'scheduled', label: 'Scheduled' },
                  { value: 'published', label: 'Published' },
                ]}
              />
              <Input label="Tags (comma-separated)" value={tagsText} onChange={(e) => setTagsText(e.target.value)} />
              <Input label="Author Name" value={editing.authorName ?? ''} onChange={(e) => setEditing({ ...editing, authorName: e.target.value })} />
              <div className="md:col-span-2">
                <Input label="Featured Image URL" value={editing.featuredImage ?? ''} onChange={(e) => setEditing({ ...editing, featuredImage: e.target.value })} />
              </div>
              <div className="md:col-span-2">
                <Input label="Excerpt" value={editing.excerpt ?? ''} onChange={(e) => setEditing({ ...editing, excerpt: e.target.value })} />
              </div>
              <div className="md:col-span-2">
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">Content (Markdown headings supported)</label>
                <textarea
                  rows={6}
                  value={editing.content ?? ''}
                  onChange={(e) => setEditing({ ...editing, content: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                />
              </div>
            </div>

            {/* Embedded SEO Panel */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase text-indigo-600 dark:text-indigo-400">SEO Panel</p>
                <Badge tone={liveSeoScore >= 80 ? 'green' : liveSeoScore >= 60 ? 'blue' : 'orange'}>Score: {liveSeoScore}/100</Badge>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <Input label="SEO Title" value={editing.seoTitle ?? ''} onChange={(e) => setEditing({ ...editing, seoTitle: e.target.value })} />
                <Input label="Focus Keyword" value={editing.focusKeyword ?? ''} onChange={(e) => setEditing({ ...editing, focusKeyword: e.target.value })} />
                <div className="md:col-span-2">
                  <Input label="Meta Description" value={editing.metaDescription ?? ''} onChange={(e) => setEditing({ ...editing, metaDescription: e.target.value })} />
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Toggle size="sm" checked={Boolean(editing.commentsEnabled)} onChange={(v) => setEditing({ ...editing, commentsEnabled: v })} />
                <span className="text-xs font-medium">Enable comments on post</span>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" size="md" onClick={() => setEditing(null)}>Cancel</Button>
              <Button type="submit" size="md">Save Post</Button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!user || !deleteTarget) return;
          await api.adminDeleteBlog(deleteTarget.id, user.name);
          toast.success('Blog post deleted.');
          setDeleteTarget(null);
          await load();
        }}
        title="Delete Blog Post?"
        description={`Permanently delete "${deleteTarget?.title ?? ''}"?`}
        confirmLabel="Delete"
        destructive
      />
    </div>
  );
}
