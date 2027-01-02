/**
 * PremiumCheckoutPage.tsx
 * Multi-segment checkout: contractor_pro, ic_project, ic_annual, sponsor
 */

import { useState, useEffect } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle, Loader } from 'lucide-react';
import { backendUrl } from '../env';
import {
  hasValidPendingIcReport,
  readCheckoutSite,
  setPendingIcReport,
} from '../icSiteBind';
import { trackStampEvent } from '../lib/trackStampEvent';
import { IC_BUNDLE } from '../icDiligenceBundleCopy';
import { IcDiligenceBundlePitch } from '../components/IcDiligenceBundlePitch';
import { HABIT_TIERS } from '../habitDeliverableLadder';

const TIERS = {
  partner: {
    name: HABIT_TIERS.partner.name,
    segment: 'Estimator / Permit Runner',
    price: '$79/month',
    price_cents: 7900,
    mode: 'subscription' as const,
    description: HABIT_TIERS.partner.oneLiner,
    features: [...HABIT_TIERS.partner.features],
    delivery_time: 'Instant access',
    color: 'from-teal-600 to-emerald-600',
  },
  partner_once: {
    name: HABIT_TIERS.partner.name,
    segment: 'Estimator / Permit Runner',
    price: '$79 for 1 month',
    price_cents: 7900,
    mode: 'payment' as const,
    description: 'Pay once for 1 month of Estimator / Permit Runner. No auto-renew. Access ends after 31 days.',
    features: [...HABIT_TIERS.partner.features],
    delivery_time: 'Instant access for 31 days',
    color: 'from-teal-600 to-emerald-600',
  },
  contractor_pro: {
    name: HABIT_TIERS.contractor_pro.name,
    segment: 'Contractor',
    price: '$149/month',
    price_cents: 14900,
    mode: 'subscription' as const,
    description: HABIT_TIERS.contractor_pro.oneLiner,
    features: [...HABIT_TIERS.contractor_pro.features],
    delivery_time: 'Instant access',
    color: 'from-emerald-600 to-green-600',
  },
  contractor_pro_once: {
    name: HABIT_TIERS.contractor_pro.name,
    segment: 'Contractor',
    price: '$149 for 1 month',
    price_cents: 14900,
    mode: 'payment' as const,
    description: 'Pay once for 1 month of Contractor Pro. No auto-renew. Access ends after 31 days.',
    features: [...HABIT_TIERS.contractor_pro.features],
    delivery_time: 'Instant access for 31 days',
    color: 'from-emerald-600 to-green-600',
  },
  ic_project: {
    name: IC_BUNDLE.tierName,
    segment: IC_BUNDLE.segment,
    price: IC_BUNDLE.priceLabel,
    price_cents: 150000,
    mode: 'payment' as const,
    description: IC_BUNDLE.cardDescription,
    features: [...IC_BUNDLE.featureBullets],
    delivery_time: 'ZIP after your IC-depth site lookup',
    color: 'from-blue-600 to-indigo-600',
  },
  ic_annual: {
    name: 'IC Annual',
    segment: IC_BUNDLE.segment,
    price: '$15,000/year',
    price_cents: 1500000,
    mode: 'subscription' as const,
    description: IC_BUNDLE.annualDescription,
    features: [...IC_BUNDLE.annualFeatures],
    delivery_time: 'ZIP after each confirmed IC site lookup',
    color: 'from-indigo-600 to-blue-600',
  },
};

/** Public checkout cards — Sponsor is sales-only (mailto), not self-serve. */
const PUBLIC_TIER_KEYS = [
  'partner',
  'partner_once',
  'contractor_pro',
  'contractor_pro_once',
  'ic_project',
  'ic_annual',
] as const;

type TierKey = keyof typeof TIERS;

function resolveTierKey(raw?: string | null): TierKey {
  if (raw === 'sponsor') return 'ic_project'; // never land self-serve on Sponsor
  if (raw && raw in TIERS) return raw as TierKey;
  // Legacy aliases
  if (raw === 'premium' || raw === 'enterprise') return 'ic_project';
  return 'ic_project';
}

export default function PremiumCheckoutPage() {
  const navigate = useNavigate();
  const { tier: tierParam } = useParams();
  const [searchParams] = useSearchParams();
  const initialTier = resolveTierKey(tierParam || searchParams.get('tier'));

  const [step, setStep] = useState<'selection' | 'checkout' | 'success' | 'error'>(
    tierParam || searchParams.get('tier') ? 'checkout' : 'selection'
  );
  const [selectedTier, setSelectedTier] = useState<TierKey>(initialTier);
  const [error, setError] = useState('');
  const [cardCheckout, setCardCheckout] = useState<'unknown' | 'test' | 'live'>('unknown');

  useEffect(() => {
    const key = resolveTierKey(tierParam || searchParams.get('tier'));
    setSelectedTier(key);
    if (tierParam || searchParams.get('tier')) {
      setStep('checkout');
    }
  }, [tierParam, searchParams]);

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

  // IC Annual: soft-gate in UI once cards are live (server also enforces).
  // Test mode leaves the form open so a Stripe test card can be entered.
  useEffect(() => {
    if (selectedTier !== 'ic_annual') return;
    if (cardCheckout !== 'live') {
      setError('');
      return;
    }
    const email = (
      searchParams.get('email') ||
      sessionStorage.getItem('userEmail') ||
      ''
    )
      .trim()
      .toLowerCase();
    if (!email) {
      setError(
        'IC Annual requires a prior IC Diligence Bundle. Enter your email on the $1,500 checkout first, or buy that bundle.'
      );
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(
          `${backendUrl('/orders')}?email=${encodeURIComponent(email)}`
        );
        const data = await res.json().catch(() => ({}));
        const orders = data.orders || [];
        const hasIc = orders.some((o: { tier?: string }) =>
          ['ic_project', 'ic_consultant', 'ic_annual'].includes(
            (o.tier || '').toLowerCase()
          )
        );
        if (!cancelled && !hasIc) {
          setError(
            'IC Annual unlocks after at least one IC Diligence Bundle. Switch to the $1,500 bundle first.'
          );
        }
      } catch {
        /* server will enforce on submit */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedTier, searchParams, cardCheckout]);

  const handleTierSelect = (tierKey: string) => {
    setSelectedTier(resolveTierKey(tierKey));
    setError('');
    setStep('checkout');
  };

  const handleBack = () => {
    if (step === 'checkout') {
      setStep('selection');
      setError('');
    } else if (step === 'success' || step === 'error') {
      navigate('/');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
      <header className="bg-slate-900/80 backdrop-blur border-b border-purple-500/20 sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <h1 className="text-white font-black text-xl">RegGuard Checkout</h1>
          {step !== 'selection' && (
            <button onClick={handleBack} className="text-gray-400 hover:text-white transition">
              ← Back
            </button>
          )}
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {step === 'selection' && <TierSelectionStep onSelect={handleTierSelect} />}
        {step === 'checkout' && selectedTier === 'ic_annual' && cardCheckout !== 'live' && (
          <div className="mb-6 p-4 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-100 text-sm">
            Test mode opens Stripe’s test card for IC Annual before a $1,500 bundle. A real card is
            not charged. The bundle-first rule returns when cards are live.
          </div>
        )}
        {step === 'checkout' && error && selectedTier === 'ic_annual' && cardCheckout === 'live' && (
          <div className="mb-6 p-4 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-100 text-sm">
            <p className="mb-3">{error}</p>
            <button
              type="button"
              onClick={() => {
                setError('');
                setSelectedTier('ic_project');
              }}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-lg min-h-[44px]"
            >
              Switch to IC Diligence Bundle — $1,500
            </button>
          </div>
        )}
        {step === 'checkout' && !(error && selectedTier === 'ic_annual' && cardCheckout === 'live') && (
          <CheckoutFormStep
            tier={selectedTier}
            onBack={handleBack}
            onSuccess={() => setStep('success')}
            onError={(err) => {
              setError(err);
              setStep('error');
            }}
          />
        )}
        {step === 'success' && <SuccessStep tier={selectedTier} />}
        {step === 'error' && <ErrorStep error={error} onRetry={() => setStep('checkout')} />}
      </main>
    </div>
  );
}

function TierSelectionStep({ onSelect }: { onSelect: (tier: string) => void }) {
  return (
    <div>
      <h2 className="text-3xl font-black text-white mb-2">Choose Your Plan</h2>
      <p className="text-gray-400 mb-8">
        Select the tier that fits your segment. IC buyers: you&apos;re purchasing the{' '}
        <span className="text-emerald-200 font-semibold">{IC_BUNDLE.productName}</span> — a
        counsel-ready ZIP, not a longer PDF stack.
      </p>

      <IcDiligenceBundlePitch className="mb-10" />

      <div className="grid md:grid-cols-2 gap-6">
        {PUBLIC_TIER_KEYS.map((key) => {
          const tier = TIERS[key];
          return (
          <div
            key={key}
            className={`bg-gradient-to-br ${tier.color} rounded-lg p-1 hover:scale-[1.02] transition transform`}
          >
            <div className="bg-slate-900 rounded-lg p-7 h-full">
              <p className="text-xs uppercase tracking-wider text-purple-300 font-bold mb-1">
                {tier.segment}
              </p>
              <h3 className="text-2xl font-bold text-white mb-2">{tier.name}</h3>
              <p className="text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-emerald-400 mb-4">
                {tier.price}
              </p>
              <p className="text-gray-400 mb-6 text-sm">{tier.description}</p>
              <ul className="space-y-2 mb-8">
                {tier.features.map((feature) => (
                  <li key={feature} className="text-gray-300 flex items-start text-sm">
                    <span className="mr-3 text-green-400">✓</span>
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
              <p className="text-sm text-gray-500 mb-4">📦 {tier.delivery_time}</p>
              <button
                onClick={() => onSelect(key)}
                className={`w-full px-6 py-3 bg-gradient-to-r ${tier.color} text-white font-bold rounded-lg hover:shadow-lg transition`}
              >
                {key === 'partner_once' || key === 'contractor_pro_once' || key === 'ic_project'
                  ? 'Try the level for 1 month'
                  : `Select ${tier.name}`}
              </button>
            </div>
          </div>
          );
        })}
      </div>
      <p className="text-center text-sm text-gray-500 mt-8">
        Utility / platform sponsorship:{' '}
        <a href="mailto:support@regguardagent.com?subject=Reg%20Guard%20sponsorship" className="text-emerald-300 underline">
          support@regguardagent.com
        </a>
      </p>
    </div>
  );
}

function CheckoutFormStep({
  tier,
  onBack,
  onSuccess,
  onError,
}: {
  tier: TierKey;
  onBack: () => void;
  onSuccess: () => void;
  onError: (error: string) => void;
}) {
  const tierInfo = TIERS[tier];

  return (
    <div>
      <h2 className="text-3xl font-black text-white mb-2">Complete Your Order</h2>
      <p className="text-gray-400 mb-12">
        {tierInfo.name} — {tierInfo.price}
        {tierInfo.mode === 'subscription' ? ' (subscription)' : ' (one-time)'}
      </p>

      <div className="grid lg:grid-cols-3 gap-8">
        <div className="lg:col-span-1">
          <div className="bg-slate-800 border border-purple-500/20 rounded-lg p-6 sticky top-24">
            <h3 className="text-lg font-bold text-white mb-6">Order Summary</h3>
            <div className="space-y-4 mb-6">
              <div className="flex justify-between">
                <span className="text-gray-400">{tierInfo.name}</span>
                <span className="text-white font-bold">{tierInfo.price}</span>
              </div>
              <div className="border-t border-gray-700 pt-4 flex justify-between">
                <span className="text-white font-bold">Total</span>
                <span className="text-2xl font-black text-purple-400">{tierInfo.price}</span>
              </div>
            </div>
            <div className="bg-purple-500/10 border border-purple-500/20 rounded-lg p-4 text-sm text-purple-200">
              <p>✓ {tierInfo.mode === 'payment' ? 'One-time payment. No auto-renew.' : 'Recurring billing'}</p>
              {tier === 'partner_once' || tier === 'contractor_pro_once' ? (
                <p>✓ Access for 31 days, then it ends</p>
              ) : null}
              <p>✓ {tierInfo.delivery_time}</p>
              {(tier === 'ic_project' || tier === 'ic_annual') && (
                <p className="mt-2 text-purple-100/90">{IC_BUNDLE.deliveryHint}</p>
              )}
            </div>
            {(tier === 'ic_project' || tier === 'ic_annual') && (
              <IcDiligenceBundlePitch variant="compact" className="mt-4" showWhy={false} />
            )}
            <button onClick={onBack} className="mt-4 text-sm text-gray-400 hover:text-white">
              Change plan
            </button>
          </div>
        </div>

        <div className="lg:col-span-2">
          <PaymentForm
            tier={tier}
            tierPrice={tierInfo.price}
            onSuccess={onSuccess}
            onError={onError}
          />
        </div>
      </div>
    </div>
  );
}

function PaymentForm({
  tier,
  tierPrice,
  onSuccess,
  onError,
}: {
  tier: string;
  tierPrice: string;
  onSuccess: () => void;
  onError: (error: string) => void;
}) {
  const [email, setEmail] = useState(() => {
    if (typeof window === 'undefined') return '';
    const q = new URLSearchParams(window.location.search).get('email');
    return (q || sessionStorage.getItem('userEmail') || '').trim().toLowerCase();
  });
  const [name, setName] = useState(() =>
    typeof window !== 'undefined' ? sessionStorage.getItem('userName') || '' : ''
  );
  const [loading, setLoading] = useState(false);
  const [cardError, setCardError] = useState('');
  const [cardCheckout, setCardCheckout] = useState<'unknown' | 'test' | 'live'>('unknown');
  const boundSite = readCheckoutSite();
  const hasBoundSite = Boolean(
    boundSite.address && boundSite.city && boundSite.state && boundSite.zip
  );

  useEffect(() => {
    trackStampEvent('checkout_view', { channel: tier, meta: { tier } });
  }, [tier]);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setCardError('');

    try {
      const trialId = sessionStorage.getItem('trialId') || 'unknown';
      const userId = sessionStorage.getItem('userId') || email || 'anonymous';
      const emailNorm = email.trim().toLowerCase();

      trackStampEvent('checkout_start', { channel: tier, meta: { tier } });

      // Persist email so /checkout/success can load orders after Stripe redirect
      sessionStorage.setItem('userEmail', emailNorm);
      sessionStorage.setItem('pendingDeepUnlock', '1');
      // Do NOT set regguardTier / regguardPaid until payment confirms — sticky Pro
      // from abandoned checkout was turning free lookups into Contractor Pro.
      sessionStorage.setItem('pendingCheckoutTier', tier);
      if (tier === 'ic_project' || tier === 'ic_annual') {
        setPendingIcReport(true);
      } else if (hasValidPendingIcReport()) {
        // Premortem F9: do not carry IC flag onto Pro/Partner checkout
        setPendingIcReport(false);
      }
      if (name.trim()) sessionStorage.setItem('userName', name.trim());

      const appOrigin = 'https://app.regguardagent.com';
      const successUrl =
        `${appOrigin}/checkout/success` +
        `?unlock=1&email=${encodeURIComponent(emailNorm)}`;

      const referralCode =
        (typeof window !== 'undefined' &&
          (sessionStorage.getItem('referralCode') ||
            localStorage.getItem('referralCode'))) ||
        '';

      const response = await fetch(backendUrl('/checkout'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          trial_id: trialId,
          user_id: userId,
          tier,
          email: emailNorm,
          name: name.trim(),
          success_url: successUrl,
          cancel_url: `${appOrigin}/checkout/${tier}?email=${encodeURIComponent(emailNorm)}`,
          referral_code: referralCode || undefined,
          // Premortem F1/F10: bind researched site into Stripe metadata
          ...(hasBoundSite
            ? {
                site_address: boundSite.address,
                site_city: boundSite.city,
                site_state: boundSite.state,
                site_zip: boundSite.zip,
                site_project_type: boundSite.projectType || 'commercial',
              }
            : {}),
        }),
      });

      if (!response.ok) {
        const failed = await response.json().catch(() => ({}));
        const detail = failed?.detail;
        const message =
          typeof detail === 'string'
            ? detail
            : Array.isArray(detail)
              ? detail.map((d: { msg?: string }) => d?.msg).filter(Boolean).join(' ')
              : '';
        throw new Error(message || 'Checkout creation failed');
      }

      const { checkout_url } = await response.json();
      const url = String(checkout_url || '');
      if (!url) {
        onSuccess();
        return;
      }
      const testSession = url.includes('cs_test_');
      let stripeHost = false;
      try {
        stripeHost = new URL(url).hostname === 'checkout.stripe.com';
      } catch {
        stripeHost = false;
      }
      // Test key: open only Stripe's own test checkout so a fake card can be entered.
      // A non-test URL while the key is test would be a real charge, so it stays closed.
      if (cardCheckout === 'test') {
        if (!stripeHost || !testSession) {
          throw new Error(
            'This page only opens a Stripe test card while checkout is in test mode. A real card is not charged.'
          );
        }
      } else if (cardCheckout === 'live') {
        if (!stripeHost || testSession) {
          throw new Error(
            'Checkout did not return a live Stripe session. Email support@regguardagent.com.'
          );
        }
      } else if (!stripeHost) {
        throw new Error(
          'Checkout did not return a Stripe session. Email support@regguardagent.com.'
        );
      }
      window.location.href = url;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Payment failed';
      setCardError(message);
      onError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-50">
        {cardCheckout === 'test' ? (
          <>
            <p className="font-bold">Stripe test card</p>
            <p className="mt-1 text-amber-100/90">
              This opens Stripe’s test checkout for {tierPrice}. Use card 4242 4242 4242 4242, any
              future expiry, any CVC, and any ZIP. A real card is not charged.
            </p>
          </>
        ) : cardCheckout === 'live' ? (
          <>
            <p className="font-bold">Checkout charges {tierPrice}</p>
            <p className="mt-1 text-amber-100/90">
              Stripe charges {tierPrice} when you continue. Reg Guard does not store the card.
            </p>
          </>
        ) : (
          <>
            <p className="font-bold">Checkout charges {tierPrice}</p>
            <p className="mt-1 text-amber-100/90">
              Continuing opens Stripe for {tierPrice}. Reg Guard does not store the card.
            </p>
          </>
        )}
      </div>
      <div>
        <label htmlFor="email" className="block text-white font-bold mb-2">
          Email Address *
        </label>
        <input
          id="email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@company.com"
          required
          className="w-full px-4 py-3 bg-slate-800 border border-purple-500/30 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-purple-500"
        />
      </div>

      <div>
        <label htmlFor="name" className="block text-white font-bold mb-2">
          Full Name *
        </label>
        <input
          id="name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="John Doe"
          required
          className="w-full px-4 py-3 bg-slate-800 border border-purple-500/30 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-purple-500"
        />
      </div>

      {(tier === 'ic_project' || tier === 'ic_annual') && (
        <div
          className={`rounded-lg border p-4 text-sm ${
            hasBoundSite
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100'
              : 'border-amber-500/40 bg-amber-500/10 text-amber-100'
          }`}
        >
          {hasBoundSite ? (
            <>
              <p className="font-bold text-emerald-200">Report site locked to this purchase</p>
              <p className="mt-1 font-mono text-emerald-50/95">{boundSite.label}</p>
              <p className="mt-2 text-xs text-emerald-200/80">
                After payment we restore this address even if you finish checkout on another device.
              </p>
            </>
          ) : (
            <>
              <p className="font-bold">No site bound yet</p>
              <p className="mt-1 text-xs text-amber-200/90">
                This purchase is not tied to an earlier address on this email. Open checkout from
                the result for the address you want.
              </p>
            </>
          )}
        </div>
      )}

      {cardError && (
        <div className="flex gap-3 p-4 bg-red-500/20 border border-red-500/30 rounded-lg">
          <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
          <p className="text-red-200 text-sm">{cardError}</p>
        </div>
      )}

      <div className="bg-slate-800/50 border border-purple-500/10 rounded-lg p-4 text-sm text-gray-400">
        {cardCheckout === 'test'
          ? `Reg Guard does not collect or store card numbers. Continuing opens Stripe’s test checkout for ${tierPrice}. Use 4242 4242 4242 4242. A real card is not charged.`
          : `Reg Guard does not collect or store card numbers. Continuing opens Stripe for ${tierPrice}. By continuing you agree to our Terms of Service.`}
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full px-6 py-4 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white font-bold text-lg rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
      >
        {loading && <Loader className="w-5 h-5 animate-spin" />}
        {loading
          ? 'Opening checkout…'
          : cardCheckout === 'test'
            ? `Continue with a test card — ${tierPrice}`
            : `Continue to checkout — ${tierPrice}`}
      </button>
    </form>
  );
}

function SuccessStep({ tier }: { tier: TierKey }) {
  const tierInfo = TIERS[tier];
  const navigate = useNavigate();
  const email =
    (typeof window !== 'undefined' ? sessionStorage.getItem('userEmail') : '') || '';

  return (
    <div className="text-center">
      <CheckCircle className="w-16 h-16 text-green-400 mx-auto mb-6" />
      <h2 className="text-3xl font-black text-white mb-4">Payment Successful!</h2>
      <p className="text-gray-300 mb-8 max-w-2xl mx-auto">
        {tier === 'ic_project' || tier === 'ic_annual'
          ? IC_BUNDLE.successBody
          : tier === 'contractor_pro' || tier === 'contractor_pro_once'
            ? tier === 'contractor_pro_once'
              ? 'Contractor Pro is active on this email for 31 days. This purchase does not auto-renew. Re-run the site for the city pack, fee CSV, and bid packet.'
              : 'Contractor Pro is active on this email. Re-run the site for the city pack, fee CSV, and bid packet. If Estimator is also on this email, that $79/month stays until you cancel it in Stripe. Buying Pro does not replace it.'
            : tier === 'partner' || tier === 'partner_once'
              ? tier === 'partner_once'
                ? 'Estimator is active on this email for 31 days. This purchase does not auto-renew. Re-run this site with the same email for the punch with an owner, a due window, and Source. Fee dollars stay on Contractor Pro.'
                : 'Estimator is active. Re-run this site with the same email for the punch with an owner, a due window, and Source. Fee dollars stay on Contractor Pro.'
              : `Thank you. Your ${tierInfo.name} purchase is processed. Re-run this site with the same email to open the results you paid for.`}
      </p>
      {(tier === 'ic_project' || tier === 'ic_annual') && (
        <IcDiligenceBundlePitch variant="compact" className="mb-8 text-left max-w-2xl mx-auto" />
      )}
      <div className="flex flex-col sm:flex-row gap-3 justify-center">
        <button
          onClick={() => {
            sessionStorage.setItem('pendingDeepUnlock', '1');
            const q = email
              ? `?unlock=1&email=${encodeURIComponent(email)}`
              : '?unlock=1';
            navigate(`/${q}`);
          }}
          className="px-8 py-3 bg-gradient-to-r from-emerald-600 to-green-600 text-white font-bold rounded-lg hover:shadow-lg transition"
        >
          {tier === 'ic_project' || tier === 'ic_annual'
            ? 'Open the Diligence Bundle'
            : tier === 'contractor_pro' || tier === 'contractor_pro_once'
              ? 'Open Contractor Pro results'
              : tier === 'partner' || tier === 'partner_once'
                ? 'Open the Estimator receipt'
                : 'Open results'}
        </button>
        <button
          onClick={() => navigate('/orders')}
          className="px-8 py-3 bg-gradient-to-r from-purple-600 to-blue-600 text-white font-bold rounded-lg hover:shadow-lg transition"
        >
          View My Orders
        </button>
      </div>
    </div>
  );
}

function ErrorStep({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <div className="text-center">
      <AlertCircle className="w-16 h-16 text-red-400 mx-auto mb-6" />
      <h2 className="text-3xl font-black text-white mb-4">Checkout stopped</h2>
      <p className="text-gray-300 mb-8 max-w-2xl mx-auto">{error}</p>
      <button
        onClick={onRetry}
        className="px-8 py-3 bg-gradient-to-r from-purple-600 to-blue-600 text-white font-bold rounded-lg hover:shadow-lg transition"
      >
        Try again
      </button>
    </div>
  );
}
