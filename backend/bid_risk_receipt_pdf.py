"""
Bid Risk Receipt — forward-first one-pager, branded to match the Reg Guard app.
Dark slate canvas, big emerald contingency %, amber HIGH / Unverified badges.
ASCII-only for Helvetica compatibility.
"""

from __future__ import annotations

import logging
import os
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, Optional, Tuple

from fpdf import FPDF

from fee_kind import classify_fee_kind

logger = logging.getLogger(__name__)

APP_URL = os.getenv("FRONTEND_APP_URL", "https://app.regguardagent.com").rstrip("/")

BG = (15, 23, 42)
CARD = (30, 41, 59)
CARD_EDGE = (51, 65, 85)
EMERALD = (16, 185, 129)
EMERALD_SOFT = (52, 211, 153)
AMBER = (245, 158, 11)
AMBER_SOFT = (251, 191, 36)
WHITE = (248, 250, 252)
MUTED = (148, 163, 184)
DIM = (100, 116, 139)

PAGE_W = 215.9
PAGE_H = 279.4
MARGIN = 12
CONTENT_W = PAGE_W - (MARGIN * 2)

CYA = (
    "PLANNING AID ONLY - citeable pre-bid diligence, not a quote or sealed bid. "
    "Not an interconnection study, geotech report, or AHJ filing. "
    "A dollar on this page is a figure the cited schedule states."
)


def _ascii(text: str) -> str:
    return (
        (text or "")
        .replace("\u2014", "-")
        .replace("\u2013", "-")
        .replace("\u2019", "'")
        .replace("\u201c", '"')
        .replace("\u201d", '"')
        .replace("\u2022", "-")
        .encode("latin-1", "replace")
        .decode("latin-1")
    )


def _fmt_pct(v: Any) -> Optional[str]:
    if v is None:
        return None
    try:
        return f"{float(v):.1f}".rstrip("0").rstrip(".")
    except (TypeError, ValueError):
        return None


def _badge(
    pdf: FPDF,
    label: str,
    *,
    fg: Tuple[int, int, int],
    bg: Tuple[int, int, int],
    x: float,
    y: float,
) -> float:
    pdf.set_font("Helvetica", "B", 7)
    w = pdf.get_string_width(_ascii(label)) + 4
    pdf.set_fill_color(*bg)
    pdf.set_text_color(*fg)
    pdf.set_xy(x, y)
    pdf.cell(w, 5, _ascii(label), fill=True, align="C")
    return w


_STATE_ABBR = {
    "texas": "tx",
    "arizona": "az",
    "georgia": "ga",
    "virginia": "va",
    "ohio": "oh",
    "oregon": "or",
    "illinois": "il",
}


def _norm_state(state: str) -> str:
    s = (state or "").strip().lower().replace(".", "")
    return _STATE_ABBR.get(s, s)


def _existing_city_page_url(city: str, state: str) -> str:
    """Absolute city permit-fee URL only when that city page already exists."""
    try:
        from passive_campaign import _slug_city, metro_by_slug
    except Exception:
        return ""
    slug = _slug_city(city or "")
    row = metro_by_slug(slug) if slug else None
    if not isinstance(row, dict):
        return ""
    if not _norm_state(state) or _norm_state(state) != _norm_state(str(row.get("state") or "")):
        return ""
    path = str(row.get("path") or "")
    if not path.startswith("/") or path == "/permit-fees" or not path.endswith("-permit-fees"):
        return ""
    return f"{APP_URL}{path}"


def _forward_share_url(data: Dict[str, Any], share_url: Optional[str]) -> str:
    try:
        from research_store import resolve_forward_share_url

        resolved = (resolve_forward_share_url(data, share_url=share_url) or "").strip()
    except Exception:
        resolved = (share_url or "").strip()
        if "utm_source=bid_receipt" in resolved or "/r/" not in resolved:
            resolved = ""
    bare = resolved.split("?", 1)[0].split("#", 1)[0].rstrip("/")
    if bare in {APP_URL, "https://app.regguardagent.com", "http://app.regguardagent.com"}:
        return ""
    return resolved


def _paint_share_line(pdf: FPDF, text: str, url: str) -> None:
    """Print the full URL. The link annotation targets that URL, never a clipped copy."""
    from pdf_stamp_helpers import paint_linked_block

    pdf.set_x(MARGIN)
    pdf.set_font("Helvetica", "", 7)
    pdf.set_text_color(*EMERALD)
    shown = _ascii(text)
    if url:
        paint_linked_block(pdf, shown, url, width=CONTENT_W, line_h=3.2)
    else:
        pdf.set_text_color(*DIM)
        pdf.multi_cell(CONTENT_W, 3.2, shown)


def _soft_cut(text: str, limit: int) -> str:
    """Truncate on a word boundary — never mid-word. ASCII ellipsis only (Helvetica)."""
    t = _ascii(str(text or "")).strip()
    if limit <= 0 or len(t) <= limit:
        return t
    cut = t[:limit].rstrip()
    if " " in cut:
        cut = cut.rsplit(" ", 1)[0].rstrip(".,;:")
    # Use "..." not "…" — latin-1 replace turns U+2026 into "?" (awkward "the?")
    return (cut + "...") if cut else _ascii(t[:limit])


def _ensure_space(pdf: "BidRiskReceiptPDF", need_mm: float = 28.0) -> bool:
    """
    True if there is room for need_mm on this page.
    Bid Risk Receipt is a hard 1-pager — never start a continuation page.
    """
    floor = PAGE_H - 22
    return pdf.get_y() + need_mm <= floor


def _clock_lines(data: Dict[str, Any]) -> list:
    """Normalize parallel clock rows; drop blanks (never print '- : ')."""
    raw = ((data.get("parallel_clocks") or {}).get("clocks")) or []
    out = []
    for c in raw:
        if not isinstance(c, dict):
            continue
        label = str(
            c.get("label") or c.get("name") or c.get("track") or c.get("clock") or ""
        ).strip()
        status = str(
            c.get("status") or c.get("detail") or c.get("note") or c.get("owner") or ""
        ).strip()
        if not label and not status:
            continue
        if not label:
            label = "Parallel clock"
        out.append((label, status))
    return out[:3]


def _top_risk_flags(data: Dict[str, Any], killers: list) -> list:
    """Surface up to 3 forwardable flags — killers, then stamp drivers, then gotchas."""
    flags: list = []
    seen = set()

    def _add(priority: str, title: str, detail: str, source_url: str = "", verified: Any = None) -> None:
        t = (title or "").strip()
        if not t:
            return
        key = t.lower()
        if key in seen:
            return
        seen.add(key)
        flags.append(
            {
                "priority": (priority or "NOTE").upper().replace("FAIL", "CRITICAL"),
                "title": t,
                "detail": detail or "",
                "source_url": source_url or "",
                "verified": verified,
            }
        )

    for k in killers or []:
        if not isinstance(k, dict):
            continue
        _add(
            str(k.get("priority") or "NOTE"),
            str(k.get("title") or k.get("label") or ""),
            str(k.get("detail") or ""),
            str(k.get("source_url") or ""),
            k.get("verified"),
        )
        if len(flags) >= 3:
            return flags[:3]

    rg = data.get("regguard_stamp") if isinstance(data.get("regguard_stamp"), dict) else {}
    for d in (rg.get("drivers") or []):
        if not isinstance(d, dict):
            continue
        _add(
            str(d.get("severity") or "HIGH"),
            str(d.get("label") or d.get("title") or ""),
            str(d.get("detail") or ""),
            str(d.get("source_url") or ""),
        )
        if len(flags) >= 3:
            return flags[:3]

    for g in ((data.get("gotcha_watchlist") or {}).get("items")) or []:
        if not isinstance(g, dict):
            continue
        _add(
            str(g.get("priority") or "HIGH"),
            str(g.get("title") or ""),
            str(g.get("detail") or ""),
            str(g.get("source_url") or ""),
            bool(g.get("source_url")),
        )
        if len(flags) >= 3:
            return flags[:3]
    return flags[:3]


def _stamp_is_stale(rg: Dict[str, Any]) -> bool:
    if rg.get("is_stale"):
        return True
    valid = str(rg.get("valid_until") or "").strip()
    if not valid:
        return False
    try:
        from datetime import timezone

        raw = valid.replace("Z", "+00:00")
        dt = datetime.fromisoformat(raw)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt < datetime.now(timezone.utc)
    except Exception:
        return False


def _receipt_product_face(data: Dict[str, Any], free_preview: bool) -> tuple:
    """Kicker, document label, lede, footer — match the tier that paid for this page."""
    if free_preview:
        return (
            "FREE LOOKUPS PREVIEW",
            "BID RISK RECEIPT - FREE PREVIEW",
            "Bid-or-walk preview only - the punch the GC keeps stays locked until Estimator.",
            "FREE PREVIEW - Estimator / Permit Runner ($79/mo) puts that punch on a Receipt. No percent unless a schedule states it.",
        )
    depth = str(data.get("research_depth") or "").strip().lower()
    tier = str(data.get("depth_tier") or "").strip().lower()
    access = str(data.get("access_tier") or "").strip().lower()
    if data.get("ic_package") is True or depth in ("ic", "ic_full") or tier == "ic_full":
        return (
            "IC DILIGENCE - DECISION MEMO",
            "DECISION MEMO - IC DILIGENCE BUNDLE",
            "1-page HOLD/CLEAR memo for this site. Planning aid - not a quote, filing, or interconnection study.",
            "IC DILIGENCE BUNDLE - this memo, plus boardroom PDF, counsel Word, and Excel.",
        )
    if depth.startswith("pro") or tier.startswith("pro") or access == "contractor_pro":
        return (
            "CONTRACTOR PRO - FORWARDABLE RECEIPT",
            "BID RISK RECEIPT - CONTRACTOR PRO",
            "Forward this Receipt. City Pack, fee CSV, and bid packet are the rest of the Pro desk.",
            "CONTRACTOR PRO - Receipt plus City Pack, fee CSV, and bid packet.",
        )
    return (
        "ESTIMATOR / PERMIT RUNNER - FORWARDABLE",
        "BID RISK RECEIPT - ESTIMATOR HABIT",
        "Full Bid Risk Receipt habit - forward to GC / owner / client before bid.",
        "ESTIMATOR HABIT - forward this Receipt. Contractor Pro adds City Pack, punch/fee CSV, and bid packet.",
    )


class BidRiskReceiptPDF(FPDF):
    def __init__(self) -> None:
        super().__init__(format="Letter", unit="mm")
        # Hard 1-page stamp — Pricing promises a one-page HOLD/CLEAR memo
        self.set_auto_page_break(auto=False, margin=16)

    def header(self) -> None:
        self.set_fill_color(*BG)
        self.rect(0, 0, PAGE_W, PAGE_H, "F")

    def footer(self) -> None:
        if getattr(self, "_buyer_memo", False):
            self.set_y(-10)
            self.set_font("Helvetica", "", 7)
            self.set_text_color(*DIM)
            self.cell(0, 4, _ascii(getattr(self, "_buyer_footer", "")), align="C")
            return
        self.set_y(-12 if getattr(self, "_free_preview", False) else -14)
        self.set_font("Helvetica", "I", 6.5)
        self.set_text_color(*DIM)
        page = f" — {self.page_no()}" if self.page_no() > 1 else ""
        if getattr(self, "_free_preview", False):
            foot = "FREE PREVIEW - contingency stays locked. Not a quote, a permit total, or a filing."
        elif getattr(self, "_estimator_habit", False):
            foot = "Not a quote, a permit total, or a filing."
        else:
            foot = CYA
        self.multi_cell(0, 3.2, _ascii(foot + page), align="C")


def _write_buyer_memo(data: Dict[str, Any], output_path: Optional[str]) -> str:
    """One page: address, HOLD or CLEAR, the sentence, the fee line or the sequence, three desks."""
    from pdf_stamp_helpers import paint_linked_block
    from ic_buyer_brief import schedule_usd, stated_schedule_amount, three_desks

    pi = data.get("project_info") or {}
    address = _ascii(str(pi.get("address") or "Site"))
    city = _ascii(str(pi.get("city") or ""))
    state = _ascii(str(pi.get("state") or ""))
    zip_code = _ascii(str(pi.get("zip") or ""))
    site = f"{address}, {city}, {state} {zip_code}".strip()
    pdf = BidRiskReceiptPDF()
    pdf._buyer_memo = True
    pdf._buyer_footer = "Calls are open."
    pdf.add_page()
    pdf.set_margins(MARGIN, 10, MARGIN)
    pdf.set_y(10)
    pdf.set_x(MARGIN)
    pdf.set_font("Helvetica", "B", 12)
    pdf.set_text_color(*WHITE)
    pdf.multi_cell(CONTENT_W, 5, _ascii(site))

    grade = str((data.get("regguard_stamp") or {}).get("grade") or "").upper()
    if grade in ("CLEAR", "PASS"):
        display = "CLEAR"
    else:
        display = "HOLD"
    pdf.set_x(MARGIN)
    pdf.set_font("Helvetica", "B", 13)
    pdf.set_text_color(*EMERALD_SOFT if display == "CLEAR" else AMBER)
    pdf.cell(CONTENT_W, 6, f"REGGUARD STAMP: {display}", ln=1)
    sentence = str(
        (data.get("regguard_stamp") or {}).get("plain")
        or (data.get("regguard_stamp") or {}).get("headline")
        or data.get("buyer_headline")
        or ""
    ).strip()
    if display == "CLEAR":
        sentence = (
            "No Critical local killers on the current pack. "
            "No schedule states a contingency percent for this address."
        )
    elif not sentence:
        sentence = "HOLD until the fee line or the inspection sequence on the cited page is in the file."
    pdf.set_x(MARGIN)
    pdf.set_font("Helvetica", "", 8)
    pdf.set_text_color(*WHITE)
    pdf.multi_cell(CONTENT_W, 3.5, _ascii(sentence))

    def _page(url: str) -> None:
        clean = _https_url(url)
        if not clean:
            return
        pdf.set_x(MARGIN)
        pdf.set_font("Helvetica", "", 7)
        pdf.set_text_color(*EMERALD)
        paint_linked_block(pdf, _ascii(clean), clean, width=CONTENT_W, line_h=3.1)

    stated_rows = []
    blank_rows = []
    for row in ((data.get("fee_card") or {}).get("fees") or []):
        if not isinstance(row, dict):
            continue
        if stated_schedule_amount(row) is not None:
            stated_rows.append(row)
        else:
            blank_rows.append(row)
    pdf.ln(1)
    if stated_rows:
        for row in stated_rows:
            amount = stated_schedule_amount(row)
            pdf.set_x(MARGIN)
            pdf.set_font("Helvetica", "B", 8)
            pdf.set_text_color(*WHITE)
            pdf.multi_cell(
                CONTENT_W,
                3.4,
                _ascii(f"{row.get('label') or 'Fee'} — {schedule_usd(amount)}"),
            )
            _page(str(row.get("source_url") or ""))
    else:
        from habit_ladder_shape import estimator_forward_punch

        punch = (estimator_forward_punch(data) or [{}])[0] or {}
        sequence = str(punch.get("task") or "")
        page = str(punch.get("source_url") or "")
        if not sequence:
            steps = ((data.get("inspection_sequence_card") or {}).get("steps") or [])
            sequence = str(steps[0] if steps else "") or "No fee line is on the cited page."
            page = str((data.get("ahj_card") or {}).get("fees_url") or (data.get("ahj_card") or {}).get("portal_url") or "")
        pdf.set_x(MARGIN)
        pdf.set_font("Helvetica", "B", 8)
        pdf.set_text_color(*WHITE)
        pdf.multi_cell(CONTENT_W, 3.4, _ascii(sequence))
        _page(page)
    for row in blank_rows:
        label = str(row.get("label") or "Fee")
        pdf.set_x(MARGIN)
        pdf.set_font("Helvetica", "", 8)
        pdf.set_text_color(*MUTED)
        pdf.multi_cell(CONTENT_W, 3.3, _ascii(f"{label} — confirm-on-schedule"))

    for desk in three_desks(data):
        pdf.set_x(MARGIN)
        pdf.set_font("Helvetica", "B", 8)
        pdf.set_text_color(*WHITE)
        pdf.multi_cell(CONTENT_W, 3.4, _ascii(desk))

    if not output_path:
        out_dir = Path(os.getenv("REGGUARD_DATA_DIR") or "/tmp/regguard_data") / "bid_receipts"
        out_dir.mkdir(parents=True, exist_ok=True)
        safe = "".join(ch if ch.isalnum() else "_" for ch in address)[:40]
        output_path = str(out_dir / f"bid_receipt_{safe}_{datetime.utcnow().strftime('%Y%m%d%H%M%S')}.pdf")
    pdf.output(output_path)
    return output_path


def _address_line(data: Dict[str, Any]) -> str:
    pi = data.get("project_info") if isinstance(data.get("project_info"), dict) else {}
    street = str(pi.get("address") or "Site").strip()
    city = str(pi.get("city") or "").strip()
    state = str(pi.get("state") or "").strip()
    zip_code = str(pi.get("zip") or pi.get("zip_code") or "").strip()
    place = ", ".join(part for part in (city, state) if part)
    if zip_code:
        place = f"{place} {zip_code}".strip()
    if street and place:
        return f"{street}, {place}"
    return street or place or "Site"


def _schedule_url(url: str) -> str:
    """A fee-schedule link is a PDF or an ordinance. A department homepage is not."""
    clean = str(url or "").strip()
    if not clean.startswith("https://"):
        return ""
    from schedule_transcribe import _is_homepage

    if _is_homepage(clean):
        return ""
    low = clean.lower().split("?", 1)[0]
    last = low.rstrip("/").rsplit("/", 1)[-1]
    # A department "/fees" page is not the schedule. A hosted fee PDF may omit ".pdf".
    if last in ("fee", "fees", "pdd", ""):
        return ""
    if low.endswith(".pdf") or "ordinance" in low or "/api/assets/" in low or "fee" in last:
        return clean
    return ""


def _https_url(url: str) -> str:
    clean = str(url or "").strip()
    return clean if clean.startswith("https://") else ""


def _finder_url(data: Dict[str, Any], job: str) -> str:
    finder = data.get("site_finder") if isinstance(data.get("site_finder"), dict) else {}
    for row in finder.get("rows") or []:
        if not isinstance(row, dict) or row.get("job") != job:
            continue
        if str(row.get("status") or "").lower() == "unverified":
            return ""
        return _https_url(row.get("url") or "")
    return ""


def _habit_links(data: Dict[str, Any]) -> Dict[str, str]:
    """Portal, fee schedule, and apply. Beachhead briefs stay in charge."""
    try:
        from ic_buyer_brief import apply_cited_desk_links

        data = apply_cited_desk_links(data)
    except Exception:
        pass
    ahj = data.get("ahj_card") if isinstance(data.get("ahj_card"), dict) else {}
    fee = ""
    for candidate in (
        _finder_url(data, "fee_schedule"),
        _finder_url(data, "ordinance"),
        str(ahj.get("fees_url") or ""),
    ):
        fee = _schedule_url(candidate)
        if fee:
            break
    portal = _https_url(ahj.get("portal_url"))
    apply_url = _https_url(ahj.get("apply_url")) or _finder_url(data, "permit_application")
    return {"portal": portal, "fees": fee, "apply": apply_url}


def _habit_punch(data: Dict[str, Any]) -> Dict[str, str]:
    """One sequence. Unverified omits the URL. A homepage is not the source."""
    from habit_ladder_shape import estimator_forward_punch
    from ic_buyer_brief import note_without_unstated_dollars

    row = estimator_forward_punch(data)[0]
    task = note_without_unstated_dollars(str(row.get("task") or "")).strip()
    url = _https_url(row.get("source_url") or "")
    sourced = row.get("verified") is True and bool(url)
    if not sourced:
        if not task or "$" in str(row.get("task") or ""):
            pi = data.get("project_info") if isinstance(data.get("project_info"), dict) else {}
            place = ", ".join(
                part for part in (str(pi.get("city") or "").strip(), str(pi.get("state") or "").strip()) if part
            ) or "this address"
            task = f"No permit sequence is on file for {place}"
        return {"task": task, "badge": "Unverified", "url": ""}
    return {"task": task, "badge": "Source", "url": url}


def _stamp_for_free(data: Dict[str, Any]) -> tuple:
    from pdf_stamp_helpers import stamp_display_grade, stamp_plain_text
    from regguard_stamp import apply_regguard_stamp

    stamped = apply_regguard_stamp(dict(data))
    rg = stamped.get("regguard_stamp") if isinstance(stamped.get("regguard_stamp"), dict) else {}
    display = stamp_display_grade(rg.get("grade") or data.get("stamp_grade"))
    if display not in ("HOLD", "CAUTION", "CLEAR"):
        display = "HOLD"
    if display == "CLEAR":
        body = (
            "No Critical local killers on the current pack. "
            "No schedule states a contingency percent for this address."
        )
    else:
        body = stamp_plain_text(rg, grade=display)
        if "$" in body:
            body = stamp_plain_text({"grade": display}, grade=display)
    return display, body


def _write_habit_receipt(
    data: Dict[str, Any],
    output_path: Optional[str],
    *,
    free_preview: bool,
    share_url: str = "",
) -> str:
    """Free and Estimator share one outline. No extra section."""
    from habit_ladder_shape import ESTIMATOR_CONTINGENCY_LINE, FREE_CONTINGENCY_LOCK

    pi = data.get("project_info") if isinstance(data.get("project_info"), dict) else {}
    address = _ascii(str(pi.get("address") or "Site"))
    title = (
        f"{_address_line(data)} - BID RISK RECEIPT - "
        + ("FREE PREVIEW" if free_preview else "ESTIMATOR HABIT")
    )
    pdf = BidRiskReceiptPDF()
    pdf._free_preview = free_preview
    pdf._estimator_habit = not free_preview
    try:
        pdf.set_title(_ascii(title)[:120])
        pdf.set_author("Reg Guard")
    except Exception:
        pass
    pdf.add_page()
    pdf.set_margins(MARGIN, MARGIN, MARGIN)
    pdf.set_y(14)
    pdf.set_x(MARGIN)
    pdf.set_font("Helvetica", "B", 11)
    pdf.set_text_color(*WHITE)
    pdf.multi_cell(CONTENT_W, 5, _ascii(title))
    pdf.ln(2)

    if free_preview:
        grade, body = _stamp_for_free(data)
        pdf.set_x(MARGIN)
        pdf.set_font("Helvetica", "B", 13)
        pdf.set_text_color(*(EMERALD_SOFT if grade == "CLEAR" else AMBER))
        pdf.cell(CONTENT_W, 6, _ascii(f"REGGUARD STAMP: {grade}"), ln=1)
        pdf.set_x(MARGIN)
        pdf.set_font("Helvetica", "", 9)
        pdf.set_text_color(*WHITE)
        pdf.multi_cell(CONTENT_W, 4.2, _ascii(body))
        pdf.ln(2)
        pdf.set_x(MARGIN)
        pdf.set_font("Helvetica", "B", 10)
        pdf.set_text_color(*AMBER_SOFT)
        pdf.multi_cell(CONTENT_W, 4.6, _ascii(FREE_CONTINGENCY_LOCK))
    else:
        links = _habit_links(dict(data))
        pdf.set_x(MARGIN)
        pdf.set_font("Helvetica", "B", 10)
        pdf.set_text_color(*EMERALD)
        pdf.cell(CONTENT_W, 5, "AHJ LINKS", ln=1)
        pdf.set_font("Helvetica", "", 8)
        pdf.set_text_color(*WHITE)
        for label, url in (
            ("Portal", links["portal"]),
            ("Fee schedule", links["fees"]),
            ("Apply", links["apply"]),
        ):
            if not url:
                continue
            pdf.set_x(MARGIN)
            pdf.multi_cell(CONTENT_W, 3.6, _ascii(f"{label}: {url}"))
        pdf.ln(2)
        pdf.set_x(MARGIN)
        pdf.set_font("Helvetica", "B", 10)
        pdf.set_text_color(*WHITE)
        pdf.multi_cell(CONTENT_W, 4.6, _ascii(ESTIMATOR_CONTINGENCY_LINE))

    punch = _habit_punch(data)
    pdf.ln(2)
    pdf.set_x(MARGIN)
    pdf.set_font("Helvetica", "B", 9)
    pdf.set_text_color(*WHITE)
    pdf.multi_cell(CONTENT_W, 4.2, _ascii(punch["task"]))
    pdf.set_x(MARGIN)
    pdf.set_font("Helvetica", "", 9)
    pdf.set_text_color(*EMERALD if punch["badge"] == "Source" else AMBER_SOFT)
    who = f"Permit runner · Before bid · {punch['badge']}" if not free_preview else punch["badge"]
    pdf.multi_cell(CONTENT_W, 4.2, _ascii(who))
    if punch["url"]:
        pdf.set_x(MARGIN)
        pdf.set_font("Helvetica", "", 8)
        pdf.set_text_color(*EMERALD)
        pdf.multi_cell(CONTENT_W, 3.6, _ascii(punch["url"]))
    if free_preview:
        pdf.ln(1)
        pdf.set_x(MARGIN)
        pdf.set_font("Helvetica", "B", 9)
        pdf.set_text_color(*AMBER)
        pdf.cell(CONTENT_W, 5, "LOCKED", ln=1)

    share = (share_url or "").strip()
    if share:
        prefix = "Text this preview: " if free_preview else "Full shareable report: "
        pdf.ln(1)
        _paint_share_line(pdf, f"{prefix}{share}", share)
    city_url = _existing_city_page_url(str(pi.get("city") or ""), str(pi.get("state") or ""))
    if city_url:
        pdf.ln(0.4)
        _paint_share_line(pdf, city_url, city_url)

    if not output_path:
        out_dir = Path(os.getenv("REGGUARD_DATA_DIR") or "/tmp/regguard_data") / "bid_receipts"
        out_dir.mkdir(parents=True, exist_ok=True)
        safe = "".join(ch if ch.isalnum() else "_" for ch in address)[:40]
        output_path = str(out_dir / f"bid_receipt_{safe}_{datetime.utcnow().strftime('%Y%m%d%H%M%S')}.pdf")
    pdf.output(output_path)
    return output_path


def generate_bid_risk_receipt_pdf(
    analysis_data: Dict[str, Any],
    output_path: Optional[str] = None,
    *,
    generated_for: Optional[str] = None,
    share_url: Optional[str] = None,
) -> str:
    """Write a branded 1-page forwardable Bid Risk Receipt; return path."""
    data = dict(analysis_data or {})
    if data.get("ic_buyer_brief") or data.get("ic_decision_memo"):
        return _write_buyer_memo(data, output_path)
    from habit_ladder_shape import is_free_preview_receipt
    from honesty import fee_dollars_unlocked

    resolved = _forward_share_url(data, share_url)
    if is_free_preview_receipt(data) or not fee_dollars_unlocked(data):
        return _write_habit_receipt(
            data,
            output_path,
            free_preview=is_free_preview_receipt(data),
            share_url=resolved,
        )
    band = data.get("contingency_band") or {}
    if (
        not band
        or band.get("pct_low") is None
        or band.get("pct_high") is None
        or not data.get("margin_killers")
        or not data.get("ahj_card")
    ):
        from arbitrage_enrichment import enrich_analysis_with_arbitrage

        data = enrich_analysis_with_arbitrage(data)

    pi = data.get("project_info") or {}
    address = _ascii(str(pi.get("address") or "Site"))
    city = _ascii(str(pi.get("city") or ""))
    state = _ascii(str(pi.get("state") or ""))
    zip_code = _ascii(str(pi.get("zip") or ""))
    who = _ascii((generated_for or "").strip() or "Estimator")
    if resolved:
        cta_line = f"Full shareable report: {resolved}"
    else:
        cta_line = "Full shareable report: unavailable — re-open results in Reg Guard (do not use homepage link)."

    killers = data.get("margin_killers")
    if not isinstance(killers, list) or not killers:
        killers = build_margin_killers(data, limit=3)

    band = data.get("contingency_band") or {}
    ahj = data.get("ahj_card") or {}
    dc = data.get("dc_positioning") or {}

    low_s = _fmt_pct(band.get("pct_low"))
    mid_s = _fmt_pct(band.get("pct_mid"))
    high_s = _fmt_pct(band.get("pct_high"))

    from artifact_naming import document_display_title, site_line_from_analysis
    from habit_ladder_shape import is_free_preview_receipt

    free_preview = is_free_preview_receipt(data)
    from honesty import fee_dollars_unlocked

    estimator = not free_preview and not fee_dollars_unlocked(data)
    site_line = site_line_from_analysis(data)
    kicker, receipt_label, lede, footer_product = _receipt_product_face(data, free_preview)
    doc_title = document_display_title(site_line, receipt_label)
    if free_preview:
        if resolved:
            cta_line = f"Text this preview: {resolved}"
        else:
            cta_line = "Text this preview. Contingency and the other punch lines stay on Estimator."

    pdf = BidRiskReceiptPDF()
    pdf._free_preview = free_preview
    pdf._estimator_habit = estimator
    try:
        pdf.set_title(_ascii(doc_title)[:120])
        pdf.set_author("Reg Guard")
    except Exception:
        pass
    pdf.add_page()
    pdf.set_margins(MARGIN, MARGIN, MARGIN)
    pdf.set_y(8)

    # Brand bar — amber for Free preview, emerald for Estimator habit
    pdf.set_fill_color(*(AMBER if free_preview else EMERALD))
    pdf.rect(0, 0, PAGE_W, 3.2, "F")

    pdf.set_x(MARGIN)
    pdf.set_font("Helvetica", "B", 11)
    pdf.set_text_color(*(AMBER_SOFT if free_preview else EMERALD_SOFT))
    pdf.cell(
        CONTENT_W,
        6,
        kicker,
        ln=1,
    )
    pdf.set_x(MARGIN)
    pdf.set_font("Helvetica", "B", 9)
    pdf.set_text_color(*WHITE)
    pdf.multi_cell(CONTENT_W, 4, _ascii(doc_title))
    pdf.set_x(MARGIN)
    pdf.set_font("Helvetica", "", 8)
    pdf.set_text_color(*MUTED)
    pdf.multi_cell(
        CONTENT_W,
        3.5,
        _ascii(
            lede
        ),
    )
    pdf.set_x(MARGIN)
    pdf.set_font("Helvetica", "B", 7)
    pdf.set_text_color(*AMBER)
    pdf.multi_cell(
        CONTENT_W,
        3.2,
            _ascii(
                "SCREENING MEMO - not an interconnection study, Phase I ESA, geotech, or AHJ approval."
            ),
    )
    pdf.ln(1)

    # HOLD/CLEAR stamp up front (counsel density) — never print FAIL
    from pdf_stamp_helpers import (
        citation_badge_and_url,
        stamp_display_grade,
        stamp_plain_text,
    )

    rg = data.get("regguard_stamp") if isinstance(data.get("regguard_stamp"), dict) else {}
    if not rg.get("grade"):
        try:
            from regguard_stamp import apply_regguard_stamp

            data = apply_regguard_stamp(dict(data))
            rg = data.get("regguard_stamp") or {}
        except Exception:
            pass
    grade = str(rg.get("grade") or data.get("stamp_grade") or "").upper()
    display = stamp_display_grade(grade)
    if display and display not in ("—", "-", ""):
        pdf.set_x(MARGIN)
        pdf.set_font("Helvetica", "B", 14)
        stamp_color = AMBER if display == "HOLD" else (AMBER_SOFT if display == "CAUTION" else EMERALD_SOFT)
        pdf.set_text_color(*stamp_color)
        pdf.cell(CONTENT_W, 6, _ascii(f"REGGUARD STAMP: {display}"), ln=1)
    else:
        display = ""
    if _stamp_is_stale(rg):
        pdf.set_x(MARGIN)
        pdf.set_font("Helvetica", "B", 8)
        pdf.set_text_color(*AMBER)
        pdf.multi_cell(
            CONTENT_W,
            3.5,
            _ascii(
                "STALE STAMP — valid_until has passed. Re-run this address before "
                "forwarding or locking a number."
            ),
        )
    plain = stamp_plain_text(rg, grade=grade)
    if plain:
        pdf.set_x(MARGIN)
        pdf.set_font("Helvetica", "", 7)
        pdf.set_text_color(*DIM)
        pdf.multi_cell(CONTENT_W, 3.2, _ascii(_soft_cut(plain, 200)))
    # AHJ portal / fee schedule / Accela — citeable links above the fold
    fees_u = str(ahj.get("fees_url") or "").strip()
    portal_u = str(ahj.get("portal_url") or "").strip()
    apply_u = str(ahj.get("apply_url") or "").strip()
    # Prefer ultralocal fee PDF when present
    ultra = data.get("ultralocal_scout") if isinstance(data.get("ultralocal_scout"), dict) else {}
    for pg in ultra.get("confirmed_pages") or []:
        if not isinstance(pg, dict):
            continue
        title = str(pg.get("title") or "").lower()
        url = str(pg.get("url") or "").strip()
        if "fee" in title and url.startswith("http"):
            fees_u = url
            break
    if free_preview:
        portal_u = fees_u = apply_u = ""
    if portal_u or fees_u or apply_u:
        pdf.set_x(MARGIN)
        pdf.set_font("Helvetica", "B", 8)
        pdf.set_text_color(*EMERALD)
        pdf.cell(CONTENT_W, 4, "AHJ LINKS", ln=1)
        pdf.set_font("Helvetica", "", 7)
        pdf.set_text_color(*MUTED)
        for kind, url in (("Portal", portal_u), ("Fee schedule", fees_u), ("Apply", apply_u)):
            if not url:
                continue
            pdf.set_x(MARGIN)
            from pdf_stamp_helpers import paint_linked_block

            shown = url
            paint_linked_block(
                pdf,
                _ascii(f"{kind}: {shown}"),
                url,
                width=CONTENT_W,
                line_h=3.0,
            )
    pdf.ln(1)

    # Site card
    y0 = pdf.get_y()
    pdf.set_fill_color(*CARD)
    pdf.set_draw_color(*EMERALD)
    pdf.rect(MARGIN, y0, CONTENT_W, 22, "DF")
    pdf.set_xy(MARGIN + 4, y0 + 2.5)
    pdf.set_font("Helvetica", "B", 8)
    pdf.set_text_color(*EMERALD)
    pdf.cell(CONTENT_W - 8, 4, "THIS SITE", ln=1)
    pdf.set_x(MARGIN + 4)
    pdf.set_font("Helvetica", "B", 13)
    pdf.set_text_color(*WHITE)
    pdf.cell(CONTENT_W - 8, 6, address[:88], ln=1)
    pdf.set_x(MARGIN + 4)
    pdf.set_font("Helvetica", "", 9)
    pdf.set_text_color(*MUTED)
    pdf.cell(CONTENT_W - 8, 4, f"{city}, {state} {zip_code}".strip(), ln=1)
    pdf.set_x(MARGIN + 4)
    pdf.set_font("Helvetica", "B", 8)
    pdf.set_text_color(*WHITE)
    pdf.cell(
        CONTENT_W - 8,
        4,
        _ascii(f"AHJ: {str(ahj.get('name') or 'Local AHJ')}"),
        ln=1,
    )
    identity = data.get("ahj_identity") or {}
    if identity.get("conflict") and identity.get("note"):
        pdf.set_x(MARGIN + 4)
        pdf.set_font("Helvetica", "", 7)
        pdf.set_text_color(*AMBER)
        pdf.multi_cell(CONTENT_W - 8, 3.2, _ascii(str(identity.get("note"))[:160]))
    pdf.set_y(y0 + 24)

    # Portal/fees already printed under AHJ LINKS — only show pack verified here
    verified = str(ahj.get("last_verified") or "").strip()
    if verified:
        pdf.set_x(MARGIN)
        pdf.set_font("Helvetica", "B", 7)
        pdf.set_text_color(*EMERALD)
        pdf.cell(CONTENT_W, 3.5, _ascii(f"Pack last verified: {verified}"), ln=1)
    if dc.get("headline") and _ensure_space(pdf, 18):
        clock_lines = _clock_lines(data)
        pdf.set_x(MARGIN)
        pdf.set_font("Helvetica", "B", 8)
        pdf.set_text_color(*EMERALD)
        pdf.cell(CONTENT_W, 4, _ascii("DATA CENTER - PARALLEL CLOCKS"), ln=1)
        pdf.set_font("Helvetica", "", 7)
        pdf.set_text_color(*DIM)
        if clock_lines:
            for label, status in clock_lines:
                if not _ensure_space(pdf, 8):
                    break
                pdf.set_x(MARGIN)
                line = f"- {_soft_cut(label, 40)}"
                if status:
                    line += f": {_soft_cut(status, 52)}"
                pdf.multi_cell(CONTENT_W, 3.0, _ascii(line))
        else:
            pdf.set_x(MARGIN)
            pdf.multi_cell(
                CONTENT_W,
                3.2,
                _ascii("AHJ + utility often run on parallel clocks (not an interconnect study)."),
            )
    pdf.ln(1.5)

    # BIG contingency — Free preview keeps the band locked; Estimator unlocks it.
    pdf.set_x(MARGIN)
    pdf.set_font("Helvetica", "B", 9)
    pdf.set_text_color(*(AMBER if free_preview else EMERALD))
    pdf.cell(
        CONTENT_W,
        5,
        (
            "CONTINGENCY (locked on Free)"
            if free_preview
            else "CONTINGENCY"
            if estimator
            else "CONTINGENCY (screenshot this)"
        ),
        ln=1,
    )

    y1 = pdf.get_y()
    pdf.set_fill_color(*CARD)
    pdf.set_draw_color(*(AMBER if free_preview else EMERALD))
    pdf.rect(MARGIN, y1, CONTENT_W, 26 if free_preview else 24, "DF")
    pdf.set_xy(MARGIN + 4, y1 + 3)
    if free_preview:
        pdf.set_font("Helvetica", "B", 11)
        pdf.set_text_color(*AMBER_SOFT)
        pdf.multi_cell(
            CONTENT_W - 8,
            4.5,
            _ascii(
                "Hidden on Free. Estimator ($79/mo) puts the punch on a Receipt the GC can keep."
            ),
        )
    elif low_s or estimator or not free_preview:
        from habit_ladder_shape import ESTIMATOR_CONTINGENCY_LINE

        pdf.set_font("Helvetica", "B", 11)
        pdf.set_text_color(*WHITE)
        pdf.multi_cell(CONTENT_W - 8, 4.6, _ascii(ESTIMATOR_CONTINGENCY_LINE))
        pdf.set_x(MARGIN + 4)
        pdf.set_font("Helvetica", "", 8)
        pdf.set_text_color(*MUTED)
        pdf.multi_cell(CONTENT_W - 8, 4, _ascii("Unverified. Forward the punch below."))
    elif low_s and high_s:
        pdf.set_font("Helvetica", "B", 26)
        pdf.set_text_color(*EMERALD_SOFT)
        pdf.cell(CONTENT_W - 8, 11, f"+{low_s}%  to  +{high_s}%", ln=1)
        pdf.set_x(MARGIN + 4)
        pdf.set_font("Helvetica", "B", 10)
        pdf.set_text_color(*EMERALD)
        pdf.cell(
            CONTENT_W - 8,
            5,
            _ascii(f"mid {mid_s}%   |   planning aid - NOT a quote"),
            ln=1,
        )
    else:
        pdf.set_font("Helvetica", "B", 11)
        pdf.set_text_color(*AMBER_SOFT)
        pdf.multi_cell(
            CONTENT_W - 8,
            5,
            _ascii("Set contingency after confirming Critical/High items with AHJ."),
        )
    pdf.set_y(y1 + (28 if free_preview else 26))

    # Prefer citeable AHJ fee table over polluted fee_card budget rows
    if not free_preview and not estimator:
        from ic_buyer_brief import apply_cited_schedule_fees

        data = apply_cited_schedule_fees(data)
    fee_rows = []
    ahj_block = data.get("ahj") if isinstance(data.get("ahj"), dict) else {}
    if isinstance(ahj_block.get("ahj_fee_table"), list) and ahj_block.get("ahj_fee_table"):
        fee_rows = ahj_block["ahj_fee_table"]
    else:
        fc = data.get("fee_card") or {}
        if isinstance(fc.get("fees"), list) and fc.get("fees"):
            fee_rows = [
                r
                for r in fc["fees"]
                if isinstance(r, dict)
                and not str(r.get("label") or r.get("name") or "").lower().startswith("budget ")
            ]
        if not fee_rows:
            lp_fees = (data.get("local_pack") or {}).get("fees")
            if isinstance(lp_fees, list):
                fee_rows = lp_fees
    if fee_rows and not free_preview and not estimator:
        pdf.set_x(MARGIN)
        pdf.set_font("Helvetica", "B", 9)
        pdf.set_text_color(*AMBER)
        pdf.cell(CONTENT_W, 5, "FEE TYPES (permit vs tap vs impact)", ln=1)
        pdf.set_x(MARGIN)
        pdf.set_font("Helvetica", "", 7)
        pdf.set_text_color(*DIM)
        pdf.multi_cell(
            CONTENT_W,
            3.2,
            _ascii("Do not mix these. Impact and tap fees are often larger than the building permit."),
        )
        from ic_buyer_brief import schedule_usd, stated_schedule_amount

        stated_rows = [row for row in fee_rows if isinstance(row, dict) and stated_schedule_amount(row) is not None]
        for row in stated_rows[:6]:
            if not _ensure_space(pdf, 10):
                break
            label = _soft_cut(str(row.get("label") or row.get("name") or "Fee"), 52)
            kind = classify_fee_kind(
                label,
                str(row.get("detail") or ""),
                str(row.get("trade") or ""),
            )
            amt_s = schedule_usd(stated_schedule_amount(row))
            pdf.set_x(MARGIN)
            pdf.set_font("Helvetica", "B", 8)
            pdf.set_text_color(*WHITE)
            pdf.multi_cell(CONTENT_W, 3.3, _ascii(f"[{kind}] {label} - {amt_s}"))
        pdf.ln(0.5)
    elif fee_rows and free_preview:
        pdf.set_x(MARGIN)
        pdf.set_font("Helvetica", "B", 9)
        pdf.set_text_color(*AMBER)
        pdf.cell(CONTENT_W, 5, "FEE SCHEDULE (locked on Free)", ln=1)
        pdf.set_x(MARGIN)
        pdf.set_font("Helvetica", "", 7)
        pdf.set_text_color(*DIM)
        pdf.multi_cell(
            CONTENT_W,
            3.2,
            _ascii("Estimator unlocks fee types on the Receipt. Contractor Pro adds dollar lines."),
        )
        pdf.ln(0.5)

    # Top risk flags — Free shows 1 clear + locked teasers; Estimator shows full top 3
    risk_flags = _top_risk_flags(data, list(killers) if isinstance(killers, list) else [])
    if estimator:
        from habit_ladder_shape import estimator_forward_punch

        risk_flags = [
            {
                "priority": "HIGH",
                "title": str(row.get("task") or ""),
                "detail": str(row.get("notes") or ""),
                "source_url": str(row.get("source_url") or ""),
                "source_label": row.get("source_label"),
                "verified": row.get("verified"),
                "citation_tier": row.get("citation_tier")
                or ("verified" if row.get("verified") else "unverified"),
            }
            for row in estimator_forward_punch(data)
            if isinstance(row, dict)
        ]
    clear_n = 1 if free_preview else 3
    try:
        clear_n = max(1, min(3, int(data.get("receipt_risk_clear") or clear_n)))
    except (TypeError, ValueError):
        pass
    if risk_flags and _ensure_space(pdf, 48):
        pdf.set_x(MARGIN)
        pdf.set_font("Helvetica", "B", 9)
        pdf.set_text_color(*(AMBER if free_preview else EMERALD))
        pdf.cell(
            CONTENT_W,
            5,
            (
                "TOP RISK (1 of 3 clear - Estimator unlocks the rest)"
                if free_preview
                else "THE LINE TO FORWARD  (Source or Unverified)"
                if estimator
                else "TOP 3 RISK FLAGS  (Source or Unverified)"
            ),
            ln=1,
        )

        for i, k in enumerate(risk_flags[:3], 1):
            if not isinstance(k, dict):
                continue
            locked = free_preview and i > clear_n
            ver, cite_url = citation_badge_and_url(k)
            pri = str(k.get("priority") or "NOTE").upper()
            title = _soft_cut(str(k.get("title") or "Item"), 72)
            detail = _soft_cut(str(k.get("detail") or ""), 110)
            pe = k.get("planning_exposure") or {}
            if locked:
                title = "Additional punch / risk line locked on Free"
                detail = "Estimator unlocks the rest of the punch list with owner · due · Source or Unverified."
                pe = {}
                ver = "LOCKED"
                cite_url = None

            box_h = 14 + (3.2 if detail else 0) + (3.0 if cite_url else 0)
            from honesty import fee_dollars_unlocked, sourced_schedule_amounts

            schedule_amounts = sourced_schedule_amounts(
                pe, source_url=str(k.get("source_url") or "")
            )
            show_exposure = (
                not free_preview
                and fee_dollars_unlocked(data)
                and schedule_amounts is not None
            )
            if show_exposure:
                box_h += 3.2
            if not _ensure_space(pdf, box_h + 14):
                break
            y = pdf.get_y()
            pdf.set_fill_color(*CARD)
            pdf.set_draw_color(*(AMBER if locked else CARD_EDGE))
            pdf.rect(MARGIN, y, CONTENT_W, box_h, "DF")
            bx, by = MARGIN + 4, y + 2

            pdf.set_xy(bx, by)
            pdf.set_font("Helvetica", "B", 8)
            pdf.set_text_color(*WHITE)
            pdf.cell(8, 4.5, f"{i}.", ln=0)
            bx2 = bx + 8
            if locked:
                bx2 += _badge(pdf, "LOCKED", fg=BG, bg=AMBER_SOFT, x=bx2, y=by)
            elif pri in ("CRITICAL", "HIGH"):
                bx2 += _badge(
                    pdf,
                    pri,
                    fg=BG,
                    bg=AMBER if pri == "HIGH" else (239, 68, 68),
                    x=bx2,
                    y=by,
                )
            else:
                bx2 += _badge(pdf, pri, fg=WHITE, bg=CARD_EDGE, x=bx2, y=by)
            bx2 += 2
            if not locked:
                bg_c = (
                    AMBER_SOFT
                    if ver == "UNVERIFIED"
                    else EMERALD
                    if ver.startswith("SOURCE")
                    else (56, 189, 248)
                )
                bw = _badge(pdf, ver[:42], fg=BG, bg=bg_c, x=bx2, y=by)
                if cite_url:
                    try:
                        pdf.link(bx2, by, bw, 5, cite_url)
                    except Exception:
                        pass

            pdf.set_xy(bx, by + 5)
            pdf.set_font("Helvetica", "B", 8)
            pdf.set_text_color(*WHITE)
            pdf.multi_cell(CONTENT_W - 12, 3.5, title)
            if detail:
                pdf.set_x(bx)
                pdf.set_font("Helvetica", "", 7)
                pdf.set_text_color(*MUTED)
                pdf.multi_cell(CONTENT_W - 12, 3.0, detail)
            if cite_url:
                pdf.set_x(bx)
                pdf.set_font("Helvetica", "", 6.5)
                pdf.set_text_color(*EMERALD)
                from pdf_stamp_helpers import paint_linked_block

                shown_url = cite_url
                paint_linked_block(
                    pdf,
                    _ascii(shown_url),
                    cite_url,
                    width=CONTENT_W - 12,
                    line_h=2.8,
                )
            if show_exposure and schedule_amounts:
                low_amt, high_amt = schedule_amounts
                amount_line = (
                    f"Schedule line ${low_amt:,}"
                    if low_amt == high_amt
                    else f"Schedule line ${low_amt:,}-${high_amt:,}"
                )
                pdf.set_x(bx)
                pdf.set_font("Helvetica", "B", 7)
                pdf.set_text_color(*EMERALD_SOFT)
                pdf.multi_cell(
                    CONTENT_W - 12,
                    3.0,
                    _ascii(f"{amount_line} - confirm it still matches this job"),
                )
            pdf.set_y(y + box_h + 1.5)

    if not free_preview:
        if estimator:
            from habit_ladder_shape import estimator_forward_punch

            punch = estimator_forward_punch(data)
        else:
            punch = ((data.get("punch_list") or {}).get("punch_list") or [])[:5]
        if punch and _ensure_space(pdf, 28):
            pdf.set_x(MARGIN)
            pdf.set_font("Helvetica", "B", 9)
            pdf.set_text_color(*EMERALD)
            pdf.cell(CONTENT_W, 5, "UNLOCKED PUNCH (owner · due · Source or Unverified)", ln=1)
            for item in punch:
                if not isinstance(item, dict):
                    continue
                if not _ensure_space(pdf, 8):
                    break
                from honesty import fee_dollars_unlocked, hide_locked_fee_dollars

                task_raw = str(item.get("task") or "Punch line")
                if not fee_dollars_unlocked(data):
                    task_raw = hide_locked_fee_dollars(task_raw) or "Punch line"
                task = _soft_cut(task_raw, 62)
                owner = _soft_cut(str(item.get("owner") or item.get("responsible_party") or "Owner"), 32)
                due = _soft_cut(str(item.get("due_window") or item.get("timeline") or "Pre-bid"), 12)
                src, punch_url = citation_badge_and_url(item)
                pdf.set_x(MARGIN)
                pdf.set_font("Helvetica", "", 7)
                pdf.set_text_color(*WHITE)
                pdf.multi_cell(CONTENT_W, 3.0, _ascii(f"- {task}  [{owner} · {due} · {src}]"))
                if punch_url:
                    pdf.set_x(MARGIN + 3)
                    pdf.set_font("Helvetica", "", 6)
                    pdf.set_text_color(*EMERALD)
                    shown_punch = punch_url if estimator else punch_url[:100]
                    pdf.multi_cell(CONTENT_W - 3, 2.6, _ascii(shown_punch))
            pdf.ln(0.5)

    # Compact footer — stamp already shown above the fold (no duplicate HOLD / drivers)
    rg = data.get("regguard_stamp") or {}
    stamp_date = datetime.utcnow().strftime("%Y-%m-%d")
    valid = str(rg.get("valid_until") or "")[:10]
    footer_bits = [
        f"Flagged by: {who}",
        f"Date: {stamp_date} UTC"
        + (f"  |  Valid until {valid}" if valid else ""),
        footer_product,
        "Re-run before you submit the bid. Fees and portal asks move.",
    ]
    if rg.get("is_stale") and rg.get("stale_reason"):
        footer_bits.append(_soft_cut(f"STALE: {rg.get('stale_reason')}", 120))
    city_url = _existing_city_page_url(str(pi.get("city") or ""), str(pi.get("state") or ""))
    # Keep footer above page CYA strip. The share URL is the full string, not a 140-char cut.
    link_rows = 2 if resolved else 1
    if city_url:
        link_rows += 1
    need = 4 + 3.2 * (len(footer_bits) + link_rows) + 8
    if pdf.get_y() + need > PAGE_H - 18:
        pdf.set_y(max(MARGIN, PAGE_H - 18 - need))
    pdf.set_x(MARGIN)
    pdf.set_font("Helvetica", "", 7)
    pdf.set_text_color(*WHITE)
    pdf.multi_cell(CONTENT_W, 3.2, _ascii("\n".join(footer_bits)))
    if resolved:
        _paint_share_line(pdf, cta_line, resolved)
    else:
        pdf.set_x(MARGIN)
        pdf.set_font("Helvetica", "", 7)
        pdf.set_text_color(*DIM)
        pdf.multi_cell(CONTENT_W, 3.2, _ascii(cta_line))
    if city_url:
        _paint_share_line(pdf, city_url, city_url)

    if not output_path:
        out_dir = Path(os.getenv("REGGUARD_DATA_DIR") or "/tmp/regguard_data") / "bid_receipts"
        out_dir.mkdir(parents=True, exist_ok=True)
        safe = "".join(c if c.isalnum() else "_" for c in address)[:40]
        output_path = str(
            out_dir / f"bid_receipt_{safe}_{datetime.utcnow().strftime('%Y%m%d%H%M%S')}.pdf"
        )

    pdf.output(output_path)
    logger.info("Bid Risk Receipt PDF (branded) -> %s", output_path)
    return output_path


def generate_bid_risk_receipt_pdf_bytes(
    analysis: Dict[str, Any],
    *,
    generated_for: Optional[str] = None,
    share_url: Optional[str] = None,
) -> bytes:
    """Return PDF bytes in-process (multi-instance safe; no token cache)."""
    import tempfile

    with tempfile.TemporaryDirectory(prefix="bid_receipt_") as tmp:
        path = os.path.join(tmp, "RegGuard_Bid_Risk_Receipt.pdf")
        generate_bid_risk_receipt_pdf(
            analysis,
            output_path=path,
            generated_for=generated_for,
            share_url=share_url,
        )
        raw = Path(path).read_bytes()
    if raw[:4] != b"%PDF":
        raise RuntimeError("Bid Risk Receipt PDF generation failed")
    return raw
