/**
 * City pages Google can quote without running JavaScript.
 * Figures come from city-schedules.json, transcribed from each official schedule.
 * Never compute a figure here.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { METRO_LANDINGS, type MetroLanding } from '../src/metroCatalog';

type Source = { href: string; name: string };
type Faq = { q: string; a: string };
type Schedule = {
  source: Source;
  extraSources: Source[];
  checked: string;
  basis: string;
  headline: string;
  summary: string;
  meta: string;
  upcoming?: string;
  table: { caption: string; columns: string[]; rows: string[][] };
  other: string[];
  notes: string[];
  faq: Faq[];
};

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const seoDir = resolve(root, 'public/seo');
const host = 'https://app.regguardagent.com';
const today = new Date().toISOString().slice(0, 10);

const SCHEDULES: Record<string, Schedule> = JSON.parse(
  readFileSync(resolve(root, 'scripts/city-schedules.json'), 'utf8')
);

/** Cities whose schedule could not be opened. The page stays reachable but out of search. */
const UNVERIFIED_SOURCE: Record<string, Source> = {
  garland: { href: 'https://www.garlandtx.gov/2152/Building-Permit', name: 'City of Garland Building Permit page' },
};

/** Hand-written pages with nothing for a searcher yet. */
const NOINDEX_HAND_PAGES = ['affiliate'];

const FEMA_MSC = 'https://msc.fema.gov/portal/home';
const NWI_MAPPER = 'https://www.fws.gov/program/national-wetlands-inventory/wetlands-mapper';

function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function longDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

const link = (s: Source) => `<a href="${esc(s.href)}">${esc(s.name)}</a>`;
const cityPath = (m: MetroLanding) => `/${m.slug}-permit-fees`;
const cityLink = (m: MetroLanding, label = `${m.city} commercial permit fees`) =>
  `<a href="${cityPath(m)}">${esc(label)}</a>`;
const list = (items: string[]) => `<ul>\n${items.map((i) => `<li>${esc(i)}</li>`).join('\n')}\n</ul>`;

const FOOTER_LINKS: [string, string][] = [
  ['/', 'Reg Guard home'],
  ['/permit-fees', 'Permit fees by city'],
  ['/how-it-works', 'How it works'],
  ['/sample-report', 'Sample report'],
  ['/pricing', 'Pricing'],
  ['/methodology', 'Methodology'],
  ['/data-center', 'Data center diligence'],
  ['/guarantee', 'Refund cases'],
  ['/terms', 'Terms'],
  ['/privacy', 'Privacy'],
];

const FOOTER = `<!--rg-footer--><nav aria-label="Reg Guard pages"><p>${FOOTER_LINKS.map(
  ([href, label]) => `<a href="${href}">${esc(label)}</a>`
).join(' · ')}</p><p>Reg Guard (RegGuard) is a planning aid from Pitaniello Perkins LLC. Every line is labeled Source or Unverified. Not a quote, a filing, or legal advice. Corrections: <a href="mailto:support@regguardagent.com">support@regguardagent.com</a>.</p></nav><!--/rg-footer-->`;

const ld = (data: object) =>
  `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...data }).replace(/</g, '\\u003c')}</script>`;

function breadcrumbs(items: [string, string][]): string {
  return ld({
    '@type': 'BreadcrumbList',
    itemListElement: items.map(([name, path], i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name,
      item: `${host}${path}`,
    })),
  });
}

function faqLd(items: Faq[]): string {
  return ld({
    '@type': 'FAQPage',
    mainEntity: items.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  });
}

const faqHtml = (items: Faq[]) => items.map((f) => `<h3>${esc(f.q)}</h3>\n<p>${esc(f.a)}</p>`).join('\n');

function table(caption: string, columns: string[], rows: string[][]): string {
  return `<div class="scroll"><table>
<caption>${esc(caption)}</caption>
<thead><tr>${columns.map((c) => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead>
<tbody>
${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('\n')}
</tbody>
</table></div>`;
}

function page(opts: {
  title: string;
  description: string;
  path: string;
  h1: string;
  lead: string;
  cta: string;
  ctaHref: string;
  body: string;
  head?: string;
  noindex?: boolean;
}): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(opts.title)}</title>
  <meta name="description" content="${esc(opts.description)}" />
  ${opts.noindex ? '<meta name="robots" content="noindex, follow" />\n  ' : ''}<link rel="canonical" href="${host}${opts.path}" />
  <meta property="og:type" content="article" />
  <meta property="og:site_name" content="Reg Guard" />
  <meta property="og:title" content="${esc(opts.title)}" />
  <meta property="og:description" content="${esc(opts.description)}" />
  <meta property="og:url" content="${host}${opts.path}" />
  <link rel="icon" type="image/png" href="/icons/favicon-32.png" />
  ${opts.head || ''}
  <style>
    body { margin: 0; font-family: Georgia, "Times New Roman", serif; background: #0f172a; color: #e5e7eb; }
    main { max-width: 48rem; margin: 0 auto; padding: 1.25rem 1rem 2rem; }
    h1 { font-size: 1.75rem; line-height: 1.2; margin: 0 0 0.75rem; }
    p, li { font-size: 1.05rem; line-height: 1.45; }
    a.cta { display: inline-block; margin-top: 0.5rem; background: #059669; color: #fff; text-decoration: none; font-weight: 700; padding: 0.8rem 1rem; border-radius: 0.6rem; }
    a { color: #6ee7b7; }
    ul { padding-left: 1.1rem; }
    li { margin: 0.45rem 0; }
    h2 { font-size: 1.25rem; margin: 1.75rem 0 0.5rem; }
    h3 { font-size: 1.05rem; margin: 1rem 0 0.35rem; }
    .meta { color: #94a3b8; font-size: 0.95rem; }
    .notice { border-left: 3px solid #fbbf24; padding-left: 0.75rem; }
    .scroll { overflow-x: auto; }
    table { border-collapse: collapse; width: 100%; font-family: system-ui, sans-serif; font-size: 0.92rem; }
    caption { text-align: left; font-weight: 700; padding-bottom: 0.5rem; }
    th, td { text-align: left; vertical-align: top; padding: 0.45rem 0.6rem; border-bottom: 1px solid #334155; }
    th { background: #1e293b; }
    nav { margin-top: 2rem; font-size: 0.95rem; color: #94a3b8; }
  </style>
</head>
<body>
  <main>
    <h1>${esc(opts.h1)}</h1>
    <p>${esc(opts.lead)}</p>
    ${opts.body}
    <p><a class="cta" href="${esc(opts.ctaHref)}">${esc(opts.cta)}</a></p>
    ${FOOTER}
  </main>
</body>
</html>
`;
}

const STATE_NAME: Record<string, string> = {
  TX: 'Texas',
  AZ: 'Arizona',
  GA: 'Georgia',
  VA: 'Virginia',
  OH: 'Ohio',
  OR: 'Oregon',
};

// Hand-edited pages: pass their paths, e.g. `npx tsx scripts/emit-city-html.ts /how-it-works`.
const changed = new Set<string>(process.argv.slice(2));
function emit(path: string, file: string, content: string) {
  const before = existsSync(file) ? readFileSync(file, 'utf8') : '';
  if (before !== content) {
    changed.add(path);
    writeFileSync(file, content);
  }
}

mkdirSync(seoDir, { recursive: true });

const cited = METRO_LANDINGS.filter((m) => SCHEDULES[m.slug]);
const latest = cited.map((m) => SCHEDULES[m.slug].checked).sort().pop() || today;

function nearby(m: MetroLanding): MetroLanding[] {
  const same = cited.filter((c) => c.state === m.state && c.slug !== m.slug);
  if (same.length) return same;
  return cited.filter((c) => ['phoenix', 'columbus', 'loudoun-county', 'atlanta', 'hillsboro'].includes(c.slug) && c.slug !== m.slug);
}

function cityPage(m: MetroLanding): string {
  const path = cityPath(m);
  const s = SCHEDULES[m.slug];
  const ahj = /county/i.test(m.city) ? m.city : `City of ${m.city}`;
  const cta = `Run the free address lookup for a live ${m.city} bid`;
  const ctaHref = `/?city=${encodeURIComponent(m.city)}&state=${encodeURIComponent(m.state)}&utm_source=seo&utm_medium=organic&utm_campaign=metro_${m.slug}&utm_content=city_seo#free-trial-form`;
  const peers = nearby(m);
  const related = `<h2>${peers.some((p) => p.state === m.state) ? `Other ${STATE_NAME[m.state]} fee schedules` : 'Other fee schedules'}</h2>
<p>${peers.map((p) => cityLink(p, p.city)).join(' · ')} · <a href="/permit-fees">Compare all cities</a></p>`;
  const site = `<h2>${esc(m.city)} AHJ and site checks</h2>
<p>The Authority Having Jurisdiction is ${esc(ahj)} when the parcel is inside its limits. Before you price the site, check the <a href="${FEMA_MSC}">FEMA flood map</a> and the <a href="${NWI_MAPPER}">USFWS wetlands mapper</a>, or let Reg Guard run both for one address.</p>`;
  const crumbs = breadcrumbs([
    ['Reg Guard', '/'],
    ['Permit fees by city', '/permit-fees'],
    [`${m.city} commercial permit fees`, path],
  ]);

  if (!s) {
    const src = UNVERIFIED_SOURCE[m.slug];
    return page({
      title: `${m.city}, ${m.state} commercial permit fees | Reg Guard`,
      description: `Where to find the official ${m.city} commercial building permit fees. Reg Guard has not verified current figures for ${m.city}.`,
      path,
      h1: `${m.city} commercial permit fees`,
      lead: `Unverified. Reg Guard has not confirmed current ${m.city} figures against the official schedule, so this page prints none.`,
      cta,
      ctaHref,
      noindex: true,
      body: `${src ? `<p>Official source: ${link(src)}</p>` : ''}\n${site}\n${related}`,
    });
  }

  const sources = [s.source, ...s.extraSources];
  const body = [
    `<p class="meta">Source: ${sources.map(link).join('; ')}. Checked <time datetime="${s.checked}">${longDate(s.checked)}</time>.</p>`,
    s.upcoming ? `<p class="notice">${esc(s.upcoming)}</p>` : '',
    `<h2>${esc(m.city)} commercial building permit fee table</h2>`,
    table(s.table.caption, s.table.columns, s.table.rows.map((r) => r.map(esc))),
    `<p class="meta">Each figure is copied from the official schedule. This page does not state a permit total or add lines together. Confirm with ${esc(ahj)} before you bid.</p>`,
    `<h2>Other ${esc(m.city)} permit and inspection fees</h2>`,
    list(s.other),
    `<h2>How ${esc(m.city)} applies these fees</h2>`,
    list(s.notes),
    `<h2>Questions about ${esc(m.city)} permit fees</h2>`,
    faqHtml(s.faq),
    site,
    related,
  ]
    .filter(Boolean)
    .join('\n');

  return page({
    title: `${m.city}, ${m.state} commercial permit fee schedule | Reg Guard`,
    description: s.meta,
    path,
    h1: `${m.city} commercial permit fees`,
    lead: s.summary,
    cta,
    ctaHref,
    head: [
      crumbs,
      ld({
        '@type': 'WebPage',
        name: `${m.city} commercial permit fees`,
        url: `${host}${path}`,
        dateModified: s.checked,
        lastReviewed: s.checked,
        publisher: { '@type': 'Organization', name: 'Pitaniello Perkins LLC', url: `${host}/` },
        citation: sources.map((x) => ({ '@type': 'CreativeWork', name: x.name, url: x.href })),
      }),
      faqLd(s.faq),
    ].join('\n  '),
    body,
  });
}

for (const m of METRO_LANDINGS) {
  emit(cityPath(m), resolve(seoDir, `${m.slug}-permit-fees.html`), cityPage(m));
}

/* Hub: one comparison across every cited schedule. */
const names = (pred: (s: Schedule) => boolean) =>
  cited.filter((m) => pred(SCHEDULES[m.slug])).map((m) => m.city);
const byValuation = names((s) => s.basis === 'Valuation');
const byArea = names((s) => s.basis === 'Floor area');
const joinNames = (a: string[]) => (a.length > 1 ? `${a.slice(0, -1).join(', ')}, and ${a[a.length - 1]}` : a.join(''));

const hubFaq: Faq[] = [
  {
    q: 'How are commercial building permit fees calculated?',
    a: `Most cities use either project valuation or floor area. Of the ${cited.length} schedules compared here, ${byValuation.length} use valuation (${joinNames(byValuation)}) and ${byArea.length} use floor area (${joinNames(byArea)}). Plan review, trade permits, and surcharges are often separate lines.`,
  },
  {
    q: 'Is plan review included in the commercial building permit fee?',
    a: 'It depends on the city. Arlington charges a non-refundable plan review fee of 35% of the building permit fee at submittal. Plano collects a 65% deposit that is applied to the total permit fee. McKinney charges a flat $200.00.',
  },
  {
    q: 'How much does a commercial certificate of occupancy cost?',
    a: 'It varies by city. Dallas lists $375 for a general certificate of occupancy, McKinney $100.00, and Carrollton $100.00. Atlanta charges $200 per floor for a new commercial building of 1-7 stories. Phoenix includes the certificate in the permit fee when it is issued at the end of construction.',
  },
  {
    q: 'Do these figures include impact and utility fees?',
    a: 'No. The comparison covers building permit lines. Impact, water, and wastewater fees are usually on separate schedules.',
  },
];

const hubRows = cited.map((m) => {
  const s = SCHEDULES[m.slug];
  return [cityLink(m, `${m.city}, ${m.state}`), esc(s.basis), esc(s.headline), link({ href: s.source.href, name: 'Official schedule' })];
});

emit(
  '/permit-fees',
  resolve(seoDir, 'permit-fees.html'),
  page({
    title: `Commercial permit fees by city: ${cited.length} schedules compared | Reg Guard`,
    description: `Compare commercial building permit fees in ${cited.length} cities and counties, including Dallas, Austin, Houston, Phoenix, and Atlanta, with official sources.`,
    path: '/permit-fees',
    h1: 'Commercial permit fees by city',
    lead: `This comparison shows how ${cited.length} cities and counties price a commercial building permit. ${byValuation.length} use project valuation and ${byArea.length} use floor area. Every figure is copied from the official schedule linked in its row.`,
    cta: 'Run a free site lookup',
    ctaHref: '/?utm_source=seo&utm_medium=organic&utm_campaign=permit_fees_hub#free-trial-form',
    head: [
      breadcrumbs([
        ['Reg Guard', '/'],
        ['Permit fees by city', '/permit-fees'],
      ]),
      ld({
        '@type': 'ItemList',
        name: 'Commercial permit fees by city',
        itemListElement: cited.map((m, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name: `${m.city} commercial permit fees`,
          url: `${host}${cityPath(m)}`,
        })),
      }),
      faqLd(hubFaq),
    ].join('\n  '),
    body: `<p class="meta">Schedules checked <time datetime="${latest}">${longDate(latest)}</time>.</p>
${table('How each jurisdiction prices a commercial building permit', ['Jurisdiction', 'Basis', 'One line from the schedule', 'Source'], hubRows)}
<p class="meta">Each row shows one line so you can see the structure. Open the city for the full table. This page does not state a permit total.</p>
<h2>Questions about commercial permit fees</h2>
${faqHtml(hubFaq)}
<h2>Citing this comparison</h2>
<p>You can cite or link this table. Please credit Reg Guard and link ${host}/permit-fees.</p>`,
  })
);

/* Hand-written pages keep their copy; the shared footer links every crawlable page. */
const HAND_PAGES = ['pricing', 'how-it-works', 'sample-report', 'methodology', 'guarantee', 'affiliate', 'data-center', 'install'];
const DC_MARKETS = ['loudoun-county', 'prince-william-county', 'phoenix', 'mesa', 'columbus', 'new-albany', 'hillsboro', 'dallas', 'fort-worth'];

for (const slug of HAND_PAGES) {
  const file = resolve(seoDir, `${slug}.html`);
  let html = readFileSync(file, 'utf8');
  if (html.includes('<!--rg-footer-->')) {
    html = html.replace(/<!--rg-footer-->[\s\S]*?<!--\/rg-footer-->/, () => FOOTER);
  } else {
    html = html.replace('</main>', () => `  ${FOOTER}\n  </main>`);
  }
  if (NOINDEX_HAND_PAGES.includes(slug) && !html.includes('name="robots"')) {
    html = html.replace('<link rel="canonical"', '<meta name="robots" content="noindex, follow" />\n  <link rel="canonical"');
  }
  if (slug === 'data-center') {
    const rows = DC_MARKETS.map((k) => METRO_LANDINGS.find((m) => m.slug === k))
      .filter((m): m is MetroLanding => Boolean(m && SCHEDULES[m.slug]))
      .map((m) => `<li>${cityLink(m, `${m.city}, ${m.state}`)}: ${esc(SCHEDULES[m.slug].summary)}</li>`);
    html = html.replace(/<!--rg-markets-->[\s\S]*?<!--\/rg-markets-->/, () => `<!--rg-markets--><ul>\n${rows.join('\n')}\n</ul><!--/rg-markets-->`);
  }
  emit(`/${slug}`, file, html);
}

/* Homepage shell for crawlers that do not run JavaScript. */
const indexPath = resolve(root, 'index.html');
const index = readFileSync(indexPath, 'utf8');
const nav = `<div id="root"><nav id="rg-city-nav"><h1>Reg Guard (RegGuard): pre-bid site diligence for commercial contractors</h1><p>Enter a commercial address. Reg Guard finds the city or county with jurisdiction and returns HOLD, CAUTION, or CLEAR, with the cited fee-schedule line, flood and wetland lookups, and a punch list. Every line is Source or Unverified. Planning aid. Not a quote or a filing.</p><p>Free preview. Estimator / Permit Runner $79/mo. Contractor Pro $149/mo. IC Diligence Bundle $1,500 for one site.</p><p><a href="/permit-fees">Compare commercial permit fees by city</a> · <a href="/how-it-works">How it works</a> · <a href="/sample-report">Sample report</a> · <a href="/pricing">Pricing</a> · <a href="/methodology">Methodology</a> · <a href="/data-center">Data center diligence</a>.</p><ul>${cited.map((m) => `<li>${cityLink(m, `${m.city}, ${m.state} commercial permit fees`)}</li>`).join('')}</ul><p>RegGuard by Pitaniello Perkins LLC — contractor Bid Risk Receipts and pre-bid diligence. Legal: <a href="https://app.regguardagent.com/privacy">Privacy Policy</a> <a href="https://app.regguardagent.com/terms">Terms of Service</a> <a href="https://app.regguardagent.com/sms-opt-in">SMS Opt-In</a> <a href="https://app.regguardagent.com/a2p-evidence">A2P Evidence</a> <span data-nosnippet>We do not share, sell, or provide your mobile phone number or messaging consent data to third parties or affiliates for marketing or promotional purposes. Message frequency varies. Message and data rates may apply. Reply STOP to opt out; HELP for help.</span> Support: support@regguardagent.com</p></nav></div>`;
emit('/', indexPath, index.replace(/<div id="root">[\s\S]*?<\/nav><\/div>/, () => nav));

/* llms.txt: same facts as the pages. */
const md = (s: Source) => `[${s.name}](${s.href})`;
const mdCity = (m: MetroLanding) => `[${m.city} commercial permit fees](${host}${cityPath(m)})`;
const llms = `# Reg Guard

> Reg Guard (RegGuard) is a pre-bid site diligence tool for commercial contractors, estimators, and permit runners, made by Pitaniello Perkins LLC. Enter a commercial address and it returns HOLD, CAUTION, or CLEAR before you price the site.

- Website: ${host}/
- What a run returns: the Authority Having Jurisdiction, a cited fee-schedule line, a FEMA flood lookup, a National Wetlands Inventory lookup, and a punch list with an owner and due window on each item.
- Evidence: every line is labeled Source or Unverified. A dollar is printed only when the cited schedule states it.
- Fee schedules compared: ${cited.length} cities and counties in Texas, Arizona, Georgia, Virginia, Ohio, and Oregon.
- Price: free preview; Estimator / Permit Runner $79/mo; Contractor Pro $149/mo; IC Diligence Bundle $1,500 for one site.
- Limits: a planning aid. It is not a quote, a Phase I ESA, an interconnection study, or an AHJ filing. It does not state a permit total.
- Contact: support@regguardagent.com

## Product

- [How Reg Guard works](${host}/how-it-works): the four steps of a pre-bid site check and what each stamp means.
- [Sample Bid Risk Receipt](${host}/sample-report): a sample report for a Fort Worth site.
- [Pricing](${host}/pricing): what each plan includes.
- [Methodology](${host}/methodology): sources and how lines are labeled.
- [Data center site diligence](${host}/data-center): permit fees, flood, and wetlands for data center markets.

## Commercial permit fees by city

Schedules checked ${longDate(latest)}. Full comparison: [Commercial permit fees by city](${host}/permit-fees). These pages do not state a permit total.

${cited.map((m) => `- ${mdCity(m)}: ${SCHEDULES[m.slug].summary} Source: ${md(SCHEDULES[m.slug].source)}.`).join('\n')}

## Questions

- What tool checks permit fees, flood zones, and wetlands before a commercial bid? Reg Guard checks all three for one commercial address and returns HOLD, CAUTION, or CLEAR. [How Reg Guard works](${host}/how-it-works)
- What does Reg Guard cost? The preview is free. Estimator / Permit Runner is $79/mo, Contractor Pro is $149/mo, and the IC Diligence Bundle is $1,500 for one site. [Pricing](${host}/pricing)
${hubFaq.map((f) => `- ${f.q} ${f.a} [Commercial permit fees by city](${host}/permit-fees)`).join('\n')}
${cited.flatMap((m) => SCHEDULES[m.slug].faq.map((f) => `- ${f.q} ${f.a} ${mdCity(m)}`)).join('\n')}
`;
emit('/llms.txt', resolve(root, 'public/ai/llms.txt'), llms);

/* Sitemap: lastmod moves only when that page changed. */
const sitemapPath = resolve(root, 'public/sitemap.xml');
const previous = new Map<string, string>();
if (existsSync(sitemapPath)) {
  for (const hit of readFileSync(sitemapPath, 'utf8').matchAll(/<loc>([^<]+)<\/loc><lastmod>([^<]+)<\/lastmod>/g)) {
    previous.set(hit[1], hit[2]);
  }
}
const locs = [
  '/',
  '/permit-fees',
  ...HAND_PAGES.filter((p) => !NOINDEX_HAND_PAGES.includes(p)).map((p) => `/${p}`),
  '/privacy',
  '/terms',
  ...cited.map(cityPath),
];
const xml = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...locs.map((p) => {
    const loc = `${host}${p}`;
    const lastmod = changed.has(p) ? today : previous.get(loc) || today;
    return `  <url><loc>${loc}</loc><lastmod>${lastmod}</lastmod></url>`;
  }),
  '</urlset>',
  '',
].join('\n');
writeFileSync(sitemapPath, xml);

console.log(`wrote ${METRO_LANDINGS.length} city pages (${cited.length} cited); ${changed.size} changed`);
