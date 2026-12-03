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
}): string {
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
    main { max-width: 36rem; margin: 0 auto; padding: 1.25rem 1rem 2rem; }
    h1 { font-size: 1.75rem; line-height: 1.2; margin: 0 0 0.75rem; }
    p { font-size: 1.05rem; line-height: 1.45; }
    a.cta { display: inline-block; margin-top: 0.5rem; background: #059669; color: #fff; text-decoration: none; font-weight: 700; padding: 0.8rem 1rem; border-radius: 0.6rem; }
    a.quiet { color: #6ee7b7; }
    ul { padding-left: 1.1rem; }
    li { margin: 0.35rem 0; }
  </style>
</head>
<body>
  <main>
    <h1>${esc(opts.h1)}</h1>
    <p>${esc(opts.sentence)}</p>
    <p><a class="cta" href="${esc(opts.ctaHref)}">${esc(opts.cta)}</a></p>
    ${opts.extra || ''}
    <p><a class="quiet" href="/permit-fees">All permit-fee cities</a></p>
  </main>
</body>
</html>
`;
}

mkdirSync(seoDir, { recursive: true });

const links = METRO_LANDINGS.map(
  (m) => `<li><a href="/${m.slug}-permit-fees">${esc(m.city)}, ${esc(m.state)} permit fees</a></li>`
).join('\n');

writeFileSync(
  resolve(seoDir, 'permit-fees.html'),
  page({
    title: 'Permit fees by city | Reg Guard',
    description:
      'City permit-fee pages for estimators. A dollar is printed only when the cited schedule states it. Planning aid. Source or Unverified.',
    canonical: `${host}/permit-fees`,
    h1: 'Permit fees by city',
    sentence:
      'Each city page states only what that city’s schedule states. If the schedule uses valuation or floor area, the page says confirm on the schedule and prints no permit total. Planning aid. Source or Unverified.',
    cta: 'Run a free site lookup',
    ctaHref: '/#free-trial-form',
    extra: `<ul>\n${links}\n</ul>`,
  })
);

for (const m of METRO_LANDINGS) {
  const title = `${m.city} ${m.state} permit fees | Reg Guard`;
  // A city page has no address, so drop any "for this address" sentence from the catalog note.
  const kept = m.feeNote
    .split(/(?<=\.)\s+/)
    .filter((s) => !/for this address/i.test(s))
    .join(' ');
  // With no stated dollar and no pointer to the schedule, say confirm-on-schedule. No number.
  const feeNote =
    /\$|confirm|open the/i.test(kept) ? kept : `Confirm the ${m.city} commercial fee schedule before bid or filing. ${kept}`;
  // Never cut the description: the planning-aid and Source or Unverified words must survive.
  const description = `${feeNote} Planning aid. Source or Unverified.`;
  writeFileSync(
    resolve(seoDir, `${m.slug}-permit-fees.html`),
    page({
      title,
      description,
      canonical: `${host}/${m.slug}-permit-fees`,
      h1: `${m.city} ${m.state} permit fees`,
      sentence: `${feeNote} Planning aid. Source or Unverified. Not a quote or a filing.`,
      cta: `Run a free ${m.city} site lookup`,
      ctaHref: `/?city=${encodeURIComponent(m.city)}&state=${encodeURIComponent(m.state)}&utm_source=seo&utm_medium=organic&utm_campaign=metro_${m.slug}#free-trial-form`,
    })
  );
}

const indexPath = resolve(root, 'index.html');
let index = readFileSync(indexPath, 'utf8');
const nav = `<div id="root"><nav id="rg-city-nav"><p>Permit fees by city. Planning aid. Source or Unverified.</p><ul>${METRO_LANDINGS.map((m) => `<li><a href="/${m.slug}-permit-fees">${esc(m.city)}, ${esc(m.state)}</a></li>`).join('')}</ul></nav></div>`;
if (index.includes('id="rg-city-nav"')) {
  index = index.replace(/<div id="root">[\s\S]*?<\/nav><\/div>/, nav);
} else {
  index = index.replace('<div id="root"></div>', nav);
}
writeFileSync(indexPath, index);

const today = '2026-12-02';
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
