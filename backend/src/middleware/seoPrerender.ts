import type { Request, Response, NextFunction } from 'express';
import type { DbInstance } from '../../db/index.js';

const BOT_UA_RE = /googlebot|bingbot|slurp|duckduckbot|baiduspider|yandex|facebookexternalhit|twitterbot|linkedinbot|whatsapp|telegrambot/i;

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Lightweight crawler prerender middleware.
 * Serves SEO meta tags, OpenGraph tags, Twitter cards, and JSON-LD directly to search/social bots
 * while normal browsers load the React SPA.
 */
export function createSeoPrerenderMiddleware(db: DbInstance) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ua = String(req.headers['user-agent'] ?? '');
    if (req.method !== 'GET' || !BOT_UA_RE.test(ua) || req.path.startsWith('/api/')) {
      next();
      return;
    }

    // Check active 301/302 redirect first
    const redir = db
      .prepare('SELECT target_url, status_code FROM redirects WHERE source_path = ? AND active = 1 LIMIT 1')
      .get(req.path) as { target_url: string; status_code: number } | undefined;
    if (redir) {
      db.prepare('UPDATE redirects SET hits = hits + 1 WHERE source_path = ?').run(req.path);
      res.redirect(redir.status_code, redir.target_url);
      return;
    }

    const page = db
      .prepare('SELECT * FROM seo_pages WHERE path = ? LIMIT 1')
      .get(req.path) as
      | {
          seo_title: string;
          meta_description: string;
          canonical_url: string;
          robots: string;
          og_title: string;
          og_description: string;
          og_image: string;
          twitter_card: string;
          schema_type: string;
        }
      | undefined;

    if (!page) {
      next();
      return;
    }

    const jsonLd = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': page.schema_type || 'WebPage',
      name: page.seo_title,
      description: page.meta_description,
      url: page.canonical_url || `https://paynest.example${req.path}`,
    });

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(page.seo_title)}</title>
  <meta name="description" content="${escapeHtml(page.meta_description)}" />
  <meta name="robots" content="${escapeHtml(page.robots)}" />
  ${page.canonical_url ? `<link rel="canonical" href="${escapeHtml(page.canonical_url)}" />` : ''}
  <meta property="og:title" content="${escapeHtml(page.og_title || page.seo_title)}" />
  <meta property="og:description" content="${escapeHtml(page.og_description || page.meta_description)}" />
  ${page.og_image ? `<meta property="og:image" content="${escapeHtml(page.og_image)}" />` : ''}
  <meta name="twitter:card" content="${escapeHtml(page.twitter_card || 'summary_large_image')}" />
  <script type="application/ld+json">${jsonLd}</script>
</head>
<body>
  <h1>${escapeHtml(page.seo_title)}</h1>
  <p>${escapeHtml(page.meta_description)}</p>
</body>
</html>`);
  };
}
