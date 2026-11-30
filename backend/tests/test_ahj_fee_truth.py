"""Chapin / Fort Worth fee dollars must match ahj_data/fort_worth.json."""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

ROOT = Path(__file__).resolve().parents[2]


def test_sample_fixture_fees_match_catalog():
    from ahj_fee_truth import assert_fees_match_catalog, banned_stale_hits
    from sample_dc_fixture import build_sample_dc_analysis

    analysis = build_sample_dc_analysis()
    fees = (analysis.get("fee_card") or {}).get("fees") or []
    assert assert_fees_match_catalog(fees) == []
    assert banned_stale_hits(json.dumps(analysis)) == []


def test_public_sample_json_fees_match_catalog():
    from ahj_fee_truth import assert_fees_match_catalog, banned_stale_hits

    path = ROOT / "frontend" / "public" / "sample" / "site-diligence-analysis.json"
    sample = json.loads(path.read_text(encoding="utf-8"))
    fees = (sample.get("fee_card") or {}).get("fees") or []
    assert assert_fees_match_catalog(fees) == []
    blob = json.dumps(sample, ensure_ascii=False)
    assert banned_stale_hits(blob) == []
    assert "289" not in blob
    assert "1406" not in blob
    assert "all-deactivated-pdfs" not in blob


def test_city_packs_fort_worth_amounts_are_in_catalog():
    from ahj_fee_truth import catalog_allowed_amounts
    from city_packs import CITY_PACKS

    pack = CITY_PACKS["fort worth, tx"]
    allowed = catalog_allowed_amounts()
    for fee in pack.get("fees") or []:
        amt = fee.get("amount_usd")
        if amt is None:
            continue
        assert float(amt) in allowed, f"{fee.get('label')} {amt} missing from ahj_data"


def test_merge_rejects_deactivated_pattern_in_pack_quality():
    from pack_quality import validate_pack_for_promote

    ok, errors = validate_pack_for_promote(
        {
            "city": "Fort Worth",
            "state": "TX",
            "ahj": {"portal_url": "https://example.com"},
            "fees": [
                {
                    "label": "Old",
                    "amount_usd": 1,
                    "source_url": "https://example.com/all-deactivated-pdfs/x.pdf",
                }
            ],
            "gotchas": [{"title": "x", "source_url": "https://example.com"}],
        }
    )
    assert not ok
    assert any("deactivated" in e for e in errors)
