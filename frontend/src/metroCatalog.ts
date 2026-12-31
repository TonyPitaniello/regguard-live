/** Beachhead metros — keep slugs in sync with backend city_packs / passive_campaign. */

export type MetroLanding = {
  slug: string;
  city: string;
  state: string;
  title: string;
  headline: string;
  bullets: string[];
  feeNote: string;
  samplePdf?: boolean;
};

export const METRO_LANDINGS: MetroLanding[] = [
  {
    slug: 'plano',
    city: 'Plano',
    state: 'TX',
    title: 'Plano TX permit fees & pre-bid gotchas',
    headline: 'Bid-day CYA for Plano AHJ work — not a code encyclopedia',
    bullets: [
      'Plano Ord. 250.50 grounding (dual 8-ft rods @ 20 ft, 2/0 bond) when citeable',
      'Electrical permit amounts are on the Jan 2, 2026 schedule (Ordinance 2025-11-4). $75 on that schedule is the first reinspection, not the permit total.',
      'Every line is Source or Unverified — forward only what you can defend',
    ],
    feeNote: 'Plano prices a commercial building permit from valuation on Table 1 of Ordinance 2025-11-4. At $500,001 and over the fee is $5.25 per $1,000.00 of valuation, and the plan review deposit is 65% of the building permit fee. This page does not state a permit total.',
    samplePdf: true,
  },
  {
    slug: 'dallas',
    city: 'Dallas',
    state: 'TX',
    title: 'Dallas TX permit fees & pre-bid gotchas',
    headline: 'Bid-day CYA for Dallas commercial / industrial bids',
    bullets: [
      'DallasNow record type is Commercial New Construction or an alteration.',
      'The July 1, 2025 Permit Fee Schedule prices new commercial construction from Table A-III. Valuation from $0 to $2,000 is $75. Higher brackets are formulas.',
      'Forward the receipt. The punch the GC can keep stays on Estimator ($79/mo). No schedule states a contingency percent for this address.',
    ],
    feeNote:
      'The July 1, 2025 Permit Fee Schedule prices new commercial construction from Table A-III. Valuation from $0 to $2,000 is $75. Higher brackets are formulas. This page does not state a permit total.',
  },
  {
    slug: 'austin',
    city: 'Austin',
    state: 'TX',
    title: 'Austin TX permit fees & pre-bid gotchas',
    headline: 'Pre-bid punch list for Austin Design Criteria risks',
    bullets: [
      'Austin gas-relief clearance and service-upgrade patterns when citeable',
      'Source or Unverified on every punch line',
      'Next step is Estimator ($79/mo) for the Receipt the GC can keep. The $1,500 bundle is for one capital site, not this page',
    ],
    feeNote: 'Austin prices commercial new construction by floor area, with separate building, electrical, mechanical, plumbing, and energy fees. For most occupancies the building base fee is $247.77 and the plan review base fee is $3,204.30. This page does not state a permit total.',
  },
  {
    slug: 'frisco',
    city: 'Frisco',
    state: 'TX',
    title: 'Frisco TX permit fees & pre-bid gotchas',
    headline: 'Forwardable Bid Risk Receipt for Frisco AHJ work',
    bullets: [
      'Commercial building permit is 80% of the valuation table on the Oct 1, 2026 schedule. $300 is the application fee. $75 is the commercial reinspection, not the permit total.',
      'Do not copy a Plano fee line onto a Frisco bid',
      'Forward the receipt. Sharing the free page does not unlock the punch',
    ],
    feeNote: 'Frisco prices a commercial building permit at 80% of the Table 1-A valuation fee on its October 1, 2026 schedule. The non-refundable application fee is $300.00 and commercial reinspection is $75.00. This page does not state a permit total.',
  },
  {
    slug: 'fort-worth',
    city: 'Fort Worth',
    state: 'TX',
    title: 'Fort Worth TX permit fees & pre-bid gotchas',
    headline: 'Bid-day CYA for Fort Worth AHJ work',
    bullets: [
      'The building permit is issued before a trade permit can be applied for.',
      'Source or Unverified on every line',
      'Forward the receipt to your GC — planning aid, not a quote',
    ],
    feeNote: 'Fort Worth prices new commercial construction by floor area on Table 1-C-1. For use groups A, B, E, H, I, and M, buildings over 18,000 sq. ft. are $8,001.00 plus $0.26 for each additional square foot. Remodels follow the Table 1-A valuation schedule. This page does not state a permit total.',
  },
  {
    slug: 'round-rock',
    city: 'Round Rock',
    state: 'TX',
    title: 'Round Rock TX permit fees & pre-bid gotchas',
    headline: 'Pre-bid diligence for Round Rock sites',
    bullets: [
      'Round Rock prices remodels, finish-outs, and additions from project value, plus a fire inspection fee. Its August 2023 summary prints no rate for new commercial construction and sends applicants to the Chief Building Official.',
      'Do not assume Austin Design Criteria',
      'Forwardable Bid Risk Receipt for the GC file',
    ],
    feeNote: 'Round Rock prices remodels, finish-outs, and additions from project value, plus a fire inspection fee. Its August 2023 summary prints no rate for new commercial construction and sends applicants to the Chief Building Official. This page does not state a permit total.',
  },
  {
    slug: 'arlington',
    city: 'Arlington',
    state: 'TX',
    title: 'Arlington TX permit fees & pre-bid gotchas',
    headline: 'Bid-day CYA for Arlington AHJ work',
    bullets: [
      'Arlington prices a commercial building permit from project valuation on Table 1 of its October 1, 2026 fee schedule. Valuation up to $2,000 is $325.00, and plan review is 35% of the building permit fee.',
      'Source or Unverified on every punch line',
      'Planning aid — not a sealed bid',
    ],
    feeNote: 'Arlington prices a commercial building permit from project valuation on Table 1 of its October 1, 2026 fee schedule. Valuation up to $2,000 is $325.00, and plan review is 35% of the building permit fee. This page does not state a permit total.',
  },
  {
    slug: 'irving',
    city: 'Irving',
    state: 'TX',
    title: 'Irving TX permit fees & pre-bid gotchas',
    headline: 'Forwardable receipt for Irving AHJ work',
    bullets: [
      'Irving prices a commercial building permit at $0.45 per square foot of the area of work, with a $1,200 minimum. Plan review is an additional 25% of the permit fee + $3 per unit.',
      'Do not copy a Dallas or Plano fee line onto an Irving bid',
      'Forward the receipt. Sharing the free page does not unlock the punch',
    ],
    feeNote: 'Irving prices a commercial building permit at $0.45 per square foot of the area of work, with a $1,200 minimum. Plan review is an additional 25% of the permit fee + $3 per unit. This page does not state a permit total.',
  },
  {
    slug: 'garland',
    city: 'Garland',
    state: 'TX',
    title: 'Garland TX permit fees & pre-bid gotchas',
    headline: 'Pre-bid punch list for Garland sites',
    bullets: [
      'Ordinance No. 7695 prices a new commercial building permit at 0.70% of valuation from $0 to $5,000,000, with a $1,000.00 minimum. Plan review is 40% of the building permit fee.',
      'Source or Unverified labels',
      'Forward to GC before you submit the number',
    ],
    feeNote: 'Garland Ordinance No. 7695 prices a new commercial building permit at 0.70% of valuation from $0 to $5,000,000, with a $1,000.00 minimum. Plan review is 40% of the building permit fee. This page does not state a permit total.',
  },
  {
    slug: 'mckinney',
    city: 'McKinney',
    state: 'TX',
    title: 'McKinney TX permit fees & pre-bid gotchas',
    headline: 'Bid-day CYA for McKinney AHJ work',
    bullets: [
      'McKinney prices a commercial building permit from the cost of construction. At $1,000,001.00 and up the fee is $5,608.75 plus $3.15 for each additional $1,000.00, and commercial plan review is $200.00.',
      'Do not copy a Plano or Frisco fee line onto a McKinney bid',
      'Planning aid. Not a quote, a permit total, or a filing.',
    ],
    feeNote: 'McKinney prices a commercial building permit from the cost of construction. At $1,000,001.00 and up the fee is $5,608.75 plus $3.15 for each additional $1,000.00, and commercial plan review is $200.00. This page does not state a permit total.',
  },
  {
    slug: 'richardson',
    city: 'Richardson',
    state: 'TX',
    title: 'Richardson TX permit fees & pre-bid gotchas',
    headline: 'Forwardable Bid Risk Receipt for Richardson sites',
    bullets: [
      'Richardson prices a new finished non-residential building by floor area. From 0 to 2,500 sq. ft. the fee is a $1,200.00 minimum; 2,501 to 10,000 sq. ft. is $200.00 + $0.40 / sq. ft.',
      'Source or Unverified on every line',
      'Forward the receipt to the GC. The punch the GC can keep stays on Estimator',
    ],
    feeNote: 'Richardson prices a new finished non-residential building by floor area. From 0 to 2,500 sq. ft. the fee is a $1,200.00 minimum; 2,501 to 10,000 sq. ft. is $200.00 + $0.40 / sq. ft. This page does not state a permit total.',
  },
  {
    slug: 'carrollton',
    city: 'Carrollton',
    state: 'TX',
    title: 'Carrollton TX permit fees & pre-bid gotchas',
    headline: 'Pre-bid diligence for Carrollton AHJ work',
    bullets: [
      'Carrollton prices new commercial work, remodels, and finish-outs at $6.00 per $1,000.00 of valuation, with a $125.00 minimum. The nonrefundable application fee is $125.00.',
      'Do not use Plano or Dallas fee lines',
      'Not a quote — a Bid Risk Receipt',
    ],
    feeNote: 'Carrollton prices new commercial work, remodels, and finish-outs at $6.00 per $1,000.00 of valuation, with a $125.00 minimum. The nonrefundable application fee is $125.00. This page does not state a permit total.',
  },
  {
    slug: 'houston',
    city: 'Houston',
    state: 'TX',
    title: 'Houston TX permit fees & pre-bid gotchas',
    headline: 'Bid-day CYA for City of Houston work',
    bullets: [
      'Houston prices a structural building permit by valuation. On the fees dated January 1, 2027, the $1,000,001 to $5,000,000 bracket is $4,495.69 plus $3.74 for each additional $1,000, and the minimum permit fee is $92.53.',
      'Pasadena, Sugar Land, and The Woodlands are different schedules',
      'Next step is Estimator ($79/mo). Forwarding this page does not unlock the punch',
    ],
    feeNote: 'Houston prices a structural building permit by valuation. On the fees dated January 1, 2027, the $1,000,001 to $5,000,000 bracket is $4,495.69 plus $3.74 for each additional $1,000, and the minimum permit fee is $92.53. This page does not state a permit total.',
  },
  {
    slug: 'san-antonio',
    city: 'San Antonio',
    state: 'TX',
    title: 'San Antonio TX permit fees & pre-bid gotchas',
    headline: 'Bid-day CYA for San Antonio Development Services',
    bullets: [
      'The FY 2027 Development Fee Schedule, revised October 2026, prices the commercial permit by valuation bracket. The $0 to $1,000 bracket is $115.00. Higher brackets are formulas. Unless noted, fees are subject to a 4% Technological Improvement surcharge and a 4% Development Services surcharge. This page does not state a permit total.',
      'Do not use the residential square-foot table on a commercial bid',
      'Next step is Estimator ($79/mo). The $1,500 bundle is for one capital site, not this page',
    ],
    feeNote: 'San Antonio prices a commercial building permit by valuation on its FY 2027 schedule. Over $75,000 the fee is $644.00 + $2.30 per $1,000 over $75,000, and two 4% surcharges apply unless noted. This page does not state a permit total.',
  },
  {
    slug: 'phoenix',
    city: 'Phoenix',
    state: 'AZ',
    title: 'Phoenix AZ permit fees & pre-bid gotchas',
    headline: 'Bid-day sheet for Phoenix Planning & Development',
    bullets: [
      'Ordinance G-7465, effective January 20, 2026, prices the building permit from Table A.',
      'Re-inspection is $195 each in the cases the schedule names. Temporary certificate of occupancy is $780 per request.',
      'A Table A bracket is not the permit total.',
    ],
    feeNote: 'Phoenix prices a commercial building permit from valuation on Table A of its January 20, 2026 schedule. The $200,001 - $1,000,000 bracket is $2,053 plus $9 for each additional $1,000, and plan review over $50K is 80% of the permit fee. This page does not state a permit total.',
  },
  {
    slug: 'mesa',
    city: 'Mesa',
    state: 'AZ',
    title: 'Mesa AZ permit fees & pre-bid gotchas',
    headline: 'Bid-day sheet for Mesa Development Services',
    bullets: [
      'The July 2026 Development Services schedule prices the commercial permit from the valuation table.',
      'Factory-built site review is $263 per unit. The civil engineering deposit is $390 per sheet.',
      'The four percent technology fee is not added on this page.',
    ],
    feeNote: 'Mesa prices a commercial building permit from valuation on its Commercial Rate Table. The $25,000 to $500,000 bracket is $500.00 plus $10.00 for each $1,000 over $25,000, and a 4% technology fee is added. This page does not state a permit total.',
  },
  {
    slug: 'atlanta',
    city: 'Atlanta',
    state: 'GA',
    title: 'Atlanta GA permit fees & pre-bid gotchas',
    headline: 'Bid-day sheet for Atlanta City Planning',
    bullets: [
      'The building permit is $7 per $1,000 of cost of construction, with a $150 minimum.',
      'The technology fee is $25 per permit.',
      'The rate is not printed as a permit total.',
    ],
    feeNote: 'Atlanta prices a building permit at $7 per $1,000 of cost of construction, with a $150 minimum. A $25 technology fee is charged per permit. This page does not state a permit total.',
  },
  {
    slug: 'loudoun-county',
    city: 'Loudoun County',
    state: 'VA',
    title: 'Loudoun County VA permit fees & pre-bid gotchas',
    headline: 'Bid-day sheet for Loudoun County Building and Development',
    bullets: [
      'The fee schedule effective July 1, 2022 prices a new building from the valuation formula.',
      'The minimum permit fee is $65. The new-building permit stays on the valuation formula.',
    ],
    feeNote: 'Loudoun County prices a new commercial building as gross area × type of construction × a permit fee multiplier of .0062. The minimum permit fee is $65.00, and commercial alterations are 1.0 percent of total cost. This page does not state a permit total.',
  },
  {
    slug: 'prince-william-county',
    city: 'Prince William County',
    state: 'VA',
    title: 'Prince William County VA permit fees & pre-bid gotchas',
    headline: 'Bid-day sheet for Prince William County Building Development',
    bullets: [
      'The fee schedule effective July 1, 2026 prices new nonresidential construction per square foot.',
      'The minimum fee per structure or tenant space is $368.45, the total the table states.',
    ],
    feeNote: 'Prince William County prices new nonresidential complete buildings at $0.3019 per square foot of gross floor area, including surcharges. The minimum per structure or tenant space is $368.45. This page does not state a permit total.',
  },
  {
    slug: 'new-albany',
    city: 'New Albany',
    state: 'OH',
    title: 'New Albany OH permit fees & pre-bid gotchas',
    headline: 'Bid-day sheet for New Albany Community Development',
    bullets: [
      'The commercial new-building structure base fee is $250. The inspection fee stays on the per-square-foot line.',
      'The inspection fee is per square foot. The 3 percent state fee is not added on this page.',
    ],
    feeNote: 'New Albany prices a commercial new building with a $250.00 structure base fee plus a $0.05 per sq. ft. inspection fee. Plan review is $130.00 per hour, and a 3% state fee applies. This page does not state a permit total.',
  },
  {
    slug: 'columbus',
    city: 'Columbus',
    state: 'OH',
    title: 'Columbus OH permit fees & pre-bid gotchas',
    headline: 'Bid-day sheet for Columbus Building and Zoning Services',
    bullets: [
      'The 2026 schedule prices commercial new construction as a base plus an amount for each 10 gross square feet over 1,000.',
      'A single-inspection permit is $550. The new-construction permit stays on the area line.',
    ],
    feeNote: 'Columbus prices commercial new construction on its 2026 schedule at $700 plus $7 for each 10 gross sq. ft. over 1,000 sq. ft. A new schedule takes effect January 13, 2027. This page does not state a permit total.',
  },
  {
    slug: 'hillsboro',
    city: 'Hillsboro',
    state: 'OR',
    title: 'Hillsboro OR permit fees & pre-bid gotchas',
    headline: 'Bid-day sheet for the Hillsboro Building Division',
    bullets: [
      'Building permits follow the valuation table.',
      'Reinspection under Section 108.8 is $64.90. The temporary certificate of occupancy is $150.',
    ],
    feeNote: 'Hillsboro prices a building permit from construction valuation. At $100,000 and up the fee is $630.15 plus $3.19 for each additional $1,000, and plan review is 65% of the permit fee. This page does not state a permit total.',
  },
];

const STATE_ABBR: Record<string, string> = {
  texas: 'tx',
  arizona: 'az',
  georgia: 'ga',
  virginia: 'va',
  ohio: 'oh',
  oregon: 'or',
  illinois: 'il',
};

function normState(state?: string | null): string {
  const s = (state || '').trim().toLowerCase().replace(/\./g, '');
  return STATE_ABBR[s] || s;
}

/** Existing city permit-fee page, or empty when the catalog has no such city. */
export function metroPermitFeesUrl(city?: string | null, state?: string | null): string {
  const c = (city || '').trim().toLowerCase();
  const s = normState(state);
  if (!c || !s) return '';
  const row = METRO_LANDINGS.find(
    (m) => m.city.trim().toLowerCase() === c && m.state.trim().toLowerCase() === s
  );
  if (!row) return '';
  return `https://app.regguardagent.com/${row.slug}-permit-fees`;
}

/** Run my address on a forwarded receipt. City and state only — never the old street. */
export function runMyAddressHref(city?: string | null, state?: string | null, ref?: string | null): string {
  const parts: string[] = [];
  const c = (city || '').trim();
  const s = (state || '').trim();
  if (c) parts.push(`city=${encodeURIComponent(c)}`);
  if (s) parts.push(`state=${encodeURIComponent(s)}`);
  parts.push('utm_source=sharepage', 'utm_medium=cta', 'utm_campaign=bid_risk_receipt');
  const code = (ref || '').trim();
  if (code) parts.push(`ref=${encodeURIComponent(code)}`);
  return `/?${parts.join('&')}#free-trial-form`;
}

export function metroFromPath(pathname: string): MetroLanding | undefined {
  const p = (pathname || '').toLowerCase();
  if (p === '/permit-fees' || p === '/permit-fees/') return undefined;
  const m = p.match(/^\/([a-z0-9-]+)-permit-fees\/?$/);
  const slug = m?.[1];
  if (!slug) return undefined;
  return METRO_LANDINGS.find((x) => x.slug === slug);
}

export function isMetroPermitPath(pathname: string): boolean {
  return Boolean(metroFromPath(pathname)) || pathname.replace(/\/$/, '') === '/permit-fees';
}
