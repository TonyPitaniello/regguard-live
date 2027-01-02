/**
 * OrdersPage.tsx
 * Phase 2 Week 2: Order History and PDF download portal
 * 
 * Shows user's orders and provides PDF download links
 */

import { useState, useEffect, useRef } from 'react';
import { Clock, CheckCircle, AlertCircle, ExternalLink, FileText } from 'lucide-react';
import { backendUrl } from '../env';
import { viewInAppBlob } from '../openAndDownload';
import {
  clearLastResearchForm,
  isExactIcTier,
  persistLastResearchForm,
  rememberCheckoutTier,
  setPendingIcReport,
  siteFromConfirmPayload,
  type BoundSite,
} from '../icSiteBind';

interface PDF {
  type: 'research_memo' | 'punch_list' | 'permits';
  name: string;
  size: string;
  url: string;
  icon: string;
  locked?: boolean;
}

const ORDERS_KEY_STORAGE = 'rgOrdersKey';

function readOrdersKey(email: string): string {
  try {
    const raw = localStorage.getItem(ORDERS_KEY_STORAGE);
    if (!raw) return '';
    const parsed = JSON.parse(raw) as { email?: string; key?: string };
    if ((parsed.email || '').toLowerCase() !== email.toLowerCase()) return '';
    return parsed.key || '';
  } catch {
    return '';
  }
}

function storeOrdersKey(email: string, key: string): void {
  try {
    if (!email || !key) return;
    localStorage.setItem(ORDERS_KEY_STORAGE, JSON.stringify({ email: email.toLowerCase(), key }));
  } catch {
    /* ignore */
  }
}

function ordersUrl(email: string): string {
  const key = readOrdersKey(email);
  const q = new URLSearchParams({ email });
  if (key) q.set('key', key);
  return backendUrl(`/orders?${q.toString()}`);
}

interface Order {
  order_id: string;
  trial_id: string;
  tier: string;
  status: string;
  created_at: string;
  amount: number;
  pdfs: PDF[];
  expires_at: string;
  download_token?: string;
  pdf_status?: string;
  coverage_note?: string;
  address?: string;
  site_address?: string;
  site_city?: string;
  site_state?: string;
  site_zip?: string;
  site_project_type?: string;
  site_label?: string;
  research_id?: string;
  share_url?: string;
  billing_state?: string;
  billing?: string;
}

function tierLabel(tier: string): string {
  switch ((tier || '').toLowerCase()) {
    case 'partner':
      return 'Estimator / Permit Runner';
    case 'contractor_pro':
      return 'Contractor Pro';
    case 'ic_project':
    case 'ic_consultant':
      return 'IC Diligence Bundle';
    case 'ic_annual':
      return 'IC Annual';
    case 'sponsor':
      return 'Sponsor';
    default:
      return 'Plan';
  }
}

function isIcTier(tier: string): boolean {
  return isExactIcTier(tier);
}

function openPaidLookup(email: string, tier: string) {
  rememberCheckoutTier(tier);
  try {
    sessionStorage.setItem('pendingDeepUnlock', '1');
    if (email) sessionStorage.setItem('userEmail', email);
  } catch {
    /* ignore */
  }
  const q = new URLSearchParams({ unlock: '1', tier });
  if (email) q.set('email', email);
  window.location.assign(`/?${q.toString()}`);
}

function pdfIsPreparing(pdf: PDF): boolean {
  const name = (pdf.name || '').toLowerCase();
  const url = (pdf.url || '').trim();
  const status = ((pdf as PDF & { status?: string }).status || '').toLowerCase();
  return (
    name.includes('preparing') ||
    status === 'preparing' ||
    !url ||
    url.includes('sample-report')
  );
}

function accessState(order: { status?: string; billing_state?: string }): { label: string; open: boolean } {
  const state = (order.billing_state || '').toLowerCase();
  if (state === 'expired') return { label: 'Ended', open: false };
  if (state === 'canceled' || state === 'cancelled') return { label: 'Ended', open: false };
  if (state === 'past_due') return { label: 'Payment failed', open: false };
  if (state === 'refunded') return { label: 'Refunded', open: false };
  const status = (order.status || 'completed').toLowerCase();
  if (status === 'refunded') return { label: 'Refunded', open: false };
  if (status === 'failed' || status === 'canceled' || status === 'cancelled' || status === 'past_due' || status === 'unpaid') {
    return { label: 'Ended', open: false };
  }
  if (status === 'completed' || status === 'active' || status === 'paid' || status === '') {
    return { label: 'Completed', open: true };
  }
  return { label: 'Pending', open: false };
}

function orderPdfsPreparing(order: Order): boolean {
  if (!accessState(order).open) return false;
  if (!isIcTier(order.tier)) return false;
  if (!order.pdfs || order.pdfs.length === 0) return true;
  return order.pdfs.some(pdfIsPreparing);
}

function startIcReportForSite(email: string, site: BoundSite | null) {
  try {
    if (site?.address && site.city && site.state && site.zip) {
      persistLastResearchForm({
        address: site.address,
        city: site.city,
        state: site.state,
        zip: site.zip,
        projectType: site.projectType || 'commercial',
        email,
      });
    } else {
      clearLastResearchForm();
    }
    setPendingIcReport(true);
    sessionStorage.setItem('icForceOnce', '1');
    sessionStorage.setItem('pendingDeepUnlock', '1');
    sessionStorage.setItem('regguardPaid', '1');
    if (email) sessionStorage.setItem('userEmail', email);
  } catch {
    /* ignore */
  }
  const q = new URLSearchParams({ unlock: '1', run_ic: '1' });
  if (email) q.set('email', email);
  window.location.assign(`/?${q.toString()}`);
}

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [userEmail, setUserEmail] = useState(
    () => (typeof window !== 'undefined' ? sessionStorage.getItem('userEmail') || '' : '')
  );
  const [confirmed, setConfirmed] = useState(false);
  const [purchasedTier, setPurchasedTier] = useState('');
  const [savedSite, setSavedSite] = useState<BoundSite | null>(null);
  const [icRedirectCountdown, setIcRedirectCountdown] = useState<number | null>(null);
  const [billingBusy, setBillingBusy] = useState(false);
  const [billingError, setBillingError] = useState('');
  const [locked, setLocked] = useState(false);
  const [linkState, setLinkState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');
  const autoIcRedirectTried = useRef(false);

  useEffect(() => {
    void bootstrapOrders();
  }, []);

  // Premortem F6: 3s success strip then auto-start IC report
  useEffect(() => {
    if (icRedirectCountdown === null) return;
    if (icRedirectCountdown <= 0) {
      startIcReportForSite(userEmail, savedSite);
      return;
    }
    const id = window.setTimeout(() => {
      setIcRedirectCountdown((n) => (n === null ? null : n - 1));
    }, 1000);
    return () => window.clearTimeout(id);
  }, [icRedirectCountdown, savedSite, userEmail]);

  // Poll while IC PDFs are still preparing (after research generates them)
  useEffect(() => {
    const needsPoll = orders.some(orderPdfsPreparing);
    if (!needsPoll || !userEmail) return;
    let n = 0;
    const id = window.setInterval(() => {
      n += 1;
      if (n > 12) {
        window.clearInterval(id);
        return;
      }
      void refreshOrdersQuiet(userEmail);
    }, 5000);
    return () => window.clearInterval(id);
  }, [orders, userEmail]);

  const refreshOrdersQuiet = async (email: string) => {
    try {
      const response = await fetch(ordersUrl(email));
      if (!response.ok) return;
      const data = await response.json();
      setOrders(data.orders || []);
      setLocked(Boolean(data.locked));
    } catch {
      /* ignore poll errors */
    }
  };

  const emailOrdersLink = async () => {
    if (!userEmail) return;
    setLinkState('sending');
    try {
      const res = await fetch(backendUrl('/orders/send-link'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: userEmail }),
      });
      setLinkState(res.ok ? 'sent' : 'failed');
    } catch {
      setLinkState('failed');
    }
  };

  const bootstrapOrders = async () => {
    try {
      setLoading(true);
      setError('');
      let confirmedSite: BoundSite | null = null;

      const params = new URLSearchParams(window.location.search);
      let purchased = '';
      let sessionId = (params.get('session_id') || '').trim();
      let emailFromUrl = (params.get('email') || '').trim().toLowerCase();

      // Recover from malformed success URLs:
      // ...?email=user@x.com?session_id=cs_xxx  (second "?" glued into email)
      if (!sessionId && emailFromUrl.includes('?session_id=')) {
        const [em, rest] = emailFromUrl.split('?session_id=');
        emailFromUrl = em;
        sessionId = (rest || '').trim();
      }
      if (emailFromUrl.includes('?')) {
        emailFromUrl = emailFromUrl.split('?', 1)[0];
      }
      if (emailFromUrl) {
        sessionStorage.setItem('userEmail', emailFromUrl);
        setUserEmail(emailFromUrl);
      }
      // Signed link from the orders email: keep the key on this device.
      const keyFromUrl = (params.get('key') || '').trim();
      if (keyFromUrl && emailFromUrl) {
        storeOrdersKey(emailFromUrl, keyFromUrl);
        try {
          const clean = new URL(window.location.href);
          clean.searchParams.delete('key');
          window.history.replaceState({}, '', clean.pathname + (clean.search || '') + clean.hash);
        } catch {
          /* ignore */
        }
      }

      // After Stripe redirect: confirm session → create order even if webhook lagged
      if (sessionId) {
        const confirmRes = await fetch(
          backendUrl(`/checkout/confirm?session_id=${encodeURIComponent(sessionId)}`)
        );
        if (confirmRes.ok) {
          const confirmData = await confirmRes.json();
          const emailFromSession = (confirmData.email || '').trim().toLowerCase();
          if (emailFromSession) {
            sessionStorage.setItem('userEmail', emailFromSession);
            setUserEmail(emailFromSession);
            if (confirmData.orders_key) {
              storeOrdersKey(emailFromSession, String(confirmData.orders_key));
            }
          }
          if (confirmData.order?.tier) {
            const bought = String(confirmData.order.tier).toLowerCase();
            purchased = bought;
            rememberCheckoutTier(bought);
            setPurchasedTier(bought);
          } else {
            sessionStorage.setItem('regguardPaid', '1');
          }
          sessionStorage.setItem('pendingDeepUnlock', '1');

          // Premortem F1/F10: restore site from Stripe metadata / order
          const restored = siteFromConfirmPayload(confirmData.site, confirmData.order);
          if (restored) {
            confirmedSite = restored;
            persistLastResearchForm({
              address: restored.address,
              city: restored.city,
              state: restored.state,
              zip: restored.zip,
              projectType: restored.projectType || 'commercial',
              email: emailFromSession || emailFromUrl,
            });
            setSavedSite(restored);
            if (isIcTier(String(confirmData.order?.tier || ''))) {
              setPendingIcReport(true);
            } else {
              setPendingIcReport(false);
            }
          }

          setConfirmed(true);
        } else {
          const detail = await confirmRes.json().catch(() => ({}));
          const msg =
            (detail as { detail?: string }).detail ||
            'Payment may have succeeded, but order confirm failed. Refresh or contact support with your Stripe receipt.';
          console.warn('Checkout confirm failed', detail);
          setError(String(msg));
        }
      }

      const email = (
        sessionStorage.getItem('userEmail') ||
        emailFromUrl ||
        userEmail ||
        ''
      ).trim().toLowerCase();
      if (email && email !== userEmail) setUserEmail(email);

      if (!email) {
        setOrders([]);
        setError('No email on file for this checkout. Open the link from the email you used at payment.');
        return;
      }

      const response = await fetch(ordersUrl(email));

      if (!response.ok) throw new Error('Failed to fetch orders');

      const data = await response.json();
      const nextOrders: Order[] = data.orders || [];
      setOrders(nextOrders);
      setLocked(Boolean(data.locked));
      if (sessionId && nextOrders.length > 0) {
        setConfirmed(true);
        setError('');
      } else if (sessionId && nextOrders.length === 0) {
        setError(
          (prev) =>
            prev ||
            'Payment redirect received, but no order is on file yet. Wait 10s and refresh — or re-open this page from your Stripe receipt email.'
        );
      }

      const preparing = nextOrders.find((o) => isIcTier(o.tier) && orderPdfsPreparing(o));
      const ownOrder = preparing || nextOrders.find((o) => isIcTier(o.tier));
      const fromOrder =
        isIcTier(purchased) && ownOrder ? siteFromConfirmPayload(null, ownOrder) : null;
      const siteNow = confirmedSite || fromOrder;
      if (siteNow) {
        persistLastResearchForm({
          address: siteNow.address,
          city: siteNow.city,
          state: siteNow.state,
          zip: siteNow.zip,
          projectType: siteNow.projectType || 'commercial',
          email,
        });
        setSavedSite(siteNow);
      } else {
        setSavedSite(null);
      }

      const boughtTier = purchased.toLowerCase();
      // Premortem F6: auto-start only when THIS checkout is an IC bundle with a site.
      if (
        sessionId &&
        isIcTier(boughtTier) &&
        siteNow &&
        email &&
        !autoIcRedirectTried.current
      ) {
        autoIcRedirectTried.current = true;
        setIcRedirectCountdown(3);
        return;
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load orders';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const downloadPDF = async (pdf: PDF) => {
    // Fetch as blob then download — avoids Chrome Safe Browsing interstitial on
    // bare *.onrender.com navigations (window.open to Render PDF URLs).
    try {
      const raw = (pdf.url || '').trim();
      const pathStart = raw.search(/\/orders\//);
      let fetchUrl =
        pathStart >= 0 ? backendUrl(raw.slice(pathStart)) : raw.startsWith('http') ? raw : backendUrl(raw);
      // Force regenerate with latest PDF format after deploy
      const sep = fetchUrl.includes('?') ? '&' : '?';
      if (!/[?&]refresh=/.test(fetchUrl)) {
        fetchUrl = `${fetchUrl}${sep}refresh=1`;
      }
      const res = await fetch(fetchUrl, { credentials: 'omit' });
      if (!res.ok) throw new Error(`Download failed (${res.status})`);
      const blob = await res.blob();
      await viewInAppBlob(
        blob,
        `${(pdf.type || 'report').replace(/[^\w.-]+/g, '_')}.pdf`
      );
    } catch (err) {
      console.error(err);
      // Never window.open bare *.onrender.com — Chrome Safe Browsing interstitial.
      window.alert(
        'Could not download this PDF. Refresh My Orders and try again, or contact support@regguardagent.com.'
      );
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  const getDaysRemaining = (expiresAt: string) => {
    const now = new Date();
    const expiry = new Date(expiresAt);
    const days = Math.ceil((expiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    return Math.max(0, days);
  };

  const openBilling = async () => {
    if (!userEmail) return;
    setBillingBusy(true);
    setBillingError('');
    try {
      const res = await fetch(backendUrl('/billing/portal'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: userEmail, key: readOrdersKey(userEmail) }),
      });
      const data = (await res.json().catch(() => ({}))) as { url?: string; detail?: string };
      if (!res.ok || !data.url) {
        throw new Error(typeof data.detail === 'string' ? data.detail : 'Billing portal is unavailable');
      }
      window.location.assign(data.url);
    } catch (err) {
      setBillingError(err instanceof Error ? err.message : 'Billing portal is unavailable');
    } finally {
      setBillingBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-500 mx-auto mb-4"></div>
          <p className="text-gray-300">Loading your orders...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
      {/* Header */}
      <header className="bg-slate-900/80 backdrop-blur border-b border-purple-500/20 sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <h1 className="text-3xl font-black text-white">My Orders</h1>
          <p className="text-gray-400 mt-1">{userEmail}</p>
          {userEmail ? (
            <div className="mt-4 flex flex-col sm:flex-row sm:items-center gap-3">
              <button
                type="button"
                onClick={() => void openBilling()}
                disabled={billingBusy || locked}
                className="px-4 py-2.5 min-h-[44px] bg-white/10 hover:bg-white/20 disabled:opacity-50 border border-white/20 text-white text-sm font-semibold rounded-lg"
              >
                {billingBusy ? 'Opening billing…' : 'Manage billing'}
              </button>
              <p className="text-gray-400 text-sm">Cancel, update the card, or view invoices.</p>
            </div>
          ) : null}
          {billingError ? <p className="text-red-300 text-sm mt-2">{billingError}</p> : null}
        </div>
      </header>

      {/* Content */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {locked && orders.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 bg-sky-500/10 border border-sky-500/30 rounded-lg mb-8">
            <div className="flex gap-3">
              <AlertCircle className="w-5 h-5 text-sky-300 flex-shrink-0 mt-0.5" />
              <div className="text-sky-50 text-sm">
                <p className="font-bold">Downloads are locked on this device</p>
                <p className="mt-1 text-sky-100/90">
                  Your plan is listed below. The IC access code and the files open from a link we
                  send to {userEmail}. The link works for 30 days on any phone or laptop.
                </p>
                {linkState === 'sent' && (
                  <p className="mt-2 font-semibold text-emerald-200">
                    Sent. Open the newest Reg Guard email and tap Open My Orders.
                  </p>
                )}
                {linkState === 'failed' && (
                  <p className="mt-2 font-semibold text-red-200">
                    Could not send. Email support@regguardagent.com from {userEmail}.
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void emailOrdersLink()}
              disabled={linkState === 'sending' || linkState === 'sent'}
              className="px-4 py-3 bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-sm font-bold rounded-lg text-center whitespace-nowrap min-h-[48px]"
            >
              {linkState === 'sending' ? 'Sending…' : linkState === 'sent' ? 'Link sent' : 'Email me my orders link'}
            </button>
          </div>
        )}
        {confirmed && orders.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 bg-emerald-500/20 border border-emerald-500/30 rounded-lg mb-8">
            <div className="flex gap-3">
              <CheckCircle className="w-5 h-5 text-emerald-400 flex-shrink-0 mt-0.5" />
              <div className="text-emerald-100">
                {purchasedTier === 'partner' ? (
                  <>
                    <p className="font-bold">Estimator / Permit Runner is active on this email.</p>
                    <p className="mt-2 text-sm text-emerald-200/90">
                      Enter a site address with this email to unlock the full Bid Risk Receipt: the punch with an owner, a due window, and Source. Fee dollars stay on Contractor Pro.
                    </p>
                  </>
                ) : purchasedTier === 'contractor_pro' ? (
                  <>
                    <p className="font-bold">Contractor Pro is active on this email.</p>
                    <p className="mt-2 text-sm text-emerald-200/90">
                      Enter a site address with this email for the city pack, fee CSV, and bid packet. This is not the IC counsel ZIP.
                    </p>
                  </>
                ) : isIcTier(purchasedTier) ? (
                  <>
                    <p>Payment confirmed — your IC Diligence Bundle is below.</p>
                    {icRedirectCountdown !== null && savedSite && (
                      <p className="mt-2 text-sm font-semibold text-emerald-50">
                        Generating IC report for {savedSite.label} in {icRedirectCountdown}s…
                        {' '}
                        <button
                          type="button"
                          className="underline text-emerald-200"
                          onClick={() => setIcRedirectCountdown(null)}
                        >
                          Cancel auto-start
                        </button>
                      </p>
                    )}
                    <p className="mt-2 text-sm text-emerald-200/90">
                      {savedSite
                        ? 'One tap generates the IC Diligence Bundle for the address on this order.'
                        : 'Enter the site address for this purchase. The counsel ZIP is written for that address.'}
                    </p>
                    {orders
                      .filter((o) => isIcTier(o.tier) && o.download_token)
                      .slice(0, 1)
                      .map((o) => (
                        <div
                          key={o.order_id}
                          className="mt-3 rounded-lg border border-emerald-400/40 bg-slate-950/40 p-3"
                        >
                          <p className="text-xs font-bold uppercase tracking-wide text-emerald-300">
                            IC access code
                          </p>
                          <p className="mt-1 font-mono text-lg text-white break-all select-all">
                            {o.download_token}
                          </p>
                          <p className="mt-1 text-xs text-emerald-200/80">
                            Save this code. Check spam for the confirmation email with the same code.
                          </p>
                        </div>
                      ))}
                  </>
                ) : (
                  <>
                    <p>Payment confirmed — your order is below.</p>
                    <p className="mt-2 text-sm text-emerald-200/90">
                      Next: run a site lookup with the same email you used at checkout.
                    </p>
                  </>
                )}
              </div>
            </div>
            {purchasedTier === 'partner' || purchasedTier === 'contractor_pro' ? (
              <button
                type="button"
                onClick={() => openPaidLookup(userEmail, purchasedTier)}
                className="px-4 py-3 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold rounded-lg text-center whitespace-nowrap min-h-[48px]"
              >
                Enter the site address
              </button>
            ) : isIcTier(purchasedTier) && savedSite ? (
              <button
                type="button"
                onClick={() => startIcReportForSite(userEmail, savedSite)}
                className="px-4 py-3 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold rounded-lg text-center whitespace-nowrap min-h-[48px]"
              >
                Generate IC Report for this site
              </button>
            ) : isIcTier(purchasedTier) ? (
              <button
                type="button"
                onClick={() => openPaidLookup(userEmail, purchasedTier)}
                className="px-4 py-3 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold rounded-lg text-center whitespace-nowrap min-h-[48px]"
              >
                Enter the site address
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openPaidLookup(userEmail, 'partner')}
                className="px-4 py-3 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold rounded-lg text-center whitespace-nowrap min-h-[48px]"
              >
                Enter the site address
              </button>
            )}
          </div>
        )}

        {isIcTier(purchasedTier) && orders.some(orderPdfsPreparing) && (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 bg-amber-500/15 border border-amber-500/35 rounded-lg mb-8">
            <div className="flex gap-3">
              <Clock className="w-5 h-5 text-amber-300 flex-shrink-0 mt-0.5" />
              <div className="text-amber-50 text-sm">
                <p className="font-bold">IC PDFs not ready yet</p>
                <p className="mt-1 text-amber-100/90">
                  {savedSite
                    ? `Click Generate to build the counsel ZIP for ${savedSite.label}. That is the address on this order.`
                    : 'This order has no address yet. Run the lookup with the address for this purchase.'}{' '}
                  Payment stays completed — this only rebuilds the downloadable package.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => startIcReportForSite(userEmail, savedSite)}
              disabled={!savedSite && !userEmail}
              className="px-4 py-3 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-bold rounded-lg text-center whitespace-nowrap min-h-[48px]"
            >
              {savedSite ? 'Generate IC Report now' : 'Open lookup to generate'}
            </button>
          </div>
        )}

        {orders.some((o) => (o.tier || '').toLowerCase() === 'partner' && accessState(o).open) &&
          !orders.some((o) => (o.tier || '').toLowerCase() === 'contractor_pro' && accessState(o).open) && (
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 bg-emerald-500/10 border border-emerald-500/25 rounded-lg mb-8">
              <p className="text-emerald-100 text-sm">
                On Estimator / Permit Runner? Upgrade to Contractor Pro ($149/mo) if you run your own bid-week sites.
              </p>
              <a
                href={`/checkout/contractor_pro${userEmail ? `?email=${encodeURIComponent(userEmail)}` : ''}`}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold rounded-lg text-center whitespace-nowrap"
              >
                Upgrade to Pro
              </a>
            </div>
          )}

        {orders.some((o) => (o.tier || '').toLowerCase() === 'contractor_pro' && accessState(o).open) && (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 bg-teal-500/10 border border-teal-500/25 rounded-lg mb-8">
            <p className="text-teal-100 text-sm">
              Prefer a lighter plan? Switch to Estimator / Permit Runner ($79/mo) for client
              screening. Manage billing to cancel Pro, then start Estimator / Permit Runner here.
            </p>
            <a
              href={`/checkout/partner${userEmail ? `?email=${encodeURIComponent(userEmail)}` : ''}`}
              className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white text-sm font-semibold rounded-lg text-center whitespace-nowrap"
            >
              Switch to Estimator / Permit Runner $79
            </a>
          </div>
        )}

        {error && (
          <div className="flex gap-3 p-4 bg-red-500/20 border border-red-500/30 rounded-lg mb-8">
            <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
            <p className="text-red-200">{error}</p>
          </div>
        )}

        {orders.length === 0 ? (
          <div className="text-center py-12">
            <AlertCircle className="w-12 h-12 text-gray-500 mx-auto mb-4" />
            <h2 className="text-xl font-bold text-white mb-2">No Orders Yet</h2>
            <p className="text-gray-400 mb-6 max-w-md mx-auto">
              {userEmail
                ? `No paid order found for ${userEmail} yet. If you just paid, tap Refresh — Stripe confirm can lag a few seconds.`
                : "You haven't purchased any plans yet."}
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <button
                type="button"
                onClick={() => void bootstrapOrders()}
                className="px-6 py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg"
              >
                Refresh orders
              </button>
              <a
                href={`/checkout/ic_project${userEmail ? `?email=${encodeURIComponent(userEmail)}` : ''}`}
                className="px-6 py-3 bg-gradient-to-r from-purple-600 to-blue-600 text-white font-bold rounded-lg hover:shadow-lg transition inline-block"
              >
                Buy IC Diligence Bundle
              </a>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {orders.map((order) => (
              <OrderCard
                key={order.order_id}
                order={order}
                onDownload={downloadPDF}
                formatDate={formatDate}
                getDaysRemaining={getDaysRemaining}
                tierLabel={tierLabel}
              />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

// ============================================================================
// ORDER CARD COMPONENT
// ============================================================================

function OrderCard({
  order,
  onDownload,
  formatDate,
  getDaysRemaining,
  tierLabel,
}: {
  order: Order;
  onDownload: (pdf: PDF) => void;
  formatDate: (date: string) => string;
  getDaysRemaining: (date: string) => number;
  tierLabel: (tier: string) => string;
}) {
  const daysRemaining = getDaysRemaining(order.expires_at);
  const access = accessState(order);
  const tierColors = {
    free: 'from-gray-500 to-slate-500',
    premium: 'from-blue-600 to-purple-600',
    enterprise: 'from-indigo-600 to-purple-600',
    contractor_pro: 'from-emerald-600 to-green-600',
    ic_project: 'from-blue-600 to-indigo-600',
    ic_consultant: 'from-blue-600 to-indigo-600',
  };

  const tierColor = tierColors[order.tier as keyof typeof tierColors] || tierColors.premium;

  return (
    <div className="bg-gradient-to-br from-slate-800 to-slate-900 border border-purple-500/20 rounded-lg overflow-hidden hover:border-purple-500/40 transition">
      {/* Header */}
      <div className={`bg-gradient-to-r ${tierColor} p-6`}>
        <div className="flex justify-between items-start">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <h2 className="text-2xl font-bold text-white">
                {tierLabel(order.tier)}
              </h2>
              <span
                className={`px-3 py-1 rounded text-sm font-semibold ${
                  access.open
                    ? 'bg-green-500/20 text-green-400'
                    : 'bg-amber-500/20 text-amber-200'
                }`}
              >
                {access.open ? '✓ Completed' : access.label}
              </span>
            </div>
            <p className="text-sm text-gray-200">
              Order #{order.order_id.slice(0, 8)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-3xl font-black text-white">${(order.amount / 100).toLocaleString()}</p>
            <p className="text-sm text-gray-300">Purchased {formatDate(order.created_at)}</p>
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="p-6">
        <div className="grid md:grid-cols-2 gap-6 mb-6">
          {/* Order Info */}
          <div>
            <h3 className="text-sm font-bold text-gray-300 tracking-wide mb-4">
              Order Information
            </h3>
            <dl className="space-y-3">
              <div>
                <dt className="text-sm text-gray-500">Status</dt>
                <dd className="text-white font-semibold flex items-center gap-2">
                  {access.open ? (
                    <>
                      <CheckCircle className="w-4 h-4 text-green-400" />
                      Completed
                    </>
                  ) : (
                    <>
                      <AlertCircle className="w-4 h-4 text-amber-300" />
                      {access.label}
                    </>
                  )}
                </dd>
              </div>
              {access.open ? (
              <div>
                <dt className="text-sm text-gray-500">
                  {order.billing === 'once' || order.pdf_status === 'once'
                    ? '1-month access ends'
                    : order.tier === 'partner' || order.tier === 'contractor_pro'
                    ? 'Current period ends'
                    : 'Access expires'}
                </dt>
                <dd className="text-white font-semibold">
                  {formatDate(order.expires_at)}
                  {daysRemaining < 7 && (
                    <span className="text-xs text-orange-400 ml-2">
                      ({daysRemaining} days left)
                    </span>
                  )}
                </dd>
              </div>
              ) : (
              <div>
                <dt className="text-sm text-gray-500">Access</dt>
                <dd className="text-white font-semibold">{access.label}. Manage billing to update the card or view the invoice.</dd>
              </div>
              )}
              {access.open && isIcTier(order.tier) && order.download_token ? (
                <div>
                  <dt className="text-sm text-gray-500">IC access code</dt>
                  <dd className="text-emerald-300 font-mono text-sm break-all select-all mt-1">
                    {order.download_token}
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>

          {/* Download Info — labeled cluster matching results page */}
          <div>
            <h3 className="text-sm font-bold text-gray-300 tracking-wide mb-4">
              Included Files
            </h3>
            {access.open && order.pdfs && order.pdfs.length > 0 ? (
              <div className="grid gap-2">
                {order.pdfs.map((pdf) => {
                  const preparing = pdfIsPreparing(pdf);
                  const pdfLocked = Boolean(pdf.locked);
                  const blocked = preparing || pdfLocked;
                  return (
                    <button
                      key={pdf.type}
                      type="button"
                      onClick={() => !blocked && onDownload(pdf)}
                      disabled={blocked}
                      title={pdfLocked ? 'Open My Orders from your orders email to download' : undefined}
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-lg border text-left text-sm font-semibold transition ${
                        blocked
                          ? 'bg-slate-700/40 border-slate-600/40 text-gray-500 cursor-not-allowed'
                          : 'bg-emerald-600/15 border-emerald-500/35 text-emerald-100 hover:bg-emerald-600/25'
                      }`}
                    >
                      <FileText className="w-4 h-4 shrink-0" />
                      <span className="truncate">
                        {pdfLocked ? `${pdf.name} — locked` : `View ${pdf.name}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : access.open ? (
              <ul className="space-y-2 text-sm text-gray-300">
                <li className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                  Decision memo PDF (Bid Risk Receipt stamp)
                </li>
                <li className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                  Boardroom PDF
                </li>
                <li className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                  Counsel DOCX + estimator Excel workbooks
                </li>
              </ul>
            ) : (
              <p className="text-sm text-amber-100/90">
                {access.label}. Downloads for this order have stopped.
              </p>
            )}
          </div>
        </div>

        {/* In-app results — primary for IC buyers (PDFs are exports) */}
        {access.open && isIcTier(order.tier) && !orderPdfsPreparing(order) ? (
          <div className="mb-6 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4">
            <p className="text-emerald-200 font-bold text-sm sm:text-base flex items-center gap-2">
              <FileText className="w-4 h-4 shrink-0" />
              View full results in the app
            </p>
            <p className="text-gray-300 text-sm mt-1">
              {order.site_label || order.address
                ? `Site Diligence Results for ${order.site_label || order.address} — stamp, fees, gotchas, and Bid Risk Receipt.`
                : 'Open Site Diligence Results in the app (same diligence as the package files).'}
            </p>
            <div className="flex flex-col sm:flex-row flex-wrap gap-2 mt-3">
              {order.research_id || (order.share_url || '').includes('/r/') ? (
                <a
                  href={
                    order.share_url && order.share_url.includes('/r/')
                      ? order.share_url.startsWith('http')
                        ? order.share_url
                        : order.share_url
                      : `/r/${order.research_id}`
                  }
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold"
                >
                  <ExternalLink className="w-4 h-4" />
                  Open site results
                </a>
              ) : (
                <a
                  href="/?resume=1"
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold"
                >
                  Resume last results
                </a>
              )}
              <a
                href="/?resume=1"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg border border-emerald-400/40 bg-slate-900/60 hover:bg-slate-800 text-emerald-100 text-sm font-semibold"
              >
                Back to results (saved)
              </a>
              <a
                href="/jobs"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg border border-slate-500 bg-slate-900/60 hover:bg-slate-800 text-white text-sm font-semibold"
              >
                My Jobs
              </a>
            </div>
          </div>
        ) : null}

        {access.open && orderPdfsPreparing(order) ? (
          <div className="p-4 bg-amber-500/10 border border-amber-500/30 rounded-lg">
            <p className="text-amber-50 text-sm font-semibold">
              Downloads unlock after you generate the IC report for this site.
            </p>
            <p className="text-amber-100/80 text-sm mt-1">
              Use the same email as checkout. Your order stays completed.
            </p>
            <button
              type="button"
              className="inline-block mt-3 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold rounded-lg"
              onClick={() => {
                const email =
                  (typeof window !== 'undefined' && sessionStorage.getItem('userEmail')) || '';
                startIcReportForSite(email, siteFromConfirmPayload(null, order));
              }}
            >
              Generate IC Report now →
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
