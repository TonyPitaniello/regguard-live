/**
 * Public shareable report at /r/:id — forwardable into a GC bid file.
 * Mirrors the in-app Bid Risk Receipt essentials (not a thin punch dump).
 */

import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { AlertCircle, Copy, Check, ExternalLink, Loader2 } from 'lucide-react';
import { backendUrl } from '../env';
import { areEstimatesUnverified, isRiskScoreHidden } from '../components/honesty';
import CitationBadge, { scheduleDollarShown } from '../components/CitationBadge';
import {
  customerEnvLabel,
  envMapperLinks,
  type AnalysisData,
} from '../components/ResultsViewerModal';
import { trackStampEvent } from '../lib/trackStampEvent';
import { SeoHead } from '../SeoHead';
import { rememberReferralCode, storedReferralCode, withShareParams } from '../shareLinks';
import { metroPermitFeesUrl, runMyAddressHref } from '../metroCatalog';
import { classifyFeeKind, feeKindHint } from '../feeKind';
import { IC_BUNDLE } from '../icDiligenceBundleCopy';

function receiptCheckoutHref(path: string): string {
  const q = new URLSearchParams({
    utm_source: 'sharepage',
    utm_medium: 'cta',
    utm_campaign: 'bid_risk_receipt',
  });
  const ref = storedReferralCode();
  if (ref) q.set('ref', ref);
  return `${path}?${q.toString()}`;
}

function punchPriorityChipClass(priority: string) {
  switch ((priority || '').toUpperCase()) {
    case 'CRITICAL':
      return 'bg-red-100 text-red-800 border border-red-300';
    case 'HIGH':
      return 'bg-orange-100 text-orange-800 border border-orange-300';
    case 'MEDIUM':
      return 'bg-yellow-100 text-yellow-800 border border-yellow-300';
    case 'LOW':
      return 'bg-blue-100 text-blue-800 border border-blue-300';
    default:
      return 'bg-gray-100 text-gray-800 border border-gray-300';
  }
}

type ReportPayload = {
  research_id: string;
  share_url: string;
  created_at?: string;
  expires_at?: string;
  preview?: boolean;
  analysis: AnalysisData;
  sources?: Array<{ label: string; url: string }>;
};

type WarRoomComment = {
  id: string;
  ts: string;
  author: string;
  role: string;
  text: string;
};

function siteLines(analysis: AnalysisData): { street: string; place: string } {
  const street = (analysis.project_info?.address || '').trim();
  const place = [analysis.project_info?.city, analysis.project_info?.state, analysis.project_info?.zip]
    .filter(Boolean)
    .join(', ')
    .replace(/, ([A-Z]{2}), /, ', $1 ');
  const sn = street.toLowerCase().replace(/[^a-z0-9]/g, '');
  const cn = (analysis.project_info?.city || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (cn && sn.includes(cn)) {
    return { street, place: '' };
  }
  return { street, place };
}

export default function SharedReportPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const [report, setReport] = useState<ReportPayload | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [warComments, setWarComments] = useState<WarRoomComment[]>([]);
  const [wrAuthor, setWrAuthor] = useState('');
  const [wrRole, setWrRole] = useState('ic');
  const [wrText, setWrText] = useState('');
  const [wrBusy, setWrBusy] = useState(false);
  const [wrError, setWrError] = useState('');
  const [wrToken, setWrToken] = useState(() => searchParams.get('wr') || '');
  const [wrMeta, setWrMeta] = useState<{
    writes_enabled?: boolean;
    durable_backend?: string;
    stamp_grade?: string;
    stamp_fingerprint?: string;
  }>({});

  useEffect(() => {
    const ref = (searchParams.get('ref') || '').trim();
    if (ref) rememberReferralCode(ref);
  }, [searchParams]);

  useEffect(() => {
    if (!id) {
      setError('Missing report id');
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(backendUrl(`/research/${encodeURIComponent(id)}/report`));
        if (!res.ok) {
          const detail = await res.json().catch(() => ({}));
          throw new Error(detail.detail || `Report not found (${res.status})`);
        }
        const data = (await res.json()) as ReportPayload;
        if (!cancelled) setReport(data);
        trackStampEvent('shared_report_open', {
          researchId: data.research_id || id,
          zip: data.analysis?.project_info?.zip,
          stampGrade: data.analysis?.regguard_stamp?.grade || data.analysis?.stamp_grade,
          stampFingerprint: data.analysis?.regguard_stamp?.fingerprint,
          channel: 'shared_report',
          meta: { preview: Boolean(data.preview) },
        });
        try {
          // Attach stamp snapshot for dispute proof — does NOT freeze comments.
          // Use Lock stamp in results to freeze.
          await fetch(backendUrl(`/research/${encodeURIComponent(id)}/war-room/stamp`), {
            method: 'POST',
          });
        } catch {
          /* best-effort stamp attach */
        }
        const wr = await fetch(backendUrl(`/research/${encodeURIComponent(id)}/war-room`));
        if (wr.ok) {
          const wrData = await wr.json();
          if (!cancelled) {
            setWarComments(wrData.comments || []);
            setWrMeta({
              writes_enabled: wrData.writes_enabled,
              durable_backend: wrData.durable_backend,
              stamp_grade: wrData.stamp_grade,
              stamp_fingerprint: wrData.stamp_fingerprint,
            });
          }
        }
        const token = searchParams.get('wr') || '';
        if (token && !cancelled) setWrToken(token);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load report');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const copyLink = async () => {
    const base = report?.share_url || window.location.href.split('?')[0];
    const withRef = withShareParams(base, searchParams.get('ref') || storedReferralCode());
    const url = wrToken
      ? `${withRef}${withRef.includes('?') ? '&' : '?'}wr=${encodeURIComponent(wrToken)}`
      : withRef || report?.share_url || window.location.href;
    await navigator.clipboard.writeText(url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const postWarRoom = async () => {
    if (!id || !wrText.trim()) return;
    setWrBusy(true);
    setWrError('');
    try {
      const res = await fetch(backendUrl(`/research/${encodeURIComponent(id)}/war-room`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          author: wrAuthor,
          role: wrRole,
          text: wrText,
          write_token: wrToken,
        }),
      });
      if (!res.ok) {
        const detail = await res.json().catch(() => ({}));
        throw new Error(detail.detail || 'Failed to post');
      }
      const data = await res.json();
      setWarComments((prev) => [...prev, data.comment]);
      setWrText('');
    } catch (e) {
      setWrError(e instanceof Error ? e.message : 'Failed to post');
    } finally {
      setWrBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center text-gray-300 gap-3">
        <Loader2 className="w-5 h-5 animate-spin" />
        Loading shareable report…
      </div>
    );
  }

  if (error || !report?.analysis) {
    return (
      <div className="max-w-lg mx-auto my-16 px-4 text-center space-y-4">
        <AlertCircle className="w-8 h-8 text-amber-400 mx-auto" />
        <h1 className="text-2xl font-black text-white">Report unavailable</h1>
        <p className="text-gray-300 text-sm">{error || 'This link may have expired.'}</p>
        <p className="text-gray-400 text-xs">
          This page does not open the address form. If you expected results here, ask the sender to
          re-share from Reg Guard results (the link must look like /r/…uuid…).
        </p>
        <Link to="/jobs" className="inline-flex text-sm font-semibold text-purple-300 hover:text-purple-200">
          Open saved jobs
        </Link>
      </div>
    );
  }

  const analysis = report.analysis;
  const hideRisk = isRiskScoreHidden(analysis);
  const unverified = areEstimatesUnverified(analysis);
  const punch = analysis.punch_list?.punch_list || [];
  const killers = analysis.margin_killers || [];
  const sources = report.sources || [];
  const { street, place } = siteLines(analysis);
  const stampGrade = (analysis.regguard_stamp?.grade || analysis.stamp_grade || '').toUpperCase();
  const stampWord =
    stampGrade === 'FAIL' || stampGrade === 'HOLD'
      ? 'HOLD'
      : stampGrade === 'CAUTION'
        ? 'CAUTION'
        : stampGrade === 'PASS' || stampGrade === 'CLEAR'
          ? 'CLEAR'
          : '';
  const riskTitle =
    stampGrade === 'FAIL' || stampGrade === 'HOLD'
      ? 'Hold'
      : stampGrade === 'CAUTION'
        ? 'Caution — material bid risk'
        : stampGrade === 'PASS' || stampGrade === 'CLEAR'
          ? 'Clear'
          : '';
  const coverageBadge = analysis.coverage?.badge || analysis.coverage?.badge_short;
  const depthBadge = analysis.depth_badge;
  const band = analysis.contingency_band;
  const shareTier = String(
    (analysis as { share_tier?: string }).share_tier || analysis.research_depth || ''
  ).toLowerCase();
  const freeShare =
    Boolean((band as { share_frosted?: boolean } | undefined)?.share_frosted) ||
    shareTier === 'free' ||
    shareTier === 'instant' ||
    shareTier === 'preview' ||
    analysis.receipt_mode === 'free_preview';
  const showFeeDollars = shareTier.startsWith('pro') || shareTier === 'ic' || shareTier === 'ic_full';
  const proDeskShare =
    shareTier.startsWith('pro') ||
    shareTier === 'contractor_pro' ||
    shareTier === 'ic' ||
    shareTier === 'ic_full';
  const packChip =
    coverageBadge && !freeShare && (proDeskShare || !/city pack/i.test(String(coverageBadge)))
      ? coverageBadge
      : '';
  const localPack = (analysis as { local_pack?: { tier?: string; citeable?: boolean } }).local_pack;
  const citeablePack =
    Boolean(localPack?.citeable) || String(analysis.coverage?.tier || '') === 'full_pack';
  const gisFindings = (analysis.environmental_screening?.findings || []).filter((f) =>
    ['flood_zones', 'wetlands', 'endangered_species'].includes(String(f.category || ''))
  );
  const scoutPages =
    (
      analysis as {
        ultralocal_scout?: { pages?: Array<{ title?: string; url?: string }> };
      }
    ).ultralocal_scout?.pages || [];
  const localPackLabel =
    localPack?.tier && (proDeskShare || String(localPack.tier) !== 'full_pack')
      ? localPack.citeable
        ? `Local pack: ${localPack.tier}`
        : `Local pack: ${localPack.tier} (confirm AHJ)`
      : null;
  const clocks = analysis.parallel_clocks?.clocks || [];
  const radar = analysis.moratorium_radar;
  const runMyAddress = runMyAddressHref(
    analysis.project_info?.city,
    analysis.project_info?.state,
    storedReferralCode()
  );
  const cityPage = metroPermitFeesUrl(analysis.project_info?.city, analysis.project_info?.state);

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-950 text-white">
      <SeoHead
        title={`${riskTitle ? `${riskTitle} — ` : ''}Bid Risk Receipt — ${[street, place].filter(Boolean).join(', ') || 'Reg Guard'}`}
        description="Forwardable contractor pre-bid diligence. Planning aid — not a quote or sealed bid. A dollar prints only when the cited schedule states it."
        canonical={`https://app.regguardagent.com/r/${id}`}
      />
      <div className="max-w-3xl mx-auto px-4 py-4 sm:px-6 sm:py-10 space-y-4 sm:space-y-8 break-words">
        <header className="space-y-3 border-b border-slate-800 pb-4 sm:pb-6">
          <p className="text-xs font-bold uppercase tracking-wide text-emerald-300">
            RegGuard Bid Risk Receipt
          </p>
          {stampWord ? (
            <p
              className={`inline-flex items-center min-h-[48px] px-4 rounded-lg text-lg font-black tracking-wide ${
                stampWord === 'HOLD'
                  ? 'bg-amber-400 text-slate-950'
                  : stampWord === 'CAUTION'
                    ? 'bg-amber-200 text-slate-950'
                    : 'bg-emerald-400 text-slate-950'
              }`}
            >
              {stampWord}
            </p>
          ) : null}
          <h1 className="text-3xl font-black break-words">{street || 'Bid Risk Receipt'}</h1>
          {place ? <p className="text-gray-300">{place}</p> : null}
          {cityPage ? (
            <a href={cityPage} className="inline-flex text-sm font-semibold text-emerald-300 underline">
              {(analysis.project_info?.city || 'City').trim()} commercial permit fees
            </a>
          ) : null}
          <p className="text-sm text-gray-400">
            Planning aid for this address — not a quote. A dollar prints only when the cited schedule states it.
          </p>
          <Link
            to={runMyAddress}
            className="flex w-full min-h-[48px] items-center justify-center rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 text-base font-bold text-white"
          >
            Run my address
          </Link>
          <div className="flex flex-wrap gap-2 pt-1">
            {depthBadge && (
              <span className="inline-flex px-2.5 py-1 rounded text-xs font-bold uppercase tracking-wide bg-amber-500/15 text-amber-200 border border-amber-500/35">
                {depthBadge}
              </span>
            )}
            {packChip && (
              <span className="inline-flex px-2.5 py-1 rounded text-xs font-bold uppercase tracking-wide bg-slate-800 text-gray-200 border border-slate-600">
                {packChip}
              </span>
            )}
            {localPackLabel && (
              <span className="inline-flex px-2.5 py-1 rounded text-xs font-bold uppercase tracking-wide bg-indigo-500/15 text-indigo-200 border border-indigo-500/35">
                {localPackLabel}
              </span>
            )}
          </div>
        </header>

        <p className="text-xs text-amber-100/95 border border-amber-500/35 rounded-md px-3 py-2 bg-amber-500/10">
          Re-run before you submit the bid. Stamp valid until{' '}
          {(analysis.regguard_stamp?.valid_until || analysis.stamp_valid_until || 'this run')
            .toString()
            .slice(0, 10)}
          . Fees and portal asks move.
        </p>
        {analysis.ic_bundle_for_this_site === false && analysis.ic_bound_site ? (
          <p className="text-xs text-amber-100/95 border border-amber-500/35 rounded-md px-3 py-2 bg-amber-500/10">
            Counsel ZIP was not issued for this address
            {analysis.project_info?.zip ? ` (ZIP ${analysis.project_info.zip})` : ''}. The IC
            order on this email is bound to {analysis.ic_bound_site}. A counsel ZIP for this
            location is a separate $1,500 purchase.
          </p>
        ) : null}
        {!citeablePack && (
          <p className="text-xs text-amber-100/95 border border-amber-500/35 rounded-md px-3 py-2 bg-amber-500/10">
            No full city pack is on file for this site. A dollar prints only when the cited schedule states it.
          </p>
        )}

        {(analysis.preview || hideRisk || unverified) && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
            <strong className="text-amber-50">Preview.</strong> Flood and wetlands are Unverified. Open{' '}
            {envMapperLinks(analysis).map((link, i, all) => (
              <span key={link.href}>
                <a
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline text-sky-200"
                >
                  {link.label}
                </a>
                {i < all.length - 1 ? (i === all.length - 2 ? ', and ' : ', ') : ''}
              </span>
            ))}{' '}
            for this pin. Not a score. No permit total when the city uses a valuation or floor-area
            table.
          </div>
        )}

        <section
          id="rg-executive-summary"
          className="rounded-xl border-2 border-sky-400/50 bg-gradient-to-br from-sky-500/15 via-slate-900/80 to-slate-900 p-4 sm:p-6 space-y-4"
        >
          <div>
            <p className="text-xs font-black uppercase tracking-[0.14em] text-sky-300">
              Executive Summary — read this first
            </p>
            <h2 className="text-xl sm:text-2xl font-black text-white mt-1">
              What matters before you bid
            </h2>
            <p className="text-gray-300 text-sm mt-1">
              {[street, place].filter(Boolean).join(' · ') || 'This site'}
              {depthBadge ? ` · ${depthBadge}` : ''}
              {packChip ? ` · ${packChip}` : ''}
              {analysis.environmental_screening?.risk_level
                ? ` · Env: ${customerEnvLabel(analysis.environmental_screening.risk_level)}`
                : ''}
            </p>
          </div>
          {band?.share_frosted || (freeShare && (band?.pct_low == null || band?.pct_high == null)) ? (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2">
              <p className="text-xs font-semibold uppercase text-amber-200">Contingency band</p>
              <p className="text-lg font-black text-white leading-snug">
                Hidden on Free — Estimator ($79/mo) puts the punch on a Receipt the GC can keep
              </p>
              <p className="text-sm text-amber-50 mt-1 leading-snug">
                Estimator puts the punch on a Receipt the GC can keep. Forwarding this preview does not.
              </p>
            </div>
          ) : !freeShare && !showFeeDollars ? (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2">
              <p className="text-xs font-semibold uppercase text-emerald-300">Contingency</p>
              <p className="text-lg font-black text-white leading-snug">
                No schedule states a contingency percent for this address.
              </p>
              <p className="text-sm text-emerald-50 mt-1 leading-snug">Forward the punch below.</p>
            </div>
          ) : band?.pct_low != null && band?.pct_high != null ? (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2">
              <p className="text-xs font-semibold uppercase text-emerald-300">Contingency</p>
              <p className="text-lg font-black text-white leading-snug">
                No schedule states a contingency percent for this address.
              </p>
              <p className="text-sm text-emerald-50 mt-1">
                A dollar prints only when the cited schedule states it.
              </p>
            </div>
          ) : null}
          {killers.length > 0 && (
            <div>
              <h3 className="text-sm font-bold text-amber-200 mb-2">Top risk flags</h3>
              <ol className="space-y-2 list-decimal pl-5">
                {killers.slice(0, 3).map((k, i) => (
                  <li key={`ex-k-${i}`} className="text-sm text-gray-200">
                    <span className="text-amber-200 font-semibold text-xs uppercase mr-1">
                      {k.priority || 'NOTE'}
                    </span>
                    <span className="text-white font-medium">{k.title}</span>
                    {k.detail && (
                      <p className="text-gray-400 text-xs mt-0.5 line-clamp-2">{k.detail}</p>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          )}
          {(analysis.gotcha_watchlist?.items || []).length > 0 && (
            <div>
              <h3 className="text-sm font-bold text-amber-200 mb-2">Local gotchas</h3>
              <ul className="space-y-2">
                {(analysis.gotcha_watchlist?.items || []).slice(0, 3).map((g) => (
                  <li key={g.id || g.title} className="text-sm text-gray-200">
                    <span className="text-amber-200 font-semibold text-xs uppercase mr-1">
                      {g.priority || 'WATCH'}
                    </span>
                    <span className="text-white font-medium">{g.title}</span>
                    {g.detail && (
                      <p className="text-gray-400 text-xs mt-0.5 line-clamp-2">{g.detail}</p>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {punch.filter((p) => ['CRITICAL', 'HIGH'].includes((p.priority || '').toUpperCase())).length >
            0 && (
            <div>
              <h3 className="text-sm font-bold text-sky-200 mb-2">Critical punch highlights</h3>
              <ul className="space-y-2">
                {punch
                  .filter((p) => ['CRITICAL', 'HIGH'].includes((p.priority || '').toUpperCase()))
                  .slice(0, 3)
                  .map((p, i) => (
                    <li key={`ex-p-${i}`} className="text-sm text-gray-200 flex gap-2">
                      <span className="text-red-300 font-bold text-xs shrink-0 mt-0.5">
                        {p.priority}
                      </span>
                      <span className="text-white">{p.task}</span>
                    </li>
                  ))}
              </ul>
            </div>
          )}
        </section>

        {!freeShare && band?.pct_low != null && band?.pct_high != null ? (
          <section className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-5">
            <p className="text-xs font-bold uppercase tracking-wide text-emerald-300 mb-1">
              Contingency
            </p>
            <p className="text-lg font-black text-white leading-snug">
              No schedule states a contingency percent for this address.
            </p>
            <p className="text-sm text-gray-300 mt-1">
              A dollar prints only when the cited schedule states it.
            </p>
            {band.disclaimer && <p className="text-xs text-gray-500 mt-2">{band.disclaimer}</p>}
          </section>
        ) : null}

        {(analysis.regguard_stamp?.grade || analysis.stamp_grade) && (
          <section
            className={`rounded-xl border p-5 space-y-2 ${
              (analysis.regguard_stamp?.grade || analysis.stamp_grade) === 'FAIL'
                ? 'border-amber-500/40 bg-amber-500/10'
                : (analysis.regguard_stamp?.grade || analysis.stamp_grade) === 'CAUTION'
                  ? 'border-amber-500/40 bg-amber-500/10'
                  : 'border-emerald-500/40 bg-emerald-500/10'
            }`}
          >
            <p className="text-xs font-bold uppercase tracking-wide text-gray-300">RegGuard stamp</p>
            <p className="text-3xl font-black tracking-tight">
              {(() => {
                const grade = String(analysis.regguard_stamp?.grade || analysis.stamp_grade || '').toUpperCase();
                const label = String(analysis.regguard_stamp?.label || '')
                  .replace(/\bFAIL\b/gi, 'HOLD')
                  .replace(/\bPASS\b/g, 'CLEAR');
                if (label && !/\b(FAIL|PASS)\b/i.test(String(analysis.regguard_stamp?.label || ''))) {
                  return label;
                }
                if (grade === 'FAIL' || grade === 'HOLD') return 'REGGUARD STAMP: HOLD — high pre-bid risk';
                if (grade === 'PASS' || grade === 'CLEAR') return 'REGGUARD STAMP: CLEAR';
                if (grade === 'CAUTION') return 'REGGUARD STAMP: CAUTION';
                return grade ? `REGGUARD STAMP: ${grade}` : 'REGGUARD STAMP';
              })()}
            </p>
            <p className="text-xs text-gray-400">
              CLEAR / CAUTION / HOLD — pre-bid risk signal, not a credit rating or AHJ rejection.
            </p>
            {analysis.regguard_stamp?.headline ? (
              <p className="text-sm text-gray-200">
                {analysis.regguard_stamp.headline.replace(/\bFAIL\b/gi, 'HOLD')}
              </p>
            ) : null}
            {analysis.regguard_stamp?.is_stale && analysis.regguard_stamp?.stale_reason ? (
              <p className="text-xs text-amber-100 border border-amber-400/40 rounded-lg p-2">
                STALE — {analysis.regguard_stamp.stale_reason}
              </p>
            ) : null}
            <ul className="space-y-1">
              {(analysis.regguard_stamp?.drivers || []).slice(0, 3).map((d) => (
                <li key={d.label} className="text-sm text-gray-300">
                  <span className="font-semibold text-white">[{d.severity}]</span> {d.label}
                </li>
              ))}
            </ul>
            <p className="text-xs text-gray-500">
              Valid until {analysis.regguard_stamp?.valid_until || analysis.stamp_valid_until || '—'}
            </p>
          </section>
        )}

        <section className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 sm:p-5 space-y-3">
          <p className="text-sm text-gray-100">
            This receipt is for this address. Your next site takes 60 seconds. No card.
          </p>
          <Link
            to={runMyAddress}
            className="inline-flex items-center rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-sm font-bold text-white"
          >
            Run my address
          </Link>
          {freeShare ? (
            <p className="text-xs text-emerald-100/90">
              <Link
                to={receiptCheckoutHref('/checkout/partner')}
                className="underline font-semibold"
              >
                Estimator ($79/mo)
              </Link>{' '}
              puts the punch on a Receipt the GC can keep. Forwarding this page does not.
            </p>
          ) : shareTier === 'partner' ? (
            <p className="text-xs text-emerald-100/90">
              <Link
                to={receiptCheckoutHref('/checkout/contractor_pro')}
                className="underline font-semibold"
              >
                Contractor Pro ($149/mo)
              </Link>{' '}
              adds the City Pack, fee CSV, and bid packet. {IC_BUNDLE.deskAndZip}
            </p>
          ) : shareTier.startsWith('pro') && analysis.ic_bundle_for_this_site !== false ? (
            <p className="text-xs text-emerald-100/90">
              <Link
                to={receiptCheckoutHref('/checkout/ic_project')}
                className="underline font-semibold"
              >
                IC Diligence Bundle ($1,500)
              </Link>{' '}
              is the counsel ZIP for one capital site.
            </p>
          ) : null}
        </section>

        {!freeShare && gisFindings.length > 0 && (
          <section className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-5 space-y-2">
            <h2 className="text-xl font-bold">Parcel GIS</h2>
            <p className="text-xs text-gray-400">
              Contractor Pro and IC read flood, wetlands, and critical habitat at this pin. A nearby
              polygon is a mapper check. It is not a permit fee.
            </p>
            <ul className="space-y-2">
              {gisFindings.map((f) => (
                <li key={f.category} className="text-sm text-gray-200">
                  <span className="text-sky-200 font-semibold text-xs uppercase mr-2">
                    {customerEnvLabel(f.risk_level)}
                  </span>
                  <span className="text-white">{f.description}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {(shareTier === 'ic' || shareTier === 'ic_full') && (
          <section className="rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-5 space-y-2">
            <h2 className="text-xl font-bold">Pages this scout kept</h2>
            <p className="text-xs text-gray-400">
              Only pages that name this city. South Houston, a county engineer desk, and scraped
              page chrome stay off the receipt. The counsel ZIP is issued for the site on the IC
              order.
            </p>
            {scoutPages.length > 0 ? (
              <ul className="space-y-1">
                {scoutPages.map((p) => (
                  <li key={p.url} className="text-sm">
                    <a
                      href={p.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-indigo-200 underline"
                    >
                      {p.title || p.url}
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-gray-300">
                No HOA, MUD, or neighborhood page named this address. The city pack above is the
                fee source.
              </p>
            )}
          </section>
        )}

        {(analysis.fee_card?.fees || []).length > 0 && (
          <section className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-5 space-y-3">
            <h2 className="text-xl font-bold">Fee types — permit vs tap vs impact</h2>
            <p className="text-xs text-amber-100/90">
              Mixing these is the estimator landmine. Impact and tap fees are often larger than the
              building permit.
            </p>
            <ul className="space-y-2">
              {(analysis.fee_card?.fees || []).slice(0, 10).map((f, i) => {
                const kind = classifyFeeKind(f.label, f.detail, f.trade);
                return (
                  <li key={`fee-${i}`} className="text-sm text-gray-200">
                    <span
                      title={feeKindHint(kind)}
                      className="mr-2 inline-flex px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide bg-amber-500/15 text-amber-200 border border-amber-500/30"
                    >
                      {kind}
                    </span>
                    <span className="text-white font-medium">{f.label}</span>
                    {showFeeDollars &&
                    f.verified &&
                    String(f.source_url || '').startsWith('http') &&
                    typeof f.amount_usd === 'number'
                      ? ` — $${f.amount_usd.toLocaleString()}`
                      : ''}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {clocks.length > 0 && (
          <section className="space-y-3 rounded-xl border border-cyan-500/30 bg-cyan-950/20 p-5">
            <h2 className="text-xl font-bold">Parallel clocks</h2>
            <p className="text-sm text-gray-300">
              {analysis.parallel_clocks?.headline ||
                'AHJ and utility paths often run separately — plan both before bid.'}
            </p>
            <ul className="space-y-2">
              {clocks.map((c) => (
                <li key={c.track || c.label} className="text-sm text-gray-200">
                  <span className="font-semibold text-white">{c.label}</span>
                  <span className="text-gray-400">
                    {' '}
                    · {c.owner} — {c.status}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {radar?.headline && (
          <section className="space-y-2 rounded-xl border border-amber-500/30 bg-amber-500/5 p-5">
            <h2 className="text-xl font-bold">Moratorium radar</h2>
            {radar.stale_banner ? (
              <p className="text-xs text-amber-100 border border-amber-500/40 rounded-lg p-2">
                {radar.stale_banner}
              </p>
            ) : null}
            <p className="text-sm text-amber-50">{radar.headline}</p>
            {radar.updated ? (
              <p className="text-xs text-gray-500">Updated {radar.updated}</p>
            ) : null}
            {(radar.metros || []).slice(0, 3).map((m) => (
              <p key={m.metro} className="text-xs text-gray-300">
                {m.metro}: {m.summary}
              </p>
            ))}
          </section>
        )}

        <section className="grid sm:grid-cols-3 gap-3">
          <div className="rounded-lg border border-slate-700 bg-slate-900/60 p-4">
            <p className="text-xs text-gray-400 mb-1">Flood / wetlands</p>
            <p className="text-xl font-black text-amber-200">
              {hideRisk ? 'Unverified' : 'Source'}
            </p>
          </div>
          <div className="rounded-lg border border-slate-700 bg-slate-900/60 p-4">
            <p className="text-xs text-gray-400 mb-1">Timeline {unverified ? '(unverified)' : ''}</p>
            <p className="text-lg font-bold text-blue-300">{analysis.summary?.estimated_timeline}</p>
          </div>
          <div className="rounded-lg border border-slate-700 bg-slate-900/60 p-4">
            <p className="text-xs text-gray-400 mb-1">Fee line</p>
            <p className="text-sm font-semibold text-emerald-200">
              No permit total. When the city uses a valuation or floor-area table, that line stays blank.
            </p>
          </div>
        </section>

        {killers.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-xl font-bold">Top risk flags</h2>
            <ol className="space-y-3 list-decimal pl-5">
              {killers.slice(0, 3).map((k, i) => (
                <li key={`${k.title}-${i}`} className="text-sm text-gray-200">
                  <span className="text-amber-200 font-semibold text-xs uppercase mr-1">
                    {k.priority || 'NOTE'}
                  </span>
                  <span className="text-white font-medium">{k.title}</span>
                  {k.detail ? <p className="text-gray-400 text-xs mt-0.5">{k.detail}</p> : null}
                  <CitationBadge
                    source_url={k.source_url}
                    source_label={k.source_label}
                    verified={k.verified}
                    citation_tier={k.citation_tier}
                  />
                </li>
              ))}
            </ol>
          </section>
        )}

        <section className="space-y-3">
          <h2 className="text-xl font-bold">Full punch list</h2>
          {punch.length === 0 ? (
            <p className="text-sm text-gray-400">No punch items on this report.</p>
          ) : (
            punch.map((item, idx) => (
              <div key={idx} className="rounded-lg border border-slate-700 bg-slate-900/50 p-4">
                <div className="flex items-start justify-between gap-3">
                  <p className="font-semibold text-white min-w-0 flex-1">
                    {idx + 1}. {item.task}
                  </p>
                  <span
                    className={`inline-flex items-center justify-center self-start shrink-0 w-[5.5rem] h-6 rounded text-[10px] font-bold uppercase tracking-wide ${punchPriorityChipClass(item.priority)}`}
                  >
                    {item.priority}
                  </span>
                </div>
                <p className="text-xs text-gray-400 mt-2">
                  {(item.timeline || (item as { due_window?: string }).due_window || 'Due window unverified')}
                  {' · '}
                  {(item.responsible_party || (item as { owner?: string }).owner || 'Owner unverified')}
                  {(() => {
                    const dollars = scheduleDollarShown({
                      source_url: item.source_url,
                      source_label: item.source_label,
                      verified: item.verified,
                      citation_tier: item.citation_tier,
                      cost_verified: item.cost_verified,
                      estimated_cost: item.estimated_cost,
                    });
                    return dollars ? ` · ${dollars}` : '';
                  })()}
                </p>
                {item.notes ? <p className="text-xs text-gray-500 mt-1">{item.notes}</p> : null}
                <CitationBadge
                  source_url={item.source_url}
                  source_label={item.source_label}
                  verified={item.verified}
                  citation_tier={item.citation_tier}
                  cost_verified={item.cost_verified}
                  estimated_cost={item.estimated_cost}
                />
              </div>
            ))
          )}
        </section>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void copyLink()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-600 px-3 py-2 text-sm text-gray-200 hover:bg-slate-800"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Link copied' : 'Copy share link'}
          </button>
          <a
            href={report.share_url}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-600 px-3 py-2 text-sm text-gray-200"
          >
            <ExternalLink className="w-4 h-4" />
            {report.share_url.replace(/^https?:\/\//, '')}
          </a>
        </div>

        <section className="space-y-3 rounded-xl border border-slate-700 bg-slate-900/40 p-5">
          <h2 className="text-xl font-bold">Bid-file notes</h2>
            <p className="text-xs text-gray-400">
              Leave a note the next person on this bid can read. Keep it about this address.
            </p>
          {wrMeta.writes_enabled === false ? (
            <p className="text-xs text-amber-200">
              Writes disabled until durable storage (Supabase) is configured.
            </p>
          ) : null}
          <ul className="space-y-2">
            {warComments.length === 0 ? (
              <li className="text-sm text-gray-500">No comments yet — add the first note.</li>
            ) : (
              warComments.map((c) => (
                <li key={c.id} className="text-sm border border-slate-700 rounded-lg p-3">
                  <p className="text-xs text-gray-400 mb-1">
                    {c.author} · {c.role} · {c.ts}
                  </p>
                  <p className="text-gray-200">{c.text}</p>
                </li>
              ))
            )}
          </ul>
          <div className="grid sm:grid-cols-2 gap-2">
            <input
              value={wrAuthor}
              onChange={(e) => setWrAuthor(e.target.value)}
              placeholder="Your name"
              className="rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 text-sm"
            />
            <select
              value={wrRole}
              onChange={(e) => setWrRole(e.target.value)}
              className="rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 text-sm"
            >
              <option value="owner">owner</option>
              <option value="ic">ic</option>
              <option value="gc">gc</option>
              <option value="utility">utility</option>
              <option value="counsel">counsel</option>
              <option value="other">other</option>
            </select>
          </div>
          <textarea
            value={wrText}
            onChange={(e) => setWrText(e.target.value)}
            placeholder="Note for the deal team…"
            rows={3}
            className="w-full rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 text-sm"
          />
          {wrError ? <p className="text-xs text-amber-300">{wrError}</p> : null}
          <button
            type="button"
            disabled={wrBusy || !wrText.trim() || wrMeta.writes_enabled === false}
            onClick={() => void postWarRoom()}
            className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm font-semibold text-emerald-100 disabled:opacity-50"
          >
            {wrBusy ? 'Posting…' : 'Post note'}
          </button>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-bold">Sources</h2>
          <p className="text-xs text-gray-500">
            SOURCE = a named origin you can open. PORTAL = the official page to confirm yourself.
            UNVERIFIED = no defendable URL yet.
          </p>
          {sources.length === 0 ? (
            <p className="text-sm text-gray-400">
              No citeable .gov / Municode URLs in this preview. Full research runs attach sources when
              scout hits exist.
            </p>
          ) : (
            <ul className="space-y-2 text-sm">
              {sources.map((s, i) => (
                <li key={i} className="text-gray-300">
                  {s.url?.startsWith('http') ? (
                    <a
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-300 hover:underline"
                    >
                      {s.label || s.url}
                    </a>
                  ) : (
                    s.label
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <footer className="border-t border-slate-800 pt-6 text-sm text-gray-400">
          Built for forwarding into a bid file. No schedule states a contingency percent for this address.
          <div className="mt-3">
            <Link to="/jobs" className="text-emerald-300 hover:text-emerald-200 font-semibold">
              Open saved jobs →
            </Link>
          </div>
        </footer>
      </div>
    </div>
  );
}
