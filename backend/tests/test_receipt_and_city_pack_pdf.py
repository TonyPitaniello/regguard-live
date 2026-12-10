"""Bid Risk Receipt + city pack PDF customer-facing copy."""

import pytest

from bid_risk_receipt_pdf import generate_bid_risk_receipt_pdf_bytes
from city_pack_pdf import generate_city_pack_pdf_bytes


SAMPLE = {
    "project_info": {"address": "100 Main", "city": "Plano", "state": "TX", "zip": "75074"},
    "research_depth": "partner",
    "receipt_mode": "estimator_habit",
    "coverage": {"badge": "Full city pack", "tier": "full_pack"},
    "regguard_stamp": {
        "grade": "FAIL",
        "headline": "FAIL — high pre-bid risk",
        "drivers": [{"severity": "HIGH", "label": "Grounding", "detail": "Two rods"}],
        "valid_until": "2026-09-25",
    },
    "contingency_band": {"pct_low": 8, "pct_high": 15, "pct_mid": 11},
    "ahj_card": {
        "name": "City of Plano Building Inspections",
        "portal_url": "https://www.plano.gov/350/Building-Inspections-Permits",
    },
    "fee_card": {
        "timeline": "8-12 weeks",
        "fees": [{"label": "Building permit", "amount_usd": 500, "verified": True}],
    },
    "gotcha_watchlist": {"items": [{"title": "Grounding ordinance", "priority": "HIGH"}]},
    "margin_killers": [{"title": "Large-load path", "priority": "HIGH", "detail": "Interconnection"}],
}


def _pdf_text(raw: bytes) -> str:
    fitz = pytest.importorskip("fitz")
    doc = fitz.open(stream=raw, filetype="pdf")
    return "".join(page.get_text() for page in doc)


def test_receipt_pdf_prints_hold_not_fail():
    raw = generate_bid_risk_receipt_pdf_bytes(SAMPLE)
    assert raw[:4] == b"%PDF"
    text = _pdf_text(raw)
    assert "BID RISK RECEIPT - ESTIMATOR HABIT" in text
    assert "FAIL" not in text
    assert "$500" not in text


def test_receipt_pdf_data_center_section_accepts_em_dash_inputs():
    """DC parallel-clocks path used to crash Helvetica on a raw em-dash heading."""
    payload = {
        **SAMPLE,
        "project_info": {
            **SAMPLE["project_info"],
            "type": "data-center",
            "city": "Fort Worth",
            "state": "TX",
            "zip": "76102",
        },
        "dc_positioning": {"headline": "Large-load / ERCOT path"},
        "parallel_clocks": {
            "clocks": [
                {
                    "label": "Municipal permits",
                    "owner": "City of Fort Worth",
                    "status": "Open — confirm portal",
                }
            ]
        },
        "regguard_stamp": {
            "grade": "FAIL",
            "headline": "REGGUARD STAMP: HOLD — high pre-bid risk",
            "label": "REGGUARD STAMP: HOLD — high pre-bid risk",
            "drivers": [
                {
                    "severity": "Caution",
                    "label": "Moratorium radar stale — Radar last verified ages ago",
                    "detail": "Re-check before bid — fees move",
                }
            ],
            "valid_until": "2026-09-26",
        },
    }
    raw = generate_bid_risk_receipt_pdf_bytes(payload)
    assert raw[:4] == b"%PDF"
    text = _pdf_text(raw)
    assert "BID RISK RECEIPT - ESTIMATOR HABIT" in text
    assert "PARALLEL CLOCKS" not in text
    assert "FAIL" not in text
    assert "—" not in text


def _link_uris(raw: bytes) -> list:
    from pypdf import PdfReader
    import io

    uris = []
    reader = PdfReader(io.BytesIO(raw))
    for page in reader.pages:
        for annot in page.get("/Annots") or []:
            obj = annot.get_object()
            action = obj.get("/A") or {}
            uri = action.get("/URI")
            if uri:
                uris.append(str(uri))
    return uris


def test_receipt_pdf_links_full_share_url_and_one_existing_city_page():
    rid = "a" * 80
    share = f"https://app.regguardagent.com/r/{rid}"
    dallas = {
        **SAMPLE,
        "research_depth": "pro",
        "research_id": rid,
        "project_info": {
            "address": "1950 N Stemmons Fwy",
            "city": "Dallas",
            "state": "TX",
            "zip": "75207",
        },
    }
    raw = generate_bid_risk_receipt_pdf_bytes(dallas, share_url=share)
    text = _pdf_text(raw).replace("\n", "")
    uris = _link_uris(raw)
    assert share in text
    assert rid in text
    assert uris.count(share) == 1
    assert uris.count("https://app.regguardagent.com/dallas-permit-fees") == 1
    assert "https://app.regguardagent.com/" not in uris
    assert all("utm_source=bid_receipt" not in u for u in uris)

    habit = generate_bid_risk_receipt_pdf_bytes(
        {
            **SAMPLE,
            "research_id": "dallas-habit-1",
            "project_info": dallas["project_info"],
        },
        share_url="https://app.regguardagent.com/r/dallas-habit-1",
    )
    habit_text = _pdf_text(habit).replace("\n", "")
    habit_uris = _link_uris(habit)
    assert "https://app.regguardagent.com/r/dallas-habit-1" in habit_text
    assert habit_uris.count("https://app.regguardagent.com/r/dallas-habit-1") == 1
    assert habit_uris.count("https://app.regguardagent.com/dallas-permit-fees") == 1
    assert "$" not in habit_text

    waco = {
        **dallas,
        "project_info": {**dallas["project_info"], "city": "Waco"},
    }
    waco_uris = _link_uris(generate_bid_risk_receipt_pdf_bytes(waco, share_url=share))
    assert waco_uris.count(share) == 1
    assert not any("permit-fees" in u for u in waco_uris)


def test_city_pack_pdf_bytes_nonempty():
    raw = generate_city_pack_pdf_bytes(SAMPLE)
    assert raw[:4] == b"%PDF"
    assert len(raw) > 1500
    text = _pdf_text(raw)
    assert "Plano" in text
    assert "A dollar on this pack is a figure the cited schedule states." in text
    assert "confirm with the AHJ" not in text
    assert "confirm with the city" not in text.lower()


def test_bid_packet_prints_hold_not_fail_and_differs_from_receipt():
    from bid_packet_pdf import generate_bid_packet_pdf_bytes

    packet = generate_bid_packet_pdf_bytes(SAMPLE)
    receipt = generate_bid_risk_receipt_pdf_bytes(SAMPLE)
    assert packet[:4] == b"%PDF"
    ptext = _pdf_text(packet)
    rtext = _pdf_text(receipt)
    assert "REGGUARD STAMP: HOLD" in ptext
    assert "FAIL" not in ptext
    assert "BID DESK" in ptext or "BID PACKET" in ptext
    # Packet is the desk worksheet; Receipt is the 1-page forwardable memo
    assert "BID RISK RECEIPT" in rtext or "ESTIMATOR" in rtext or "REGGUARD STAMP" in rtext
    assert packet != receipt
    # No orphan LINK chip without a portal label
    assert "[LINK]" not in ptext
    assert "LINK\n" not in ptext or "PORTAL:" in ptext or "plano.gov" in ptext.lower()
