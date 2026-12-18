#!/usr/bin/env python3
"""Notify IndexNow for changed Reg Guard SEO URLs. No-op when nothing changed.

Usage:
  python3 scripts/indexnow_notify.py [--paths path1 path2 ...]
  python3 scripts/indexnow_notify.py --from-git-diff ORIGIN_SHA HEAD_SHA

Only posts when seo HTML / sitemap / IndexNow key files changed.
Never posts a daily full-site spam list.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

HOST = "app.regguardagent.com"
BASE = f"https://{HOST}"
ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "frontend" / "public"
KEY_RE = re.compile(r"^[0-9a-f]{32}\.txt$")


def find_key() -> tuple[str, str]:
    keys = sorted(p for p in PUBLIC.glob("*.txt") if KEY_RE.match(p.name))
    if not keys:
        raise SystemExit("No IndexNow key file in frontend/public/*.txt")
    key_path = keys[0]
    key = key_path.read_text(encoding="utf-8").strip()
    if key != key_path.stem:
        raise SystemExit(f"Key file content mismatch: {key_path.name}")
    return key, f"{BASE}/{key_path.name}"


def urls_from_paths(paths: list[str]) -> list[str]:
    out: list[str] = []
    for raw in paths:
        s = str(Path(raw)).replace("\\", "/")
        name = Path(s).name
        if s.endswith("frontend/public/sitemap.xml") or s.endswith("/sitemap.xml"):
            out.append(f"{BASE}/sitemap.xml")
            out.append(f"{BASE}/")
            out.append(f"{BASE}/permit-fees")
            continue
        if "frontend/public/seo/" in s and s.endswith(".html"):
            if name == "permit-fees.html":
                out.append(f"{BASE}/permit-fees")
            elif name.endswith("-permit-fees.html"):
                out.append(f"{BASE}/{name[:-5]}")  # strip .html
            else:
                out.append(f"{BASE}/{name[:-5]}")
            continue
        if s.endswith("frontend/public/privacy/index.html"):
            out.append(f"{BASE}/privacy")
            continue
        if s.endswith("frontend/public/terms/index.html"):
            out.append(f"{BASE}/terms")
            continue
        if s.endswith("frontend/public/ai/llms.txt"):
            out.append(f"{BASE}/llms.txt")
            continue
        if KEY_RE.match(name):
            # Key rotated: notify core coverage set once.
            out.extend(
                [
                    f"{BASE}/",
                    f"{BASE}/permit-fees",
                    f"{BASE}/sitemap.xml",
                ]
            )
    # stable unique
    return list(dict.fromkeys(out))


def git_changed_paths(base: str, head: str) -> list[str]:
    import subprocess

    r = subprocess.run(
        ["git", "diff", "--name-only", f"{base}...{head}"],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=True,
    )
    return [ln.strip() for ln in r.stdout.splitlines() if ln.strip()]


def confirm_key_live(key_url: str, key: str) -> None:
    req = urllib.request.Request(key_url, method="GET")
    with urllib.request.urlopen(req, timeout=30) as resp:
        body = resp.read().decode("utf-8", errors="replace").strip()
        if resp.status != 200 or body != key:
            raise SystemExit(f"Live key check failed: HTTP {resp.status} body={body[:80]!r}")


def post_indexnow(key: str, key_location: str, urls: list[str]) -> int:
    payload = {
        "host": HOST,
        "key": key,
        "keyLocation": key_location,
        "urlList": urls,
    }
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        "https://api.indexnow.org/IndexNow",
        data=data,
        headers={"Content-Type": "application/json; charset=utf-8"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=45) as resp:
            print(f"IndexNow HTTP {resp.status} urls={len(urls)}")
            return int(resp.status)
    except urllib.error.HTTPError as e:
        body = e.read()[:300]
        print(f"IndexNow HTTP {e.code} body={body!r}", file=sys.stderr)
        raise


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--paths", nargs="*", default=[])
    ap.add_argument("--urls", nargs="*", default=[])
    ap.add_argument("--from-git-diff", nargs=2, metavar=("BASE", "HEAD"))
    ap.add_argument("--skip-live-check", action="store_true")
    args = ap.parse_args()

    paths = list(args.paths)
    if args.from_git_diff:
        paths.extend(git_changed_paths(args.from_git_diff[0], args.from_git_diff[1]))

    interesting = []
    for p in paths:
        norm = p.replace("\\", "/")
        if (
            "frontend/public/seo/" in norm
            or norm.endswith("frontend/public/sitemap.xml")
            or norm.endswith("frontend/public/privacy/index.html")
            or norm.endswith("frontend/public/terms/index.html")
            or norm.endswith("frontend/public/ai/llms.txt")
            or KEY_RE.match(Path(norm).name or "")
        ):
            interesting.append(p)
    urls = urls_from_paths(interesting)
    for raw in args.urls or []:
        u = raw.strip()
        if u == BASE or u.startswith(f"{BASE}/"):
            urls.append(BASE + "/" if u == BASE else u)
    urls = list(dict.fromkeys(urls))
    if not urls:
        print("No SEO/sitemap/key changes; IndexNow skipped.")
        return

    key, key_location = find_key()
    if not args.skip_live_check:
        confirm_key_live(key_location, key)
        print(f"Live key OK: {key_location}")

    print("Notifying:")
    for u in urls:
        print(f"  {u}")
    status = post_indexnow(key, key_location, urls)
    if status not in (200, 202):
        raise SystemExit(f"Unexpected IndexNow status {status}")


if __name__ == "__main__":
    main()
