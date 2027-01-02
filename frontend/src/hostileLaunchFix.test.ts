/**
 * Hostile-buyer launch fixes — source contracts (run: npx tsx src/hostileLaunchFix.test.ts)
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { METRO_LANDINGS, metroPermitFeesUrl, runMyAddressHref } from './metroCatalog';

const here = dirname(fileURLToPath(import.meta.url));

function assert(cond: unknown, msg: string) {
  if (!cond) throw new Error(msg);
}

function read(rel: string) {
  return readFileSync(join(here, rel), 'utf8');
}

{
  const voice = read('VoiceCommandSystem.tsx');
  assert(voice.includes("path === '/'"), 'mic gated to home path');
  assert(voice.includes('voiceHomeOnly'), 'voiceHomeOnly flag present');
  assert(voice.includes('if (!voiceHomeOnly)'), 'early return off home');
}

{
  const results = read('components/ResultsViewerModal.tsx');
  assert(results.includes('headerStamp'), 'HOLD badge in results header');
  assert(
    results.includes('Planning aid — not a quote, sealed bid, Phase I ESA'),
    'honesty one-liner under address',
  );
  assert(
    results.includes("getElementById('rg-executive-summary')?.scrollIntoView"),
    'demo opens on executive summary',
  );
}

{
  const loc = read('components/LocationPicker.tsx');
  assert(loc.includes('onPointerDown={markSiteFieldFocused}'), 'site card unlocks on pointer');
  assert(loc.includes('Search an address'), 'mobile-friendly address hint');
  assert(loc.includes('rg-voice-toggle'), 'phone mic is an inline Speak control');
  assert(loc.includes('max-sm:hidden'), 'Find on map stays off the empty phone screen');
}

{
  const voiceCss = read('voice-command.css');
  assert(voiceCss.includes('rg-phone-mic-dock'), 'phone mic is not a floating hit target');
  const layout = read('PlatformLayout.tsx');
  assert(layout.includes("installing ? 'Opening…' : 'Download'"), 'install control says Download');
  assert(!layout.includes('Get app'), 'install control does not say Get app');
  const form = read('components/FreeTrialForm.tsx');
  assert(form.includes('id="rg-preview-cta"'), 'preview button can scroll above the keyboard');
  assert(form.includes('order-3 sm:order-4'), 'preview button sits above project type on a phone');
  const share = read('pages/SharedReportPage.tsx');
  assert(
    share.includes('text-lg font-black text-white leading-snug'),
    'free contingency sentence is readable on a phone',
  );
}

{
  const form = read('components/FreeTrialForm.tsx');
  assert(form.includes('onPointerDown={unlockFields}'), 'email unlocks on pointer');
  assert(form.includes('onTouchStart={unlockFields}'), 'email unlocks on touch');
  assert(form.includes('you@company.com'), 'email placeholder is company-shaped');
}

{
  const main = read('main.tsx');
    assert(main.includes('launch-20270102-month-pass'), 'BUILD bumped so the 1-month pay-once buttons defeat stale caches');
  const orders = read('pages/OrdersPage.tsx');
  assert(
    orders.includes('Estimator / Permit Runner is active on this email.'),
    'partner checkout names Estimator, not the IC bundle',
  );
  assert(orders.includes('regguardCheckoutTier') || orders.includes('rememberCheckoutTier'), 'checkout tier is remembered');
  const paidForm = read('components/FreeTrialForm.tsx');
  const hint = paidForm.slice(paidForm.indexOf('function paidRerunHint'), paidForm.indexOf('function generateClientResearchId'));
  assert(!hint.includes(".includes('ic')"), 'paid hint does not treat the substring ic as an IC plan');
  assert(hint.includes('readCheckoutTier'), 'paid hint follows the checkout that just finished');
  const checkout = read('pages/PremiumCheckoutPage.tsx');
  assert(checkout.includes("includes('cs_test_')"), 'test checkout is recognized before redirect');
  assert(checkout.includes('Continue with a test card'), 'test mode opens the Stripe test card');
  assert(checkout.includes('4242 4242 4242 4242'), 'the Stripe test card number is shown');
  assert(checkout.includes('A real card is not charged'), 'test mode says a real card is not charged');
  assert(checkout.includes("cardCheckout === 'test'"), 'test-mode copy is gated on explicit test health');
  assert(!checkout.includes("setCardCheckout('test');\n      })\n      .catch"), 'unknown health is not treated as test');
  const pricing = read('pages/PricingPage.tsx');
  assert(pricing.includes('Stripe test mode'), 'pricing still has test-mode copy for actual test keys');
  assert(pricing.includes("cardCheckout === 'test'"), 'pricing test copy is gated on explicit test health');
  const staticPricing = readFileSync(join(here, '../public/seo/pricing.html'), 'utf8');
  assert(staticPricing.includes('/checkout/partner'), 'static pricing starts Estimator checkout');
  assert(staticPricing.includes('/checkout/partner_once'), 'static pricing starts the 1-month Estimator pass');
  assert(staticPricing.includes('/checkout/contractor_pro'), 'static pricing starts Pro checkout');
  assert(staticPricing.includes('/checkout/contractor_pro_once'), 'static pricing starts the 1-month Pro pass');
  assert(staticPricing.includes('/checkout/ic_project'), 'static pricing starts the IC bundle');
  assert(staticPricing.includes('Try the level for 1 month'), 'static pricing has the 1-month button');
  assert(pricing.includes('Try the level for 1 month'), 'pricing page has the 1-month button');
  assert(checkout.includes('partner_once'), 'checkout sells the 1-month Estimator pass');
  assert(checkout.includes('contractor_pro_once'), 'checkout sells the 1-month Pro pass');
  assert(staticPricing.includes('free-trial-form'), 'static pricing starts the free lookup');
}

{
  const results = read('components/ResultsViewerModal.tsx');
  const share = read('pages/SharedReportPage.tsx');
  assert(!share.includes('/war-room/token'), 'share page does not mint a write token');
  const bid = read('pages/BidDayPage.tsx');
  for (const [name, src] of [
    ['results', results],
    ['share', share],
    ['bid', bid],
  ] as const) {
    assert(!src.includes('••'), `${name} has no bullet-mask glyphs`);
  }
  assert(
    results.includes('Hidden on Free — Estimator ($79/mo) puts the punch on a Receipt the GC can keep'),
    'free contingency is a plain label',
  );
  assert(results.includes('No permit total on Free'), 'free cost box states no permit total');
  assert(results.includes('No permit total'), 'paid desk still refuses an invented permit total');
  assert(share.includes('Hidden on Free — Estimator ($79/mo) puts the punch on a Receipt the GC can keep'), 'share page label');
  assert(bid.includes('Hidden on Free'), 'bid day free row label');
}

{
  assert(
    runMyAddressHref('Dallas', 'TX') ===
      '/?city=Dallas&state=TX&utm_source=sharepage&utm_medium=cta&utm_campaign=bid_risk_receipt#free-trial-form',
    'Run my address carries the receipt city and state'
  );
  assert(!runMyAddressHref('Dallas', 'TX', 'patx').includes('address='), 'Run my address does not carry the street');
  assert(!runMyAddressHref('Dallas', 'TX').includes('zip='), 'Run my address does not carry the zip');
  assert(
    metroPermitFeesUrl('Dallas', 'TX') === 'https://app.regguardagent.com/dallas-permit-fees',
    'Dallas already has a permit-fee page'
  );
  assert(metroPermitFeesUrl('Waco', 'TX') === '', 'a city without a page is not invented');
  assert(metroPermitFeesUrl('Dallas', 'GA') === '', 'city page requires the catalog state');
  const send = read('components/SendResultsForm.tsx');
  assert(send.includes('metroPermitFeesUrl('), 'estimator text adds the existing city page');
  const sharePage = read('pages/SharedReportPage.tsx');
  assert(sharePage.includes('runMyAddressHref('), 'both Run my address links use the receipt city');
  const resultsModal = read('components/ResultsViewerModal.tsx');
  const shareFn = resultsModal.slice(
    resultsModal.indexOf('function buildShareText'),
    resultsModal.indexOf('function getRiskColor')
  );
  assert(shareFn.includes('metroPermitFeesUrl(p?.city, p?.state)'), 'copied receipt adds the catalog city page');
  assert(shareFn.includes('cityPage || null'), 'a city without a page adds no line');
  assert(!shareFn.includes("https://app.regguardagent.com/'"), 'copied receipt does not paste the homepage');
  const jobs = read('pages/JobsPage.tsx');
  assert(jobs.includes('metroPermitFeesUrl(j.city, j.state)'), 'thread copy adds the catalog city page');
  assert(!jobs.includes("j.share_url || 'https://app.regguardagent.com'"), 'thread copy does not paste the homepage');
  assert(sharePage.includes('receiptCheckoutHref('), 'Estimator link on the opened receipt carries the receipt campaign');
  assert(sharePage.includes("utm_source: 'sharepage'"), 'receipt checkout names the share page');
  assert(sharePage.includes("utm_campaign: 'bid_risk_receipt'"), 'receipt checkout names the receipt');
  assert(sharePage.includes('Estimator ($79/mo)'), 'the $79 label stays Estimator');
  const wa = resultsModal.slice(
    resultsModal.indexOf('function whatsAppShareText'),
    resultsModal.indexOf('function getRiskColor')
  );
  assert(wa.includes('cityPage'), 'a long WhatsApp text keeps the city page');
  assert(wa.includes('shareText.split(cityPage)'), 'the city page is not duplicated after the cut');
  const bidDay = read('pages/BidDayPage.tsx');
  assert(bidDay.includes('metroPermitFeesUrl(line.city, line.state)'), 'bid-day copy adds the catalog city page');
  assert(!bidDay.includes("row.share || 'https://app.regguardagent.com'"), 'bid-day copy does not paste the homepage');
  assert(!bidDay.includes('Run your own address:'), 'bid-day thread does not send the recipient to the homepage');
  assert(bidDay.includes('threadRunLine('), 'a single-city thread carries Run my address');
  assert(bidDay.includes('Estimator ($79/mo)'), 'the bid-day purchase link is Estimator');
  assert(bidDay.includes("utm_campaign: 'bid_day'"), 'the bid-day purchase link names the screen');
  const llms = readFileSync(join(here, '../public/ai/llms.txt'), 'utf8');
  assert(llms.includes('https://app.regguardagent.com/dallas-permit-fees'), 'llms.txt names the Dallas page');
  assert(!llms.includes('Partner'), 'llms.txt does not say Partner');
  assert(!/site checklist before bid/i.test(llms), 'llms.txt does not carry the checklist sentence');
  const austin = llms.split('\n').find((line) => line.includes('/austin-permit-fees'));
  assert(austin && austin.includes('austin.widen.net'), 'the Austin line cites the official schedule');
  assert(llms.includes('HOLD, CAUTION, or CLEAR'), 'llms.txt uses the live stamp vocabulary');
  const dallasPage = readFileSync(join(here, '../public/seo/dallas-permit-fees.html'), 'utf8');
  assert(dallasPage.includes('Run the free address lookup for a live Dallas bid'), 'Dallas page has the estimator next step');
  assert(dallasPage.includes('Dallas AHJ'), 'Dallas page answers the AHJ search');
  assert(dallasPage.includes('Table A-III'), 'Dallas page quotes the new commercial construction table');
  assert(dallasPage.includes('Valuation from $0 to $2,000 is $75'), 'Dallas page prints the stated $0 to $2,000 commercial line');
  assert(dallasPage.includes('valuation × 0.0095 + $100'), 'Dallas page quotes the stated Table A-III formula');
  assert(dallasPage.includes('How much does a commercial permit cost in Dallas?'), 'Dallas page answers the fee question');
  assert(dallasPage.includes('does not state a permit total'), 'Dallas page still refuses a permit total');
  assert(llms.includes('How much does a commercial permit cost in Dallas?'), 'llms.txt answers the Dallas fee question');
  assert(llms.includes('$0.046 per sq. ft.'), 'llms.txt quotes the stated Dallas plan-review line');
  const robots = readFileSync(join(here, '../public/robots.txt'), 'utf8');
  assert(robots.includes('GPTBot'), 'robots.txt names GPTBot');
  assert(robots.includes('llms.txt'), 'robots.txt points at the citation file');
  for (const group of robots.split(/\n\s*\n/).filter((g) => g.includes('User-agent'))) {
    assert(group.includes('Disallow: /admin') && group.includes('Disallow: /checkout'), 'every crawler group keeps private paths closed');
  }
  const schedules = JSON.parse(read('../scripts/city-schedules.json')) as Record<string, { meta: string; source: { href: string } }>;
  const sitemap = read('../public/sitemap.xml');
  for (const m of METRO_LANDINGS) {
    const html = read(`../public/seo/${m.slug}-permit-fees.html`);
    const listed = sitemap.includes(`/${m.slug}-permit-fees<`);
    const sched = schedules[m.slug];
    if (sched) {
      assert(listed && !html.includes('noindex'), `${m.slug} is indexable`);
      assert(html.includes('<table>') && html.includes(sched.source.href.replace(/&/g, '&amp;')), `${m.slug} has a cited table`);
      assert(sched.meta.length <= 160, `${m.slug} description fits`);
    } else {
      assert(!listed && html.includes('noindex'), `${m.slug} without verified figures stays out of search`);
    }
  }
  const home = readFileSync(join(here, '../index.html'), 'utf8');
  assert(home.includes('HOLD, CAUTION, or CLEAR before you price the site'), 'homepage noscript leads with the product stamp');
  assert(home.includes('launch-20270102-month-pass'), 'homepage BUILD matches the 1-month pay-once ship');
  assert(!home.includes('Pitaniello'), 'homepage does not name the founder or LLC');
  assert(!llms.includes('Pitaniello'), 'llms.txt does not name the founder or LLC');
  assert(sitemap.includes('/garland-permit-fees<'), 'Garland is in the sitemap');
  const notFound = readFileSync(join(here, '../public/404.html'), 'utf8');
  assert(notFound.includes('noindex'), 'static 404 page stays out of search');
  assert(!notFound.includes('rel="canonical" href="https://app.regguardagent.com/"'), '404 page does not claim to be the homepage');
  const copy = read('productCopy.ts');
  assert(copy.includes("seoTitle: 'Reg Guard: Pre-Bid Site Diligence for Commercial Contractors'"), 'JS homepage title matches the crawlable title');
  assert(home.includes('<title>Reg Guard: Pre-Bid Site Diligence for Commercial Contractors</title>'), 'static and JS titles agree');
  assert(!home.includes('-9999px'), 'no offscreen hidden text on the homepage');
  const vercel = readFileSync(join(here, '../../vercel.json'), 'utf8');
  assert(vercel.includes('"/llms.txt"'), 'llms.txt is served at the site root');
  assert(!vercel.includes('(?!assets/'), 'unknown paths are not rewritten to the homepage');
  assert(vercel.includes('"/checkout/:tier"'), 'checkout still loads the app');
  assert(vercel.includes('"/r/:id"'), 'shared reports still load the app');
}

console.log('hostileLaunchFix.test.ts: ok');
