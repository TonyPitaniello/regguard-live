"""Passive beachhead campaign — architecture encoded as data + helpers.

Target: DFW / Austin electrical & GC estimators (permit runners as Partner).
Job-to-be-done: attach a Bid Risk Receipt to a bid today — not another code lookup.
Distribution: SEO metros + forwarded /r/ receipts + free-run email drip.
Honesty: planning aid, not a quote / sealed bid / interconnection study.
"""
from __future__ import annotations

import hashlib
import hmac
import html as html_lib
import os
import re
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

CAMPAIGN_ID = "rg_passive_beachhead_2026"
APP_HOST = "https://app.regguardagent.com"
SUPPORT_EMAIL = "support@regguardagent.com"

# Paid SKUs this campaign is allowed to sell (no Sponsor, no live RTO).
PRIMARY_SKU = "partner"  # $79 — lowest-friction paid
HABIT_SKU = "contractor_pro"  # $149
WHALE_SKU = "ic_project"  # $1,500

UTM_SHARE = {
    "utm_source": "receipt",
    "utm_medium": "share",
    "utm_campaign": "rg_passive_beachhead_2026",
}

DRIP_KINDS = ("free_run_d2", "free_run_d5", "quota_paywall")


def cards_are_live() -> bool:
    """True only for a live Stripe secret. A test key must not sell a charge."""
    return (os.getenv("STRIPE_SECRET_KEY") or "").strip().startswith("sk_live_")


def drip_send_allowed() -> bool:
    """A live Stripe key does not send the waiting notes.

    Both the live key and REG_GUARD_DRIP_RELEASE=1 are required. The release
    flag is not set, so the notes already queued stay unsent.
    """
    released = (os.getenv("REG_GUARD_DRIP_RELEASE") or "").strip() == "1"
    return bool(released and cards_are_live())

# Personas we write every surface for (never homeowners, never “AI code chat”).
PERSONAS = [
    {
        "id": "estimator",
        "who": "Electrical / GC estimator",
        "job": "Price the job without eating AHJ surprises",
        "offer": "Bid Risk Receipt + contingency band + city gotchas",
        "sku": HABIT_SKU,
    },
    {
        "id": "permit_runner",
        "who": "Permit runner / partner",
        "job": "Screen a site for a GC and look competent",
        "offer": "Forwardable /r/ link they can paste into a bid file",
        "sku": PRIMARY_SKU,
    },
    {
        "id": "ic_screener",
        "who": "Large-load / DC screener",
        "job": "Kill bad sites before $10k–$50k interconnect studies",
        "offer": "IC Diligence Bundle — screening, not a utility study",
        "sku": WHALE_SKU,
    },
]


def app_base_url() -> str:
    return (
        os.getenv("REG_GUARD_APP_URL")
        or os.getenv("FRONTEND_APP_URL")
        or APP_HOST
    ).rstrip("/")


def api_base_url() -> str:
    return (os.getenv("REG_GUARD_API_URL") or "https://api.regguardagent.com").rstrip("/")


def opt_out_token(email: str) -> str:
    secret = (
        os.getenv("CRON_SECRET")
        or os.getenv("REGGUARD_EMAIL_OPT_OUT_SECRET")
        or "regguard-opt-out"
    ).encode()
    return hmac.new(secret, (email or "").strip().lower().encode(), hashlib.sha256).hexdigest()[:32]


def opt_out_token_ok(email: str, token: str) -> bool:
    return hmac.compare_digest(opt_out_token(email), (token or "").strip())


def opt_out_url(email: str) -> str:
    query = urlencode({"e": (email or "").strip().lower(), "t": opt_out_token(email)})
    return f"{api_base_url()}/email/opt-out?{query}"


def _slug_city(city: str) -> str:
    s = (city or "").strip().lower()
    s = s.replace("fort worth", "fort-worth").replace("round rock", "round-rock")
    s = re.sub(r"[^a-z0-9-]+", "-", s).strip("-")
    return s


# Permit-fee pages are a commercial visit. Large-load clocks stay on the receipt.
COMMERCIAL_BULLETS: Dict[str, List[str]] = {
    "plano": [
        "Plano Ord. 250.50 grounding (dual 8-ft rods @ 20 ft, 2/0 bond) when citeable",
        "Electrical permit amounts are on the Jan 2, 2026 schedule (Ordinance 2025-11-4). $75 on that schedule is the first reinspection, not the permit total.",
        "Every line is Source or Unverified — forward only what you can defend",
    ],
    "dallas": [
        "DallasNow record type is Commercial New Construction or an alteration.",
        "The July 1, 2025 fee summary states $175 and $125. It does not state a new-construction permit total.",
        "Forward the receipt. The punch the GC can keep stays on Estimator ($79/mo). No schedule states a contingency percent for this address.",
    ],
    "austin": [
        "Austin gas-relief clearance and service-upgrade patterns when citeable",
        "Source or Unverified on every punch line",
        "Next step is Estimator ($79/mo) for the Receipt the GC can keep. The $1,500 bundle is for one capital site, not this page.",
    ],
    "frisco": [
        "Commercial building permit is 80% of the valuation table on the Oct 1, 2026 schedule. $300 is the application fee. $75 is the commercial reinspection, not the permit total.",
        "Do not copy a Plano fee line onto a Frisco bid",
        "Forward the receipt. Sharing the free page does not unlock the punch",
    ],
    "fort-worth": [
        "The building permit is issued before a trade permit can be applied for.",
        "Source or Unverified on every line",
        "Forward the receipt to your GC — planning aid, not a quote",
    ],
    "round-rock": [
        "Remodel, finish-out, and addition permits follow the valuation table in the August 2023 fees summary. Re-inspection on that summary is $75. The summary's example does not match its table, so no permit total is stated here.",
        "Do not assume Austin Design Criteria",
        "Forwardable Bid Risk Receipt for the GC file",
    ],
    "arlington": [
        "Commercial building permits and plan review follow the city fee schedule. Phase 2 took effect Oct 1, 2025. This page does not state a permit total.",
        "Source or Unverified on every punch line",
        "Planning aid — not a sealed bid",
    ],
    "irving": [
        "Commercial building permit is $0.45 per square foot of the area of work, $1,200 minimum (Ordinances 2025-11146 and 2025-11165). Plan review is additional. That rate is not a permit total.",
        "Do not copy a Dallas or Plano fee line onto an Irving bid",
        "Forward the receipt. Sharing the free page does not unlock the punch",
    ],
    "garland": [
        "Commercial permit fee is a percent of valuation on the Building Permit page. Plan review is 40% of the permit fee, due at submittal, and Building Inspections permits carry a 4.5% technology surcharge. This page does not state a permit total.",
        "Source or Unverified labels",
        "Forward to GC before you submit the number",
    ],
    "mckinney": [
        "Commercial permit fees are on the Permit Fees PDF linked from the city Fee Schedule page. This page does not state a permit total.",
        "Do not copy a Plano or Frisco fee line onto a McKinney bid",
        "Planning aid. Not a quote, a permit total, or a filing.",
    ],
    "richardson": [
        "The permit fee schedule is the PDF linked from Building Inspection forms. This page does not state a permit total.",
        "Source or Unverified on every line",
        "Forward the receipt to the GC. The punch the GC can keep stays on Estimator",
    ],
    "carrollton": [
        "New commercial work is $6 per $1,000 of value, $125 minimum, on the Building Inspection fees page. $125 is the application fee. $50 is the re-inspection, not the permit total.",
        "Do not use Plano or Dallas fee lines",
        "Not a quote — a Bid Risk Receipt",
    ],
    "houston": [
        "Commercial building permit follows the 2026 valuation table on the Houston Permitting Center schedule. Plan review is 25% of the estimated building permit fee and is non-refundable. This page does not state a permit total.",
        "Pasadena, Sugar Land, and The Woodlands are different schedules",
        "Next step is Estimator ($79/mo). Forwarding this page does not unlock the punch",
    ],
    "san-antonio": [
        "The FY 2027 Development Fee Schedule, revised October 2026, prices the commercial permit by valuation bracket. The $0 to $1,000 bracket is $115.00. Higher brackets are formulas. Unless noted, fees are subject to a 4% Technological Improvement surcharge and a 4% Development Services surcharge. This page does not state a permit total.",
        "Do not use the residential square-foot table on a commercial bid",
        "Next step is Estimator ($79/mo). The $1,500 bundle is for one capital site, not this page",
    ],
}


def metro_pages() -> List[Dict[str, Any]]:
    """One SEO landing per curated city pack (DFW + Austin beachhead)."""
    from city_packs import CITY_PACKS

    out: List[Dict[str, Any]] = []
    for key, pack in CITY_PACKS.items():
        city = str(pack.get("city") or key.split(",")[0].title())
        state = str(pack.get("state") or "TX")
        slug = _slug_city(city)
        path = f"/{slug}-permit-fees"
        ahj = pack.get("ahj") or {}
        fees = pack.get("fees") or []
        bullets = list(COMMERCIAL_BULLETS.get(slug) or [])
        fee_bits = []
        for f in fees[:2]:
            if not isinstance(f, dict):
                continue
            label = (f.get("label") or "Permit fee").strip()
            amt = f.get("amount_usd")
            detail = (f.get("detail") or "").strip()
            if amt is not None:
                fee_bits.append(f"{label}: ${amt} planning aid — {detail}".strip(" —"))
            elif detail:
                fee_bits.append(f"{label}: {detail}")
        out.append(
            {
                "slug": slug,
                "path": path,
                "city": city,
                "state": state,
                "pack_key": key,
                "title": f"{city} {state} permit fees & pre-bid gotchas",
                "headline": f"Bid-day CYA for {city} AHJ work — not a code encyclopedia",
                "meta_description": (
                    f"{city} {state} electrical and trade permit diligence for contractors. "
                    f"Forwardable Bid Risk Receipt, city gotchas, Source or Unverified on every line. "
                    f"Planning aid. Not a quote, a permit total, or a filing."
                ),
                "bullets": bullets
                or [
                    f"Screen {city} AHJ risks before you price the job",
                    "Citeable punch list when sources exist — Unverified when they don’t",
                    "Forward the Bid Risk Receipt to your GC — planning aid, not a quote",
                ],
                "fee_note": (ahj.get("notes") or "")
                or (
                    "A dollar on this page is a figure the cited schedule states. A blank line has no dollar."
                ),
                "fee_summary": fee_bits,
                "ahj_name": ahj.get("name") or f"City of {city}",
                "portal_url": ahj.get("portal_url") or "",
                "fees_url": ahj.get("fees_url") or "",
                "phone": ahj.get("phone") or "",
                "documents": pack.get("documents") or [],
                "timeline_hint": pack.get("timeline_hint") or "",
                "search_intents": [
                    f"{city} {state} electrical permit fees",
                    f"{city} building permit checklist contractor",
                    f"{city} AHJ permit gotchas",
                ],
                "cta_path": (
                    f"/?city={city}&state={state}"
                    f"&utm_source=seo&utm_medium=organic"
                    f"&utm_campaign=metro_{slug}&utm_content=permit-fees#free-trial-form"
                ),
            }
        )
    return out


def metro_path_for_place(city: str, state: str) -> str:
    """Catalog city page for this city and state, or empty when the catalog has no such city."""
    want_city = (city or "").strip().lower()
    want_state = (state or "").strip().lower()
    if not want_city or not want_state:
        return ""
    for row in metro_pages():
        if str(row.get("city") or "").strip().lower() != want_city:
            continue
        if str(row.get("state") or "").strip().lower() != want_state:
            continue
        return str(row.get("path") or "")
    return ""


def catalog_place(city: str, state: str = "") -> Dict[str, str]:
    """Catalog city, state, and page path. One city name can fill a missing state. Two matches yield nothing."""
    want_city = (city or "").strip()
    want_state = (state or "").strip()
    if want_city and want_state:
        path = metro_path_for_place(want_city, want_state)
        if path:
            return {"city": want_city, "state": want_state, "path": path}
        return {"city": "", "state": "", "path": ""}
    if not want_city:
        return {"city": "", "state": "", "path": ""}
    matches = [
        row
        for row in metro_pages()
        if str(row.get("city") or "").strip().lower() == want_city.lower()
    ]
    if len(matches) != 1:
        return {"city": "", "state": "", "path": ""}
    row = matches[0]
    return {
        "city": str(row.get("city") or want_city),
        "state": str(row.get("state") or ""),
        "path": str(row.get("path") or ""),
    }


def metro_by_slug(slug: str) -> Optional[Dict[str, Any]]:
    want = (slug or "").strip().lower().replace("_", "-")
    want = want.replace("-permit-fees", "")
    for m in metro_pages():
        if m["slug"] == want:
            return m
    return None


def static_seo_paths() -> List[str]:
    return [
        "/",
        "/pricing",
        "/sample-report",
        "/methodology",
        "/how-it-works",
        "/permit-fees",
        "/affiliate",
        "/guarantee",
        "/data-center",
        "/install",
        "/privacy",
        "/terms",
    ]


def _sitemap_paths() -> List[str]:
    urls = list(static_seo_paths())
    try:
        urls.extend(m["path"] for m in metro_pages())
    except Exception:
        # Never 500 the public sitemap if city packs fail to import.
        urls.extend(
            [
                "/plano-permit-fees",
                "/dallas-permit-fees",
                "/austin-permit-fees",
                "/frisco-permit-fees",
                "/fort-worth-permit-fees",
                "/round-rock-permit-fees",
                "/arlington-permit-fees",
                "/irving-permit-fees",
                "/garland-permit-fees",
                "/mckinney-permit-fees",
                "/richardson-permit-fees",
                "/carrollton-permit-fees",
                "/houston-permit-fees",
                "/san-antonio-permit-fees",
                "/phoenix-permit-fees",
                "/mesa-permit-fees",
                "/atlanta-permit-fees",
                "/loudoun-county-permit-fees",
                "/prince-william-county-permit-fees",
                "/new-albany-permit-fees",
                "/columbus-permit-fees",
                "/hillsboro-permit-fees",
            ]
        )
    seen = set()
    out: List[str] = []
    for path in urls:
        if path in seen:
            continue
        seen.add(path)
        out.append(path)
    return out


def sitemap_xml(*, base: Optional[str] = None) -> str:
    host = (base or app_base_url()).rstrip("/")
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    chunks = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ]
    for path in _sitemap_paths():
        loc = f"{host}{path}"
        pri = "1.0" if path == "/" else ("0.9" if path.endswith("-permit-fees") else "0.7")
        chunks.append("  <url>")
        chunks.append(f"    <loc>{html_lib.escape(loc)}</loc>")
        chunks.append(f"    <lastmod>{today}</lastmod>")
        chunks.append("    <changefreq>weekly</changefreq>")
        chunks.append(f"    <priority>{pri}</priority>")
        chunks.append("  </url>")
    chunks.append("</urlset>")
    return "\n".join(chunks) + "\n"


def robots_txt(*, base: Optional[str] = None) -> str:
    host = (base or app_base_url()).rstrip("/")
    return (
        "User-agent: *\n"
        "Allow: /\n"
        "Disallow: /admin\n"
        "Disallow: /orders\n"
        "Disallow: /checkout\n"
        "Disallow: /partner\n"
        "Disallow: /jobs\n"
        "Disallow: /my-jobs\n"
        "Disallow: /queue\n"
        "Disallow: /signup\n"
        "\n"
        "User-agent: Googlebot\n"
        "User-agent: Bingbot\n"
        "User-agent: GPTBot\n"
        "User-agent: ChatGPT-User\n"
        "User-agent: OAI-SearchBot\n"
        "User-agent: PerplexityBot\n"
        "User-agent: Perplexity-User\n"
        "User-agent: ClaudeBot\n"
        "User-agent: Claude-SearchBot\n"
        "User-agent: Claude-User\n"
        "User-agent: anthropic-ai\n"
        "User-agent: Google-Extended\n"
        "User-agent: Applebot\n"
        "User-agent: Applebot-Extended\n"
        "Allow: /\n"
        "Disallow: /admin\n"
        "Disallow: /orders\n"
        "Disallow: /checkout\n"
        "Disallow: /partner\n"
        "Disallow: /jobs\n"
        "Disallow: /my-jobs\n"
        "Disallow: /queue\n"
        "Disallow: /signup\n"
        "\n"
        f"Sitemap: {host}/sitemap.xml\n"
        f"# Citation file for answer engines: {host}/llms.txt\n"
    )


def with_share_params(
    url: str,
    *,
    ref: str = "",
    utm: Optional[Dict[str, str]] = None,
) -> str:
    """Append ?ref= and campaign UTMs to a /r/{id} (or any) URL."""
    raw = (url or "").strip()
    if not raw:
        return ""
    parts = urlsplit(raw)
    q = dict(parse_qsl(parts.query, keep_blank_values=True))
    params = dict(UTM_SHARE)
    if utm:
        params.update({k: v for k, v in utm.items() if v})
    q.update(params)
    code = (ref or q.get("ref") or "").strip().lower()
    if code:
        q["ref"] = code
    return urlunsplit(
        (parts.scheme, parts.netloc, parts.path, urlencode(q), parts.fragment)
    )


def campaign_share_url(research_id: str, *, ref: str = "") -> str:
    from research_store import share_url_for

    return with_share_params(share_url_for(research_id), ref=ref)


def checkout_url(tier: str, *, email: str = "", research_id: str = "", ref: str = "", campaign: str = "") -> str:
    base = app_base_url()
    path = f"{base}/checkout/{(tier or PRIMARY_SKU).strip().lower()}"
    q: Dict[str, str] = {
        "utm_source": "email",
        "utm_medium": "drip",
        "utm_campaign": campaign or "free_run",
    }
    if email:
        q["email"] = email
    if research_id:
        q["research_id"] = research_id
    if ref:
        q["ref"] = ref
    return f"{path}?{urlencode(q)}"


def drip_email(kind: str, payload: Optional[Dict[str, Any]] = None) -> Tuple[str, str]:
    """Return (subject, html) for a free-run drip step."""
    p = payload or {}
    email = str(p.get("email") or "")
    rid = str(p.get("research_id") or "")
    ref = str(p.get("referral_code") or "")
    city = str(p.get("city") or "").strip()
    address = str(p.get("address") or "your site").strip()
    share = with_share_params(
        str(p.get("share_url") or (campaign_share_url(rid, ref=ref) if rid else "")),
        ref=ref,
        utm={
            "utm_source": "email",
            "utm_medium": "drip",
            "utm_campaign": kind,
        },
    )
    place = f"{address}{(' · ' + city) if city else ''}"
    found = catalog_place(city, str(p.get("state") or ""))
    city_page_html = ""
    run_html = """
    <p style="color:#555;font-size:14px;">
      Their next site is one tap: Run my address. No card.
    </p>
"""
    if found.get("path") and found.get("state"):
        page_url = f"{app_base_url()}{found['path']}"
        city_page_html = (
            f'<p style="color:#555;font-size:14px;">'
            f'<a href="{html_lib.escape(page_url)}" style="color:#1d4ed8;">'
            f'{html_lib.escape(found["city"])} commercial permit fees</a></p>'
        )
        run_q = urlencode(
            {
                "city": found["city"],
                "state": found["state"],
                "utm_source": "email",
                "utm_medium": "drip",
                "utm_campaign": kind,
            }
        )
        run_url = f"{app_base_url()}/?{run_q}#free-trial-form"
        run_html = (
            f'<p style="color:#555;font-size:14px;">'
            f'Their next site is one tap: '
            f'<a href="{html_lib.escape(run_url)}" style="color:#1d4ed8;">Run my address</a>. '
            f"No card.</p>"
        )
    # Test key: the paid note returns to the receipt. Live key: it opens Estimator checkout.
    no_charge = share or f"{app_base_url()}/"
    no_charge_label = (
        "Open the receipt — a card is not charged"
        if share
        else "Free Lookups — a card is not charged"
    )
    live = cards_are_live()
    pay_url = checkout_url(
        PRIMARY_SKU,
        email=email,
        research_id=rid,
        campaign=kind,
    )
    esc = html_lib.escape

    def wrap(title: str, body: str) -> str:
        stop = opt_out_url(email) if "@" in email else ""
        stop_line = (
            f'<br><a href="{esc(stop)}" style="color:#1d4ed8;">Stop these notes</a>'
            if stop
            else ""
        )
        return f"""<!DOCTYPE html>
<html><body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:#f5f5f5;padding:24px;">
  <div style="max-width:600px;margin:0 auto;background:#fff;border-radius:8px;padding:28px;">
    <p style="margin:0 0 8px;color:#059669;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;">Reg Guard · Bid Risk Receipt</p>
    <h1 style="margin:0 0 12px;color:#111;font-size:22px;">{esc(title)}</h1>
    {body}
    <p style="margin-top:28px;font-size:12px;color:#888;">
      Planning aid. Not a quote, a permit total, or a filing. {SUPPORT_EMAIL}
      {stop_line}
    </p>
  </div>
</body></html>"""

    if kind == "free_run_d2":
        subject = f"Send the GC the HOLD for {place}"[:120]
        body = f"""
    <p style="color:#555;font-size:14px;line-height:1.5;">
      You ran <strong>{esc(place)}</strong>. Send the HOLD. The GC can open it on a phone.
      Free screens the first row. Estimator ($79/mo) screens the list and puts the punch on a Receipt the GC can keep.
      Forwarding this preview does not unlock it.
    </p>
    <p style="margin:20px 0;">
      <a href="{esc(share)}" style="display:inline-block;background:#059669;color:#fff;padding:12px 20px;border-radius:6px;text-decoration:none;font-weight:600;">
        Open the receipt
      </a>
    </p>
    {city_page_html}
    {run_html}
"""
        return subject, wrap("Send the HOLD", body)

    if kind == "free_run_d5":
        subject = f"Estimator puts the punch on a Receipt the GC can keep — {place}"[:120]
        if live:
            pitch = (
                f"<strong>{esc(place)}</strong> is still in your account. "
                "Estimator / Permit Runner is $79/mo. Checkout charges that price for "
                "the punch the GC can keep, and Saved Jobs."
            )
            button_href = pay_url
            button_label = "Estimator ($79/mo)"
        else:
            pitch = (
                f"<strong>{esc(place)}</strong> is still in your account. "
                "Estimator / Permit Runner ($79/mo) is the receipt you can forward with "
                "the punch the GC can keep, and Saved Jobs. "
                "A card is not charged."
            )
            button_href = no_charge
            button_label = no_charge_label
        body = f"""
    <p style="color:#555;font-size:14px;line-height:1.5;">
      {pitch}
    </p>
    <p style="margin:20px 0;">
      <a href="{esc(button_href)}" style="display:inline-block;background:#059669;color:#fff;padding:12px 20px;border-radius:6px;text-decoration:none;font-weight:600;">
        {esc(button_label)}
      </a>
    </p>
    <p style="color:#555;font-size:14px;">
      <a href="{esc(share)}" style="color:#1d4ed8;">Re-open the HOLD</a> if you still need to send it.
    </p>
    {city_page_html}
"""
        return subject, wrap("The punch the GC can keep stays on Estimator", body)

    if kind == "quota_paywall":
        subject = "Free lookups used — Estimator keeps the receipt habit"
        if live:
            pitch = (
                "This account used this month’s Free Lookups. We did not charge you for the blocked run. "
                "Estimator / Permit Runner is $79/mo at checkout. Contractor Pro is $149/mo, "
                "and the IC Diligence Bundle is $1,500 for one site."
            )
            button_href = pay_url
            button_label = "Estimator ($79/mo)"
        else:
            pitch = (
                "This account used this month’s Free Lookups. Estimator / Permit Runner is $79/mo, "
                "Contractor Pro is $149/mo, and the IC Diligence Bundle is $1,500 for one site. "
                "A card is not charged. We did not charge you for the blocked run."
            )
            button_href = no_charge
            button_label = no_charge_label
        body = f"""
    <p style="color:#555;font-size:14px;line-height:1.5;">
      {pitch}
    </p>
    <p style="margin:20px 0;">
      <a href="{esc(button_href)}" style="display:inline-block;background:#059669;color:#fff;padding:12px 20px;border-radius:6px;text-decoration:none;font-weight:600;">
        {esc(button_label)}
      </a>
    </p>
"""
        return subject, wrap("This month’s Free Lookups are used", body)

    subject = "Your Reg Guard Bid Risk Receipt"
    body = f'<p style="color:#555;font-size:14px;"><a href="{esc(share)}">Open your receipt</a></p>'
    return subject, wrap("Bid Risk Receipt", body)


def architecture_brief() -> Dict[str, Any]:
    """Machine-readable campaign plan (admin / tests / canvas)."""
    return {
        "id": CAMPAIGN_ID,
        "promise": "Forwardable Bid Risk Receipt before bid day — planning aid, not a quote.",
        "geo": "DFW + Austin city packs only until EARLY_DEMAND",
        "do_not": [
            "Nationwide thin coverage",
            "Compete on 7,000-jurisdiction code chat",
            "Sell Sponsor or live interconnection",
            "Add features while share→pay is dead",
        ],
        "personas": PERSONAS,
        "funnel": [
            "SEO metro page or forwarded /r/ link",
            "Free address run (email captured)",
            "Download / share Bid Risk Receipt with ?ref=",
            "GC opens /r/ as the receipt, then Run my address",
            "Day-2 forward nudge · Day-5 Estimator · quota paywall",
            "Paid: Estimator $79 / Pro $149 / IC Diligence Bundle $1,500",
        ],
        "metros": [m["slug"] for m in metro_pages()],
        "drip": list(DRIP_KINDS),
        "primary_sku": PRIMARY_SKU,
        "habit_sku": HABIT_SKU,
        "whale_sku": WHALE_SKU,
    }
