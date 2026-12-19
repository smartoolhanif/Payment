export interface SeoScoreCheck {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface SeoScoreResult {
  score: number;
  checks: SeoScoreCheck[];
}

export function evaluateSeoScore(input: {
  title: string;
  description: string;
  slug: string;
  focusKeyword: string;
  wordCount?: number;
  hasSingleH1?: boolean;
  ogImage?: string;
  canonical?: string;
  imagesMissingAlt?: number;
}): SeoScoreResult {
  const kw = input.focusKeyword.trim().toLowerCase();
  const titleLen = input.title.trim().length;
  const descLen = input.description.trim().length;
  const wc = input.wordCount ?? 350;

  const checks: SeoScoreCheck[] = [
    {
      id: 'title_len',
      label: 'SEO title length (30–60 chars)',
      passed: titleLen >= 30 && titleLen <= 60,
      detail: `Current: ${titleLen} chars`,
    },
    {
      id: 'desc_len',
      label: 'Meta description length (110–160 chars)',
      passed: descLen >= 110 && descLen <= 160,
      detail: `Current: ${descLen} chars`,
    },
    {
      id: 'kw_title',
      label: 'Focus keyword in SEO title',
      passed: Boolean(kw) && input.title.toLowerCase().includes(kw),
      detail: kw ? `Keyword: "${kw}"` : 'No focus keyword set',
    },
    {
      id: 'kw_desc',
      label: 'Focus keyword in meta description',
      passed: Boolean(kw) && input.description.toLowerCase().includes(kw),
      detail: kw ? `Checking "${kw}" in snippet` : 'Set a focus keyword',
    },
    {
      id: 'kw_url',
      label: 'Focus keyword in URL / slug',
      passed: Boolean(kw) && input.slug.toLowerCase().includes(kw.replace(/\s+/g, '-')),
      detail: `Slug: ${input.slug || '/'}`,
    },
    {
      id: 'h1',
      label: 'Single H1 heading present',
      passed: input.hasSingleH1 ?? true,
      detail: input.hasSingleH1 === false ? 'Multiple or missing H1 detected' : 'OK',
    },
    {
      id: 'word_count',
      label: 'Content word count (≥ 300 words)',
      passed: wc >= 300,
      detail: `${wc} words`,
    },
    {
      id: 'canonical',
      label: 'Canonical URL configured',
      passed: Boolean(input.canonical && input.canonical.trim().length > 0),
      detail: input.canonical || 'Missing canonical URL',
    },
    {
      id: 'og_image',
      label: 'OpenGraph social share image set',
      passed: Boolean(input.ogImage && input.ogImage.trim().length > 0),
      detail: input.ogImage ? 'Image attached' : 'Missing OG image',
    },
    {
      id: 'img_alt',
      label: 'All images have alt text',
      passed: (input.imagesMissingAlt ?? 0) === 0,
      detail: (input.imagesMissingAlt ?? 0) === 0 ? 'No missing alt attributes' : `${input.imagesMissingAlt} image(s) missing alt`,
    },
  ];

  const passedCount = checks.filter((c) => c.passed).length;
  const score = Math.round((passedCount / checks.length) * 100);
  return { score, checks };
}
