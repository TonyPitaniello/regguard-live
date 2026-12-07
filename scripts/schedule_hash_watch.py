#!/usr/bin/env python3
"""Weekly fee-schedule hash watch. Draft-only: never edits feeNote or ships dollars.

Compares cited schedule URLs in ops/schedule-watchlist.json to the last baseline in
ops/schedule-hashes.json. Prints a markdown draft of changes. Exit 0 always for
unchanged or first baseline; exit 2 when changes are detected (so CI can attach
the draft without auto-committing copy).
"""

from __future__ import annotations

import hashlib
import json
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WATCHLIST = ROOT / "ops" / "schedule-watchlist.json"
BASELINE = ROOT / "ops" / "schedule-hashes.json"
DRAFT = ROOT / "ops" / "schedule-watch-draft.md"
UA = "RegGuardScheduleWatch/1.0 (+https://app.regguardagent.com; draft-only)"


def fetch_hash(url: str) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": UA}, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=45) as resp:
            raw = resp.read()
            status = int(resp.status)
            ctype = resp.headers.get("Content-Type", "")
            etag = resp.headers.get("ETag", "")
            last_mod = resp.headers.get("Last-Modified", "")
    except urllib.error.HTTPError as e:
        return {
            "url": url,
            "ok": False,
            "status": e.code,
            "error": f"HTTP {e.code}",
            "sha256": "",
            "bytes": 0,
        }
    except Exception as e:  # noqa: BLE001 — report and continue other cities
        return {
            "url": url,
            "ok": False,
            "status": 0,
            "error": f"{type(e).__name__}: {e}",
            "sha256": "",
            "bytes": 0,
        }

    return {
        "url": url,
        "ok": True,
        "status": status,
        "error": "",
        "sha256": hashlib.sha256(raw).hexdigest(),
        "bytes": len(raw),
        "content_type": ctype,
        "etag": etag,
        "last_modified": last_mod,
    }


def main() -> int:
    import argparse

    ap = argparse.ArgumentParser()
    ap.add_argument(
        "--accept-baseline",
        action="store_true",
        help="Write current hashes as the new baseline after a human review.",
    )
    args = ap.parse_args()

    wl = json.loads(WATCHLIST.read_text(encoding="utf-8"))
    items = wl.get("items") or []
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    current = {"checked_at": now, "entries": {}}
    for item in items:
        slug = item["slug"]
        result = fetch_hash(item["url"])
        current["entries"][slug] = {
            "city": item.get("city"),
            "source": item.get("source"),
            **result,
        }
        mark = "OK" if result["ok"] else "FAIL"
        print(f"[{mark}] {slug}: {result.get('sha256') or result.get('error')}")

    if args.accept_baseline or not BASELINE.exists():
        BASELINE.write_text(json.dumps(current, indent=2) + "\n", encoding="utf-8")
        DRAFT.write_text(
            f"# Schedule hash watch — baseline {'accepted' if args.accept_baseline else 'created'} {now}\n\n"
            "No feeNote changes. This file is draft-only.\n"
            "A dollar may be printed only when a cited schedule states it.\n",
            encoding="utf-8",
        )
        print(f"Baseline written to {BASELINE.relative_to(ROOT)}")
        return 0

    prev = json.loads(BASELINE.read_text(encoding="utf-8"))
    prev_entries = prev.get("entries") or {}
    changes = []
    for slug, cur in current["entries"].items():
        old = prev_entries.get(slug) or {}
        if not cur.get("ok"):
            # Only alert when a previously healthy URL starts failing.
            if old.get("ok") is True:
                changes.append((slug, "fetch_failed", old.get("sha256", ""), cur.get("error", "")))
            continue
        if old.get("sha256") and old.get("sha256") != cur.get("sha256"):
            changes.append((slug, "hash_changed", old.get("sha256", ""), cur.get("sha256", "")))
        elif not old.get("sha256") and cur.get("sha256") and old.get("ok") is False:
            changes.append((slug, "recovered", old.get("error", ""), cur.get("sha256", "")))
        elif not old.get("sha256") and cur.get("sha256") and slug not in prev_entries:
            changes.append((slug, "new_entry", "", cur.get("sha256", "")))

    if not changes:
        DRAFT.write_text(
            f"# Schedule hash watch — no changes ({now})\n\n"
            "All watched fee-schedule URLs match the baseline hashes.\n"
            "No feeNote edit. No emit-city-html. No deploy.\n",
            encoding="utf-8",
        )
        print("No schedule hash changes.")
        return 0

    lines = [
        f"# Schedule hash watch — CHANGES DETECTED ({now})",
        "",
        "Draft only. Do **not** auto-edit `feeNote` or invent dollars.",
        "Baseline was **not** updated. Re-run with `--accept-baseline` after review/ship.",
        "Next human/agent step after review:",
        "1. Open the cited URL and confirm what changed.",
        "2. Update `feeNote` only with figures the schedule states.",
        "3. Run `npx tsx frontend/scripts/emit-city-html.ts`.",
        "4. Commit city/sitemap/BUILD only, push, confirm `?forceclear=1`.",
        "5. Commit updated `ops/schedule-hashes.json` via `--accept-baseline`.",
        "",
    ]
    for slug, kind, before, after in changes:
        city = (current["entries"].get(slug) or {}).get("city") or slug
        url = (current["entries"].get(slug) or {}).get("url") or ""
        lines.append(f"## {city} (`/{slug}`)")
        lines.append(f"- kind: `{kind}`")
        lines.append(f"- url: {url}")
        lines.append(f"- before: `{before}`")
        lines.append(f"- after: `{after}`")
        lines.append("")

    DRAFT.write_text("\n".join(lines) + "\n", encoding="utf-8")
    # Persist candidate hashes beside the draft for reviewers; do not promote baseline.
    (ROOT / "ops" / "schedule-hashes.candidate.json").write_text(
        json.dumps(current, indent=2) + "\n", encoding="utf-8"
    )
    print(f"Wrote draft {DRAFT.relative_to(ROOT)} ({len(changes)} change(s)); baseline unchanged")
    return 2


if __name__ == "__main__":
    sys.exit(main())

