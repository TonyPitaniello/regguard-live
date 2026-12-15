"""Server-rendered /share/{id} HTML — OG tags for WhatsApp/iMessage + sales CTA.

Humans and crawlers get the same page: Bid Risk Receipt highlights, honesty,
Run-my-address, Partner/Pro checkout with ?ref= preserved.
"""
from __future__ import annotations

import html as html_lib
from typing import Any, Dict, Optional
from urllib.parse import quote

from passive_campaign import (
    APP_HOST,
    HABIT_SKU,
    PRIMARY_SKU,
    app_base_url,
    metro_path_for_place,
    with_share_params,
)


def _esc(v: Any) -> str:
    return html_lib.escape(str(v or ""), quote=True)


def stamp_customer_display(grade: str) -> str:
    """Internal PASS/CAUTION/FAIL → contractor-facing CLEAR/Caution/Hold."""
    g = (grade or "").upper()
    if g in ("FAIL", "HOLD"):
        return "HOLD"
    if g in ("PASS", "CLEAR"):
        return "CLEAR"
    if g == "CAUTION":
        return "CAUTION"
    return g


def stamp_og_label(grade: str) -> str:
    display = stamp_customer_display(grade)
    return {
        "HOLD": "Hold",
        "CAUTION": "Caution — material bid risk",
        "CLEAR": "Clear",
    }.get(display, "")


def _site_label(analysis: Dict[str, Any]) -> str:
    pi = analysis.get("project_info") or {}
    parts = [pi.get("address"), pi.get("city"), pi.get("state"), pi.get("zip")]
    return ", ".join(str(p).strip() for p in parts if p and str(p).strip()) or "This site"


def _killers(analysis: Dict[str, Any], n: int = 3) -> list:
    items = analysis.get("margin_killers") or []
    if not items:
        raw = (analysis.get("punch_list") or {}).get("critical_path") or []
        items = [{"title": (t if isinstance(t, str) else t.get("task")), "priority": "HIGH"} for t in raw]
    out = []
    for it in items[:n]:
        if isinstance(it, dict):
            out.append(it)
        elif it:
            out.append({"title": str(it), "priority": "NOTE"})
    return out


def render_share_html(
    analysis: Dict[str, Any],
    *,
    research_id: str,
    ref: str = "",
    preview: bool = False,
) -> str:
    from research_store import redact_for_public_share

    analysis = redact_for_public_share(analysis)
    base = app_base_url()
    site = _site_label(analysis)
    stamp = analysis.get("regguard_stamp") or {}
    grade = str(stamp.get("grade") or analysis.get("stamp_grade") or "").upper()
    band = analysis.get("contingency_band") or {}
    killers = _killers(analysis)
    ahj = (analysis.get("ahj_card") or {}).get("name") or "Local AHJ"
    pi = analysis.get("project_info") or {}
    place_qs = ""
    city = str(pi.get("city") or "").strip()
    state = str(pi.get("state") or "").strip()
    if city:
        place_qs += f"&city={quote(city)}"
    if state:
        place_qs += f"&state={quote(state)}"
    run_qs = (
        f"{place_qs.lstrip('&')}{'&' if place_qs else ''}"
        f"utm_source=sharepage&utm_medium=referral&utm_campaign=bid_risk_receipt"
        f"{'&ref=' + quote(ref) if ref else ''}"
    )
    run_url = f"{base}/?{run_qs}#free-trial-form"
    city_path = metro_path_for_place(city, state)
    city_page_html = ""
    if city_path:
        city_page_html = (
            f"<p><a href='{_esc(base + city_path)}' style='color:#34d399'>"
            f"{_esc(city)} commercial permit fees</a></p>"
        )
    spa_url = with_share_params(f"{base}/r/{research_id}", ref=ref)
    partner = with_share_params(
        f"{base}/checkout/{PRIMARY_SKU}",
        ref=ref,
        utm={"utm_source": "sharepage", "utm_medium": "cta", "utm_campaign": "bid_risk_receipt"},
    )
    pro = with_share_params(
        f"{base}/checkout/{HABIT_SKU}",
        ref=ref,
        utm={"utm_source": "sharepage", "utm_medium": "cta", "utm_campaign": "bid_risk_receipt"},
    )
    title = f"Bid Risk Receipt — {site}"
    display = stamp_customer_display(grade)
    risk_label = stamp_og_label(grade)
    if risk_label:
        title = f"{risk_label} — Bid Risk Receipt — {site}"
    stamp_line = ""
    if display:
        headline = {
            "HOLD": "High pre-bid risk. Resolve the drivers below before treating the bid as clear.",
            "CAUTION": "Material pre-bid risk — review drivers before locking a number.",
            "CLEAR": "No Critical local killers on the current pack. No schedule states a contingency percent for this address.",
        }.get(display, "")
        stamp_line = f"<p class='stamp'>REGGUARD STAMP: { _esc(display) }</p><p class='fine'>{_esc(headline)}</p>"
    depth_now = str(
        analysis.get("share_tier") or analysis.get("research_depth") or analysis.get("receipt_mode") or ""
    ).lower()
    estimator_share = depth_now in ("partner", "estimator", "estimator_habit")
    desc_bits = [f"AHJ: {ahj}"]
    if band.get("share_frosted"):
        desc_bits.append(
            "Hidden on Free — Estimator ($79/mo) puts the punch on a Receipt the GC can keep"
        )
    elif estimator_share:
        desc_bits.append("No schedule states a contingency percent for this address")
    elif not band.get("share_frosted"):
        desc_bits.append("No schedule states a contingency percent for this address")
    if killers:
        desc_bits.append(str(killers[0].get("title") or "")[:80])
    description = " · ".join(x for x in desc_bits if x)[:200]
    share_tier = str(analysis.get("share_tier") or "free").lower()
    if share_tier == "partner":
        next_paid = (
            f"<p><a class='btn ghost' href='{_esc(pro)}'>Contractor Pro $149/mo</a></p>"
        )
    elif share_tier.startswith("pro"):
        ic = with_share_params(
            f"{base}/checkout/ic_project",
            ref=ref,
            utm={"utm_source": "sharepage", "utm_medium": "cta", "utm_campaign": "bid_risk_receipt"},
        )
        next_paid = (
            f"<p><a class='btn ghost' href='{_esc(ic)}'>IC Diligence Bundle $1,500</a></p>"
        )
    elif share_tier == "ic":
        next_paid = ""
    else:
        next_paid = (
            f"<p class='fine'>Estimator ($79/mo) puts the punch on a Receipt the GC can keep. "
            f"Forwarding this page does not. "
            f"<a href='{_esc(partner)}' style='color:#34d399'>Estimator $79/mo</a></p>"
        )
    og_image = f"{base}/icons/apple-touch-icon.png"
    killer_html = ""
    if killers:
        lis = "".join(
            f"<li><strong>{_esc(k.get('priority') or 'NOTE')}</strong> {_esc(k.get('title') or '')}</li>"
            for k in killers
        )
        killer_html = f"<h2>Top risk flags</h2><ol>{lis}</ol>"
    band_html = ""
    if band.get("share_frosted"):
        band_html = (
            "<p class='band'>Hidden on Free — Estimator ($79/mo) puts the punch on a Receipt the GC can keep.</p>"
        )
    elif estimator_share:
        band_html = (
            "<p class='band'>No schedule states a contingency percent for this address. "
            "Forward the punch below.</p>"
        )
    else:
        band_html = (
            "<p class='band'>No schedule states a contingency percent for this address.</p>"
        )
    preview_note = (
        "<p class='warn'><strong>Preview.</strong> Source or Unverified on every line. No schedule states a contingency percent for this address.</p>"
        if preview or analysis.get("preview")
        else ""
    )
    valid_until = str(stamp.get("valid_until") or analysis.get("stamp_valid_until") or "")[:10]
    bid_due_html = (
        f"<p class='warn'><strong>Re-run before you submit the bid.</strong> Stamp valid until "
        f"{_esc(valid_until or 'this run')}. Fees and portal asks move.</p>"
    )
    fee_html = ""
    fees = ((analysis.get("fee_card") or {}).get("fees")) or []
    if isinstance(fees, list) and fees:
        from fee_kind import classify_fee_kind

        lis = ""
        for row in fees[:8]:
            if not isinstance(row, dict):
                continue
            label = str(row.get("label") or row.get("name") or "Fee")
            kind = classify_fee_kind(label, str(row.get("detail") or ""), str(row.get("trade") or ""))
            lis += f"<li><strong>{_esc(kind)}</strong> {_esc(label)}</li>"
        if lis:
            fee_html = (
                "<h2>Fee types — permit vs tap vs impact</h2>"
                "<p class='fine'>Do not mix these. Impact and tap fees are often larger than the permit.</p>"
                f"<ol>{lis}</ol>"
            )
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>{_esc(title)}</title>
  <meta name="description" content="{_esc(description)}" />
  <link rel="canonical" href="{_esc(spa_url.split('?')[0] if spa_url else base + '/r/' + research_id)}" />
  <meta property="og:type" content="article" />
  <meta property="og:title" content="{_esc(title)}" />
  <meta property="og:description" content="{_esc(description)}" />
  <meta property="og:url" content="{_esc(spa_url or (base + '/r/' + research_id))}" />
  <meta property="og:image" content="{_esc(og_image)}" />
  <meta property="og:site_name" content="Reg Guard" />
  <meta name="twitter:card" content="summary" />
  <meta name="twitter:title" content="{_esc(title)}" />
  <meta name="twitter:description" content="{_esc(description)}" />
  <style>
    body {{ margin:0; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif; background:#020617; color:#e2e8f0; }}
    .wrap {{ max-width:640px; margin:0 auto; padding:28px 20px 64px; }}
    .kicker {{ color:#34d399; font-size:12px; font-weight:800; letter-spacing:.12em; text-transform:uppercase; }}
    h1 {{ font-size:28px; margin:8px 0 12px; color:#fff; }}
    .stamp {{ font-size:20px; font-weight:800; color:#fbbf24; margin:16px 0 4px; letter-spacing:.04em; }}
    h2 {{ font-size:16px; color:#fcd34d; }}
    a.btn {{ display:inline-block; margin:6px 8px 6px 0; padding:12px 18px; border-radius:10px; font-weight:700; text-decoration:none; }}
    a.primary {{ background:#059669; color:#fff; }}
    a.ghost {{ background:#1e293b; color:#e2e8f0; border:1px solid #334155; }}
    .band {{ background:#064e3b; border:1px solid #34d39955; padding:12px; border-radius:10px; }}
    .warn {{ background:#78350f33; border:1px solid #f59e0b66; padding:12px; border-radius:10px; color:#fde68a; }}
    .fine {{ color:#94a3b8; font-size:13px; }}
    ol {{ padding-left:20px; }}
  </style>
</head>
<body>
  <div class="wrap">
    <p class="kicker">Reg Guard Bid Risk Receipt</p>
    <h1>{_esc(site)}</h1>
    {stamp_line}
    <p class="fine">{_esc(risk_label or 'Pre-bid risk stamp')} · AHJ {_esc(ahj)} · planning aid, not a quote or sealed bid.</p>
    {city_page_html}
    {preview_note}
    {bid_due_html}
    {band_html}
    {killer_html}
    {fee_html}
    <p>
      <a class="btn primary" href="{_esc(run_url)}">Run my address</a>
    </p>
    <p class="fine">This receipt is for this address. Your next site takes 60 seconds. No card.</p>
    {next_paid}
    <p class="fine">
      Planning aid. Not a quote, a permit total, or a filing. We do not store cards — Stripe handles payment.
      Source: <a href="{_esc(APP_HOST)}" style="color:#34d399">app.regguardagent.com</a>
    </p>
  </div>
</body>
</html>
"""


def share_html_for_id(research_id: str, *, ref: str = "") -> Optional[str]:
    from research_store import get_analysis, redact_for_public_share

    analysis = get_analysis(research_id)
    if not analysis:
        return None
    # Forwarded OG/HTML must use the same soft-lock as /r/{id}. A free link
    # does not become an Estimator receipt because someone opened it.
    analysis = redact_for_public_share(analysis)
    return render_share_html(
        analysis,
        research_id=research_id,
        ref=ref,
        preview=bool(analysis.get("preview")),
    )
