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

/** Bing flags descriptions over 160 characters. Cut at a sentence, never mid-word. */
function metaDescription(text: string, fallback: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= 160) return clean;
  let out = '';
  for (const s of clean.split(/(?<=\.)\s+/)) {
    const next = out ? `${out} ${s}` : s;
    if (next.length > 160) break;
    out = next;
  }
  return out.length >= 70 ? out : fallback;
}

const FOOTER_LINKS: [string, string][] = [
  ['/permit-fees', 'Permit fees by city'],
  ['/how-it-works', 'How it works'],
  ['/sample-report', 'Sample report'],
  ['/pricing', 'Pricing'],
  ['/methodology', 'Methodology'],
  ['/data-center', 'Data center diligence'],
  ['/guarantee', 'Refund cases'],
  ['/affiliate', 'Share links'],
  ['/terms', 'Terms'],
  ['/privacy', 'Privacy'],
];

const FOOTER = `<!--rg-footer--><nav aria-label="Reg Guard pages"><p>${FOOTER_LINKS.map(
  ([href, label]) => `<a href="${href}">${esc(label)}</a>`
).join(' · ')}</p><p>Reg Guard (RegGuard) is a planning aid from Pitaniello Perkins LLC. Every line is labeled Source or Unverified. Not a quote, a filing, or legal advice.</p></nav><!--/rg-footer-->`;

function breadcrumbs(items: [string, string][]): string {
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map(([name, path], i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name,
      item: `${host}${path}`,
    })),
  };
  return `<script type="application/ld+json">${JSON.stringify(ld)}</script>`;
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
  head?: string;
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
  ${opts.head || ''}
  <style>
    body { margin: 0; font-family: Georgia, "Times New Roman", serif; background: #0f172a; color: #e5e7eb; }
    main { max-width: 40rem; margin: 0 auto; padding: 1.25rem 1rem 2rem; }
    h1 { font-size: 1.75rem; line-height: 1.2; margin: 0 0 0.75rem; }
    p { font-size: 1.05rem; line-height: 1.45; }
    a.cta { display: inline-block; margin-top: 0.5rem; background: #059669; color: #fff; text-decoration: none; font-weight: 700; padding: 0.8rem 1rem; border-radius: 0.6rem; }
    a { color: #6ee7b7; }
    ul { padding-left: 1.1rem; }
    li { margin: 0.45rem 0; }
    h2 { font-size: 1.2rem; margin: 1.5rem 0 0.5rem; }
    h3 { font-size: 1.05rem; margin: 1rem 0 0.35rem; }
    nav { margin-top: 2rem; font-size: 0.95rem; color: #94a3b8; }
  </style>
</head>
<body>
  <main>
    <h1>${esc(opts.h1)}</h1>
    <p>${esc(opts.sentence)}${source}</p>
    <p><a class="cta" href="${esc(opts.ctaHref)}">${esc(opts.cta)}</a></p>
    ${opts.extra || ''}
    ${FOOTER}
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
    href: 'https://dallascityhall.com/departments/sustainabledevelopment/buildinginspection/DCH%20documents/DSDFees%20%281%29.pdf',
    name: 'Dallas Permit Fee Schedule, effective July 1, 2025',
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
  frisco: {
    href: 'https://www.friscotexas.gov/DocumentCenter/View/864/Permit-Fee-Schedule-PDF',
    name: 'City of Frisco permit fee schedule, effective October 1, 2026',
  },
  irving: {
    href: 'https://irvingtx.gov/gov-rates-fees',
    name: 'City of Irving rates and fees, Building Inspection fees',
  },
  richardson: {
    href: 'https://library.municode.com/tx/richardson/codes/code_of_ordinances?nodeId=PTIICOOR_APXBMAFESC',
    name: 'Richardson Code of Ordinances, Appendix B Master Fee Schedule',
  },
  'fort-worth': {
    href: 'https://www.fortworthtexas.gov/files/assets/public/v/11/development-services/documents/resources-applications-forms-videos/f/fee-schedule-oct-2026.pdf',
    name: 'Fort Worth fee schedule, effective Oct 1, 2026',
  },
  'san-antonio': {
    href: 'https://docsonline.sanantonio.gov/DSDUploads/CurrentFeeSchedule.pdf',
    name: 'City of San Antonio FY 2027 Development Fee Schedule, revised October 2026',
  },
  mesa: {
    href: 'https://www.mesaaz.gov/files/assets/public/v/7/government/omb/fees-charges/development-services-fees.pdf',
    name: 'Mesa development services fees',
  },
  hillsboro: {
    href: 'https://www.hillsboro-oregon.gov/home/showpublisheddocument/30163/638378997346170000',
    name: 'Hillsboro fee schedule',
  },
  'loudoun-county': {
    href: 'https://www.loudoun.gov/DocumentCenter/View/170206/Fee-Schedule_2022-Update',
    name: 'Loudoun County fee schedule',
  },
  'prince-william-county': {
    href: 'https://www.pwcva.gov/assets/2021-04/12288.pdf',
    name: 'Prince William County fee schedule',
  },
  'new-albany': {
    href: 'https://newalbanyohio.org/wp-content/uploads/2026/10/Commercial-Fees-Schedule.pdf',
    name: 'New Albany commercial fees schedule',
  },
};

/** Lines read from the OFFICIAL_SOURCE document for that city. Each dollar is printed on that document. */
const SCHEDULE_LINES: Record<string, string[]> = {
  dallas: [
    'Table A-III, new commercial construction, valuation $0 to $2,000: $75.',
    'Table A-III, $2,000 to $25,000: valuation × 0.0095 + $100.',
    'Table A-III, $25,001 to $60,000: valuation × 0.0075 + $100.',
    'Table A-III, $60,001 to $200,000: valuation × 0.027665 + $350.',
    'Table A-III, $200,001 to $900,000: valuation × 0.006325 + $400.',
    'Table A-III, $900,001 to $1,500,000: valuation × 0.003895 + $500.',
    'Table A-III, $1,500,001 to $2,500,000: valuation × 0.003862 + $700.',
    'Table A-III, $2,500,001 to $5,000,000: valuation × 0.003630 + $850.',
    'Table A-III, $5,000,000 to $10,000,000: valuation × 0.005095 + $1,100.',
    'Table A-III, $10,000,000 or more: valuation × 0.002527 + $1,300.',
    'Table A-III minimum inspection: 1 trade $125; 9 or more trades $1,125.',
    'Commercial plan review: $0.046 per sq. ft. or $577, whichever is greater.',
    'Additional inspection service fee: $125 per trade inspection.',
    'Commercial alterations or repairs minimum: $175.',
    'Permit fee technology: $15 per document submitted.',
    'Those lines are not a permit total, and they are not added together.',
  ],
  'fort-worth': [
    'Table 1-B permit application fee, excluding signs: $33.08.',
    'Table 1-B technology fee: $16.87.',
    'Table 1-B plan review deposit, circulation required: $291.00. No circulation: $113.00. Those deposits are not a permit total.',
    'Table 1-C-1, use groups A, B, E, H, I, and M, new construction or addition, 0 to 30 sq. ft.: $102.00.',
    'Higher Table 1-C-1 brackets are formulas. They are not a permit total.',
    'Reinspection fee: $66.15.',
    'Those lines are not a permit total, and they are not added together.',
  ],
  frisco: [
    'Commercial building permit: 80% of the Table 1-A valuation fee.',
    'Non-refundable application fee: $300.',
    'Commercial reinspection: $75. That line is not the permit total.',
  ],
  irving: [
    'Commercial building permit: $0.45 per square foot of the area of work, $1,200 minimum.',
    'Plan review is additional: 25% of the permit fee, plus $3 per unit for multifamily and mixed use with residential.',
    'Shell building: 50% of the commercial permit fee. Interior finish, repair, or remodel: 80%.',
  ],
  richardson: [
    'New finished building, 0 to 2,500 sq. ft.: $1,200 minimum. 2,501 to 10,000 sq. ft.: $200 plus $0.40 per sq. ft.',
    'Commercial additions, alterations, repairs, and remodels: 1% of market value, $225 minimum.',
    'Re-inspection: $50.',
  ],
};

const STATE_NAME: Record<string, string> = {
  TX: 'Texas',
  AZ: 'Arizona',
  GA: 'Georgia',
  VA: 'Virginia',
  OH: 'Ohio',
  OR: 'Oregon',
};

function stateName(code: string): string {
  return STATE_NAME[code] || code;
}

const FEMA_MSC = 'https://msc.fema.gov/portal/home';
const NWI_MAPPER = 'https://www.fws.gov/program/national-wetlands-inventory/wetlands-mapper';

function checklist(city: string): string {
  return `<h2>Before you price a site in ${esc(city)}</h2>
<ol>
<li>Confirm the parcel is inside ${esc(city)}, not the county or a neighboring city. The Authority Having Jurisdiction sets the fee schedule.</li>
<li>Find the basis the schedule uses (valuation, floor area, or a flat line) and the number you will enter for it.</li>
<li>Read plan review and trade inspections as their own lines. Many schedules bill them on top of the building permit.</li>
<li>Check the flood zone for the parcel on the <a href="${FEMA_MSC}">FEMA Flood Map Service Center</a>.</li>
<li>Check mapped wetlands on the <a href="${NWI_MAPPER}">USFWS National Wetlands Inventory mapper</a>.</li>
<li>Ask the city and the utility whether impact, water, or wastewater fees are a separate line.</li>
</ol>`;
}

function lookupBlurb(city: string): string {
  return `<h2>Estimator next step</h2>
<p>Run the free address lookup for a live bid in ${esc(city)}. The free preview returns HOLD, CAUTION, or CLEAR, one permit sequence, and Source or Unverified on every line. No card. Estimator / Permit Runner ($79/mo) adds the forwardable Bid Risk Receipt the GC can keep, the unlocked punch list, and Saved Jobs. See <a href="/how-it-works">how it works</a>, the <a href="/sample-report">sample report</a>, and <a href="/pricing">pricing</a>.</p>`;
}

function ahjName(m: (typeof METRO_LANDINGS)[number]): string {
  if (/county/i.test(m.city)) return m.city;
  return `City of ${m.city}`;
}

function cityFaq(m: (typeof METRO_LANDINGS)[number], fact: string): string {
  const ahj = ahjName(m);
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      {
        '@type': 'Question',
        name: `What does the ${m.city} commercial permit fee schedule state?`,
        acceptedAnswer: { '@type': 'Answer', text: fact },
      },
      {
        '@type': 'Question',
        name: `What is the ${m.city} building permit checklist for a contractor?`,
        acceptedAnswer: {
          '@type': 'Answer',
          text: `Confirm the parcel is inside ${m.city}, read the official fee schedule, check flood and wetlands, and ask whether impact or utility fees are a separate line. Then run the free address lookup for a live bid. This page does not state a permit total.`,
        },
      },
      {
        '@type': 'Question',
        name: `Which AHJ owns a commercial site in ${m.city}?`,
        acceptedAnswer: {
          '@type': 'Answer',
          text: `${ahj} is the Authority Having Jurisdiction when the parcel is inside ${m.city}. Confirm the parcel is not in the county or a neighboring city before you price the bid.`,
        },
      },
      {
        '@type': 'Question',
        name: `How much does a commercial permit cost in ${m.city}?`,
        acceptedAnswer: {
          '@type': 'Answer',
          text: /permit total/i.test(fact) ? fact : `${fact} This page does not state a permit total.`,
        },
      },
    ],
  };
  return `<script type="application/ld+json">${JSON.stringify(ld)}</script>`;
}

function visibleFaq(m: (typeof METRO_LANDINGS)[number], fact: string): string {
  return `<h2>Questions estimators ask</h2>
<h3>How much does a commercial permit cost in ${esc(m.city)}?</h3>
<p>${esc(/permit total/i.test(fact) ? fact : `${fact} This page does not state a permit total.`)}</p>
<h3>What does the ${esc(m.city)} commercial permit fee schedule state?</h3>
<p>${esc(fact)}</p>
<h3>Which AHJ owns a commercial site in ${esc(m.city)}?</h3>
<p>${esc(ahjName(m))} is the Authority Having Jurisdiction when the parcel is inside ${esc(m.city)}. Confirm the parcel is not in the county or a neighboring city before you price the bid.</p>`;
}

const STATES = [...new Set(METRO_LANDINGS.map((m) => m.state))];

const hubSections = STATES.map((st) => {
  const items = METRO_LANDINGS.filter((m) => m.state === st)
    .map((m) => {
      const fact = scheduleFact(m);
      const source = OFFICIAL_SOURCE[m.slug];
      const cite = source ? ` <a href="${esc(source.href)}">${esc(source.name)}</a>` : '';
      return `<li><a href="/${m.slug}-permit-fees">${esc(m.city)} commercial permit fees</a> — ${esc(fact)}${cite}</li>`;
    })
    .join('\n');
  return `<h2>${esc(stateName(st))}</h2>\n<ul>\n${items}\n</ul>`;
}).join('\n');

writeFileSync(
  resolve(seoDir, 'permit-fees.html'),
  page({
    title: 'Commercial permit fees by city | Reg Guard',
    description:
      'Commercial permit fee schedules by city in Texas, Arizona, Georgia, Virginia, Ohio, and Oregon, each linked to the official schedule. Source or Unverified.',
    canonical: `${host}/permit-fees`,
    h1: 'Commercial permit fees by city',
    sentence:
      'This index links each city page. The city page states the schedule fact. When that page cites an official schedule, this index links that schedule too. If the schedule uses valuation or floor area, the city page says so and does not state a permit total. Planning aid. Source or Unverified.',
    cta: 'Run a free site lookup',
    ctaHref: '/#free-trial-form',
    head: breadcrumbs([
      ['Reg Guard', '/'],
      ['Permit fees by city', '/permit-fees'],
    ]),
    extra: `<h2>How to read a city line</h2>
<p>Most commercial schedules price the building permit from project valuation or floor area. A dollar on this page is a flat line the schedule itself prints, such as a minimum, an application fee, or a reinspection. It is never a permit total. Open the city page for the checklist, then confirm the line on the official schedule before bid or filing.</p>
${hubSections}`,
  })
);

for (const m of METRO_LANDINGS) {
  const fact = scheduleFact(m);
  const title = `${m.city} commercial permit fee schedule | ${m.city} commercial permit fees`;
  const description = metaDescription(
    `${m.city} commercial permit fee schedule. ${fact} Planning aid. Source or Unverified.`,
    `${m.city} commercial permit fee schedule: the cited line, what it does not state, and what to confirm before bid. Planning aid. Source or Unverified.`
  );
  const siblings = twoSiblings(m.slug);
  const related = [
    `<li><a href="/permit-fees">Permit fees by city</a></li>`,
    ...siblings.map(
      (s) => `<li><a href="/${s.slug}-permit-fees">${esc(s.city)} commercial permit fees</a></li>`
    ),
  ];
  for (const city of METRO_LANDINGS) {
    if (city.state !== m.state || city.slug === m.slug) continue;
    if (related.some((row) => row.includes(`/${city.slug}-permit-fees`))) continue;
    related.push(
      `<li><a href="/${city.slug}-permit-fees">${esc(city.city)} commercial permit fees</a></li>`
    );
  }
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
      cta: `Run the free address lookup for a live ${m.city} bid`,
      ctaHref: `/?city=${encodeURIComponent(m.city)}&state=${encodeURIComponent(m.state)}&utm_source=seo&utm_medium=organic&utm_campaign=metro_${m.slug}&utm_content=city_seo#free-trial-form`,
      head: `${breadcrumbs([
        ['Reg Guard', '/'],
        ['Permit fees by city', '/permit-fees'],
        [`${m.city} commercial permit fees`, `/${m.slug}-permit-fees`],
      ])}\n  ${cityFaq(m, fact)}`,
      extra: [
        `<h2>${esc(m.city)} AHJ</h2>\n<p>${esc(ahjName(m))} is the Authority Having Jurisdiction when the parcel is inside ${esc(m.city)}. Confirm the parcel is not in the county or a neighboring city. The fee schedule, the permit sequence, and the inspections follow that AHJ.</p>`,
        SCHEDULE_LINES[m.slug]
          ? `<h2>What the ${esc(m.city)} schedule states</h2>\n<ul>\n${SCHEDULE_LINES[m.slug]
              .map((line) => `<li>${esc(line)} Source.</li>`)
              .join('\n')}\n</ul>`
          : '',
        checklist(m.city),
        visibleFaq(m, fact),
        lookupBlurb(m.city),
        `<h2>More ${esc(stateName(m.state))} city pages</h2>\n<ul>\n${related.join('\n')}\n</ul>`,
      ]
        .filter(Boolean)
        .join('\n'),
      source: OFFICIAL_SOURCE[m.slug],
    })
  );
}

/** Hand-written pages keep their copy; the shared footer links every crawlable page. */
const HAND_PAGES = [
  'pricing',
  'how-it-works',
  'sample-report',
  'methodology',
  'guarantee',
  'affiliate',
  'data-center',
  'install',
];
for (const slug of HAND_PAGES) {
  const file = resolve(seoDir, `${slug}.html`);
  let html = readFileSync(file, 'utf8');
  if (html.includes('<!--rg-footer-->')) {
    html = html.replace(/<!--rg-footer-->[\s\S]*?<!--\/rg-footer-->/, FOOTER);
  } else {
    html = html.replace('</main>', `  ${FOOTER}\n  </main>`);
  }
  writeFileSync(file, html);
}

const indexPath = resolve(root, 'index.html');
let index = readFileSync(indexPath, 'utf8');
const nav = `<div id="root"><nav id="rg-city-nav"><h1>Reg Guard (RegGuard): HOLD, CAUTION, or CLEAR before you price a commercial site</h1><p>Enter a commercial address. Reg Guard returns the cited fee-schedule line, flood and wetland lookups, and a punch list. Every line is Source or Unverified. Planning aid. Not a quote or a filing.</p><p>Dallas commercial permit fees: the July 1, 2025 Permit Fee Schedule prices new commercial construction from Table A-III. Valuation from $0 to $2,000 is $75. Higher brackets are formulas. This page does not state a permit total. <a href="/dallas-permit-fees">Dallas commercial permit fees</a>.</p><p><a href="/permit-fees">Permit fees by city</a> · <a href="/how-it-works">How it works</a> · <a href="/sample-report">Sample report</a> · <a href="/pricing">Pricing</a> · <a href="/data-center">Data center diligence</a> · <a href="/llms.txt">Citation file</a>.</p><ul>${METRO_LANDINGS.map((m) => `<li><a href="/${m.slug}-permit-fees">${esc(m.city)}, ${esc(m.state)}</a></li>`).join('')}</ul></nav></div>`;
if (index.includes('id="rg-city-nav"')) {
  index = index.replace(/<div id="root">[\s\S]*?<\/nav><\/div>/, nav);
} else {
  index = index.replace('<div id="root"></div>', nav);
}
writeFileSync(indexPath, index);

const today = '2026-12-26';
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
