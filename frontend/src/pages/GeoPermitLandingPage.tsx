/**
 * GEO landing pages from DFW / Austin city packs → free lookup CTA.
 * Hub: /permit-fees  City: /{slug}-permit-fees
 */

import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { backendUrl } from '../env';
import { trackStampEvent } from '../lib/trackStampEvent';
import { SampleOpenButton } from '../components/SampleReportBlock';
import { SeoHead } from '../SeoHead';
import {
  METRO_LANDINGS,
  isMetroPermitPath,
  metroFromPath,
  type MetroLanding,
} from '../metroCatalog';

type ApiMetro = MetroLanding & {
  portal_url?: string;
  fees_url?: string;
  ahj_name?: string;
  documents?: string[];
  fee_summary?: string[];
  cta_path?: string;
};

function honestFeeLines(lines: string[] | undefined): string[] {
  return (lines || []).filter((line) => {
    const s = line.toLowerCase();
    if (s.includes("laborer") || s.includes("$65")) return false;
    if (s.includes("$75") && !s.includes("reinspection")) return false;
    return true;
  });
}

function shelfLabel(slug: string): string {
  const named: Record<string, string> = {
    houston: 'City of Houston',
    'san-antonio': 'City of San Antonio',
    phoenix: 'City of Phoenix',
    mesa: 'City of Mesa',
    atlanta: 'City of Atlanta',
    'loudoun-county': 'Loudoun County',
    'prince-william-county': 'Prince William County',
    'new-albany': 'City of New Albany',
    columbus: 'City of Columbus',
    hillsboro: 'City of Hillsboro',
  };
  if (named[slug]) return named[slug];
  if (slug === 'austin' || slug === 'round-rock') return 'Austin area';
  return 'Dallas–Fort Worth';
}

function runLookupPath(metro: MetroLanding, ctaPath?: string) {
  if (ctaPath) return ctaPath;
  return `/?city=${encodeURIComponent(metro.city)}&state=${encodeURIComponent(metro.state)}&utm_source=seo&utm_medium=organic&utm_campaign=metro_${metro.slug}&utm_content=permit-fees#free-trial-form`;
}

function MetroHub() {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
      <SeoHead
        title="Permit fees by city | Reg Guard"
        description="Pre-bid permit pages for the cited-fee cities. A permit total is not printed when the fee depends on valuation, floor area, or a rate."
        canonical="https://app.regguardagent.com/permit-fees"
      />
      <header className="bg-slate-900/80 backdrop-blur border-b border-purple-500/20">
        <div className="max-w-3xl mx-auto px-4 py-4">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-2 text-purple-400 hover:text-purple-300 min-h-[44px]"
          >
            <ArrowLeft className="w-4 h-4" />
            RegGuard
          </button>
        </div>
      </header>
      <section className="px-4 py-14 max-w-3xl mx-auto">
        <p className="text-emerald-400 text-sm font-semibold mb-2">Twenty-two city pages · no permit total from a valuation table</p>
        <h1 className="text-4xl font-black text-white mb-4">Permit fees &amp; bid-day gotchas by city</h1>
        <p className="text-lg text-gray-300 mb-8">
          Built for estimators and permit runners. Run an address, forward the Bid Risk Receipt.
          Planning aid. Not a quote, a permit total, or a filing.
        </p>
        <ul className="grid sm:grid-cols-2 gap-3">
          {METRO_LANDINGS.map((m) => (
            <li key={m.slug}>
              <Link
                to={`/${m.slug}-permit-fees`}
                className="block rounded-xl border border-purple-500/30 bg-slate-900/60 px-4 py-3 text-white hover:border-emerald-400/50"
              >
                <span className="font-bold">{m.city}, {m.state}</span>
                <span className="block text-sm text-gray-400 mt-0.5">Permit fees &amp; pre-bid gotchas</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export default function GeoPermitLandingPage() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const local = useMemo(() => metroFromPath(pathname), [pathname]);
  const [api, setApi] = useState<ApiMetro | null>(null);

  useEffect(() => {
    const path = pathname.replace(/\/$/, '');
    const slug = path === '/permit-fees' ? 'permit-fees' : local?.slug;
    if (!slug) return;
    try {
      const key = `rg_city_view_${slug}`;
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
    } catch {
      /* record the open anyway */
    }
    trackStampEvent('city_page_view', { channel: slug });
  }, [pathname, local]);

  useEffect(() => {
    if (!local) return;
    let cancelled = false;
    fetch(backendUrl(`/seo/metros/${encodeURIComponent(local.slug)}`))
      .then((r) => (r.ok ? r.json() : null))
      .then((row) => {
        if (!cancelled && row?.slug) {
          setApi({
            ...local,
            title: row.title || local.title,
            headline: row.headline || local.headline,
            // Permit-fee copy lives on this page. The API pack still carries
            // large-load clocks for the receipt; those must not replace this visit.
            bullets: local.bullets,
            feeNote: row.fee_note || local.feeNote,
            portal_url: row.portal_url,
            fees_url: row.fees_url,
            ahj_name: row.ahj_name,
            documents: row.documents,
            fee_summary: row.fee_summary,
            cta_path: row.cta_path,
          });
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [local]);

  if (pathname.replace(/\/$/, '') === '/permit-fees') {
    return <MetroHub />;
  }
  if (!isMetroPermitPath(pathname) || !local) {
    return <Navigate to="/" replace />;
  }

  const data = api || local;
  const feeLines = honestFeeLines(api?.fee_summary);
  const canonical = `https://app.regguardagent.com/${local.slug}-permit-fees`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: data.title,
    description: data.headline,
    url: canonical,
    about: `${data.city} ${data.state} building and electrical permit diligence for contractors`,
    publisher: {
      '@type': 'Organization',
      name: 'Reg Guard · Pitaniello Perkins LLC',
      url: 'https://app.regguardagent.com/',
    },
  };

  const goRun = () => {
    navigate(runLookupPath(local, api?.cta_path));
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
      <SeoHead title={`${data.title} | Reg Guard`} description={data.headline} canonical={canonical} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <header className="bg-slate-900/80 backdrop-blur border-b border-purple-500/20 sticky top-0 z-50">
        <div className="max-w-3xl mx-auto px-4 py-4 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-2 text-purple-400 hover:text-purple-300 min-h-[44px]"
          >
            <ArrowLeft className="w-4 h-4" />
            RegGuard
          </button>
          <Link to="/permit-fees" className="text-sm text-emerald-300 hover:text-white min-h-[44px] inline-flex items-center">
            All metros
          </Link>
        </div>
      </header>

      <section className="px-4 py-6 max-w-2xl mx-auto">
        <p className="text-emerald-400 text-sm font-semibold mb-2">{shelfLabel(local.slug)}</p>
        <h1 className="text-3xl font-black text-white mb-3">{data.title}</h1>
        <p className="text-gray-200 mb-4">{data.feeNote} Planning aid. Source or Unverified.</p>
        <div className="flex flex-col sm:flex-row gap-3 mb-6">
          <button
            type="button"
            onClick={goRun}
            className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold min-h-[44px]"
          >
            Run free {local.city} site lookup
          </button>
          {local.samplePdf && (
            <SampleOpenButton href="/sample/tier-ladder.pdf" label="Sample Tier Ladder PDF" />
          )}
        </div>
        <p className="text-xl text-gray-300 mb-6">{data.headline}</p>

        <ul className="space-y-3 mb-8 text-gray-300">
          {data.bullets.map((b) => (
            <li key={b} className="flex gap-2">
              <span className="text-emerald-400">•</span>
              <span>{b}</span>
            </li>
          ))}
        </ul>

        {feeLines.length > 0 ? (
          <div className="mb-6 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-50">
            {feeLines.map((f) => (
              <p key={f} className="mb-1 last:mb-0">
                {f}
              </p>
            ))}
          </div>
        ) : null}

        {api?.ahj_name ? (
          <p className="text-sm text-gray-400 mb-8">
            AHJ: {api.ahj_name}
            {api.portal_url ? (
              <>
                {' · '}
                <a href={api.portal_url} className="text-emerald-300 underline inline-flex items-center gap-1" target="_blank" rel="noreferrer">
                  Official portal <ExternalLink className="w-3 h-3" />
                </a>
              </>
            ) : null}
            {api.fees_url ? (
              <>
                {' · '}
                <a href={api.fees_url} className="text-emerald-300 underline" target="_blank" rel="noreferrer">
                  Fee schedule
                </a>
              </>
            ) : null}
          </p>
        ) : null}

        {api?.documents && api.documents.length > 0 ? (
          <div className="mt-10">
            <h2 className="text-sm font-bold uppercase tracking-wide text-gray-400 mb-2">Typical submittals named on the city page</h2>
            <ul className="text-sm text-gray-300 list-disc pl-5 space-y-1">
              {api.documents.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
    </div>
  );
}
