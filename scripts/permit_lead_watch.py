#!/usr/bin/env python3
"""Weekly commercial-permit lead draft for Dallas and Fort Worth.

Reads public open-data records only. Writes a markdown card per new filing and
a summary the pain-scout digest can attach. Does not run a research request,
does not email anyone, and does not invent a contractor, an email, or a fee.

Exit 0 when there is nothing new. Exit 2 when the draft has new cards.
Exit 1 when both sources fail.
"""

from __future__ import annotations

import json
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SEEN_PATH = ROOT / "ops" / "permit-leads-seen.json"
DRAFT_PATH = ROOT / "ops" / "permit-lead-draft.md"
SUMMARY_PATH = ROOT / "ops" / "permit-lead-summary.json"

DALLAS_RESOURCE = "https://www.dallasopendata.com/resource/e7gq-4sah.json"
DALLAS_PAGE = "https://www.dallasopendata.com/Services/Building-Permits/e7gq-4sah"
DALLAS_TYPES = (
    "Commercial New Construction Permit",
    "Commercial Alteration Addition Permit",
)
FORT_WORTH_QUERY = (
    "https://services5.arcgis.com/3ddLCBXe1bRt7mzj/arcgis/rest/services/"
    "CFW_Open_Data_Development_Permits_View/FeatureServer/0/query"
)
FORT_WORTH_PAGE = "https://open-data-cfw.hub.arcgis.com/"
HOST = "https://app.regguardagent.com"
WINDOW_DAYS = 7
ALTERATION_CAP = 10
UA = "RegGuardPermitWatch/1.0 (+https://app.regguardagent.com)"
EMAIL_RE = re.compile(r"[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}", re.I)
FREEMAIL = ("gmail.", "yahoo.", "hotmail.", "outlook.", "icloud.", "aol.", "live.", "me.com", "msn.")
BLANK_DESC = {"", "b1_work_desc", "n/a", "na", "null", "none"}


def _get_json(url: str, timeout: int = 60) -> dict | list:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as res:
        return json.loads(res.read().decode("utf-8"))


def _window_dates(today: date | None = None) -> list[date]:
    today = today or datetime.now(timezone.utc).date()
    return [today - timedelta(days=offset) for offset in range(WINDOW_DAYS)]


def _money(raw: object) -> str:
    text = str(raw or "").strip().replace(",", "")
    if not text or text.lower() in {"none", "null", "n/a"}:
        return ""
    try:
        number = float(text)
    except ValueError:
        return ""
    if number <= 0:
        return ""
    if number.is_integer():
        return f"{int(number):,}"
    return f"{number:,.2f}"


def _business_email(blob: str) -> str:
    for match in EMAIL_RE.findall(blob or ""):
        domain = match.split("@", 1)[-1].lower()
        if any(domain.startswith(host) or host in domain for host in FREEMAIL):
            continue
        return match
    return ""


def _desc(raw: object) -> str:
    text = " ".join(str(raw or "").split())
    if text.lower() in BLANK_DESC:
        return ""
    return text[:400]


def assemble_address(parts: list[object]) -> str:
    out = []
    for part in parts:
        text = str(part or "").strip()
        if text and text.lower() not in {"none", "null"}:
            out.append(text)
    return " ".join(out)


def fetch_dallas(days: list[date]) -> list[dict]:
    issued = ",".join(f"'{day.strftime('%m/%d/%y')}'" for day in days)
    types = ",".join(f"'{name}'" for name in DALLAS_TYPES)
    params = urllib.parse.urlencode(
        {
            "$select": "permit_number,permit_type,issued_date,contractor,value,area,work_description,street_address,zip_code",
            "$where": f"permit_type in({types}) AND issued_date in({issued})",
            "$order": "issued_date DESC",
            "$limit": "500",
        }
    )
    rows = _get_json(f"{DALLAS_RESOURCE}?{params}")
    if not isinstance(rows, list):
        raise RuntimeError("Dallas open data did not return a list")
    leads = []
    for row in rows:
        number = str(row.get("permit_number") or "").strip()
        if not number:
            continue
        permit_type = str(row.get("permit_type") or "")
        address = assemble_address([row.get("street_address")])
        value = _money(row.get("value"))
        area = _money(row.get("area"))
        leads.append(
            {
                "id": f"dallas:{number}",
                "city": "Dallas",
                "state": "TX",
                "slug": "dallas",
                "permit": number,
                "permit_type": permit_type,
                "priority": 0 if "New Construction" in permit_type else 2,
                "issued": str(row.get("issued_date") or ""),
                "address": address,
                "zip": str(row.get("zip_code") or ""),
                "work": _desc(row.get("work_description")),
                "owner": "",
                "job_value": value,
                "area": area.replace(",", "") if area else "",
                "email": _business_email(json.dumps(row)),
                "source_name": "Dallas Open Data, Building Permits",
                "source_url": DALLAS_PAGE,
            }
        )
    return leads


def _fort_worth_address(row: dict) -> str:
    full = assemble_address([row.get("Full_Street_Address")])
    if full:
        return full
    return assemble_address(
        [
            row.get("Addr_No"),
            row.get("Direction"),
            row.get("Street_Name"),
            row.get("Street_Suffix"),
            row.get("Street_Suffix_Dir"),
        ]
    )


def fetch_fort_worth(days: list[date]) -> list[dict]:
    start = min(days).isoformat()
    where = f"File_Date >= DATE '{start}' AND Permit_Type = 'Commercial Building Permit'"
    params = urllib.parse.urlencode(
        {
            "where": where,
            "outFields": ",".join(
                [
                    "Permit_No",
                    "Permit_Type",
                    "Permit_SubType",
                    "Current_Status",
                    "Addr_No",
                    "Direction",
                    "Street_Name",
                    "Street_Suffix",
                    "Street_Suffix_Dir",
                    "Full_Street_Address",
                    "Zip_Code",
                    "Owner_Full_Name",
                    "B1_WORK_DESC",
                    "JobValue",
                    "SqFt",
                    "Use_Type",
                    "File_Date",
                ]
            ),
            "orderByFields": "File_Date DESC",
            "resultRecordCount": "200",
            "f": "json",
        }
    )
    payload = _get_json(f"{FORT_WORTH_QUERY}?{params}")
    if not isinstance(payload, dict) or payload.get("error"):
        raise RuntimeError(f"Fort Worth query failed: {payload}")
    leads = []
    seen_numbers: set[str] = set()
    for feature in payload.get("features") or []:
        row = feature.get("attributes") or {}
        number = str(row.get("Permit_No") or "").strip()
        if not number or number in seen_numbers:
            continue
        seen_numbers.add(number)
        subtype = str(row.get("Permit_SubType") or "").strip()
        filed = ""
        raw_date = row.get("File_Date")
        if isinstance(raw_date, (int, float)) and raw_date > 0:
            filed = datetime.fromtimestamp(raw_date / 1000, timezone.utc).date().isoformat()
        leads.append(
            {
                "id": f"fortworth:{number}",
                "city": "Fort Worth",
                "state": "TX",
                "slug": "fort-worth",
                "permit": number,
                "permit_type": f"Commercial Building Permit — {subtype}" if subtype else "Commercial Building Permit",
                "priority": 1 if subtype.lower() == "new" else 3,
                "issued": filed,
                "status": str(row.get("Current_Status") or ""),
                "address": _fort_worth_address(row),
                "zip": str(row.get("Zip_Code") or ""),
                "work": _desc(row.get("B1_WORK_DESC")),
                "use": str(row.get("Use_Type") or "").strip(),
                "owner": str(row.get("Owner_Full_Name") or "").strip(),
                "job_value": _money(row.get("JobValue")),
                "area": str(row.get("SqFt") or "").strip(),
                "email": _business_email(json.dumps(row)),
                "source_name": "Fort Worth Open Data, CFW Development Permits",
                "source_url": FORT_WORTH_PAGE,
            }
        )
    return leads


def select_cards(leads: list[dict], seen: set[str]) -> tuple[list[dict], list[dict]]:
    fresh = [lead for lead in leads if lead["id"] not in seen]
    fresh.sort(key=lambda lead: (lead["priority"], lead.get("issued") or ""), reverse=False)
    # Stable: priority asc, then newer issued dates first within a priority.
    grouped: dict[int, list[dict]] = {}
    for lead in fresh:
        grouped.setdefault(lead["priority"], []).append(lead)
    chosen: list[dict] = []
    for priority in sorted(grouped):
        rows = sorted(grouped[priority], key=lambda lead: lead.get("issued") or "", reverse=True)
        if priority >= 2:
            chosen.extend(rows[:ALTERATION_CAP])
        else:
            chosen.extend(rows)
    return fresh, chosen


def render_card(lead: dict) -> str:
    city_page = f"{HOST}/{lead['slug']}-permit-fees"
    street = lead.get("address") or "(address not on the record)"
    zip_code = lead.get("zip") or ""
    place = f"{street}, {lead['city']}, {lead['state']} {zip_code}".strip()
    lines = [
        f"### {lead['city']} · {lead['permit']} · {lead['permit_type']}",
        f"- Filed or issued: {lead.get('issued') or 'not stated'}. Source: [{lead['source_name']}]({lead['source_url']}).",
        f"- Address on the record: {place}.",
    ]
    if lead.get("status"):
        lines.append(f"- Status on the record: {lead['status']}.")
    if lead.get("use"):
        lines.append(f"- Use on the record: {lead['use']}.")
    if lead.get("work"):
        lines.append(f"- Work description on the record: {lead['work']}")
    else:
        lines.append("- The record did not publish a work description.")
    if lead.get("job_value"):
        lines.append(
            f"- Job value on the record: ${lead['job_value']}. That figure is the filing's stated value, not a permit fee and not a Reg Guard total."
        )
    if lead.get("area") and lead["area"] not in {"0", "0.0"}:
        lines.append(f"- Area on the record: {lead['area']} sq ft. Not a fee.")
    if lead.get("owner"):
        lines.append(
            f"- Owner name on the record: {lead['owner']}. This is the owner field, not a confirmed bidder and not an email."
        )
    lines.append(f"- City page: {city_page}")
    lines.append(
        "- Flood zone and wetlands: Unverified. This job does not run a research request, because a research request emails the address."
    )
    if lead.get("email"):
        lines += [
            "",
            "Draft only. Do not send until a person adds the Pitaniello Perkins LLC postal address and confirms this is a published business address.",
            "",
            f"To: {lead['email']}",
            f"Subject: {lead['city']} commercial permit {lead['permit']}",
            "",
            f"A {lead['city']} commercial permit was filed for {lead.get('address') or 'the address on the public record'}.",
            f"The cited fee-schedule page is {city_page}.",
            "Reg Guard is a planning aid. It is not a quote or a filing.",
            "Reply stop if you do not want these notes.",
            "",
        ]
    else:
        lines.append("- No contractor email on the public record, so no outreach draft was written.")
    return "\n".join(lines)


def render_draft(chosen: list[dict], fresh: list[dict], errors: list[str], days: list[date]) -> str:
    start, end = min(days).isoformat(), max(days).isoformat()
    unlisted = len(fresh) - len(chosen)
    header = [
        f"# Permit lead draft · {end}",
        "",
        f"Public commercial filings from {start} through {end}. Dallas new construction and alteration/addition, and Fort Worth commercial building permits.",
        "",
        "These cards are not Bid Risk Receipts. Nothing in this file was emailed. A card gets an outreach draft only when the public record itself contains a non-personal email. Add the company postal address before any send.",
        "",
        f"New records this window: {len(fresh)}. Cards below: {len(chosen)}. Recorded without a card: {unlisted} (alterations and remodels past the cap of {ALTERATION_CAP} per group).",
    ]
    if errors:
        header.append("")
        header.append("Source notes:")
        header.extend(f"- {error}" for error in errors)
    header.append("")
    if not chosen:
        header.append("No new cards.")
        return "\n".join(header) + "\n"
    return "\n".join(header + ["", "\n\n".join(render_card(lead) for lead in chosen), ""])


def load_seen() -> set[str]:
    if not SEEN_PATH.is_file():
        return set()
    try:
        payload = json.loads(SEEN_PATH.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return set()
    return {str(item) for item in payload.get("ids") or []}


def save_seen(seen: set[str]) -> None:
    SEEN_PATH.write_text(
        json.dumps({"ids": sorted(seen)}, indent=2) + "\n",
        encoding="utf-8",
    )


def summary_for(chosen: list[dict], fresh: list[dict], errors: list[str], days: list[date]) -> dict:
    return {
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "window_start": min(days).isoformat(),
        "window_end": max(days).isoformat(),
        "errors": errors,
        "new_count": len(fresh),
        "listed_count": len(chosen),
        "leads": [
            {
                "city": lead["city"],
                "permit": lead["permit"],
                "permit_type": lead["permit_type"],
                "address": lead.get("address") or "",
                "zip": lead.get("zip") or "",
                "city_page": f"{HOST}/{lead['slug']}-permit-fees",
                "has_business_email": bool(lead.get("email")),
            }
            for lead in chosen
        ],
    }


def main() -> int:
    days = _window_dates()
    errors: list[str] = []
    leads: list[dict] = []
    for name, fetch in (("Dallas", fetch_dallas), ("Fort Worth", fetch_fort_worth)):
        try:
            leads.extend(fetch(days))
        except (urllib.error.URLError, TimeoutError, RuntimeError, json.JSONDecodeError) as exc:
            errors.append(f"{name} could not be read: {exc}")
    if len(errors) == 2:
        DRAFT_PATH.write_text("# Permit lead draft\n\n" + "\n".join(errors) + "\n", encoding="utf-8")
        return 1
    seen = load_seen()
    fresh, chosen = select_cards(leads, seen)
    DRAFT_PATH.write_text(render_draft(chosen, fresh, errors, days), encoding="utf-8")
    SUMMARY_PATH.write_text(json.dumps(summary_for(chosen, fresh, errors, days), indent=2) + "\n", encoding="utf-8")
    seen.update(lead["id"] for lead in leads)
    save_seen(seen)
    return 2 if chosen else 0


if __name__ == "__main__":
    sys.exit(main())
