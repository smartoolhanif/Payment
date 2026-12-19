import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Clock } from 'lucide-react';
import { SeoHead } from '../components/SeoHead';
import { Badge, Card } from '../components/ui';
import { api } from '../services/api';
import type { BlogCategory, BlogPost } from '../types';
import { formatShortDate } from '../utils/format';

export function BlogListPage() {
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [categories, setCategories] = useState<BlogCategory[]>([]);
  const [catFilter, setCatFilter] = useState('');

  useEffect(() => {
    api.getPublicBlogs().then((r) => {
      setPosts(r.posts);
      setCategories(r.categories);
    }).catch(() => {});
  }, []);

  const visible = posts.filter((p) => !catFilter || p.categoryId === catFilter);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <SeoHead
        title="PayNest Blog — MFS Payment Guides & Updates"
        description="Tutorials, security guides, and product updates on automated bKash, Nagad, Rocket, and Upay payment verification for Bangladesh."
      />
      <div className="text-center max-w-2xl mx-auto space-y-3">
        <Badge tone="blue">PayNest Blog</Badge>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
          Guides, Security & Product Updates
        </h1>
        <p className="text-slate-600 dark:text-slate-400">
          Practical resources for Bangladeshi merchants automating bKash, Nagad, Rocket, and Upay payments.
        </p>
      </div>

      <div className="flex flex-wrap justify-center gap-2">
        <button
          type="button"
          onClick={() => setCatFilter('')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${!catFilter ? 'bg-blue-600 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'}`}
        >
          All
        </button>
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setCatFilter(c.id)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${catFilter === c.id ? 'bg-blue-600 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'}`}
          >
            {c.name}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {visible.map((post) => {
          const cat = categories.find((c) => c.id === post.categoryId);
          return (
            <Card key={post.id} padding="md" className="flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="purple">{cat?.name ?? 'Article'}</Badge>
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                    <Clock className="h-3 w-3" /> {post.readingTimeMin} min read
                  </span>
                </div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white leading-snug">
                  <Link to={`/blog/${post.slug}`} className="hover:text-blue-600 dark:hover:text-cyan-400">
                    {post.title}
                  </Link>
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 line-clamp-3">{post.excerpt}</p>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                <span className="text-slate-500">{formatShortDate(post.publishedAt || post.createdAt)}</span>
                <Link to={`/blog/${post.slug}`} className="inline-flex items-center gap-1 font-bold text-blue-600 dark:text-cyan-400 hover:underline">
                  Read <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
