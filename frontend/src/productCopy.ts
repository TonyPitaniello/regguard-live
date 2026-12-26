/**
 * Canonical customer-facing product copy — estimator-first, IC-safe.
 * Import from here (or HABIT_TIERS / IC_BUNDLE) instead of inventing synonyms.
 */

import { HABIT_TIERS } from './habitDeliverableLadder';
import { IC_BUNDLE } from './icDiligenceBundleCopy';

/** Prose brand (sentences, SEO, disclaimers). Logo lockup may stay compact RegGuard. */
export const BRAND_PROSE = 'Reg Guard';

/** Compact wordmark for dense headers / logo text */
export const BRAND_LOCKUP = 'RegGuard';

export const PRODUCT_COPY = {
  brandProse: BRAND_PROSE,
  brandLockup: BRAND_LOCKUP,

  /** On-screen results panel after address entry */
  resultsPanelTitle: 'Site Diligence Results',

  /** Amber card at top of results */
  executiveSummary: 'Executive Summary',

  /** Forwardable one-pager / PDF habit artifact */
  bidRiskReceipt: 'Bid Risk Receipt',

  /** Full AHJ fee / gotcha pack */
  fullCityPack: 'Full City Pack',

  honestyShort:
    'Planning aid for DFW–Austin commercial–industrial work. Not a quote, sealed bid, Phase I ESA, interconnection study, or AHJ filing.',
  honestyLong:
    'Citeable pre-bid / pre-LOI diligence for DFW–Austin commercial–industrial and DC-adjacent work. Every line is Source (with a real page) or Unverified. Reg Guard does not print a 0–100 score, a feeder MW, a queue position, or a permit total when the city uses a valuation or floor-area table. This is a planning aid — not a quote, sealed bid, Phase I ESA, interconnection study, or AHJ filing.',

  /** Home hero — citeable DFW–Austin diligence, not “AI knows all regs nationwide.” */
  heroHeadline: 'Send the GC a HOLD they can open on a phone',
  heroSubhead:
    'Citeable pre-bid / pre-LOI diligence for Dallas, Plano, Austin, Fort Worth, San Antonio, Phoenix, Mesa, Atlanta, Loudoun County, Prince William County, New Albany, Columbus, and Hillsboro commercial and industrial work. Source or Unverified on every line. The free lookup is the preview. Estimator ($79/mo) is the Receipt the GC can keep. No schedule states a contingency percent. No card to try it.',
  seoTitle: 'Reg Guard — HOLD, CAUTION, or CLEAR before you price the site',
  seoDescription:
    'Citeable pre-bid / pre-LOI site diligence for DFW–Austin commercial–industrial and DC-adjacent work. Bid Risk Receipt with Source or Unverified. Not an ESA, interconnect study, or filing.',

  sampleEyebrow: 'Labeled Sample',
  sampleLead: 'See What Reg Guard Can Do',
  sampleHeading: 'Sample Site Results',
  sampleBridge: 'Then run your own site below — same Bid Risk Receipt format.',

  formHeading: 'Now Run Your Site',
  formClear: 'Clear & Start Over',
  freeCta: 'Get My Free Bid-or-Walk Preview',
  paidCta: 'Run Deep Research on This Site',
  navTryFree: 'Try Free',

  progressGeocode: 'Finding the pin…',
  progressScreen: 'Checking permits & environment…',
  progressPunch: 'Building your Bid Risk Receipt…',

  freePreviewBadge: 'Free Preview — Citeable Fees & Top Punch Lines',
  freePreviewIncomplete: 'Free Preview — Not Full Pro Depth',

  /** Results panel section headings — Title Case throughout */
  sections: {
    flaggedBeforeBidDay: 'Flagged Before Bid Day',
    bidRiskReceiptForward: 'Bid Risk Receipt — Forward to GC / Owner',
    bidRiskReceiptShare: 'Bid Risk Receipt — Default Bid-File Forward',
    suggestedBidContingency: 'Contingency',
    whatToResolve: 'What to Resolve Before Bid',
    immediatePunch: 'Immediate Punch Highlights',
    preBidPunchList: 'Pre-Bid Punch List',
    timeline: 'Timeline',
    estimatedCost: 'Fee line',
    bidTimeDownloads: 'Bid-Time Downloads',
    feeTimelineExtract: 'Fee & Timeline Extract',
    localGotchaWatchlist: 'Local Gotcha Watchlist',
    inspectionSequence: 'Inspection Sequence',
    submitLocalGotcha: 'Submit a Local Gotcha',
    scoutBriefing: 'Scout Briefing',
    codeChangeWatchdog: 'Code-Change Watchdog',
    bottomLine: 'Bottom Line',
    environmentalFindings: 'Environmental Findings',
    verticalPlaybook: 'Vertical Playbook',
    coverage: 'Coverage',
  },

  homePriceStrip: {
    free: 'Free Bid Risk Receipt Preview',
    partner: HABIT_TIERS.partner.name,
    pro: HABIT_TIERS.contractor_pro.name,
    /** Quiet IC line — not the loudest home chip */
    icAlso: `Also: ${IC_BUNDLE.productName} — ${IC_BUNDLE.priceLabel}/site`,
  },

  stampLabels: {
    HOLD: 'HOLD',
    CAUTION: 'CAUTION',
    CLEAR: 'CLEAR',
  } as const,
} as const;

/** Display name for habit tier keys — never show "Partner" to customers */
export function habitTierDisplayName(tierKey: string): string {
  const k = (tierKey || '').toLowerCase();
  if (k === 'partner' || k === 'estimator' || k === 'permit_runner') {
    return HABIT_TIERS.partner.name;
  }
  if (k === 'contractor_pro' || k === 'pro') return HABIT_TIERS.contractor_pro.name;
  if (k === 'free' || k === 'free_preview') return HABIT_TIERS.free.name;
  if (k === 'ic' || k === 'ic_project' || k === 'ic_full' || k === 'ic_consultant') return IC_BUNDLE.tierName;
  if (k === 'ic_annual') return 'IC Annual';
  return 'Plan';
}
