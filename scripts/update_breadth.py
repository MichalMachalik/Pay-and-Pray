#!/usr/bin/env python3
"""Publish dated Nasdaq-100 50-session breadth from the dated StockCurry financial-data table.

Input: current Nasdaq-100 security classes, share of eligible close > each 50DMA.
The measure is not a probability, and eligibility/member composition matters.
Failure, stale upstream data, or denominator inconsistency never overwrite a
previous observation. No hidden stale-data substitution or 39/61 hardcoding.
"""
import json
import re
from bs4 import BeautifulSoup
from zoneinfo import ZoneInfo
from datetime import date, datetime, timezone
from pathlib import Path
from urllib.request import Request, urlopen
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from engine.calendar import last_completed_session
from engine.core import atomic_json, iso_utc
from engine.providers import nasdaq

OUT = Path("data/breadth.json")
STOCKCURRY_URL = "https://stockcurry.com/index_timeline.php?index=Nasdaq100&view=percent"
COUNT_URL = "https://stockcurry.com/index_timeline.php?index=Nasdaq100&page=1&range=1M&view=count"
NY = ZoneInfo("America/New_York")

def timeline_rows(html):
    """Scope data rows to a table with the three unambiguous named columns."""
    soup = BeautifulSoup(html, "html.parser")
    for table in soup.find_all("table"):
        header = None
        for tr in table.find_all("tr"):
            if tr.find_parent("table") != table:
                continue
            row = [cell.get_text(" ", strip=True) for cell in tr.find_all(["th", "td"], recursive=False)]
            names = [re.sub(r"\s+", "", x).lower() for x in row]
            keys = ("date", "totalstocks", ">sma50")
            if all(k in names for k in keys):
                if any(names.count(k) != 1 for k in keys):
                    raise ValueError("StockCurry: ambiguous MA50 table columns")
                header = tuple(names.index(k) for k in keys)
                continue
            if header is not None and len(row) > max(header):
                yield tuple(row[i] for i in header)


def expected_cash_date(now):
    """Use only the validated completed cash session from the RSI updater."""
    try:
        d = json.loads((OUT.parent / "oversold.json").read_text(encoding="utf-8"))
        if d.get("instrument") != "^NDX" or d.get("schemaVersion") != 1:
            return ""
        if not isinstance(d.get("ndxClose"), (int, float)) or d["ndxClose"] <= 1000:
            return ""
        observed = date.fromisoformat(d["asOf"])
        local = now.astimezone(NY)
        if 0 <= (local.date()-observed).days <= 7 and observed == last_completed_session(now):
            return observed.isoformat()
    except (OSError, ValueError, KeyError, TypeError):
        pass
    return ""

def stockcurry_snapshot(html, now, expected="", count_view=False):
    candidates = []
    local = now.astimezone(NY)
    for ds, count, percent in timeline_rows(html):
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", ds):
            continue
        try:
            day = date.fromisoformat(ds)
        except ValueError:
            continue
        if not 0 <= (local.date()-day).days <= 7:
            continue
        if expected and ds != expected:
            continue
        if not expected and day == local.date() and local.hour < 16:
            continue
        if not re.fullmatch(r"\d{2,3}", count):
            continue
        eligible = int(count)
        if not 95 <= eligible <= 120:
            continue
        if count_view:
            match = re.fullmatch(r"(\d{1,3})\s*/\s*(\d{2,3})", percent)
            if not match or int(match[2]) != eligible:
                continue
            above = int(match[1])
            if not 0 <= above <= eligible:
                continue
            pct = round(100*above/eligible, 2)
        else:
            if not re.fullmatch(r"\d{1,3}(?:\.\d{1,4})?%", percent):
                continue
            pct = float(percent[:-1])
            if not 0 <= pct <= 100:
                continue
            above = round(pct*eligible/100)
            precision = len(percent.split(".")[-1][:-1]) if "." in percent else 0
            tolerance = .5*10**(-precision)+1e-7
            if abs(100*above/eligible-pct) > tolerance or sum(
                abs(100*n/eligible-pct) <= tolerance for n in range(eligible+1)
            ) != 1:
                continue
        candidates.append((ds, eligible, above, pct))
    if not candidates:
        raise ValueError(f"StockCurry: no verified {'count' if count_view else 'percentage'} MA50 row for {expected or 'recent cash date'}")
    ds, eligible, above, pct = max(candidates)
    if len({x for x in candidates if x[0] == ds}) != 1:
        raise ValueError("StockCurry: conflicting rows for same date")
    below = eligible-above
    return {
        "schemaVersion": 1, "id": "ndx-ma50-breadth", "asOf": ds,
        "sourceUpdatedAt": None, "sourceReportedPct": pct,
        "eligibleSecurities": eligible, "aboveCount": above,
        "atOrBelowCount": below, "abovePct": round(100*above/eligible, 1),
        "belowPct": round(100*below/eligible, 1),
        "countedSecurityClasses": True,
        "source": "StockCurry · Nasdaq100 Timeline, > SMA50",
        "sourceUrl": STOCKCURRY_URL, "sourceDataUrl": STOCKCURRY_URL,
        "methodology": "Current Nasdaq-100 securities (not point-in-time members); provider's end-of-day percentage above own 50-session SMA and reported security denominator. Integer count reconstructed from the rounded percentage. Different providers may use different pricing histories and basket rules.",
        "feedStatus": "published",
    }

def fetch_stockcurry(url=STOCKCURRY_URL):
    req = Request(url, headers={
        "User-Agent": "Mozilla/5.0 (compatible; PayAndPray-Breadth/1.1)",
        "Accept": "text/html,application/xhtml+xml",
        "Cache-Control": "no-cache", "Pragma": "no-cache",
    })
    with urlopen(req, timeout=25) as response:
        if response.status != 200:
            raise ValueError("StockCurry non-200 response")
        raw = response.read(5_000_001)
        if len(raw) > 5_000_000:
            raise ValueError("StockCurry response too large")
        return raw.decode("utf-8")

def counts(snapshot):
    return snapshot["aboveCount"], snapshot["eligibleSecurities"]


def revision_values(snapshot, collected_at):
    return {key: snapshot[key] for key in
            ("aboveCount", "eligibleSecurities", "sourceReportedPct", "abovePct")} | {"collectedAtUtc": collected_at}


def main():
    now = datetime.now(timezone.utc)
    previous = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {}
    expected = expected_cash_date(now)
    if not expected:
        raise ValueError("No validated completed cash session; retain prior breadth")
    # Short retries for transient origin timeouts; never substitute another basket.
    import time
    for attempt in range(3):
        try:
            snapshot = stockcurry_snapshot(fetch_stockcurry(), now, expected)
            break
        except (OSError, ValueError):
            if attempt == 2:
                raise
            time.sleep(3 * (attempt + 1))
    # Validate the denominator against the separately refreshed official list.
    members = nasdaq.load_members(OUT.parent / "ndx-constituents.json", datetime.now(timezone.utc))
    if snapshot["eligibleSecurities"] != len(members["symbols"]):
        raise ValueError(f'Breadth denominator conflicts with official Nasdaq membership: '
                         f'{snapshot["eligibleSecurities"]} versus {len(members["symbols"])}')
    snapshot["constituentsSourceUrl"] = members["sourceUrl"]
    snapshot["constituentsCheckedAtUtc"] = members["checkedAtUtc"]
    # Never replace a newer observation with an older one, or rewrite history
    # based on a different provider's methodology.
    if snapshot["asOf"] < previous.get("asOf", ""):
        raise ValueError("Source predates the last published observation")
    same_session = previous.get("asOf") == snapshot["asOf"]
    history = list(previous.get("revisionHistory", []))
    if same_session:
        if previous.get("sourceUrl") != STOCKCURRY_URL:
            raise ValueError("Same-session breadth source differs; retain prior observation")
        if counts(previous) != counts(snapshot):
            # The provider exposes percent and exact count as two views of the
            # same historical table. Require agreement before revising.
            corroborated = stockcurry_snapshot(fetch_stockcurry(COUNT_URL),
                                               datetime.now(timezone.utc), expected, count_view=True)
            if counts(corroborated) != counts(snapshot):
                raise ValueError(f"StockCurry same-session revision not confirmed: "
                                 f"percentage view {counts(snapshot)}, count view {counts(corroborated)}")
            checked_at = iso_utc(datetime.now(timezone.utc))
            entry = {"asOf": snapshot["asOf"], "verifiedAtUtc": checked_at,
                     "previous": revision_values(previous, previous.get("collectedAtUtc")),
                     "revised": revision_values(snapshot, checked_at),
                     "percentSourceUrl": STOCKCURRY_URL, "countSourceUrl": COUNT_URL}
            history.append(entry)
            snapshot["collectedAtUtc"] = checked_at
            print("Confirmed StockCurry same-session revision:", snapshot["asOf"],
                  counts(previous), "->", counts(snapshot))
        else:
            snapshot["collectedAtUtc"] = previous.get("collectedAtUtc") or iso_utc(datetime.now(timezone.utc))
            print("MA50 breadth unchanged", snapshot["asOf"])
    else:
        snapshot["collectedAtUtc"] = iso_utc(datetime.now(timezone.utc))
    if history:
        snapshot["revisionHistory"] = history
    snapshot["checkedAtUtc"] = iso_utc(datetime.now(timezone.utc))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    atomic_json(OUT, snapshot)
    print("Published MA50 breadth", snapshot["abovePct"], "above,",
          snapshot["belowPct"], "not above; as of", snapshot["asOf"])

if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"MA50 breadth update FAILED; previous snapshot preserved: {type(exc).__name__}: {exc}", file=sys.stderr)
        raise SystemExit(1)

