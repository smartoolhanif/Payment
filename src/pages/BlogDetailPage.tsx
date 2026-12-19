import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Clock } from 'lucide-react';
import { SeoHead } from '../components/SeoHead';
import { Badge, Card } from '../components/ui';
import { api } from '../services/api';
import type { BlogPost } from '../types';
import { formatShortDate } from '../utils/format';

export function BlogDetailPage() {
  const { slug } = useParams();
  const [post, setPost] = useState<BlogPost | null>(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    api.getPublicBlogs().then((r) => {
      const found = r.posts.find((p) => p.slug === slug);
      if (found) setPost(found);
      else setNotFound(true);
    }).catch(() => setNotFound(true));
  }, [slug]);

  if (notFound) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Article not found</h1>
        <Link to="/blog" className="text-sm font-semibold text-blue-600 hover:underline">← Back to Blog</Link>
      </div>
    );
  }

  if (!post) return null;

  return (
    <article className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-6">
      <SeoHead
        title={post.seoTitle || post.title}
        description={post.metaDescription || post.excerpt}
        ogImage={post.featuredImage || undefined}
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: post.title,
          description: post.metaDescription || post.excerpt,
          author: { '@type': 'Person', name: post.authorName },
          datePublished: post.publishedAt || post.createdAt,
        }}
      />
      <Link to="/blog" className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 dark:text-cyan-400 hover:underline">
        <ArrowLeft className="h-4 w-4" /> Back to Blog
      </Link>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {post.tags.map((t) => <Badge key={t} tone="blue">#{t}</Badge>)}
          <span className="inline-flex items-center gap-1 text-xs text-slate-500 ml-auto">
            <Clock className="h-3.5 w-3.5" /> {post.readingTimeMin} min read
          </span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white leading-tight">
          {post.title}
        </h1>
        <p className="text-sm text-slate-500">
          By <span className="font-semibold text-slate-700 dark:text-slate-300">{post.authorName}</span> · {formatShortDate(post.publishedAt || post.createdAt)}
        </p>
      </div>

      <Card padding="lg" className="space-y-4 text-slate-700 dark:text-slate-200 leading-relaxed">
        {post.content.split('\n\n').map((block, idx) => {
          if (block.startsWith('## ')) {
            return <h2 key={idx} className="text-xl font-bold text-slate-900 dark:text-white pt-2">{block.replace(/^##\s+/, '')}</h2>;
          }
          return <p key={idx} className="text-base whitespace-pre-line">{block}</p>;
        })}
      </Card>
    </article>
  );
}
