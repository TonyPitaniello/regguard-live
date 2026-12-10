/**
 * Dual phone + email send form for research results.
 * Email: try API first, then auto-fallback to mailto so delivery always works.
 * SMS: try Twilio API; on failure show Twilio code + "Open in Messages" (no auto-open).
 */

import { useState, useEffect } from 'react';
import { AlertCircle, CheckCircle, Loader, Mail, Phone, MessageSquare } from 'lucide-react';
import { backendUrl } from '../env';
import { metroPermitFeesUrl } from '../metroCatalog';
import type { AnalysisData } from './ResultsViewerModal';

export interface ResultsSummaryPayload {
  zip?: string;
  city?: string;
  state?: string;
  risk_level?: string;
  risk_unavailable?: boolean;
  timeline?: string;
  cost?: number;
  address?: string;
  estimates_unverified?: boolean;
  preview?: boolean;
}

interface SendResultsFormProps {
  researchId?: string | null;
  summary: ResultsSummaryPayload;
  analysis?: AnalysisData | null;
  userId?: string;
  defaultEmail?: string;
  defaultPhone?: string;
  compact?: boolean;
}

/** FastAPI may return detail as string or { message, twilio_code }. */
function parseApiDetail(errBody: unknown): { message: string; twilioCode?: number } {
  if (!errBody || typeof errBody !== 'object') return { message: '' };
  const detail = (errBody as { detail?: unknown }).detail;
  if (typeof detail === 'string') return { message: detail };
  if (detail && typeof detail === 'object') {
    const d = detail as { message?: unknown; twilio_code?: unknown; msg?: unknown };
    const message = String(d.message || d.msg || '').trim();
    let twilioCode: number | undefined;
    if (d.twilio_code != null && d.twilio_code !== '') {
      const n = Number(d.twilio_code);
      if (!Number.isNaN(n)) twilioCode = n;
    }
    return { message, twilioCode };
  }
  return { message: '' };
}

function formatSmsError(message: string, twilioCode?: number): string {
  if (twilioCode != null && message) {
    if (new RegExp(`\\b${twilioCode}\\b`).test(message)) return message;
    return `Twilio error ${twilioCode}: ${message}`;
  }
  if (twilioCode != null) return `Twilio error ${twilioCode}. Use Open in Messages as a backup.`;
  return message || 'Text could not be sent.';
}

function buildTextBody(summary: ResultsSummaryPayload, analysis?: AnalysisData | null, researchId?: string | null): string {
  const unverified = summary.estimates_unverified || summary.preview;
  const rid = analysis?.research_id || researchId || '';
  let share =
    (analysis?.share_url || '').trim() ||
    (rid ? `https://app.regguardagent.com/r/${rid}` : 'https://app.regguardagent.com/');
  if (share.endsWith('/r/') || share.endsWith('/r') || share.includes('utm_source=bid_receipt')) {
    share = rid ? `https://app.regguardagent.com/r/${rid}` : '';
  }
  if (!share || share === 'https://app.regguardagent.com/') {
    share = rid ? `https://app.regguardagent.com/r/${rid}` : '';
  }
  const punch = analysis?.punch_list?.punch_list || [];
  const killers = analysis?.margin_killers || [];
  const lines = [
    'Reg Guard Bid Risk Receipt',
    summary.preview || unverified ? 'NOTE: Preview / unverified estimates — not AHJ quotes' : '',
    summary.address ? `Site: ${summary.address}` : '',
    [summary.city, summary.state, summary.zip].filter(Boolean).join(', '),
    (() => {
      const depth = String(analysis?.research_depth || analysis?.receipt_mode || '').toLowerCase();
      const free =
        depth === 'free' ||
        depth === 'instant' ||
        depth === 'preview' ||
        depth === 'free_preview' ||
        analysis?.soft_lock_contingency === true;
      if (free) return 'Contingency stays on Free. Estimator puts the punch on a Receipt the GC can keep.';
      return 'No schedule states a contingency percent for this address.';
    })(),
    'Flood/wetlands: not a 0–100 score',
    summary.timeline
      ? `Timeline: ${summary.timeline}${unverified && !String(summary.timeline).toLowerCase().includes('unverified') ? ' (unverified)' : ''}`
      : '',
    'Permit total: not stated unless the cited schedule states it.',
    '',
    'TOP RISK FLAGS:',
    ...killers.slice(0, 3).map((k, i) => `${i + 1}. [${k.priority || 'NOTE'}] ${k.title || ''}`),
    '',
    'PUNCH LIST:',
    ...punch.slice(0, 12).map((item, i) => {
      const cost =
        item.estimated_cost != null && Number(item.estimated_cost) > 0
          ? ` | $${Number(item.estimated_cost).toLocaleString()}`
          : '';
      return `${i + 1}. [${item.priority}] ${item.task}${cost}`;
    }),
    '',
    share
      ? `Full shareable report: ${share}`
      : 'Full shareable report: unavailable — open results in Reg Guard (not the homepage form).',
    metroPermitFeesUrl(summary.city || analysis?.project_info?.city, summary.state || analysis?.project_info?.state),
  ].filter(Boolean);
  return lines.join('\n');
}


async function ensureShareableReport(
  analysis: AnalysisData | null | undefined,
  researchId?: string | null,
): Promise<{ researchId: string; shareUrl: string; analysis: AnalysisData | null }> {
  const existingShare = (analysis?.share_url || '').trim();
  const rid = (analysis?.research_id || researchId || '').trim();
  if (
    existingShare.includes('/r/') &&
    !existingShare.endsWith('/r/') &&
    rid &&
    !rid.startsWith('ephemeral-')
  ) {
    return { researchId: rid, shareUrl: existingShare, analysis: analysis || null };
  }
  if (!analysis) {
    return { researchId: rid, shareUrl: '', analysis: null };
  }
  try {
    const res = await fetch(backendUrl('/research/persist'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        analysis,
        research_id: rid && !rid.startsWith('ephemeral-') ? rid : undefined,
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as { research_id?: string; share_url?: string; write_token?: string };
      const nextId = String(data.research_id || rid || '').trim();
      const nextShare = String(data.share_url || '').trim();
      const wr = String(data.write_token || '').trim();
      if (wr && nextId) {
        try {
          sessionStorage.setItem(`rg_wr_${nextId}`, wr);
        } catch {
          /* ignore */
        }
      }
      const nextAnalysis = {
        ...analysis,
        research_id: nextId || analysis.research_id,
        ...(nextShare ? { share_url: nextShare } : {}),
      };
      return { researchId: nextId, shareUrl: nextShare, analysis: nextAnalysis };
    }
  } catch {
    /* fall through */
  }
  const fallback =
    rid && !rid.startsWith('ephemeral-')
      ? `https://app.regguardagent.com/r/${encodeURIComponent(rid)}`
      : '';
  return { researchId: rid, shareUrl: fallback, analysis };
}

export default function SendResultsForm({
  researchId,
  summary,
  analysis = null,
  userId,
  defaultEmail = '',
  defaultPhone = '',
}: SendResultsFormProps) {
  const [phone, setPhone] = useState(defaultPhone);
  const [email, setEmail] = useState(defaultEmail);
  const [loadingSms, setLoadingSms] = useState(false);
  const [loadingEmail, setLoadingEmail] = useState(false);
  const [smsSuccess, setSmsSuccess] = useState('');
  const [emailSuccess, setEmailSuccess] = useState('');
  const [error, setError] = useState('');
  const [showSmsNativeFallback, setShowSmsNativeFallback] = useState(false);
  const [smsConsent, setSmsConsent] = useState(false); // unchecked by default (A2P 30925)

  // Keep defaults in sync when voice fill lands after mount
  useEffect(() => {
    if (defaultEmail) setEmail(defaultEmail);
  }, [defaultEmail]);
  useEffect(() => {
    if (defaultPhone) setPhone(defaultPhone);
  }, [defaultPhone]);

  const validatePhone = (value: string): boolean => {
    const digits = value.replace(/\D/g, '');
    return digits.length === 10 || (digits.length === 11 && digits.startsWith('1'));
  };

  const validateEmail = (value: string): boolean =>
    /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(value);

  const digitsOnly = (value: string) => value.replace(/\D/g, '').slice(-10);

  const formatPhoneDisplay = (value: string): string => {
    const digits = digitsOnly(value);
    return `+1-${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  };

  const buildBody = (extra: Record<string, string>) => ({
    ...extra,
    summary,
    ...(analysis ? { analysis } : {}),
    ...(userId ? { user_id: userId } : {}),
    ...(researchId ? { research_id: researchId } : {}),
  });

  const openNativeSms = (phoneValue: string) => {
    const digits = digitsOnly(phoneValue);
    const body = encodeURIComponent(buildTextBody(summary, analysis, researchId));
    // iOS prefers &body=; Android often wants ?body=
    const href =
      /iPhone|iPad|iPod/i.test(navigator.userAgent)
        ? `sms:+1${digits}&body=${body}`
        : `sms:+1${digits}?body=${body}`;
    window.location.href = href;
  };

  const openNativeEmail = (emailValue: string) => {
    const subject = encodeURIComponent('Reg Guard Bid Risk Receipt');
    const body = encodeURIComponent(buildTextBody(summary, analysis, researchId));
    window.location.href = `mailto:${emailValue}?subject=${subject}&body=${body}`;
  };

  const handleSendSms = async () => {
    setError('');
    setSmsSuccess('');
    setShowSmsNativeFallback(false);
    if (!phone || !validatePhone(phone)) {
      setError('Enter a valid US mobile number (10 digits, or 1 + 10 digits).');
      return;
    }
    if (!smsConsent) {
      setError('Check the SMS consent box before tapping Text me.');
      return;
    }
    setLoadingSms(true);
    try {
      try {
        await fetch(backendUrl('/events'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            event: 'zip_watch_sms_sent',
            research_id: researchId || '',
            channel: 'sms_consent',
            meta: { phone_digits: String(phone).replace(/\D/g, '').slice(-4) },
          }),
        });
      } catch {
        /* ignore */
      }
      try {
        await fetch(backendUrl('/sms/preference'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phone_number: phone,
            consent: true,
            research_id: researchId || '',
            source: 'results_sms',
          }),
        });
      } catch {
        /* ignore */
      }
      try {
        sessionStorage.setItem('userPhone', phone.trim());
      } catch {
        /* ignore */
      }
      const path = '/research/send-sms';
      const response = await fetch(backendUrl(path), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildBody({ phone_number: phone })),
      });

      let errBody: unknown = null;
      if (!response.ok) {
        try {
          errBody = await response.json();
        } catch {
          /* ignore */
        }
      }

      if (response.status === 429) {
        const { message, twilioCode } = parseApiDetail(errBody);
        setError(formatSmsError(message || 'Too many texts — try again in a few minutes.', twilioCode));
        setShowSmsNativeFallback(true);
        return;
      }

      if (response.ok) {
        let note = '';
        try {
          const okBody = await response.json();
          if (okBody?.note) note = String(okBody.note);
        } catch {
          /* ignore */
        }
        setSmsSuccess(
          note ||
            `Handed to Twilio for ${formatPhoneDisplay(phone)}. ` +
              `If nothing arrives in ~60s (trial / unverified numbers often fail quietly), tap Open in Messages.`,
        );
        setShowSmsNativeFallback(true);
        return;
      }

      const { message, twilioCode } = parseApiDetail(errBody);
      const formatted = formatSmsError(message, twilioCode);

      if (response.status === 404) {
        setError('Text API route missing on the server (backend needs redeploy). Use Open in Messages.');
      } else if (response.status === 503) {
        setError(formatted || 'SMS is not configured on the server. Use Open in Messages.');
      } else {
        setError(formatted || 'Server could not send the text. Use Open in Messages.');
      }
      // Manual fallback only — no auto-open (avoids jumping apps on every Twilio reject)
      setShowSmsNativeFallback(true);
    } catch {
      setError('Network error — could not reach the text API. Use Open in Messages.');
      setShowSmsNativeFallback(true);
    } finally {
      setLoadingSms(false);
    }
  };

  const handleSendEmail = async () => {
    setError('');
    setEmailSuccess('');
    if (!email || !validateEmail(email)) {
      setError('Please enter a valid email address');
      return;
    }
    setLoadingEmail(true);
    try {
      const ensured = await ensureShareableReport(analysis, researchId);
      const path = '/research/send-email';
      const response = await fetch(backendUrl(path), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...buildBody({ email, email_address: email }),
          ...(ensured.analysis ? { analysis: ensured.analysis } : {}),
          ...(ensured.researchId ? { research_id: ensured.researchId } : {}),
        }),
      });
      if (response.status === 429) {
        let detail = 'Too many emails — try again in a few minutes.';
        try {
          const errBody = await response.json();
          if (errBody?.detail) detail = String(errBody.detail);
        } catch {
          /* ignore */
        }
        setError(detail);
        return;
      }
      if (response.ok) {
        setEmailSuccess(`Email sent to ${email}`);
        return;
      }
      let detail = '';
      try {
        const errBody = await response.json();
        if (errBody?.detail) detail = String(errBody.detail);
      } catch {
        /* ignore */
      }
      if (response.status === 404) {
        setError(
          'Email API route missing on the server (backend needs redeploy). Opening your email app as a backup…',
        );
      } else if (/testing email|verify.*domain|not configured/i.test(detail)) {
        setError(
          'Server email is limited (Resend domain not verified for customer sends). Opening your email app with the full receipt…',
        );
      } else if (detail) {
        setError(detail);
      }
      openNativeEmail(email);
      setEmailSuccess(`Opening your email app for ${email}…`);
    } catch {
      openNativeEmail(email);
      setError('Could not reach the email API. Opening your email app as a backup…');
      setEmailSuccess(`Opening your email app for ${email}…`);
    } finally {
      setLoadingEmail(false);
    }
  };

  return (
    <div className="space-y-4 rounded-xl border-2 border-emerald-500/40 bg-emerald-500/10 p-4 sm:p-5">
      <div className="flex items-center gap-2">
        <MessageSquare className="w-5 h-5 text-emerald-400" />
        <h3 className="text-lg font-black text-white">Text or email these results</h3>
      </div>
      <p className="text-sm text-gray-300">
        Text a GC, owner, or estimator: enter their mobile (or yours), check SMS consent, then Text
        me — or use Text summary / Text receipt buttons on each PDF for a one-tap Messages compose.
        Email works without SMS. Texts send a short plain-text summary plus the shareable report link
        (recipients open the link to download PDFs — carriers block arbitrary PDF attachments from
        the browser). &ldquo;Sent&rdquo; means Twilio accepted the message — not that the phone already
        got it.
      </p>

      {error && (
        <div className="flex gap-2 p-3 bg-red-500/20 border border-red-500/30 rounded-lg">
          <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
          <p className="text-red-200 text-sm">{error}</p>
        </div>
      )}

      {(smsSuccess || emailSuccess) && (
        <div className="space-y-2">
          {smsSuccess && (
            <div className="flex gap-2 p-3 bg-emerald-500/20 border border-emerald-500/30 rounded-lg">
              <CheckCircle className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
              <p className="text-emerald-200 text-sm">{smsSuccess}</p>
            </div>
          )}
          {emailSuccess && (
            <div className="flex gap-2 p-3 bg-emerald-500/20 border border-emerald-500/30 rounded-lg">
              <CheckCircle className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
              <p className="text-emerald-200 text-sm">{emailSuccess}</p>
            </div>
          )}
        </div>
      )}

      <div className="space-y-2 rounded-lg border border-emerald-500/50 bg-slate-900/60 p-4">
        <p className="text-xs font-semibold text-emerald-200/90">
          SMS opt-in form — mobile number and consent checkbox are on this same form
        </p>
        <label htmlFor="phone_number" className="flex items-center gap-2 text-base font-bold text-emerald-300">
          <Phone className="w-4 h-4" />
          Mobile phone number
        </label>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            id="phone_number"
            name="phone_number"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="(555) 123-4567"
            disabled={loadingSms}
            aria-label="Mobile phone number for SMS"
            className="flex-1 px-4 py-3 bg-slate-800 border border-emerald-500/40 rounded-lg text-white text-base placeholder-gray-500 focus:outline-none focus:border-emerald-400"
          />
          <button
            type="button"
            onClick={handleSendSms}
            disabled={loadingSms || !smsConsent}
            className="px-6 py-3 bg-emerald-500 hover:bg-emerald-400 text-slate-900 font-black rounded-lg transition disabled:opacity-50 flex items-center justify-center gap-2 whitespace-nowrap text-base"
          >
            {loadingSms ? <Loader className="w-5 h-5 animate-spin" /> : <Phone className="w-5 h-5" />}
            Text me
          </button>
        </div>
        <label className="flex items-start gap-3 text-xs text-gray-300 cursor-pointer leading-relaxed">
          <input
            type="checkbox"
            id="sms_consent"
            name="sms_consent"
            value="yes"
            className="mt-0.5 h-4 w-4 shrink-0"
            checked={smsConsent}
            onChange={(e) => setSmsConsent(e.target.checked)}
            aria-label="SMS consent for the mobile number entered above"
          />
          <span>
            I agree to receive transactional SMS from RegGuard / Pitaniello Perkins LLC at the mobile
            phone number I enter above about this research request, Bid Risk Receipt or share links,
            and related order/PDF notices (and ZIP-watch alerts if I enable them). Message frequency
            varies. Message and data rates may apply. Reply STOP to opt out; HELP for help. Consent is
            not a condition of purchase. We do not share mobile numbers or messaging consent with third
            parties or affiliates for marketing.{' '}
            <a
              href="https://app.regguardagent.com/privacy"
              target="_blank"
              rel="noopener noreferrer"
              className="text-emerald-300 underline"
            >
              Privacy Policy
            </a>
            {' · '}
            <a
              href="https://app.regguardagent.com/terms"
              target="_blank"
              rel="noopener noreferrer"
              className="text-emerald-300 underline"
            >
              Terms of Service
            </a>
            .
          </span>
        </label>
        <p className="text-xs text-gray-500 leading-relaxed">
          Public opt-in evidence for carriers:{' '}
          <a
            href="https://app.regguardagent.com/sms-opt-in"
            target="_blank"
            rel="noopener noreferrer"
            className="text-emerald-300 underline"
          >
            app.regguardagent.com/sms-opt-in
          </a>
          .
        </p>
        {showSmsNativeFallback && phone && validatePhone(phone) && (
          <div className="space-y-2 pt-1">
            <p className="text-xs text-gray-400">
              Twilio trial only delivers to verified numbers. If the text never arrives, open your
              Messages app with the full receipt pre-filled.
            </p>
            <button
              type="button"
              onClick={() => openNativeSms(phone)}
              className="w-full sm:w-auto px-4 py-2 text-sm font-semibold text-emerald-300 border border-emerald-500/40 rounded-lg hover:bg-emerald-500/10 transition"
            >
              Open in Messages
            </button>
          </div>
        )}
      </div>

      <div className="space-y-2 rounded-lg border border-blue-500/40 bg-slate-900/60 p-4">
        <label htmlFor="send-email" className="flex items-center gap-2 text-base font-bold text-blue-300">
          <Mail className="w-4 h-4" />
          Email results
        </label>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            id="send-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            disabled={loadingEmail}
            className="flex-1 px-4 py-3 bg-slate-800 border border-blue-500/40 rounded-lg text-white text-base placeholder-gray-500 focus:outline-none focus:border-blue-400"
          />
          <button
            type="button"
            onClick={handleSendEmail}
            disabled={loadingEmail}
            className="px-6 py-3 bg-blue-500 hover:bg-blue-400 text-white font-black rounded-lg transition disabled:opacity-50 flex items-center justify-center gap-2 whitespace-nowrap text-base"
          >
            {loadingEmail ? <Loader className="w-5 h-5 animate-spin" /> : <Mail className="w-5 h-5" />}
            Email me
          </button>
        </div>
      </div>
    </div>
  );
}
