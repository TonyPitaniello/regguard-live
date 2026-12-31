/**
 * Reg Guard Landing Page — brand-first, estimator habit → IC after results.
 */

import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle } from 'lucide-react';
import FreeTrialForm from '../components/FreeTrialForm';
import { SampleReportBlock } from '../components/SampleReportBlock';
import { backendUrl } from '../env';
import { SeoHead } from '../SeoHead';
import { oneClickInstallApp } from '../pwaInstall';
import { BRAND_LOCKUP, BRAND_PROSE, PRODUCT_COPY } from '../productCopy';
import { IC_BUNDLE } from '../icDiligenceBundleCopy';
import { HABIT_TIERS } from '../habitDeliverableLadder';
import { METRO_LANDINGS } from '../metroCatalog';

export function PlatformDashboard() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const paidReturn = searchParams.get('unlock') === '1';
  const [forwards, setForwards] = useState<number | null>(null);

  useEffect(() => {
    void fetch(backendUrl('/stats/forwards'))
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (typeof d?.forwards === 'number' && d.forwards > 0) setForwards(d.forwards);
      })
      .catch(() => undefined);
  }, []);

  const scrollToFreeTrial = () => {
    document.getElementById('free-trial-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleGetApp = () => {
    void oneClickInstallApp();
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
      <SeoHead
        title={PRODUCT_COPY.seoTitle}
        description={PRODUCT_COPY.seoDescription}
        canonical="https://app.regguardagent.com/"
      />
      {/* Desktop/tablet header only — mobile uses PlatformLayout green Download (one bar, one tap). */}
      <header className="hidden md:block bg-slate-900/80 backdrop-blur border-b border-purple-500/20 sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex justify-between items-center">
          <p className="text-2xl sm:text-3xl font-black text-white tracking-tight">{BRAND_LOCKUP}</p>
          <div className="flex items-center gap-3 sm:gap-4">
            <button
              type="button"
              onClick={handleGetApp}
              className="text-emerald-300 hover:text-white transition text-sm font-bold min-h-[44px] px-2"
            >
              Download
            </button>
            <a
              href="/permit-fees"
              className="hidden md:inline text-gray-300 hover:text-white transition text-sm font-semibold"
            >
              Cities
            </a>
            <Link
              to="/how-it-works"
              className="hidden sm:inline text-gray-300 hover:text-white transition text-sm font-semibold"
            >
              How it works
            </Link>
            <Link
              to="/pricing"
              className="text-gray-300 hover:text-white transition text-sm font-semibold min-h-[44px] px-2 inline-flex items-center"
            >
              Pricing
            </Link>
            <button
              type="button"
              onClick={scrollToFreeTrial}
              className="px-4 sm:px-5 py-2.5 min-h-[44px] bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white font-bold rounded-lg transition shadow-lg shadow-green-500/20 cursor-pointer text-sm"
            >
              {PRODUCT_COPY.navTryFree}
            </button>
          </div>
        </div>
      </header>

      <div className="flex flex-col">
      <section className="order-1 px-4 pt-3 pb-1 sm:px-6 lg:px-8 sm:pt-14 sm:pb-4">
        <div className="max-w-2xl mx-auto text-center">
          <p className="hidden sm:block text-5xl sm:text-6xl md:text-7xl font-black text-white mb-4 tracking-tight">
            {BRAND_LOCKUP}
          </p>
          {/* The h1 lives here because the header is hidden on phones, where Google indexes. */}
          <h1 className="text-xl sm:text-2xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-emerald-300 to-green-400 mb-2 sm:mb-3">
            <span className="sr-only">Reg Guard pre-bid site diligence for commercial contractors: </span>
            {paidReturn ? 'Type the site address' : PRODUCT_COPY.heroHeadline}
          </h1>
          <p className="sm:hidden text-sm text-gray-300">
            {paidReturn
              ? 'Your plan is active. Use the same email as checkout, then run this address.'
              : 'Free is the preview. Estimator ($79/mo) is the Receipt the GC can keep.'}
          </p>
          <p className="hidden sm:block text-gray-300 text-base sm:text-lg leading-relaxed max-w-xl mx-auto">
            {PRODUCT_COPY.heroSubhead}
          </p>
        </div>
      </section>

      <section className="order-3 sm:order-2 px-3 pb-5 sm:px-6 lg:px-8">
        <div className="max-w-2xl mx-auto rounded-2xl border border-emerald-500/30 bg-[rgba(15,29,56,0.95)] p-3.5 sm:p-6 shadow-lg shadow-black/20">
          <SampleReportBlock compact />
          <p className="text-center text-[#b8c1d1] text-xs mt-4 px-1">
            {PRODUCT_COPY.sampleBridge}
          </p>
        </div>
      </section>

      <section className="order-2 sm:order-3 px-4 pb-6 sm:px-6 lg:px-8">
        <div className="max-w-2xl mx-auto">
          <FreeTrialForm />
          <p className="text-center text-gray-400 text-sm mt-4">
            Built for DFW–Austin commercial, industrial, and DC-adjacent bids — citeable in-pack,
            Unverified outside. Not an ESA, interconnect study, or filing.
            {forwards != null && forwards >= 25 ? (
              <>
                {' '}
                · {forwards.toLocaleString()}+ Bid Risk Receipts forwarded
              </>
            ) : null}
          </p>
        </div>
      </section>
      </div>

      <section className="px-4 py-12 sm:px-6 lg:px-8 border-t border-purple-500/10">
        <div className="max-w-4xl mx-auto grid sm:grid-cols-3 gap-6 text-center">
          <div>
            <p className="text-3xl font-black text-emerald-400 mb-1">{HABIT_TIERS.free.priceLabel}</p>
            <p className="text-gray-400 text-sm">{PRODUCT_COPY.homePriceStrip.free}</p>
          </div>
          <div>
            <p className="text-3xl font-black text-white mb-1">{HABIT_TIERS.partner.priceLabel}/mo</p>
            <p className="text-gray-400 text-sm">{PRODUCT_COPY.homePriceStrip.partner}</p>
          </div>
          <div>
            <p className="text-3xl font-black text-white mb-1">{HABIT_TIERS.contractor_pro.priceLabel}/mo</p>
            <p className="text-gray-400 text-sm">{PRODUCT_COPY.homePriceStrip.pro}</p>
          </div>
        </div>
        <p className="text-center text-gray-500 text-sm mt-6">{PRODUCT_COPY.homePriceStrip.icAlso}</p>
        <div className="text-center mt-6">
          <Link
              to="/pricing"
              className="text-purple-300 hover:text-white font-semibold transition min-h-[44px] inline-flex items-center"
            >
            Full pricing →
          </Link>
        </div>
      </section>

      <section className="px-4 py-12 sm:px-6 lg:px-8 border-t border-purple-500/10">
        <div className="max-w-3xl mx-auto">
          <div className="bg-gradient-to-br from-emerald-600/20 to-green-600/20 border border-emerald-500/30 rounded-xl p-6 sm:p-8">
            <div className="flex items-start gap-4">
              <CheckCircle className="w-7 h-7 text-emerald-400 flex-shrink-0 mt-1" />
              <div>
                <h3 className="text-lg font-bold text-white mb-2">
                  Due diligence aid — independent verification required
                </h3>
                <p className="text-gray-300 text-sm sm:text-base">
                  {PRODUCT_COPY.honestyLong} Questions:{' '}
                  <a href="mailto:support@regguardagent.com" className="text-emerald-300 underline">
                    support@regguardagent.com
                  </a>
                  .
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="px-4 py-12 sm:px-6 lg:px-8 border-t border-purple-500/10">
        <div className="max-w-3xl mx-auto">
          <h2 className="text-2xl font-black text-white mb-3">Commercial permit fees by city</h2>
          <p className="text-gray-300 mb-4">
            Pre-bid site diligence starts with the local fee schedule. Each city page quotes the
            commercial rates printed on that government&apos;s official schedule and links the source.{' '}
            <a href="/how-it-works" className="text-emerald-300 underline">
              See how a site check works
            </a>
            .
          </p>
          <ul className="grid sm:grid-cols-2 gap-2 text-sm">
            {METRO_LANDINGS.map((m) => (
              <li key={m.slug}>
                <a
                  href={`/${m.slug}-permit-fees`}
                  className="text-emerald-300 underline hover:text-white"
                >
                  {m.city} commercial permit fees
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-4">
            <a href="/permit-fees" className="text-purple-300 underline">
              Compare permit fees by city
            </a>
          </p>
        </div>
      </section>

      <footer className="px-4 py-10 sm:px-6 lg:px-8 bg-slate-900/50 border-t border-purple-500/10 text-center text-gray-400 text-sm">
        <div className="max-w-6xl mx-auto space-y-3">
          <div className="flex justify-center gap-6 flex-wrap">
            <a
              href="/permit-fees"
              className="text-purple-400 hover:text-purple-300 transition min-h-[44px] inline-flex items-center"
            >
              City permit pages
            </a>
            <Link
              to="/how-it-works"
              className="text-purple-400 hover:text-purple-300 transition min-h-[44px] inline-flex items-center"
            >
              How it works
            </Link>
            <Link
              to="/pricing"
              className="text-purple-400 hover:text-purple-300 transition min-h-[44px] inline-flex items-center"
            >
              Pricing
            </Link>
            <Link
              to="/sample-report"
              className="text-purple-400 hover:text-purple-300 transition min-h-[44px] inline-flex items-center"
            >
              Sample results
            </Link>
            <a
              href="/data-center"
              className="text-purple-400 hover:text-purple-300 transition min-h-[44px] inline-flex items-center"
            >
              Data centers
            </a>
            <button
              type="button"
              onClick={() => navigate('/bid-day')}
              className="text-purple-400 hover:text-purple-300 transition min-h-[44px]"
            >
              Bid day
            </button>
            <button
              type="button"
              onClick={() => navigate('/jobs')}
              className="text-purple-400 hover:text-purple-300 transition min-h-[44px]"
            >
              My Jobs
            </button>
            <a
              href="https://app.regguardagent.com/privacy"
              className="text-purple-400 hover:text-purple-300 transition inline-flex items-center min-h-[44px]"
            >
              Privacy Policy
            </a>
            <a
              href="https://app.regguardagent.com/terms"
              className="text-purple-400 hover:text-purple-300 transition inline-flex items-center min-h-[44px]"
            >
              Terms
            </a>
            <a
              href="mailto:support@regguardagent.com"
              className="text-purple-400 hover:text-purple-300 transition inline-flex items-center min-h-[44px]"
            >
              Contact
            </a>
          </div>
          <p className="text-xs">
            {BRAND_PROSE} © 2026 · Pitaniello Perkins LLC ·{' '}
            <a href="https://app.regguardagent.com/privacy" className="text-purple-400 hover:text-purple-300">
              Privacy Policy
            </a>
            {' · '}
            SMS: message frequency varies; message and data rates may apply. We do not share mobile
            numbers with third parties or affiliates for marketing. Reply STOP to opt out; HELP for
            help. Consent to SMS is not required to use {BRAND_PROSE}.
          </p>
          <p className="text-xs text-gray-500">
            {IC_BUNDLE.productName} ({IC_BUNDLE.priceLabel}/site) is on Pricing and in results after
            you run a site.
          </p>
        </div>
      </footer>
    </div>
  );
}

export default PlatformDashboard;
