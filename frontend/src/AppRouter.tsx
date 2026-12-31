import { BrowserRouter as Router, Routes, Route, Navigate, useSearchParams, useNavigate } from 'react-router-dom';
import { useEffect, useState, type ReactNode } from 'react';
import { DataCenterRequestForm } from './DataCenterRequestForm';
import { DataCenterHub } from './pages/DataCenterHub';
import FreeTrialForm from './components/FreeTrialForm';
import { SalesLeadsDashboard } from './SalesLeadsDashboard';
import { AdminLocalPacksDashboard } from './AdminLocalPacksDashboard';
import { AdminSmsDeliveryDashboard } from './AdminSmsDeliveryDashboard';
import { AdminGotchaCreditsDashboard } from './AdminGotchaCreditsDashboard';
import { AdminStampFunnelDashboard } from './AdminStampFunnelDashboard';
import { AdminDemandDashboard } from './AdminDemandDashboard';
import { AdminPartnerMandateDashboard } from './AdminPartnerMandateDashboard';
import { AdminRefundFreezeDashboard } from './AdminRefundFreezeDashboard';
import { AdminZipWatchDashboard } from './AdminZipWatchDashboard';
import { QueueLanding } from './Queue/QueueLanding';
import { QueueUploadForm } from './Queue/QueueUploadForm';
import QueueMonitorDashboard from './Queue/QueueMonitorDashboard';
import StudyTranslator from './Queue/StudyTranslator';
import TimelinePredictor from './Queue/TimelinePredictor';
import { PlatformLayout, PlatformUser } from './PlatformLayout';
import PlatformDashboard from './pages/MergedDashboard';
import PricingPage from './pages/PricingPage';
import MethodologyPage from './pages/MethodologyPage';
import FreeTrialPage from './pages/FreeTrialPage';
import ResultsPage from './pages/ResultsPage';
import SharedReportPage from './pages/SharedReportPage';
import JobsPage from './pages/JobsPage';
import BidDayPage from './pages/BidDayPage';
import SampleReportPage from './pages/SampleReportPage';
import SampleSiteDiligencePage from './pages/SampleSiteDiligencePage';
import FileViewerPage from './pages/FileViewerPage';
import PremiumCheckoutPage from './pages/PremiumCheckoutPage';
import OrdersPage from './pages/OrdersPage';
import PrivacyPolicyPage from './pages/PrivacyPolicyPage';
import TermsOfServicePage from './pages/TermsOfServicePage';
import SmsOptInPage from './pages/SmsOptInPage';
import AffiliatePage from './pages/AffiliatePage';
import PartnerMandatePage from './pages/PartnerMandatePage';
import PartnerPortalPage from './pages/PartnerPortalPage';
import GeoPermitLandingPage from './pages/GeoPermitLandingPage';
import RefundCasesPage from './pages/RefundCasesPage';
import MoratoriumRadarPage from './pages/MoratoriumRadarPage';
import InstallAppPage from './pages/InstallAppPage';
import VoiceCommandSystem from './VoiceCommandSystem';
import OnboardingSystem from './OnboardingSystem';
import { backendUrl } from './env';
import { setAppNavigate } from './navigationBridge';
import { SeoHead } from './SeoHead';
import './router-layout.css';

function NavigateBridge() {
  const navigate = useNavigate();
  useEffect(() => {
    setAppNavigate(navigate);
    return () => setAppNavigate(null);
  }, [navigate]);
  return null;
}

function IcDemoWatermark({ children }: { children: ReactNode }) {
  return (
    <div className="relative">
      <div
        className="sticky top-0 z-40 border-b border-amber-500/50 bg-amber-500 text-slate-950 px-4 py-2 text-center text-sm font-bold"
        role="status"
      >
        A queue position is printed only when the official queue file states that id. This desk does not estimate one.
      </div>
      {children}
    </div>
  );
}

/** Capture ?ref= into sessionStorage and ping affiliate click (once). */
function ReferralCapture() {
  const [params] = useSearchParams();
  useEffect(() => {
    const ref = (params.get('ref') || '').trim().toLowerCase();
    if (!ref) return;
    try {
      sessionStorage.setItem('referralCode', ref);
      localStorage.setItem('referralCode', ref);
    } catch {
      /* ignore */
    }
    fetch(backendUrl(`/affiliates/click?code=${encodeURIComponent(ref)}`), {
      method: 'POST',
    }).catch(() => undefined);
  }, [params]);
  return null;
}


export function AppRouter() {
  // Force rebuild - v4 with all critical UI/UX fixes
  console.log('✅ AppRouter rendering - Clean landing page, no sidebar on /');
  
  // No fake logged-in user — guest until real auth. Contact is support@regguardagent.com.
  const [user] = useState<PlatformUser>({
    name: '',
    email: '',
    tier: 'free',
  });

  const handleLogout = () => {
    console.log('User logged out');
  };

  return (
    <Router>
      <PlatformLayout user={user} onLogout={handleLogout}>
        <NavigateBridge />
        <ReferralCapture />
        <OnboardingSystem />
        <VoiceCommandSystem />
        <Routes>
          {/* Home Dashboard */}
          <Route path="/" element={<PlatformDashboard />} />

          {/* In-app file viewer (PDF preview + download) */}
          <Route path="/view-file" element={<FileViewerPage />} />

          {/* Pricing */}
          <Route path="/pricing" element={<PricingPage />} />

          {/* GEO beachhead landings → free tool */}
          <Route path="/plano-permit-fees" element={<GeoPermitLandingPage />} />
          <Route path="/dallas-permit-fees" element={<GeoPermitLandingPage />} />
          <Route path="/austin-permit-fees" element={<GeoPermitLandingPage />} />
          <Route path="/permit-fees" element={<GeoPermitLandingPage />} />
          <Route path="/frisco-permit-fees" element={<GeoPermitLandingPage />} />
          <Route path="/fort-worth-permit-fees" element={<GeoPermitLandingPage />} />
          <Route path="/round-rock-permit-fees" element={<GeoPermitLandingPage />} />
          <Route path="/arlington-permit-fees" element={<GeoPermitLandingPage />} />
          <Route path="/irving-permit-fees" element={<GeoPermitLandingPage />} />
          <Route path="/garland-permit-fees" element={<GeoPermitLandingPage />} />
          <Route path="/mckinney-permit-fees" element={<GeoPermitLandingPage />} />
          <Route path="/richardson-permit-fees" element={<GeoPermitLandingPage />} />
          <Route path="/carrollton-permit-fees" element={<GeoPermitLandingPage />} />
          <Route path="/houston-permit-fees" element={<GeoPermitLandingPage />} />
          <Route path="/san-antonio-permit-fees" element={<GeoPermitLandingPage />} />
          <Route path="/phoenix-permit-fees" element={<GeoPermitLandingPage />} />
          <Route path="/mesa-permit-fees" element={<GeoPermitLandingPage />} />
          <Route path="/atlanta-permit-fees" element={<GeoPermitLandingPage />} />
          <Route path="/loudoun-county-permit-fees" element={<GeoPermitLandingPage />} />
          <Route path="/prince-william-county-permit-fees" element={<GeoPermitLandingPage />} />
          <Route path="/new-albany-permit-fees" element={<GeoPermitLandingPage />} />
          <Route path="/columbus-permit-fees" element={<GeoPermitLandingPage />} />
          <Route path="/hillsboro-permit-fees" element={<GeoPermitLandingPage />} />

          {/* Methodology & Trust */}
          <Route path="/methodology" element={<MethodologyPage />} />
          <Route path="/how-it-works" element={<MethodologyPage />} />
          <Route path="/install" element={<InstallAppPage />} />
          <Route path="/launch" element={<InstallAppPage />} />
          <Route path="/privacy" element={<PrivacyPolicyPage />} />
          <Route path="/terms" element={<TermsOfServicePage />} />
          <Route path="/sms-opt-in" element={<SmsOptInPage />} />
          <Route path="/sms" element={<SmsOptInPage />} />

          {/* Free Trial */}
          <Route path="/free-trial" element={<FreeTrialPage />} />
          <Route path="/results" element={<ResultsPage />} />
          <Route path="/r/:id" element={<SharedReportPage />} />
          <Route path="/jobs" element={<JobsPage />} />
          <Route path="/bid-day" element={<BidDayPage />} />
          <Route path="/my-jobs" element={<JobsPage />} />
          <Route path="/moratorium-radar" element={<MoratoriumRadarPage />} />
          <Route path="/dc/moratorium-radar" element={<MoratoriumRadarPage />} />
          
          {/* Orders and Payment */}
          <Route path="/order" element={<PremiumCheckoutPage />} />
          <Route path="/checkout/:tier" element={<PremiumCheckoutPage />} />
          <Route path="/checkout" element={<PremiumCheckoutPage />} />
          <Route path="/checkout/success" element={<OrdersPage />} />
          <Route path="/orders" element={<OrdersPage />} />

          {/* Sample Report */}
          <Route path="/sample-report" element={<SampleReportPage />} />
          <Route path="/sample-site-diligence" element={<SampleSiteDiligencePage />} />
          <Route path="/sample/dc-chapin" element={<SampleSiteDiligencePage />} />
          <Route path="/refund-cases" element={<RefundCasesPage />} />
          <Route path="/guarantee" element={<RefundCasesPage />} />

          {/* Affiliate */}
          <Route path="/affiliate" element={<AffiliatePage />} />
          <Route path="/partner" element={<AffiliatePage />} />
          <Route path="/partner/mandate" element={<PartnerMandatePage />} />
          <Route path="/mandate" element={<PartnerMandatePage />} />
          <Route path="/partner/portal" element={<PartnerPortalPage />} />
          <Route path="/portal" element={<PartnerPortalPage />} />

          {/* Retired on-site card form — Stripe Checkout only */}
          <Route path="/signup" element={<Navigate to="/pricing" replace />} />

          <Route path="/queue" element={<QueueLandingPage />} />
          <Route path="/queue/upload" element={<QueueUploadPage />} />
          <Route path="/queue/monitor" element={<QueueMonitorPage />} />
          <Route path="/queue/translator" element={<TranslatorPage />} />
          <Route path="/queue/timeline" element={<TimelinePage />} />

          {/* Data Center B2B Routes */}
          <Route path="/data-center" element={<DataCenterPage />} />
          <Route path="/admin/leads" element={<AdminLeadsPage />} />
          <Route path="/admin/packs" element={<AdminPacksPage />} />
          <Route path="/admin/sms" element={<AdminSmsPage />} />
          <Route path="/admin/gotcha-credits" element={<AdminGotchaCreditsPage />} />
          <Route path="/admin/stamp-funnel" element={<AdminStampFunnelPage />} />
          <Route path="/admin/demand" element={<AdminDemandPage />} />
          <Route path="/admin/partner-mandate" element={<AdminPartnerMandatePage />} />
          <Route path="/admin/refund-freeze" element={<AdminRefundFreezePage />} />
          <Route path="/admin/zip-watch" element={<AdminZipWatchPage />} />

          {/* Old compliance shell. The product is the receipt. */}
          <Route path="/agent" element={<Navigate to="/" replace />} />
          <Route path="/dashboard" element={<Navigate to="/" replace />} />
          <Route path="/auth/success" element={<Navigate to="/" replace />} />

          {/* Unknown paths stay on this URL so crawlers and people see a real miss. */}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </PlatformLayout>
    </Router>
  );
}

function NotFoundPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-gray-100 px-4 py-16">
      <SeoHead
        title="Page not found | Reg Guard"
        description="This address is not a Reg Guard page."
        robots="noindex, follow"
      />
      <main className="max-w-xl mx-auto">
        <h1 className="text-3xl font-bold mb-3">Page not found</h1>
        <p className="text-gray-300 mb-6">This address is not a Reg Guard page.</p>
        <p>
          <a className="text-emerald-300 underline" href="/">Reg Guard home</a>
          {' · '}
          <a className="text-emerald-300 underline" href="/permit-fees">Permit fees by city</a>
        </p>
      </main>
    </div>
  );
}

function DataCenterPage() {
  return (
    <div className="min-h-screen bg-slate-950">
      <SeoHead
        title="Data center diligence | Reg Guard"
        description="Data-center site diligence desk for power, queue, and local diligence planning. Planning aid. Source or Unverified."
        canonical="https://app.regguardagent.com/data-center"
      />
      <DataCenterHub />
      <section className="px-4 py-12 sm:px-6 lg:px-8 border-t border-indigo-500/20">
        <div className="max-w-2xl mx-auto">
          <h2 className="text-2xl font-bold text-white mb-2 text-center">
            Run a TX data-center site lookup
          </h2>
          <p className="text-gray-400 text-sm text-center mb-6">
            The ZIP adds the city desk, the utility, and the water reviewer when the cited page names them. Not an
            interconnection study or a filing.
          </p>
          <FreeTrialForm defaultProjectType="data-center" lockProjectType />
        </div>
      </section>
      <section className="px-4 py-10 sm:px-6 lg:px-8 bg-slate-900/50">
        <div className="max-w-2xl mx-auto">
          <h2 className="text-xl font-bold text-white mb-2 text-center">
            Or request a deeper IC-style review
          </h2>
          <p className="text-gray-400 text-sm text-center mb-6">
            Conversation request only. It does not score the site or schedule a call.
            The lookup above is the Bid Risk Receipt. The $1,500 bundle is the counsel ZIP.
          </p>
          <DataCenterRequestForm />
        </div>
      </section>
    </div>
  );
}

function QueueLandingPage() {
  return (
    <IcDemoWatermark>
      <QueueLanding />
    </IcDemoWatermark>
  );
}

function QueueMonitorPage() {
  return (
    <IcDemoWatermark>
      <div>
        <div className="page-header">
          <div className="page-title">
            <h1>Queue Monitor</h1>
            <p>A position prints only when the official queue file states that id</p>
          </div>
        </div>
        <QueueMonitorDashboard />
      </div>
    </IcDemoWatermark>
  );
}

function TranslatorPage() {
  return (
    <IcDemoWatermark>
      <div>
        <div className="page-header">
          <div className="page-title">
            <h1>Study Translator</h1>
            <p>Extract interconnection study metrics</p>
          </div>
        </div>
        <StudyTranslator />
      </div>
    </IcDemoWatermark>
  );
}

function TimelinePage() {
  return (
    <IcDemoWatermark>
      <div>
        <div className="page-header">
          <div className="page-title">
            <h1>Timeline Predictor</h1>
            <p>The official queue file does not state an energization date</p>
          </div>
        </div>
        <TimelinePredictor />
      </div>
    </IcDemoWatermark>
  );
}

function QueueUploadPage() {
  return (
    <IcDemoWatermark>
      <div>
        <div className="page-header">
          <div className="page-title">
            <h1>Upload Interconnection Study</h1>
            <p>Extract key metrics and auto-fill forms</p>
          </div>
        </div>
        <QueueUploadForm />
      </div>
    </IcDemoWatermark>
  );
}

function AdminLeadsPage() {
  return (
    <div>
      <div className="page-header">
        <div className="page-title">
          <h1>Sales Pipeline</h1>
          <p>Data Center Analysis Leads</p>
        </div>
      </div>
      <SalesLeadsDashboard backendUrl={backendUrl('')} />
    </div>
  );
}

function AdminPacksPage() {
  return (
    <div>
      <div className="page-header">
        <div className="page-title">
          <h1>Local Packs</h1>
          <p>Draft queue · promote · demand</p>
        </div>
      </div>
      <AdminLocalPacksDashboard />
    </div>
  );
}

function AdminSmsPage() {
  return (
    <div>
      <div className="page-header">
        <div className="page-title">
          <h1>SMS delivery</h1>
          <p>Twilio status callbacks · delivered / failed</p>
        </div>
      </div>
      <AdminSmsDeliveryDashboard />
    </div>
  );
}

function AdminGotchaCreditsPage() {
  return (
    <div>
      <div className="page-header">
        <div className="page-title">
          <h1>Gotcha credits</h1>
          <p>Approve Partner tips → $20 account credit</p>
        </div>
      </div>
      <AdminGotchaCreditsDashboard />
    </div>
  );
}

function AdminStampFunnelPage() {
  return (
    <div>
      <div className="page-header">
        <div className="page-title">
          <h1>Stamp funnel</h1>
          <p>Zip-watch alerts → re-run within 72h</p>
        </div>
      </div>
      <AdminStampFunnelDashboard />
    </div>
  );
}

function AdminDemandPage() {
  return (
    <div>
      <div className="page-header">
        <div className="page-title">
          <h1>Demand scoreboard</h1>
          <p>Blank question · run → share → pay + weekly pain-scout</p>
        </div>
      </div>
      <AdminDemandDashboard />
    </div>
  );
}

function AdminPartnerMandatePage() {
  return (
    <div>
      <div className="page-header">
        <div className="page-title">
          <h1>Partner mandate</h1>
          <p>Kit + outreach log</p>
        </div>
      </div>
      <AdminPartnerMandateDashboard />
    </div>
  );
}

function AdminRefundFreezePage() {
  return (
    <div>
      <div className="page-header">
        <div className="page-title">
          <h1>Refund & freeze</h1>
          <p>Refund cases · war-room stamp freeze</p>
        </div>
      </div>
      <AdminRefundFreezeDashboard />
    </div>
  );
}

function AdminZipWatchPage() {
  return (
    <div>
      <div className="page-header">
        <div className="page-title">
          <h1>Zip-watch</h1>
          <p>Stale packs + pack fingerprint health</p>
        </div>
      </div>
      <AdminZipWatchDashboard />
    </div>
  );
}