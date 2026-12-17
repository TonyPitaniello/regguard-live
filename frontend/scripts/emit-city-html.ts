/**
 * City pages Google can quote without running JavaScript.
 * Sentences come from metroCatalog feeNote. No new dollars.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { METRO_LANDINGS } from '../src/metroCatalog';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const seoDir = resolve(root, 'public/seo');
const host = 'https://app.regguardagent.com';

function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function page(opts: {
  title: string;
  description: string;
  canonical: string;
  h1: string;
  sentence: string;
  cta: string;
  ctaHref: string;
  extra?: string;
  source?: { href: string; name: string };
}): string {
  const source = opts.source
    ? ` <a href="${esc(opts.source.href)}">${esc(opts.source.name)}</a>`
    : '';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(opts.title)}</title>
  <meta name="description" content="${esc(opts.description)}" />
  <link rel="canonical" href="${esc(opts.canonical)}" />
  <style>
    body { margin: 0; font-family: Georgia, "Times New Roman", serif; background: #0f172a; color: #e5e7eb; }
    main { max-width: 40rem; margin: 0 auto; padding: 1.25rem 1rem 2rem; }
    h1 { font-size: 1.75rem; line-height: 1.2; margin: 0 0 0.75rem; }
    p { font-size: 1.05rem; line-height: 1.45; }
    a.cta { display: inline-block; margin-top: 0.5rem; background: #059669; color: #fff; text-decoration: none; font-weight: 700; padding: 0.8rem 1rem; border-radius: 0.6rem; }
    a { color: #6ee7b7; }
    ul { padding-left: 1.1rem; }
    li { margin: 0.45rem 0; }
  </style>
</head>
<body>
  <main>
    <h1>${esc(opts.h1)}</h1>
    <p>${esc(opts.sentence)}${source}</p>
    <p><a class="cta" href="${esc(opts.ctaHref)}">${esc(opts.cta)}</a></p>
    ${opts.extra || ''}
  </main>
</body>
</html>
`;
}

/** Schedule sentence already on the city record. No new dollars. */
function scheduleFact(m: (typeof METRO_LANDINGS)[number]): string {
  const kept = m.feeNote
    .split(/(?<=\.)\s+/)
    .filter((s) => !/for this address/i.test(s))
    .join(' ')
    .trim();
  let fact =
    /\$|confirm|open the/i.test(kept)
      ? kept
      : `Confirm the ${m.city} commercial fee schedule before bid or filing. ${kept}`;
  if (!/permit total/i.test(fact)) {
    fact = `${fact} This page does not state a permit total.`;
  }
  return fact.replace(/\s+/g, ' ').trim();
}

function twoSiblings(slug: string): (typeof METRO_LANDINGS)[number][] {
  const prefer = [
    'dallas',
    'plano',
    'austin',
    'phoenix',
    'atlanta',
    'columbus',
    'fort-worth',
    'san-antonio',
    'mesa',
    'hillsboro',
  ];
  const out: (typeof METRO_LANDINGS)[number][] = [];
  for (const s of prefer) {
    if (s === slug) continue;
    const found = METRO_LANDINGS.find((x) => x.slug === s);
    if (found) out.push(found);
    if (out.length === 2) break;
  }
  return out;
}

const DISCOVERED_SLUGS = [
  'arlington',
  'carrollton',
  'frisco',
  'garland',
  'houston',
  'irving',
  'mckinney',
  'richardson',
  'round-rock',
];

mkdirSync(seoDir, { recursive: true });

const FIRST_SLICE = ['dallas', 'plano', 'austin', 'round-rock'];

const OFFICIAL_SOURCE: Record<string, { href: string; name: string }> = {
  dallas: {
    href: 'https://dallascityhall.com/departments/sustainabledevelopment/buildinginspection/DCH%20documents/feesummary_725.pdf',
    name: 'Dallas fee summary, effective July 1, 2025',
  },
  plano: {
    href: 'https://content.civicplus.com/api/assets/465fd3b7-2f75-4bb6-9044-6a62da9fd3ba',
    name: 'Plano Ordinance 2025-11-4, effective January 2, 2026',
  },
  austin: {
    href: 'https://austin.widen.net/s/jwhpzhhrnp/fees_commercial',
    name: 'Austin commercial building plan review and permit fees, updated October 12, 2026',
  },
  'round-rock': {
    href: 'https://www.roundrocktexas.gov/wp-content/uploads/2025/11/pds-fees-summary.pdf',
    name: 'Round Rock Planning and Development Fees Summary',
  },
  phoenix: {
    href: 'https://www.phoenix.gov/content/dam/phoenix/pddsite/documents/impact-fees/fee-schedule.pdf',
    name: 'Phoenix PDD fee schedule, Ordinance G-7465, effective January 20, 2026',
  },
  atlanta: {
    href: 'https://www.atlantaga.gov/government/departments/city-planning/zoning-development-permitting-services/getting-started-with-our-zd-p-services',
    name: 'Atlanta zoning, development, and permitting fee tables',
  },
  columbus: {
    href: 'https://www.columbus.gov/files/sharedassets/city/v/13/building-and-zoning/fee-schedule/2026-combined-development-related-fee-schedule.pdf',
    name: 'Columbus 2026 combined development fee schedule',
  },
};

const hubItems = METRO_LANDINGS.map((m) => {
  const fact = scheduleFact(m);
  const source = OFFICIAL_SOURCE[m.slug];
  const cite = source ? ` <a href="${esc(source.href)}">${esc(source.name)}</a>` : '';
  return `<li><a href="/${m.slug}-permit-fees">${esc(m.city)} commercial permit fees</a> — ${esc(fact)}${cite}</li>`;
}).join('\n');

writeFileSync(
  resolve(seoDir, 'permit-fees.html'),
  page({
    title: 'Permit fees by city | Reg Guard',
    description:
      'One line per city: the city name, the schedule fact that page states, and the link. A dollar is printed only when the cited schedule states it. Planning aid. Source or Unverified.',
    canonical: `${host}/permit-fees`,
    h1: 'Permit fees by city',
    sentence:
      'This index links each city page. The city page states the schedule fact. When that page cites an official schedule, this index links that schedule too. If the schedule uses valuation or floor area, the city page says so and does not state a permit total. Planning aid. Source or Unverified.',
    cta: 'Run a free site lookup',
    ctaHref: '/#free-trial-form',
    extra: `<ul>\n${hubItems}\n</ul>`,
  })
);

for (const m of METRO_LANDINGS) {
  const fact = scheduleFact(m);
  const title = `${m.city} commercial permit fee schedule | ${m.city} commercial permit fees`;
  const description = `${m.city} commercial permit fee schedule. ${fact} Planning aid. Source or Unverified.`;
  const siblings = twoSiblings(m.slug);
  const related = [
    `<li><a href="/permit-fees">Permit fees by city</a></li>`,
    ...siblings.map(
      (s) => `<li><a href="/${s.slug}-permit-fees">${esc(s.city)} commercial permit fees</a></li>`
    ),
  ];
  if (FIRST_SLICE.includes(m.slug)) {
    for (const slug of FIRST_SLICE) {
      if (slug === m.slug) continue;
      if (related.some((row) => row.includes(`/${slug}-permit-fees`))) continue;
      const city = METRO_LANDINGS.find((x) => x.slug === slug);
      if (!city) continue;
      related.push(
        `<li><a href="/${city.slug}-permit-fees">${esc(city.city)} commercial permit fees</a></li>`
      );
    }
  }
  if (m.slug === 'dallas' || m.slug === 'plano') {
    for (const slug of DISCOVERED_SLUGS) {
      if (related.some((row) => row.includes(`/${slug}-permit-fees`))) continue;
      const city = METRO_LANDINGS.find((x) => x.slug === slug);
      if (!city) continue;
      related.push(
        `<li><a href="/${city.slug}-permit-fees">${esc(city.city)} commercial permit fees</a></li>`
      );
    }
  }
  writeFileSync(
    resolve(seoDir, `${m.slug}-permit-fees.html`),
    page({
      title,
      description,
      canonical: `${host}/${m.slug}-permit-fees`,
      h1: `${m.city} commercial permit fees`,
      sentence: `Permit fee schedule ${m.city}: ${fact} Planning aid. Source or Unverified. Not a quote or a filing.`,
      cta: `Run a free ${m.city} site lookup`,
      ctaHref: `/?city=${encodeURIComponent(m.city)}&state=${encodeURIComponent(m.state)}&utm_source=seo&utm_medium=organic&utm_campaign=metro_${m.slug}#free-trial-form`,
      extra: `<ul>\n${related.join('\n')}\n</ul>`,
      source: OFFICIAL_SOURCE[m.slug],
    })
  );
}

const indexPath = resolve(root, 'index.html');
let index = readFileSync(indexPath, 'utf8');
const nav = `<div id="root"><nav id="rg-city-nav"><p><a href="/permit-fees">Permit fees by city</a>. Planning aid. Source or Unverified.</p><ul>${METRO_LANDINGS.map((m) => `<li><a href="/${m.slug}-permit-fees">${esc(m.city)}, ${esc(m.state)}</a></li>`).join('')}</ul></nav></div>`;
if (index.includes('id="rg-city-nav"')) {
  index = index.replace(/<div id="root">[\s\S]*?<\/nav><\/div>/, nav);
} else {
  index = index.replace('<div id="root"></div>', nav);
}
writeFileSync(indexPath, index);

const today = '2026-12-17';
const locs = [
  ['/', '1.0'],
  ['/pricing', '0.7'],
  ['/sample-report', '0.7'],
  ['/methodology', '0.7'],
  ['/how-it-works', '0.7'],
  ['/permit-fees', '0.8'],
  ['/affiliate', '0.5'],
  ['/guarantee', '0.5'],
  ['/data-center', '0.6'],
  ['/install', '0.4'],
  ['/privacy', '0.3'],
  ['/terms', '0.3'],
  ...METRO_LANDINGS.map((m) => [`/${m.slug}-permit-fees`, '0.9'] as [string, string]),
];
const xml = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...locs.map(
    ([path, pri]) =>
      `  <url><loc>${host}${path}</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>${pri}</priority></url>`
  ),
  '</urlset>',
  '',
].join('\n');
writeFileSync(resolve(root, 'public/sitemap.xml'), xml);

console.log(`wrote ${METRO_LANDINGS.length} city pages`);
