#!/usr/bin/env python3
"""Sync frontend/public/sample/site-diligence-analysis.json fee dollars from ahj_data."""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from ahj_fee_truth import (  # noqa: E402
    assert_fees_match_catalog,
    banned_stale_hits,
    merge_catalog_fees_into_sample,
)

SAMPLE_PATH = ROOT / "frontend" / "public" / "sample" / "site-diligence-analysis.json"


def main() -> int:
    sample = json.loads(SAMPLE_PATH.read_text(encoding="utf-8"))
    updated = merge_catalog_fees_into_sample(sample)
    errors = assert_fees_match_catalog((updated.get("fee_card") or {}).get("fees") or [])
    errors.extend(banned_stale_hits(json.dumps(updated, ensure_ascii=False)))
    if errors:
        print("refusing to write; errors:")
        for e in errors:
            print(" -", e)
        return 1
    SAMPLE_PATH.write_text(json.dumps(updated, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"wrote {SAMPLE_PATH.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
