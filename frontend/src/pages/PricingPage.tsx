/**
 * RegGuard Pricing — multi-segment business model
 * Contractor free / Pro, IC project / annual, Sponsor
 */

import { Link, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { backendUrl } from '../env';
import { Check, ArrowLeft } from 'lucide-react';
import { trackStampEvent } from '../lib/trackStampEvent';
import { IC_BUNDLE } from '../icDiligenceBundleCopy';
import { IcDiligenceBundlePitch } from '../components/IcDiligenceBundlePitch';
import { SampleReportBlock } from '../components/SampleReportBlock';
import { HABIT_TIERS } from '../habitDeliverableLadder';
import { SeoHead } from '../SeoHead';

const TIERS = [
  {
    key: 'free',
    segment: 'Contractor',
    name: HABIT_TIERS.free.name,
    price: HABIT_TIERS.free.priceLabel,
    billing: HABIT_TIERS.free.billing,
    description: HABIT_TIERS.free.oneLiner,
    features: [...HABIT_TIERS.free.features],
    cta: 'Try Free',
    highlight: false,
  },
  {
    key: 'partner',
    segment: 'Estimator / Permit Runner',
    name: HABIT_TIERS.partner.name,
    price: HABIT_TIERS.partner.priceLabel,
    billing: HABIT_TIERS.partner.billing,
    description: HABIT_TIERS.partner.oneLiner,
    features: [...HABIT_TIERS.partner.features],
    cta: `Start ${HABIT_TIERS.partner.name} — $79/mo`,
    highlight: false,
  },
  {
    key: 'contractor_pro',
    segment: 'Contractor',
    name: HABIT_TIERS.contractor_pro.name,
    price: HABIT_TIERS.contractor_pro.priceLabel,
    billing: HABIT_TIERS.contractor_pro.billing,
    description: HABIT_TIERS.contractor_pro.oneLiner,
    features: [...HABIT_TIERS.contractor_pro.features],
    cta: 'Start Contractor Pro — $149/mo',
    highlight: true,
  },
  {
    key: 'ic_project',
    segment: IC_BUNDLE.segment,
    name: IC_BUNDLE.tierName,
    price: IC_BUNDLE.priceLabel,
    billing: IC_BUNDLE.billing,
    description: IC_BUNDLE.cardDescription,
    features: [...IC_BUNDLE.featureBullets],
    cta: IC_BUNDLE.ctaOrder,
    highlight: false,
  },
  {
    key: 'ic_annual',
    segment: IC_BUNDLE.segment,
    name: 'IC Annual',
    price: '$15,000',
    billing: 'per year',
    description: IC_BUNDLE.annualDescription,
    features: [...IC_BUNDLE.annualFeatures],
    cta: 'After one $1,500 bundle',
    highlight: false,
  },
] as const;

export default function PricingPage() {
  const navigate = useNavigate();
  const [cardCheckout, setCardCheckout] = useState<'unknown' | 'test' | 'live'>('unknown');

  useEffect(() => {
    trackStampEvent('pricing_view', { channel: 'pricing' });
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch(backendUrl('/health'))
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        if (data?.card_checkout === 'live') setCardCheckout('live');
        else if (data?.card_checkout === 'test') setCardCheckout('test');
        else setCardCheckout('unknown');
      })
      .catch(() => {
        if (!cancelled) setCardCheckout('unknown');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleCta = (tierKey: string) => {
    if (tierKey === 'free') {
      navigate('/');
      setTimeout(() => {
        document.getElementById('free-trial-form')?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }, 100);
      return;
    }
    if (tierKey === 'sponsor') {
      window.location.href = 'mailto:support@regguardagent.com?subject=Reg%20Guard%20sponsorship';
      return;
    }
    trackStampEvent('checkout_view', { channel: tierKey, meta: { tier: tierKey } });
    navigate(`/checkout/${tierKey}`);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
      <SeoHead
        title="Pricing | Reg Guard"
        description="Free preview, Estimator / Permit Runner ($79/mo), Contractor Pro ($149/mo), and IC Diligence Bundle ($1,500). Planning aid. Not a quote or filing."
        canonical="https://app.regguardagent.com/pricing"
      />
      <header className="bg-slate-900/80 backdrop-blur border-b border-purple-500/20 sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex justify-between items-center">
          <button
            onClick={() => navigate('/')}
            className="flex items-center gap-2 min-h-[48px] min-w-[48px] -ml-2 px-2 text-purple-400 hover:text-purple-300 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>
          <h1 className="text-xl font-black text-white">Pricing</h1>
          <div className="w-20" />
        </div>
      </header>

      <section className="px-4 pt-6 pb-4 sm:px-6 sm:py-16 lg:px-8">
        <div className="max-w-4xl mx-auto text-center">
          <h1 className="text-3xl sm:text-5xl font-black text-white mb-3 sm:mb-6">Why $79 beats another free lookup</h1>
          <p className="sm:hidden text-base text-gray-300">
            Free is the first look. Estimator / Permit Runner ($79/mo) is the Receipt the GC can keep, the unlocked punch list, and Saved Jobs.
          </p>
          <p className="hidden sm:block text-xl text-gray-300">
            A commercial estimator can finish a free lookup and still have nothing the GC can keep.
            Estimator / Permit Runner ($79/mo) unlocks the punch, puts Source or Unverified on a
            forwardable Bid Risk Receipt, and saves the job for the next invite. Contractor Pro
            ($149/mo) is the bid-week desk. The{' '}
            <span className="text-emerald-200 font-semibold">{IC_BUNDLE.productName}</span> is $1,500
            for one counsel-ready site. Strongest coverage: Dallas / Plano / Austin / Fort Worth / Houston / San Antonio / Phoenix / Mesa / Atlanta / Loudoun County / Prince William County / New Albany / Columbus / Hillsboro.
            A permit total is not printed when the schedule uses valuation or floor area.
          </p>
        </div>
      </section>

      <section className="px-4 pb-10 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <p className="text-xs font-bold tracking-wide text-purple-300 mb-4 text-center sm:text-left">
            For estimators, permit runners, and GCs
          </p>
          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-6">
            {TIERS.filter((tier) => !tier.key.startsWith('ic_')).map((tier) => (
              <div
                key={tier.key}
                className={`bg-gradient-to-br from-slate-800/50 to-slate-900/50 rounded-2xl p-5 sm:p-7 flex flex-col h-full border ${
                  tier.highlight
                    ? 'border-2 border-emerald-500/60 shadow-lg shadow-emerald-500/10'
                    : 'border-purple-500/20'
                }`}
              >
                <p className="text-xs font-bold tracking-wide text-purple-300 mb-2">
                  {tier.segment}
                </p>
                <h2 className="text-2xl font-black text-white mb-1">{tier.name}</h2>
                <p className="text-gray-400 text-sm mb-3 sm:mb-6">{tier.description}</p>

                <div className="mb-4 sm:mb-6 order-1">
                  <div className="text-4xl font-black text-white">{tier.price}</div>
                  <p className="text-gray-400 text-sm">{tier.billing}</p>
                </div>

                <ul className="space-y-3 mb-4 sm:mb-8 flex-grow order-3 sm:order-2">
                  {tier.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-3 text-gray-300 text-sm">
                      <Check className="w-4 h-4 text-green-400 flex-shrink-0 mt-0.5" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>

                <button
                  onClick={() => handleCta(tier.key)}
                  className={
                    tier.key === 'free'
                      ? 'order-2 sm:order-3 mb-4 sm:mb-0 w-full px-6 py-3 min-h-[48px] font-bold rounded-lg transition cursor-pointer border border-emerald-400/50 text-emerald-50 hover:bg-emerald-500/10'
                      : 'order-2 sm:order-3 mb-3 sm:mb-3 w-full px-6 py-3 min-h-[48px] font-bold rounded-lg transition cursor-pointer bg-emerald-600 hover:bg-emerald-500 text-white'
                  }
                >
                  {tier.cta}
                </button>
                {tier.key === 'partner' || tier.key === 'contractor_pro' ? (
                  <button
                    type="button"
                    onClick={() => handleCta(`${tier.key}_once`)}
                    className="order-2 sm:order-3 mb-4 sm:mb-0 w-full px-6 py-3 min-h-[48px] font-bold rounded-lg transition cursor-pointer border border-emerald-400/50 text-emerald-50 hover:bg-emerald-500/10"
                  >
                    Try the level for 1 month
                  </button>
                ) : null}
              </div>
            ))}
          </div>
          <p className="max-w-3xl mx-auto mt-8 text-center text-sm text-amber-100">
            {cardCheckout === 'test'
              ? 'Card checkout is in Stripe test mode. Each paid plan opens Stripe’s test card (4242 4242 4242 4242). A real card is not charged.'
              : 'Checkout charges the price on the card. Free Lookups still runs with no card.'}
          </p>
        </div>
      </section>

      <section className="px-4 pb-10 sm:px-6 lg:px-8 border-t border-purple-500/10 pt-12">
        <div className="max-w-4xl mx-auto">
          <p className="text-xs font-bold tracking-wide text-emerald-300 mb-4 text-center">
            When the site needs a counsel-ready package
          </p>
          <IcDiligenceBundlePitch />
          <div className="mt-4 flex flex-col sm:flex-row gap-3 justify-center">
            <button
              type="button"
              onClick={() => handleCta('ic_project')}
              className="px-8 py-3.5 min-h-[48px] bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-xl transition shadow-lg shadow-emerald-500/20"
            >
              {IC_BUNDLE.ctaBuy}
            </button>
            <button
              type="button"
              onClick={() => handleCta('ic_project')}
              className="px-8 py-3.5 min-h-[48px] border border-emerald-400/50 text-emerald-50 font-black rounded-xl hover:bg-emerald-500/10"
            >
              Try the level for 1 month
            </button>
            <button
              type="button"
              onClick={() => handleCta('free')}
              className="px-6 py-3.5 min-h-[48px] border border-white/20 text-gray-200 font-semibold rounded-xl hover:bg-white/5"
            >
              Start with a free lookup
            </button>
          </div>
        </div>
      </section>

      <section className="px-4 pb-16 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto grid md:grid-cols-2 gap-6">
          {TIERS.filter((tier) => tier.key.startsWith('ic_')).map((tier) => (
            <div
              key={tier.key}
              className="bg-gradient-to-br from-slate-800/50 to-slate-900/50 rounded-2xl p-7 flex flex-col h-full border border-purple-500/20"
            >
              <p className="text-xs font-bold tracking-wide text-purple-300 mb-2">
                {tier.segment}
              </p>
              <h2 className="text-2xl font-black text-white mb-1">{tier.name}</h2>
              <p className="text-gray-400 text-sm mb-6">{tier.description}</p>

              <div className="mb-6">
                <div className="text-4xl font-black text-white">{tier.price}</div>
                <p className="text-gray-400 text-sm">{tier.billing}</p>
              </div>

              <ul className="space-y-3 mb-8 flex-grow">
                {tier.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-3 text-gray-300 text-sm">
                    <Check className="w-4 h-4 text-green-400 flex-shrink-0 mt-0.5" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>

              <button
                onClick={() => handleCta(tier.key)}
                className="w-full px-6 py-3 min-h-[48px] font-bold rounded-lg transition cursor-pointer bg-emerald-600 hover:bg-emerald-500 text-white"
              >
                {tier.cta}
              </button>
              {tier.key === 'ic_project' ? (
                <button
                  type="button"
                  onClick={() => handleCta('ic_project')}
                  className="mt-3 w-full px-6 py-3 min-h-[48px] font-bold rounded-lg transition cursor-pointer border border-emerald-400/50 text-emerald-50 hover:bg-emerald-500/10"
                >
                  Try the level for 1 month
                </button>
              ) : null}
              {tier.key === 'ic_annual' ? (
                <p className="mt-3 text-sm text-gray-400">
                  IC Annual is $15,000 per year. There is no listed 1-month IC Annual price.
                </p>
              ) : null}
            </div>
          ))}
        </div>
      </section>

      <section className="px-4 py-12 sm:px-6 lg:px-8 border-t border-purple-500/10">
        <div className="max-w-3xl mx-auto">
          <h3 className="text-xl font-bold text-white mb-2 text-center">
            SAMPLE — labeled large-load site, not a commercial bid
          </h3>
          <p className="text-gray-400 text-sm mb-6 text-center">
            9999 Chapin School Road, Fort Worth, TX 76126 (labeled SAMPLE). Live Fort Worth AHJ
            cites. A commercial address you enter uses the same Receipt format. Tap View to open —
            Forward and Download are inside the viewer.
          </p>
          <SampleReportBlock compact />
        </div>
      </section>

      <section className="px-4 py-16 sm:px-6 lg:px-8 border-t border-purple-500/10">
        <div className="max-w-3xl mx-auto">
          <div className="bg-gradient-to-br from-emerald-600/20 to-green-600/20 border-2 border-emerald-500/30 rounded-xl p-8">
            <h3 className="text-lg font-bold text-white mb-4">
              Due diligence aid — independent verification required
            </h3>
            <p className="text-gray-300">
              Citeable pre-bid diligence for commercial estimators, permit runners, and precon desks.
              Every line is Source or Unverified. This is a planning aid — not a quote, sealed bid,
              Phase I ESA, interconnection study, or AHJ filing. No 0–100 score, feeder MW, queue
              position, or permit total when the city uses a valuation or floor-area table. Questions:{' '}
              <a href="mailto:support@regguardagent.com" className="text-purple-300 underline">
                support@regguardagent.com
              </a>
              .
            </p>
          </div>
        </div>
      </section>

      <section className="px-4 py-16 sm:px-6 lg:px-8 border-t border-purple-500/10">
        <div className="max-w-3xl mx-auto space-y-8">
          <h2 className="text-3xl font-black text-white">FAQ</h2>
          <div>
            <h3 className="text-lg font-bold text-white mb-2">What&apos;s free vs paid?</h3>
            <p className="text-gray-400">{IC_BUNDLE.faqWhatYouGet}</p>
            <p className="text-gray-400 mt-3">
              The free lookup is the preview: one address, bid or walk, Source or Unverified,
              contingency locked. Estimator / Permit Runner ($79/mo) puts the punch on a Receipt
              the GC can keep. Contractor Pro ($149/mo) is the City Pack, the punch/fee CSV, and
              the bid packet. {IC_BUNDLE.productName} ({IC_BUNDLE.priceLabel}/site) is the ZIP for
              one site. {IC_BUNDLE.deskAndZip}
            </p>
          </div>
          <div>
            <h3 className="text-lg font-bold text-white mb-2">
              What exactly is in the $1,500 IC Diligence Bundle?
            </h3>
            <p className="text-gray-400">{IC_BUNDLE.oneLiner}</p>
            <ul className="mt-3 space-y-2 text-gray-400 text-sm">
              {IC_BUNDLE.contents.map((c) => (
                <li key={c.file}>
                  <span className="text-white font-semibold">{c.label}</span> — {c.detail}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-lg font-bold text-white mb-2">Can I buy just one IC report?</h3>
            <p className="text-gray-400">
              Yes. Choose {IC_BUNDLE.tierName} at {IC_BUNDLE.priceLabel} one-time for one site&apos;s{' '}
              {IC_BUNDLE.productName} ZIP. {IC_BUNDLE.annualMath}
            </p>
          </div>
          <div>
            <h3 className="text-lg font-bold text-white mb-2">Where does coverage work best?</h3>
            <p className="text-gray-400">
              Strongest citeable coverage today:{' '}
              <Link className="text-purple-300 hover:text-white underline" to="/plano-permit-fees">Plano</Link>
              ,{' '}
              <Link className="text-purple-300 hover:text-white underline" to="/dallas-permit-fees">Dallas</Link>
              ,{' '}
              <Link className="text-purple-300 hover:text-white underline" to="/austin-permit-fees">Austin</Link>
              ,{' '}
              <Link className="text-purple-300 hover:text-white underline" to="/fort-worth-permit-fees">Fort Worth</Link>
              ,{' '}
              <Link className="text-purple-300 hover:text-white underline" to="/san-antonio-permit-fees">San Antonio</Link>
              ,{' '}
              <Link className="text-purple-300 hover:text-white underline" to="/phoenix-permit-fees">Phoenix</Link>
              ,{' '}
              <Link className="text-purple-300 hover:text-white underline" to="/mesa-permit-fees">Mesa</Link>
              ,{' '}
              <Link className="text-purple-300 hover:text-white underline" to="/atlanta-permit-fees">Atlanta</Link>
              ,{' '}
              <Link className="text-purple-300 hover:text-white underline" to="/loudoun-county-permit-fees">Loudoun County</Link>
              ,{' '}
              <Link className="text-purple-300 hover:text-white underline" to="/prince-william-county-permit-fees">Prince William County</Link>
              ,{' '}
              <Link className="text-purple-300 hover:text-white underline" to="/new-albany-permit-fees">New Albany</Link>
              ,{' '}
              <Link className="text-purple-300 hover:text-white underline" to="/columbus-permit-fees">Columbus</Link>
              , and{' '}
              <Link className="text-purple-300 hover:text-white underline" to="/hillsboro-permit-fees">Hillsboro</Link>
              . Also cited:{' '}
              <Link className="text-purple-300 hover:text-white underline" to="/frisco-permit-fees">Frisco</Link>
              ,{' '}
              <Link className="text-purple-300 hover:text-white underline" to="/round-rock-permit-fees">Round Rock</Link>
              ,{' '}
              <Link className="text-purple-300 hover:text-white underline" to="/arlington-permit-fees">Arlington</Link>
              ,{' '}
              <Link className="text-purple-300 hover:text-white underline" to="/irving-permit-fees">Irving</Link>
              ,{' '}
              <Link className="text-purple-300 hover:text-white underline" to="/garland-permit-fees">Garland</Link>
              ,{' '}
              <Link className="text-purple-300 hover:text-white underline" to="/mckinney-permit-fees">McKinney</Link>
              ,{' '}
              <Link className="text-purple-300 hover:text-white underline" to="/richardson-permit-fees">Richardson</Link>
              ,{' '}
              <Link className="text-purple-300 hover:text-white underline" to="/carrollton-permit-fees">Carrollton</Link>
              , and{' '}
              <Link className="text-purple-300 hover:text-white underline" to="/houston-permit-fees">Houston</Link>
              . Outside those AHJs, expect more Unverified lines. Elk Grove Village stays off this line until its own fee file states a dollar.
            </p>
          </div>
          <div>
            <h3 className="text-lg font-bold text-white mb-2">Do you offer refunds?</h3>
            <p className="text-gray-400">
              Monthly plans cancel any time from My Orders → Manage billing; access runs to the end
              of the period already paid. A 1-month pay-once purchase does not auto-renew and ends
              after 31 days. A lookup or IC Diligence Bundle is non-refundable once the
              results are delivered, except where the law requires otherwise. If a line we labeled
              Source is wrong against the official schedule on that date, email
              support@regguardagent.com with the receipt and we review it. Full terms:{' '}
              <Link className="text-purple-300 underline" to="/terms">
                Terms of Service
              </Link>
              .
            </p>
          </div>
          <div>
            <h3 className="text-lg font-bold text-white mb-2">Is the IC Queue / RTO tracker live?</h3>
            <p className="text-gray-400">
              The queue lookup is on. It prints a position only when the official queue file states
              that id. It does not estimate one. The counsel ZIP still does not print a queue
              position.
            </p>
          </div>
        </div>
      </section>

      <section className="px-4 py-16 sm:px-6 lg:px-8 border-t border-purple-500/10 bg-slate-900/50">
        <div className="max-w-3xl mx-auto text-center">
          <h2 className="text-3xl font-black text-white mb-6">Not sure which plan?</h2>
          <p className="text-gray-300 mb-8">
            Free Lookups runs today. Paid checkout does not charge a card while Stripe is in test
            mode.
          </p>
          <button
            onClick={() => handleCta('free')}
            className="px-10 py-4 bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white font-bold text-lg rounded-xl transition shadow-lg shadow-green-500/30 cursor-pointer"
          >
            Try Free Lookups
          </button>
          <p className="text-gray-400 text-sm mt-6">
            Questions?{' '}
            <a href="mailto:support@regguardagent.com" className="text-purple-400 hover:text-purple-300">
              support@regguardagent.com
            </a>
          </p>
        </div>
      </section>
    </div>
  );
}
