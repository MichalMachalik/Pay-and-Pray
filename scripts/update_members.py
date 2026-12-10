#!/usr/bin/env python3
"""Refresh official index membership independently of ranking and breadth."""
import sys
from pathlib import Path
from datetime import datetime, timezone

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from engine.core import atomic_json, iso_utc, read_json
from engine.providers import nasdaq

OUT = Path("data/ndx-constituents.json")


def main():
    _, symbols, source_date = nasdaq.parse_response(nasdaq.fetch(), datetime.now(timezone.utc))
    previous = read_json(OUT, {}) or {}
    if source_date < previous.get("sourceDate", ""):
        raise ValueError("Nasdaq membership source predates previous snapshot")
    now = datetime.now(timezone.utc)
    atomic_json(OUT, {"index": "NDX", "sourceUrl": nasdaq.MEMBERS_URL,
                      "sourceDate": source_date, "checkedAtUtc": iso_utc(now),
                      "symbols": symbols})
    print("Verified Nasdaq membership:", len(symbols), "securities; source date", source_date)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"Nasdaq membership update FAILED; previous snapshot preserved: {type(exc).__name__}: {exc}", file=sys.stderr)
        raise SystemExit(1)
