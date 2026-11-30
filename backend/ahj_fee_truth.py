"""Single source of truth helpers for citeable AHJ fee dollars.

Fort Worth product dollars come from ahj_data/fort_worth.json. Sample fixture
and public sample JSON are synced from that catalog so deactivated previews
cannot reintroduce retired figures.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Tuple

_DATA_DIR = Path(__file__).resolve().parent / "ahj_data"
FORT_WORTH_PATH = _DATA_DIR / "fort_worth.json"

STALE_AMOUNT_BANS: Tuple[float, ...] = (289.0, 1406.25, 11.25, 246.0, 28.0, 15.0)
STALE_TEXT_BANS: Tuple[str, ...] = (
    "$289",
    "1,406.25",
    "1406.25",
    "$246",
    "all-deactivated-pdfs",
    "development-fees-schedule.pdf",
)

_TRADE = {
    "building": "BUILDING",
    "civil": "CIVIL",
    "electrical": "ELECTRICAL",
    "plumbing": "PLUMBING",
    "general": "GENERAL",
}


def load_fort_worth() -> Dict[str, Any]:
    return json.loads(FORT_WORTH_PATH.read_text(encoding="utf-8"))


def fort_worth_fees_url(rec: Optional[Dict[str, Any]] = None) -> str:
    rec = rec or load_fort_worth()
    return str(rec.get("fees_url") or "").strip()


def fort_worth_portal(rec: Optional[Dict[str, Any]] = None) -> str:
    rec = rec or load_fort_worth()
    return str(rec.get("portal_url") or "").strip()


def fort_worth_apply(rec: Optional[Dict[str, Any]] = None) -> str:
    rec = rec or load_fort_worth()
    return str(rec.get("apply_url") or "").strip()


def _trade(fee: Dict[str, Any]) -> str:
    raw = str(fee.get("trade") or "general").strip().lower()
    return _TRADE.get(raw, raw.upper() or "GENERAL")


def stated_amount_fees(rec: Optional[Dict[str, Any]] = None) -> List[Dict[str, Any]]:
    rec = rec or load_fort_worth()
    return [
        f
        for f in (rec.get("fees") or [])
        if isinstance(f, dict)
        and f.get("amount_usd") is not None
        and not f.get("amount_requires_schedule")
    ]


def sample_fee_card_fees(rec: Optional[Dict[str, Any]] = None) -> List[Dict[str, Any]]:
    rec = rec or load_fort_worth()
    fees_url = fort_worth_fees_url(rec)
    out: List[Dict[str, Any]] = []
    for fee in rec.get("fees") or []:
        if not isinstance(fee, dict):
            continue
        cite = str(fee.get("citation_url") or fees_url).strip()
        row: Dict[str, Any] = {
            "label": fee.get("label"),
            "trade": _trade(fee),
            "amount_usd": fee.get("amount_usd"),
            "detail": str(fee.get("citation_note") or "").strip(),
            "source_url": cite,
            "source_label": (
                "Fort Worth fee schedule, effective Oct 1, 2026"
                if "fee-schedule-oct-2026" in cite
                else "Fort Worth fee schedule"
            ),
            "verified": bool(fee.get("verified", True)),
            "owner": "Estimator / Permit runner",
        }
        if fee.get("amount_requires_schedule"):
            row["amount_requires_schedule"] = True
        out.append(row)
    return out


def punch_items_for_sample(rec: Optional[Dict[str, Any]] = None) -> List[Dict[str, Any]]:
    """Buyer-facing punch rows for the circulation deposit and drainage base."""
    rec = rec or load_fort_worth()
    items: List[Dict[str, Any]] = []
    for fee in stated_amount_fees(rec):
        amount = float(fee["amount_usd"])
        label = str(fee.get("label") or "Fee")
        cite = str(fee.get("citation_url") or fort_worth_fees_url(rec))
        low = label.lower()
        if amount == 291.0 and "circulation required" in low:
            task = "Plan review deposit is $291 when circulation is required."
            owner, window, trade = "Permit runner", "Week 1", "BUILDING"
        elif "drainage" in low and amount == 3500.0:
            task = "Price drainage study review ($3,500 + $25/acre for ≤25 acres; max $30,000)"
            owner, window, trade = "Civil estimator", "Week 2", "CIVIL"
        else:
            continue
        items.append(
            {
                "priority": "HIGH",
                "task": task,
                "owner": owner,
                "due_window": window,
                "timeline": window,
                "trade": trade,
                "estimated_cost": amount,
                "source_url": cite,
                "verified": True,
            }
        )
    return items


def amount_is_banned(amount: Any) -> bool:
    try:
        val = float(amount)
    except (TypeError, ValueError):
        return False
    return any(abs(val - ban) < 1e-9 for ban in STALE_AMOUNT_BANS)


def banned_stale_hits(text: str) -> List[str]:
    return [ban for ban in STALE_TEXT_BANS if ban in text]


def catalog_allowed_amounts(rec: Optional[Dict[str, Any]] = None) -> set:
    rec = rec or load_fort_worth()
    allowed = {float(f["amount_usd"]) for f in stated_amount_fees(rec)}
    for f in rec.get("fees") or []:
        for c in f.get("components") or []:
            if c.get("amount_usd") is not None:
                allowed.add(float(c["amount_usd"]))
    return allowed


def assert_fees_match_catalog(
    fees: Iterable[Dict[str, Any]],
    rec: Optional[Dict[str, Any]] = None,
) -> List[str]:
    rec = rec or load_fort_worth()
    allowed = catalog_allowed_amounts(rec)
    fees_url = fort_worth_fees_url(rec)
    errors: List[str] = []
    for fee in fees:
        if not isinstance(fee, dict):
            continue
        amt = fee.get("amount_usd")
        if amt is None:
            continue
        if amount_is_banned(amt):
            errors.append(f"banned amount {amt} on {fee.get('label')}")
            continue
        if float(amt) not in allowed:
            errors.append(f"amount {amt} on {fee.get('label')} not in ahj_data/fort_worth.json")
        cite = str(fee.get("source_url") or fee.get("citation_url") or "")
        if "all-deactivated-pdfs" in cite or "development-fees-schedule.pdf" in cite:
            errors.append(f"stale cite on {fee.get('label')}")
        if (
            not fee.get("amount_requires_schedule")
            and fees_url
            and cite
            and "fee-schedule-oct-2026" not in cite
        ):
            errors.append(f"amount cite is not the live fees_url for {fee.get('label')}")
    return errors


def merge_catalog_fees_into_sample(sample: Dict[str, Any]) -> Dict[str, Any]:
    rec = load_fort_worth()
    fees_url = fort_worth_fees_url(rec)
    portal = fort_worth_portal(rec)
    apply_url = fort_worth_apply(rec)
    out = json.loads(json.dumps(sample))

    fee_card = dict(out.get("fee_card") or {})
    fee_card["fees"] = sample_fee_card_fees(rec)
    out["fee_card"] = fee_card

    ahj_card = dict(out.get("ahj_card") or {})
    if fees_url:
        ahj_card["fees_url"] = fees_url
    if portal:
        ahj_card["portal_url"] = portal
    out["ahj_card"] = ahj_card

    punch = dict(out.get("punch_list") or {})
    existing = [p for p in (punch.get("punch_list") or []) if isinstance(p, dict)]
    kept: List[Dict[str, Any]] = []
    for item in existing:
        task = str(item.get("task") or "")
        cost = item.get("estimated_cost")
        blob = json.dumps(item, ensure_ascii=False)
        if amount_is_banned(cost) or banned_stale_hits(task) or banned_stale_hits(blob):
            continue
        if isinstance(cost, (int, float)) and float(cost) > 0:
            if float(cost) in catalog_allowed_amounts(rec) or any(
                k in task.lower() for k in ("deposit", "drainage", "1406", "3,500", "3500")
            ):
                continue
        kept.append(item)
    catalog_punch = punch_items_for_sample(rec)
    punch["punch_list"] = kept[:3] + catalog_punch + kept[3:]
    out["punch_list"] = punch

    urls: List[str] = []
    seen = set()
    for u in [portal, fees_url, apply_url, *(out.get("pro_source_urls") or [])]:
        u = str(u or "").strip()
        if not u or u in seen:
            continue
        if any(b in u for b in ("all-deactivated-pdfs", "development-fees-schedule.pdf")):
            continue
        seen.add(u)
        urls.append(u)
    out["pro_source_urls"] = urls

    def scrub(obj: Any) -> Any:
        if isinstance(obj, dict):
            return {k: scrub(v) for k, v in obj.items()}
        if isinstance(obj, list):
            return [scrub(v) for v in obj]
        if isinstance(obj, str):
            return obj.replace(
                "$1,406.25 base cited on fee card — confirm acreage adder.",
                "$3,500 + $25/acre for ≤25 acres on the Oct 1, 2026 schedule — confirm acreage adder.",
            ).replace(
                "$1,406.25 base cited on fee card \u2014 confirm acreage adder.",
                "$3,500 + $25/acre for ≤25 acres on the Oct 1, 2026 schedule — confirm acreage adder.",
            )
        return obj

    return scrub(out)
