import { Router } from 'express';
import { z } from 'zod';
import type { DbInstance } from '../../db/index.js';
import { requireAdmin, requireCookieAuth, requirePermission } from '../middleware/auth.js';

export function buildPublicSeoRouter(db: DbInstance): Router {
  const router = Router();

  router.get('/sitemap.xml', (_req, res) => {
    const pages = db
      .prepare('SELECT path, priority, changefreq, updated_at FROM seo_pages WHERE include_in_sitemap = 1 ORDER BY priority DESC')
      .all() as Array<{ path: string; priority: number; changefreq: string; updated_at: string }>;
    const blogs = db
      .prepare("SELECT slug, updated_at FROM blogs WHERE status = 'published'")
      .all() as Array<{ slug: string; updated_at: string }>;

    const base = 'https://paynest.example';
    const urls = [
      ...pages.map(
        (p) => `  <url><loc>${base}${p.path}</loc><lastmod>${String(p.updated_at).slice(0, 10)}</lastmod><changefreq>${p.changefreq}</changefreq><priority>${p.priority.toFixed(1)}</priority></url>`,
      ),
      ...blogs.map(
        (b) => `  <url><loc>${base}/blog/${b.slug}</loc><lastmod>${String(b.updated_at).slice(0, 10)}</lastmod><changefreq>monthly</changefreq><priority>0.7</priority></url>`,
      ),
    ].join('\n');

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`);
  });

  router.get('/robots.txt', (_req, res) => {
    const row = db.prepare("SELECT data_json FROM seo_settings WHERE id = 'default' LIMIT 1").get() as { data_json: string } | undefined;
    const settings = row ? (JSON.parse(row.data_json) as { robotsTxt?: string }) : {};
    const text = settings.robotsTxt || 'User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /app/\nSitemap: https://paynest.example/sitemap.xml\n';
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(text);
  });

  return router;
}

export function buildAdminPhaseERouter(db: DbInstance): Router {
  const router = Router();
  router.use(requireCookieAuth, requireAdmin);

  const writeAudit = (actor: string, actorId: string | undefined, action: string, target: string, after?: unknown) => {
    db.prepare(
      `INSERT INTO audit_logs (id, actor, actor_id, actor_role, action, target, after_json)
       VALUES (?, ?, ?, 'admin', ?, ?, ?)`,
    ).run(`aud_${Date.now()}_${Math.floor(Math.random() * 1000)}`, actor, actorId ?? null, action, target, after ? JSON.stringify(after) : null);
  };

  // --- SEO Settings ---
  router.get('/seo/settings', requirePermission(db, 'seo.view'), (_req, res) => {
    const row = db.prepare("SELECT data_json FROM seo_settings WHERE id = 'default' LIMIT 1").get() as { data_json: string } | undefined;
    res.json(row ? JSON.parse(row.data_json) : {});
  });

  router.put('/seo/settings', requirePermission(db, 'seo.edit'), (req, res) => {
    db.prepare(
      `INSERT INTO seo_settings (id, data_json, updated_at) VALUES ('default', ?, datetime('now'))
       ON CONFLICT(id) DO UPDATE SET data_json = excluded.data_json, updated_at = datetime('now')`,
    ).run(JSON.stringify(req.body ?? {}));
    writeAudit(req.authUser!.email, req.authUser!.id, 'seo.settings.update', 'default');
    res.json({ ok: true });
  });

  // --- SEO Pages ---
  router.get('/seo/pages', requirePermission(db, 'seo.view'), (_req, res) => {
    const items = db.prepare('SELECT * FROM seo_pages ORDER BY path ASC').all();
    res.json({ items });
  });

  router.put('/seo/pages/:id', requirePermission(db, 'seo.edit'), (req, res) => {
    const p = req.body as Record<string, unknown>;
    db.prepare(
      `UPDATE seo_pages SET seo_title = ?, meta_description = ?, focus_keyword = ?, canonical_url = ?, robots = ?,
       og_title = ?, og_description = ?, og_image = ?, twitter_card = ?, schema_type = ?,
       include_in_sitemap = ?, priority = ?, changefreq = ?, updated_at = datetime('now')
       WHERE id = ?`,
    ).run(
      String(p.seoTitle ?? ''),
      String(p.metaDescription ?? ''),
      String(p.focusKeyword ?? ''),
      String(p.canonicalUrl ?? ''),
      String(p.robots ?? 'index,follow'),
      String(p.ogTitle ?? ''),
      String(p.ogDescription ?? ''),
      String(p.ogImage ?? ''),
      String(p.twitterCard ?? 'summary_large_image'),
      String(p.schemaType ?? 'WebPage'),
      p.includeInSitemap ? 1 : 0,
      Number(p.priority ?? 0.8),
      String(p.changefreq ?? 'weekly'),
      req.params.id,
    );
    writeAudit(req.authUser!.email, req.authUser!.id, 'seo.page.update', req.params.id);
    res.json({ ok: true });
  });

  // --- Redirects ---
  router.get('/seo/redirects', requirePermission(db, 'seo.view'), (_req, res) => {
    res.json({ items: db.prepare('SELECT * FROM redirects ORDER BY created_at DESC').all() });
  });

  router.post('/seo/redirects', requirePermission(db, 'seo.edit'), (req, res) => {
    const parsed = z
      .object({
        sourcePath: z.string().min(1),
        targetUrl: z.string().min(1),
        statusCode: z.union([z.literal(301), z.literal(302)]).default(301),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid redirect rule.' } });
      return;
    }
    if (parsed.data.sourcePath === parsed.data.targetUrl) {
      res.status(400).json({ error: { code: 'REDIRECT_LOOP', message: 'Source and target cannot be identical.' } });
      return;
    }
    const id = `rd_${Date.now()}`;
    db.prepare('INSERT INTO redirects (id, source_path, target_url, status_code) VALUES (?, ?, ?, ?)').run(
      id,
      parsed.data.sourcePath,
      parsed.data.targetUrl,
      parsed.data.statusCode,
    );
    writeAudit(req.authUser!.email, req.authUser!.id, 'seo.redirect.create', parsed.data.sourcePath);
    res.status(201).json({ id, ...parsed.data });
  });

  router.delete('/seo/redirects/:id', requirePermission(db, 'seo.edit'), (req, res) => {
    db.prepare('DELETE FROM redirects WHERE id = ?').run(req.params.id);
    writeAudit(req.authUser!.email, req.authUser!.id, 'seo.redirect.delete', req.params.id);
    res.json({ ok: true });
  });

  // --- 404 Monitor ---
  router.get('/seo/404', requirePermission(db, 'seo.view'), (_req, res) => {
    res.json({ items: db.prepare('SELECT * FROM not_found_log ORDER BY hits DESC').all() });
  });

  // --- Blogs ---
  router.get('/blogs', requirePermission(db, 'content.edit'), (_req, res) => {
    res.json({ items: db.prepare('SELECT * FROM blogs ORDER BY updated_at DESC').all() });
  });

  router.post('/blogs', requirePermission(db, 'content.edit'), (req, res) => {
    const b = req.body as Record<string, unknown>;
    const id = String(b.id ?? `blog_${Date.now()}`);
    db.prepare(
      `INSERT INTO blogs (id, title, slug, excerpt, content, category_id, tags_json, featured_image, author_name, status, reading_time_min, seo_title, meta_description, focus_keyword, schema_type)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET title=excluded.title, slug=excluded.slug, excerpt=excluded.excerpt, content=excluded.content,
       category_id=excluded.category_id, tags_json=excluded.tags_json, featured_image=excluded.featured_image, author_name=excluded.author_name,
       status=excluded.status, reading_time_min=excluded.reading_time_min, seo_title=excluded.seo_title, meta_description=excluded.meta_description,
       focus_keyword=excluded.focus_keyword, schema_type=excluded.schema_type, updated_at=datetime('now')`,
    ).run(
      id,
      String(b.title ?? ''),
      String(b.slug ?? ''),
      String(b.excerpt ?? ''),
      String(b.content ?? ''),
      b.categoryId ? String(b.categoryId) : null,
      JSON.stringify(b.tags ?? []),
      String(b.featuredImage ?? ''),
      String(b.authorName ?? 'PayNest Team'),
      String(b.status ?? 'draft'),
      Number(b.readingTimeMin ?? 3),
      String(b.seoTitle ?? ''),
      String(b.metaDescription ?? ''),
      String(b.focusKeyword ?? ''),
      String(b.schemaType ?? 'Article'),
    );
    writeAudit(req.authUser!.email, req.authUser!.id, 'blog.save', String(b.slug ?? id));
    res.json({ ok: true, id });
  });

  router.delete('/blogs/:id', requirePermission(db, 'content.edit'), (req, res) => {
    db.prepare('DELETE FROM blogs WHERE id = ?').run(req.params.id);
    writeAudit(req.authUser!.email, req.authUser!.id, 'blog.delete', req.params.id);
    res.json({ ok: true });
  });

  return router;
}
