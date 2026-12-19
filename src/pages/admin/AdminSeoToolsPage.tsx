import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Copy,
  Download,
  Image as ImageIcon,
  Plus,
  Search,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  Badge,
  Button,
  Card,
  ConfirmModal,
  Input,
  Select,
  TableWrap,
  Td,
  Th,
  Toggle,
} from '../../components/ui';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type {
  BlogPost,
  MediaAsset,
  NotFoundLogItem,
  RedirectRule,
  SeoKeyword,
  SeoPageRecord,
  SeoSettings,
} from '../../types';
import { evaluateSeoScore } from '../../utils/seoScore';

type SeoTab =
  | 'global'
  | 'pages'
  | 'score'
  | 'sitemap'
  | 'robots'
  | 'schema'
  | 'redirects'
  | '404'
  | 'tracking'
  | 'keywords'
  | 'blogs'
  | 'media'
  | 'og_gen'
  | 'audit';

const TABS: Array<{ id: SeoTab; label: string }> = [
  { id: 'global', label: 'Global SEO' },
  { id: 'pages', label: 'Page SEO' },
  { id: 'score', label: 'SEO Score' },
  { id: 'sitemap', label: 'Sitemap' },
  { id: 'robots', label: 'Robots.txt' },
  { id: 'schema', label: 'JSON-LD' },
  { id: 'redirects', label: 'Redirects' },
  { id: '404', label: '404 Monitor' },
  { id: 'tracking', label: 'Tracking' },
  { id: 'keywords', label: 'Keywords' },
  { id: 'blogs', label: 'Blog SEO' },
  { id: 'media', label: 'Image SEO' },
  { id: 'og_gen', label: 'OG Generator' },
  { id: 'audit', label: 'Site Audit' },
];

export function AdminSeoToolsPage() {
  const user = useAppStore((s) => s.user);
  const [tab, setTab] = useState<SeoTab>('global');
  const [settings, setSettings] = useState<SeoSettings | null>(null);
  const [pages, setPages] = useState<SeoPageRecord[]>([]);
  const [selectedPageId, setSelectedPageId] = useState<string>('');
  const [serpMode, setSerpMode] = useState<'desktop' | 'mobile'>('desktop');
  const [redirects, setRedirects] = useState<RedirectRule[]>([]);
  const [notFoundLogs, setNotFoundLogs] = useState<NotFoundLogItem[]>([]);
  const [keywords, setKeywords] = useState<SeoKeyword[]>([]);
  const [media, setMedia] = useState<MediaAsset[]>([]);
  const [blogs, setBlogs] = useState<BlogPost[]>([]);
  const [auditResult, setAuditResult] = useState<{
    auditedAt: string;
    totalPages: number;
    issues: Array<{ severity: 'error' | 'warn'; page: string; message: string }>;
  } | null>(null);
  const [auditing, setAuditing] = useState(false);

  // Forms
  const [newRedirSrc, setNewRedirSrc] = useState('');
  const [newRedirTarget, setNewRedirTarget] = useState('');
  const [newRedirCode, setNewRedirCode] = useState<'301' | '302'>('301');
  const [deleteRedirTarget, setDeleteRedirTarget] = useState<RedirectRule | null>(null);
  const [newKw, setNewKw] = useState('');
  const [newKwPage, setNewKwPage] = useState('/');
  const [newKwRank, setNewKwRank] = useState('10');

  // OG Generator canvas state
  const [ogTitle, setOgTitle] = useState('PayNest — Auto Payment Verification Gateway');
  const [ogSubtitle, setOgSubtitle] = useState('Instant SMS-based verification for bKash, Nagad, Rocket & Upay');
  const [ogAccent, setOgAccent] = useState('#4f46e5');
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const loadAll = useCallback(async () => {
    const [s, p, r, nf, kw, m, b] = await Promise.all([
      api.adminGetSeoSettings(),
      api.adminGetSeoPages(),
      api.adminGetRedirects(),
      api.adminGetNotFoundLogs(),
      api.adminGetKeywords(),
      api.adminGetMediaAssets(),
      api.adminGetBlogs(),
    ]);
    setSettings(s);
    setPages(p);
    setSelectedPageId((prev) => prev || p[0]?.id || '');
    setRedirects(r);
    setNotFoundLogs(nf);
    setKeywords(kw);
    setMedia(m);
    setBlogs(b.posts);
  }, []);

  useEffect(() => {
    loadAll().catch(() => {});
  }, [loadAll]);

  // Draw OG Canvas when OG Generator tab is active
  useEffect(() => {
    if (tab !== 'og_gen') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 1200, 630);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.55, ogAccent);
    grad.addColorStop(1, '#06b6d4');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1200, 630);

    // Subtle accent circles
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.arc(1050, 120, 220, 0, Math.PI * 2);
    ctx.fill();

    // Brand badge
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(72, 72, 180, 48);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px Inter, sans-serif';
    ctx.fillText('PayNest', 102, 105);

    // Title wrap
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 54px Inter, sans-serif';
    const words = ogTitle.split(' ');
    let line = '';
    let y = 260;
    for (const word of words) {
      const test = `${line}${word} `;
      if (ctx.measureText(test).width > 1040 && line) {
        ctx.fillText(line.trim(), 72, y);
        line = `${word} `;
        y += 68;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line.trim(), 72, y);

    // Subtitle
    ctx.fillStyle = 'rgba(241,245,249,0.9)';
    ctx.font = '500 28px Inter, sans-serif';
    ctx.fillText(ogSubtitle.slice(0, 72), 72, y + 72);

    // Footer domain
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '600 22px Inter, sans-serif';
    ctx.fillText(settings?.canonicalDomain || 'https://paynest.example', 72, 558);
  }, [tab, ogTitle, ogSubtitle, ogAccent, settings?.canonicalDomain]);

  const activePage = useMemo(() => pages.find((p) => p.id === selectedPageId) ?? pages[0], [pages, selectedPageId]);

  const sitemapXml = useMemo(() => {
    const base = (settings?.canonicalDomain || 'https://paynest.example').replace(/\/$/, '');
    const included = pages.filter((p) => p.includeInSitemap);
    const urls = [
      ...included.map(
        (p) =>
          `  <url>\n    <loc>${base}${p.path}</loc>\n    <lastmod>${p.updatedAt.slice(0, 10)}</lastmod>\n    <changefreq>${p.changefreq}</changefreq>\n    <priority>${p.priority.toFixed(1)}</priority>\n  </url>`,
      ),
      ...blogs
        .filter((b) => b.status === 'published')
        .map(
          (b) =>
            `  <url>\n    <loc>${base}/blog/${b.slug}</loc>\n    <lastmod>${b.updatedAt.slice(0, 10)}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.7</priority>\n  </url>`,
        ),
    ].join('\n');
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`;
  }, [pages, blogs, settings?.canonicalDomain]);

  const jsonLdPreview = useMemo(() => {
    if (!settings) return '{}';
    const graph: Array<Record<string, unknown>> = [];
    const base = settings.canonicalDomain || 'https://paynest.example';
    if (settings.schemaToggles.organization) {
      graph.push({ '@type': 'Organization', name: 'PayNest', url: base, logo: settings.defaultOgImage });
    }
    if (settings.schemaToggles.websiteSearch) {
      graph.push({ '@type': 'WebSite', name: 'PayNest', url: base, potentialAction: { '@type': 'SearchAction', target: `${base}/blog?q={search_term_string}` } });
    }
    if (settings.schemaToggles.softwareApp) {
      graph.push({ '@type': 'SoftwareApplication', name: 'PayNest SMS Relay', operatingSystem: 'Android', applicationCategory: 'FinanceApplication' });
    }
    if (settings.schemaToggles.faqPage) {
      graph.push({ '@type': 'FAQPage', mainEntity: [{ '@type': 'Question', name: 'Does PayNest hold my funds?', acceptedAnswer: { '@type': 'Answer', text: 'No. Money goes directly into your own MFS wallets.' } }] });
    }
    return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }, null, 2);
  }, [settings]);

  const downloadFile = (name: string, content: string, mime = 'text/plain;charset=utf-8;') => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveSettings = async () => {
    if (!settings || !user) return;
    await api.adminSaveSeoSettings(settings, user.name);
    toast.success('SEO settings saved.');
  };

  const handleSavePage = async (page: SeoPageRecord) => {
    if (!user) return;
    const saved = await api.adminSaveSeoPage(page, user.name);
    setPages((prev) => prev.map((x) => (x.id === saved.id ? saved : x)));
    toast.success(`Saved SEO for ${saved.path}`);
  };

  const handleAddRedirect = async () => {
    if (!user || !newRedirSrc.trim() || !newRedirTarget.trim()) {
      toast.error('Both source path and target URL are required.');
      return;
    }
    try {
      await api.adminSaveRedirect(
        { sourcePath: newRedirSrc, targetUrl: newRedirTarget, statusCode: Number(newRedirCode) as 301 | 302, active: true },
        user.name,
      );
      setNewRedirSrc('');
      setNewRedirTarget('');
      toast.success('Redirect rule created.');
      setRedirects(await api.adminGetRedirects());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : (err as { error?: { message?: string } })?.error?.message ?? 'Could not create redirect.');
    }
  };

  const handleRunAudit = async () => {
    setAuditing(true);
    try {
      const res = await api.adminRunSiteAudit();
      setAuditResult(res);
      toast.success(`Audit complete: ${res.issues.length} findings.`);
    } finally {
      setAuditing(false);
    }
  };

  if (!settings) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">SEO Tools</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Complete technical SEO suite: meta editor, score checker, sitemap, robots.txt, JSON-LD, redirects, 404 monitor, keywords, media alt-tags, OG image generator, and site audit.
        </p>
      </div>

      {/* Scrollable 14-Tab Strip */}
      <div className="flex gap-1.5 overflow-x-auto pb-2 border-b border-slate-200 dark:border-slate-800">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
              tab === t.id
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1. GLOBAL SEO */}
      {tab === 'global' && (
        <Card padding="lg" className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input label="Title Template" value={settings.titleTemplate} onChange={(e) => setSettings({ ...settings, titleTemplate: e.target.value })} placeholder="%page% | PayNest" />
            <Input label="Canonical Domain" value={settings.canonicalDomain} onChange={(e) => setSettings({ ...settings, canonicalDomain: e.target.value })} />
            <div className="md:col-span-2">
              <Input label="Default Meta Description" value={settings.defaultDescription} onChange={(e) => setSettings({ ...settings, defaultDescription: e.target.value })} />
            </div>
            <Input label="Default OG Image URL" value={settings.defaultOgImage} onChange={(e) => setSettings({ ...settings, defaultOgImage: e.target.value })} />
            <Input label="Twitter Handle" value={settings.twitterHandle} onChange={(e) => setSettings({ ...settings, twitterHandle: e.target.value })} />
            <Select
              label="Default Robots Meta"
              value={settings.defaultRobots}
              onChange={(e) => setSettings({ ...settings, defaultRobots: e.target.value })}
              options={[
                { value: 'index,follow', label: 'index, follow' },
                { value: 'noindex,follow', label: 'noindex, follow' },
                { value: 'noindex,nofollow', label: 'noindex, nofollow' },
              ]}
            />
            <Select
              label="Default Language"
              value={settings.defaultLanguage}
              onChange={(e) => setSettings({ ...settings, defaultLanguage: e.target.value as 'bn' | 'en' })}
              options={[
                { value: 'bn', label: 'Bangla (bn)' },
                { value: 'en', label: 'English (en)' },
              ]}
            />
          </div>
          <div className="flex flex-wrap gap-6 pt-2">
            <div className="flex items-center gap-3">
              <Toggle checked={settings.enforceHttps} onChange={(v) => setSettings({ ...settings, enforceHttps: v })} />
              <span className="text-sm font-medium">Enforce HTTPS canonical URLs</span>
            </div>
            <div className="flex items-center gap-3">
              <Toggle checked={settings.hreflangEnabled} onChange={(v) => setSettings({ ...settings, hreflangEnabled: v })} />
              <span className="text-sm font-medium">Emit hreflang tags (bn / en)</span>
            </div>
          </div>
          <div className="flex justify-end">
            <Button onClick={handleSaveSettings}>Save Global SEO</Button>
          </div>
        </Card>
      )}

      {/* 2. PAGE SEO EDITOR */}
      {tab === 'pages' && activePage && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card padding="sm" className="lg:col-span-3 space-y-1">
            {pages.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedPageId(p.id)}
                className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center justify-between ${
                  p.id === activePage.id ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span>{p.label}</span>
                <span className="font-mono text-[10px] opacity-60">{p.path}</span>
              </button>
            ))}
          </Card>

          <Card padding="lg" className="lg:col-span-9 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <Input
                  label={`SEO Title (${activePage.seoTitle.length}/60 chars)`}
                  value={activePage.seoTitle}
                  onChange={(e) => setPages((prev) => prev.map((x) => (x.id === activePage.id ? { ...x, seoTitle: e.target.value } : x)))}
                />
              </div>
              <div className="md:col-span-2">
                <Input
                  label={`Meta Description (${activePage.metaDescription.length}/160 chars)`}
                  value={activePage.metaDescription}
                  onChange={(e) => setPages((prev) => prev.map((x) => (x.id === activePage.id ? { ...x, metaDescription: e.target.value } : x)))}
                />
              </div>
              <Input
                label="Focus Keyword"
                value={activePage.focusKeyword}
                onChange={(e) => setPages((prev) => prev.map((x) => (x.id === activePage.id ? { ...x, focusKeyword: e.target.value } : x)))}
              />
              <Input
                label="Canonical URL"
                value={activePage.canonicalUrl}
                onChange={(e) => setPages((prev) => prev.map((x) => (x.id === activePage.id ? { ...x, canonicalUrl: e.target.value } : x)))}
              />
              <Select
                label="Robots Meta"
                value={activePage.robots}
                onChange={(e) => setPages((prev) => prev.map((x) => (x.id === activePage.id ? { ...x, robots: e.target.value } : x)))}
                options={[
                  { value: 'index,follow', label: 'index, follow' },
                  { value: 'noindex,follow', label: 'noindex, follow' },
                  { value: 'noindex,nofollow', label: 'noindex, nofollow' },
                ]}
              />
              <Input
                label="OG Image URL"
                value={activePage.ogImage}
                onChange={(e) => setPages((prev) => prev.map((x) => (x.id === activePage.id ? { ...x, ogImage: e.target.value } : x)))}
              />
            </div>

            {/* SERP Preview */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase text-slate-500">SERP Preview</span>
                <div className="flex gap-1">
                  {(['desktop', 'mobile'] as const).map((m) => (
                    <button key={m} type="button" onClick={() => setSerpMode(m)} className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer capitalize ${serpMode === m ? 'bg-indigo-600 text-white' : 'text-slate-500'}`}>
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              <div className={serpMode === 'mobile' ? 'max-w-xs' : 'max-w-xl'}>
                <p className="text-[11px] text-emerald-700 dark:text-emerald-400 truncate">{activePage.canonicalUrl || `https://paynest.example${activePage.path}`}</p>
                <p className="text-lg font-medium text-blue-700 dark:text-blue-400 leading-snug">{activePage.seoTitle}</p>
                <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">{activePage.metaDescription}</p>
              </div>
            </div>

            <div className="flex justify-end">
              <Button onClick={() => handleSavePage(activePage)}>Save Page SEO</Button>
            </div>
          </Card>
        </div>
      )}

      {/* 3. SEO SCORE CHECKER */}
      {tab === 'score' && activePage && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="w-64">
              <Select
                label="Inspect Page"
                value={selectedPageId}
                onChange={(e) => setSelectedPageId(e.target.value)}
                options={pages.map((p) => ({ value: p.id, label: `${p.label} (${p.path})` }))}
              />
            </div>
          </div>
          {(() => {
            const result = evaluateSeoScore({
              title: activePage.seoTitle,
              description: activePage.metaDescription,
              slug: activePage.path,
              focusKeyword: activePage.focusKeyword,
              wordCount: activePage.wordCount,
              hasSingleH1: activePage.hasSingleH1,
              ogImage: activePage.ogImage,
              canonical: activePage.canonicalUrl,
              imagesMissingAlt: activePage.imagesMissingAlt,
            });
            return (
              <Card padding="lg" className="space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">{activePage.label}</h2>
                    <p className="text-xs text-slate-500">Automated 10-rule on-page SEO evaluation</p>
                  </div>
                  <div className={`h-16 w-16 rounded-2xl flex items-center justify-center text-2xl font-extrabold text-white ${result.score >= 80 ? 'bg-emerald-500' : result.score >= 60 ? 'bg-amber-500' : 'bg-rose-500'}`}>
                    {result.score}
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {result.checks.map((c) => (
                    <div key={c.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2">
                        {c.passed ? <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" /> : <XCircle className="h-4 w-4 text-rose-500 shrink-0 mt-0.5" />}
                        <div>
                          <p className="text-xs font-bold text-slate-900 dark:text-white">{c.label}</p>
                          <p className="text-[11px] text-slate-500">{c.detail}</p>
                        </div>
                      </div>
                      {!c.passed && (
                        <button type="button" onClick={() => setTab('pages')} className="text-[11px] font-bold text-indigo-600 hover:underline cursor-pointer">
                          Fix
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </Card>
            );
          })()}
        </div>
      )}

      {/* 4. SITEMAP MANAGER */}
      {tab === 'sitemap' && (
        <div className="space-y-5">
          <Card padding="none">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Sitemap Entries</h2>
              <Button size="sm" onClick={() => downloadFile('sitemap.xml', sitemapXml, 'application/xml')}>
                <Download className="h-4 w-4 mr-1" /> Download XML
              </Button>
            </div>
            <TableWrap>
              <thead>
                <tr>
                  <Th>Page</Th>
                  <Th>Include</Th>
                  <Th>Priority</Th>
                  <Th>Changefreq</Th>
                  <Th>Save</Th>
                </tr>
              </thead>
              <tbody>
                {pages.map((p) => (
                  <tr key={p.id}>
                    <Td>
                      <p className="font-semibold text-xs">{p.label}</p>
                      <p className="font-mono text-[11px] text-slate-400">{p.path}</p>
                    </Td>
                    <Td>
                      <Toggle
                        size="sm"
                        checked={p.includeInSitemap}
                        onChange={(v) => setPages((prev) => prev.map((x) => (x.id === p.id ? { ...x, includeInSitemap: v } : x)))}
                      />
                    </Td>
                    <Td>
                      <input
                        type="number"
                        step="0.1"
                        min="0.1"
                        max="1.0"
                        value={p.priority}
                        onChange={(e) => setPages((prev) => prev.map((x) => (x.id === p.id ? { ...x, priority: Number(e.target.value) } : x)))}
                        className="w-16 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
                      />
                    </Td>
                    <Td>
                      <select
                        value={p.changefreq}
                        onChange={(e) => setPages((prev) => prev.map((x) => (x.id === p.id ? { ...x, changefreq: e.target.value as SeoPageRecord['changefreq'] } : x)))}
                        className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      >
                        <option value="daily">daily</option>
                        <option value="weekly">weekly</option>
                        <option value="monthly">monthly</option>
                        <option value="yearly">yearly</option>
                      </select>
                    </Td>
                    <Td>
                      <Button variant="outline" size="sm" onClick={() => handleSavePage(p)}>Save</Button>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          </Card>
          <Card padding="md" className="space-y-2">
            <p className="text-xs font-bold uppercase text-slate-500">Live XML Preview (/sitemap.xml)</p>
            <pre className="p-4 rounded-xl bg-slate-950 text-cyan-300 text-xs overflow-x-auto font-mono max-h-64">{sitemapXml}</pre>
          </Card>
        </div>
      )}

      {/* 5. ROBOTS.TXT */}
      {tab === 'robots' && (
        <Card padding="lg" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Robots.txt Editor</h2>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setSettings({ ...settings, robotsTxt: 'User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /app/\nSitemap: https://paynest.example/sitemap.xml\n' })}>
                Preset: Standard
              </Button>
              <Button variant="outline" size="sm" onClick={() => setSettings({ ...settings, robotsTxt: 'User-agent: *\nDisallow: /\n' })}>
                Preset: Block All
              </Button>
              <Button variant="outline" size="sm" onClick={() => downloadFile('robots.txt', settings.robotsTxt)}>
                Download
              </Button>
            </div>
          </div>
          <textarea
            rows={8}
            value={settings.robotsTxt}
            onChange={(e) => setSettings({ ...settings, robotsTxt: e.target.value })}
            className="w-full rounded-xl bg-slate-950 text-emerald-300 font-mono text-xs p-4 border border-slate-700"
          />
          <div className="flex justify-end">
            <Button onClick={handleSaveSettings}>Save robots.txt</Button>
          </div>
        </Card>
      )}

      {/* 6. STRUCTURED DATA (JSON-LD) */}
      {tab === 'schema' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card padding="md" className="lg:col-span-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Schema Templates</h2>
            {([
              ['organization', 'Organization'],
              ['websiteSearch', 'WebSite + SearchAction'],
              ['softwareApp', 'SoftwareApplication (Android App)'],
              ['faqPage', 'FAQPage (auto from FAQ)'],
              ['article', 'Article (Blogs)'],
              ['breadcrumb', 'BreadcrumbList'],
              ['productOffer', 'Product / Offer (Plans)'],
            ] as Array<[keyof SeoSettings['schemaToggles'], string]>).map(([key, label]) => (
              <div key={key} className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-200">{label}</span>
                <Toggle
                  size="sm"
                  checked={settings.schemaToggles[key]}
                  onChange={(v) => setSettings({ ...settings, schemaToggles: { ...settings.schemaToggles, [key]: v } })}
                />
              </div>
            ))}
            <Button size="sm" fullWidth onClick={handleSaveSettings}>Save Schema Settings</Button>
          </Card>
          <Card padding="md" className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Live JSON-LD Preview</h2>
              <Button variant="outline" size="sm" onClick={() => { navigator.clipboard?.writeText(jsonLdPreview); toast.success('Copied JSON-LD.'); }}>
                <Copy className="h-3.5 w-3.5 mr-1" /> Copy
              </Button>
            </div>
            <pre className="p-4 rounded-xl bg-slate-950 text-emerald-300 font-mono text-xs overflow-x-auto max-h-80">{jsonLdPreview}</pre>
          </Card>
        </div>
      )}

      {/* 7. REDIRECT MANAGER */}
      {tab === 'redirects' && (
        <div className="space-y-5">
          <Card padding="md" className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
            <Input label="Source Path" placeholder="/old-page" value={newRedirSrc} onChange={(e) => setNewRedirSrc(e.target.value)} />
            <Input label="Target URL" placeholder="/new-page" value={newRedirTarget} onChange={(e) => setNewRedirTarget(e.target.value)} />
            <Select label="Code" value={newRedirCode} onChange={(e) => setNewRedirCode(e.target.value as '301' | '302')} options={[{ value: '301', label: '301 Permanent' }, { value: '302', label: '302 Temporary' }]} />
            <Button onClick={handleAddRedirect}><Plus className="h-4 w-4 mr-1" /> Add Redirect</Button>
          </Card>
          <Card padding="none">
            <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center">
              <h2 className="text-sm font-bold">Active Rules ({redirects.length})</h2>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const csv = ['source,target,code,hits', ...redirects.map((r) => `${r.sourcePath},${r.targetUrl},${r.statusCode},${r.hits}`)].join('\n');
                  downloadFile('redirects.csv', csv, 'text/csv');
                  toast.success('Exported redirects CSV.');
                }}
              >
                <Download className="h-3.5 w-3.5 mr-1" /> CSV
              </Button>
            </div>
            <TableWrap>
              <thead><tr><Th>Source</Th><Th>Target</Th><Th>Code</Th><Th>Hits</Th><Th>Action</Th></tr></thead>
              <tbody>
                {redirects.map((r) => (
                  <tr key={r.id}>
                    <Td className="font-mono text-xs">{r.sourcePath}</Td>
                    <Td className="font-mono text-xs text-indigo-600">{r.targetUrl}</Td>
                    <Td><Badge tone={r.statusCode === 301 ? 'green' : 'blue'}>{r.statusCode}</Badge></Td>
                    <Td className="text-xs tabular-nums">{r.hits}</Td>
                    <Td>
                      <Button variant="outline" size="sm" onClick={() => setDeleteRedirTarget(r)}><Trash2 className="h-3.5 w-3.5 text-rose-500" /></Button>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          </Card>
        </div>
      )}

      {/* 8. 404 MONITOR */}
      {tab === '404' && (
        <Card padding="none">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-sm font-bold">404 Missing URL Log</h2>
          </div>
          <TableWrap>
            <thead><tr><Th>Path</Th><Th>Referrer</Th><Th>Hits</Th><Th>Status</Th><Th>Action</Th></tr></thead>
            <tbody>
              {notFoundLogs.map((nf) => (
                <tr key={nf.id}>
                  <Td className="font-mono text-xs font-semibold">{nf.path}</Td>
                  <Td className="text-xs text-slate-500">{nf.referrer}</Td>
                  <Td className="text-xs font-bold tabular-nums">{nf.hits}</Td>
                  <Td><Badge tone={nf.resolved ? 'green' : 'red'}>{nf.resolved ? 'Resolved' : 'Open'}</Badge></Td>
                  <Td>
                    {!nf.resolved ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          if (!user) return;
                          await api.adminResolveNotFoundWithRedirect(nf.id, '/', user.name);
                          toast.success(`Created 301 redirect for ${nf.path} → /`);
                          loadAll();
                        }}
                      >
                        Create 301 → /
                      </Button>
                    ) : <span className="text-xs text-slate-400">Done</span>}
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </Card>
      )}

      {/* 9. TRACKING & VERIFICATION */}
      {tab === 'tracking' && (
        <Card padding="lg" className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input label="Google Analytics 4 ID" placeholder="G-XXXXXXXXXX" value={settings.ga4Id} onChange={(e) => setSettings({ ...settings, ga4Id: e.target.value })} />
            <Input label="Google Tag Manager ID" placeholder="GTM-XXXXXX" value={settings.gtmId} onChange={(e) => setSettings({ ...settings, gtmId: e.target.value })} />
            <Input label="Google Search Console Verification" value={settings.gscVerification} onChange={(e) => setSettings({ ...settings, gscVerification: e.target.value })} />
            <Input label="Bing Webmaster Verification" value={settings.bingVerification} onChange={(e) => setSettings({ ...settings, bingVerification: e.target.value })} />
            <Input label="Facebook Pixel ID" value={settings.fbPixelId} onChange={(e) => setSettings({ ...settings, fbPixelId: e.target.value })} />
            <Input label="TikTok Pixel ID" value={settings.tiktokPixelId} onChange={(e) => setSettings({ ...settings, tiktokPixelId: e.target.value })} />
          </div>
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Custom header/footer scripts are admin-only. Only paste trusted analytics snippets.
          </div>
          <div className="flex items-center gap-3 pt-2">
            <Toggle checked={settings.cookieBannerEnabled} onChange={(v) => setSettings({ ...settings, cookieBannerEnabled: v })} />
            <span className="text-sm font-medium">Enable Cookie Consent Banner</span>
          </div>
          {settings.cookieBannerEnabled && (
            <Input label="Banner Text" value={settings.cookieBannerText} onChange={(e) => setSettings({ ...settings, cookieBannerText: e.target.value })} />
          )}
          <div className="flex justify-end"><Button onClick={handleSaveSettings}>Save Tracking Codes</Button></div>
        </Card>
      )}

      {/* 10. KEYWORD TRACKER */}
      {tab === 'keywords' && (
        <div className="space-y-5">
          <Card padding="md" className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
            <Input label="Keyword" placeholder="bkash gateway bd" value={newKw} onChange={(e) => setNewKw(e.target.value)} />
            <Input label="Target Page" value={newKwPage} onChange={(e) => setNewKwPage(e.target.value)} />
            <Input label="Current Rank" type="number" value={newKwRank} onChange={(e) => setNewKwRank(e.target.value)} />
            <Button
              onClick={async () => {
                if (!user || !newKw.trim()) return;
                await api.adminSaveKeyword({ keyword: newKw, targetPage: newKwPage, currentRank: Math.max(1, Number(newKwRank) || 1) }, user.name);
                setNewKw('');
                toast.success('Keyword tracked.');
                setKeywords(await api.adminGetKeywords());
              }}
            >
              Track Keyword
            </Button>
          </Card>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {keywords.map((kw) => (
              <Card key={kw.id} padding="md" className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-sm text-slate-900 dark:text-white">{kw.keyword}</p>
                    <p className="font-mono text-[11px] text-slate-400">{kw.targetPage}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={kw.currentRank <= 3 ? 'green' : kw.currentRank <= 10 ? 'blue' : 'orange'}>#{kw.currentRank}</Badge>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!user) return;
                        await api.adminDeleteKeyword(kw.id, user.name);
                        setKeywords(await api.adminGetKeywords());
                      }}
                      className="text-slate-400 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="h-28 w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={kw.history}>
                      <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#94a3b8' }} />
                      <YAxis reversed domain={[1, 'auto']} tick={{ fontSize: 10, fill: '#94a3b8' }} width={24} />
                      <Tooltip />
                      <Line type="monotone" dataKey="rank" stroke="#4f46e5" strokeWidth={2} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* 11. BLOG SEO */}
      {tab === 'blogs' && (
        <Card padding="none">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-bold">Blog Post SEO Scores</h2>
            <Link to="/admin/blogs" className="text-xs font-bold text-indigo-600 inline-flex items-center gap-1 hover:underline">
              Open Blog Editor <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <TableWrap>
            <thead><tr><Th>Title</Th><Th>Focus Keyword</Th><Th>Status</Th><Th>SEO Score</Th></tr></thead>
            <tbody>
              {blogs.map((b) => {
                const wc = b.content.split(/\s+/).filter(Boolean).length;
                const sc = evaluateSeoScore({ title: b.seoTitle, description: b.metaDescription, slug: b.slug, focusKeyword: b.focusKeyword, wordCount: wc, ogImage: b.featuredImage, canonical: `https://paynest.example/blog/${b.slug}` }).score;
                return (
                  <tr key={b.id}>
                    <Td><p className="font-semibold text-xs">{b.title}</p><p className="font-mono text-[11px] text-slate-400">/blog/{b.slug}</p></Td>
                    <Td className="text-xs">{b.focusKeyword || '—'}</Td>
                    <Td><Badge tone={b.status === 'published' ? 'green' : 'orange'}>{b.status}</Badge></Td>
                    <Td><Badge tone={sc >= 80 ? 'green' : sc >= 60 ? 'blue' : 'red'}>{sc} / 100</Badge></Td>
                  </tr>
                );
              })}
            </tbody>
          </TableWrap>
        </Card>
      )}

      {/* 12. IMAGE SEO */}
      {tab === 'media' && (
        <Card padding="none">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-sm font-bold flex items-center gap-2"><ImageIcon className="h-4 w-4 text-indigo-600" /> Media Library & Alt-Text Editor</h2>
          </div>
          <TableWrap>
            <thead><tr><Th>File / Size</Th><Th>Title</Th><Th>Alt Text</Th><Th>Save</Th></tr></thead>
            <tbody>
              {media.map((m) => (
                <tr key={m.id}>
                  <Td>
                    <p className="font-mono text-xs font-semibold">{m.filename}</p>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="text-[11px] text-slate-400">{m.sizeKb} KB · {m.format.toUpperCase()}</span>
                      {m.sizeKb > 250 && <Badge tone="orange">Large</Badge>}
                      {!m.altText && <Badge tone="red">Missing alt</Badge>}
                    </div>
                  </Td>
                  <Td>
                    <input value={m.title} onChange={(e) => setMedia((prev) => prev.map((x) => (x.id === m.id ? { ...x, title: e.target.value } : x)))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-xs" />
                  </Td>
                  <Td>
                    <input placeholder="Describe image for SEO & screen readers" value={m.altText} onChange={(e) => setMedia((prev) => prev.map((x) => (x.id === m.id ? { ...x, altText: e.target.value } : x)))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-xs" />
                  </Td>
                  <Td>
                    <Button variant="outline" size="sm" onClick={async () => { if (!user) return; await api.adminUpdateMediaAsset(m.id, { altText: m.altText, title: m.title }, user.name); toast.success(`Saved ${m.filename}`); }}>
                      Save
                    </Button>
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </Card>
      )}

      {/* 13. OG IMAGE GENERATOR */}
      {tab === 'og_gen' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card padding="md" className="lg:col-span-4 space-y-4">
            <h2 className="text-sm font-bold flex items-center gap-2"><Sparkles className="h-4 w-4 text-indigo-600" /> Social Share Card</h2>
            <Input label="Headline" value={ogTitle} onChange={(e) => setOgTitle(e.target.value)} />
            <Input label="Subtitle" value={ogSubtitle} onChange={(e) => setOgSubtitle(e.target.value)} />
            <div>
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">Gradient Accent</label>
              <input type="color" value={ogAccent} onChange={(e) => setOgAccent(e.target.value)} className="h-10 w-full rounded-lg cursor-pointer" />
            </div>
            <Button
              fullWidth
              onClick={() => {
                const canvas = canvasRef.current;
                if (!canvas) return;
                const a = document.createElement('a');
                a.href = canvas.toDataURL('image/png');
                a.download = 'paynest-og-card.png';
                a.click();
                toast.success('Downloaded 1200×630 OG image PNG.');
              }}
            >
              <Download className="h-4 w-4 mr-1.5" /> Download PNG (1200×630)
            </Button>
          </Card>
          <Card padding="md" className="lg:col-span-8">
            <canvas ref={canvasRef} width={1200} height={630} className="w-full h-auto rounded-2xl border border-slate-200 dark:border-slate-700" />
          </Card>
        </div>
      )}

      {/* 14. SITE AUDIT */}
      {tab === 'audit' && (
        <div className="space-y-5">
          <Card padding="md" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold">One-Click Public Site SEO Audit</h2>
              <p className="text-xs text-slate-500">Checks title lengths, duplicate metadata, missing OG images, alt text, noindex tags, and open 404s.</p>
            </div>
            <div className="flex gap-2">
              {auditResult && (
                <Button variant="outline" size="sm" onClick={() => {
                  const csv = ['severity,page,message', ...auditResult.issues.map((i) => `${i.severity},${i.page},"${i.message}"`)].join('\n');
                  downloadFile('seo-audit.csv', csv, 'text/csv');
                }}>
                  <Download className="h-4 w-4 mr-1" /> CSV
                </Button>
              )}
              <Button loading={auditing} onClick={handleRunAudit}>
                <Search className="h-4 w-4 mr-1.5" /> Run Audit
              </Button>
            </div>
          </Card>

          {auditResult && (
            <Card padding="none">
              <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                <span>Audited {auditResult.totalPages} public pages</span>
                <Badge tone={auditResult.issues.some((i) => i.severity === 'error') ? 'red' : 'green'}>
                  {auditResult.issues.length} findings
                </Badge>
              </div>
              <TableWrap>
                <thead><tr><Th>Severity</Th><Th>Page / URL</Th><Th>Issue</Th></tr></thead>
                <tbody>
                  {auditResult.issues.map((issue, idx) => (
                    <tr key={idx}>
                      <Td><Badge tone={issue.severity === 'error' ? 'red' : 'orange'} className="uppercase">{issue.severity}</Badge></Td>
                      <Td className="font-mono text-xs">{issue.page}</Td>
                      <Td className="text-xs">{issue.message}</Td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            </Card>
          )}
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteRedirTarget)}
        onClose={() => setDeleteRedirTarget(null)}
        onConfirm={async () => {
          if (!user || !deleteRedirTarget) return;
          await api.adminDeleteRedirect(deleteRedirTarget.id, user.name);
          toast.success('Redirect deleted.');
          setDeleteRedirTarget(null);
          setRedirects(await api.adminGetRedirects());
        }}
        title="Delete Redirect Rule?"
        description={`Remove redirect from "${deleteRedirTarget?.sourcePath ?? ''}" to "${deleteRedirTarget?.targetUrl ?? ''}"?`}
        confirmLabel="Delete"
        destructive
      />
    </div>
  );
}
