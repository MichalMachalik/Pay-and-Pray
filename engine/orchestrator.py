"""One coordinator, independent source checks, atomic publication and explicit health."""
import argparse
from datetime import timedelta
import os
import subprocess
import sys
from pathlib import Path
from engine.calendar import last_completed_session, futures_session_open
from engine.core import ROOT, age_minutes, atomic_json, config, iso_utc, parse_utc, read_json, utc_now
from engine.publisher import publish_reports
from engine.qqq import reconcile_qqq
from engine.validation import validate

RULES = config("rules")
BLOCKS = config("instruments")["blocks"]


def check_times(name, rows):
    d = rows[0]
    if name == "markets":
        return [q.get("fetchedAtUtc") for q in d.get("quotes", [])]
    if name == "risk-model":
        m = d.get("market", {})
        return [m.get("vxnCheckedAtUtc"), m.get("treasuryCheckedAtUtc")]
    if name == "top10":
        return [d.get("fetchedAtUtc"), rows[1].get("checkedAtUtc")]
    return [d.get("checkedAtUtc") or d.get("fetchedAtUtc")]


def inspect(block, now, previous=None):
    name = block["id"]
    rows = [read_json(ROOT / p, {}) for p in block["outputs"]]
    for path, data in zip(block["outputs"], rows):
        validate(Path(path).stem, data)
    times = check_times(name, rows)
    oldest = min((parse_utc(t) for t in times if parse_utc(t)), default=None)
    stale = not times or any(not -2 <= age_minutes(t, now) <= RULES["freshness"]["sourceCheckMinutes"] for t in times)
    details = []
    d = rows[0]
    if name == "markets" and d.get("partialRefresh"):
        details.append("Retained instruments: " + ", ".join(d.get("retainedIds", [])))
    if name == "top10" and d.get("membershipLookup") == "cached":
        details.append("Cached Nasdaq membership")
    if name in ("oversold", "breadth"):
        expected = last_completed_session(now).isoformat()
        if d.get("asOf") != expected:
            details.append("Daily observation differs from last completed Nasdaq session " + expected)
    if name == "risk-model":
        m = d["market"]
        for field in ("ndxCloseAsOf", "highYieldOasAsOf", "qqqForwardPEAsOf", "nextFedMovePricingAsOf"):
            value = m.get(field)
            if not 0 <= age_minutes(str(value) + "T00:00:00Z", now) < (RULES["freshness"]["maxDailyObservationDays"] + 1) * 1440:
                details.append(f"Review dated risk input {field}: {value}")
        if not -2 <= age_minutes(m.get("treasuryCheckedAtUtc"), now) <= RULES["freshness"]["sourceCheckMinutes"]:
            details.append("Treasury source check stale")
        if not -2 <= age_minutes(m.get("vxnCheckedAtUtc"), now) <= RULES["freshness"]["sourceCheckMinutes"]:
            details.append("VXN source check stale")
    if name == "futures" and age_minutes(d.get("quotedAtUtc"), now) > RULES["freshness"]["sourceCheckMinutes"]:
        opened = futures_session_open(now)
        if opened is not False:
            details.append("Last futures quote is older than 65 minutes; session open or calendar unavailable")
    result = {"status": "partial" if details else "stale" if stale else "ok",
              "lastSuccessAtUtc": iso_utc(oldest) if oldest and all(parse_utc(t) for t in times) else None,
              "lastAttemptAtUtc": (previous or {}).get("lastAttemptAtUtc"),
              "details": details}
    return result, times


def restore(before):
    for path, contents in before.items():
        if contents is None:
            path.unlink(missing_ok=True)
        else:
            path.write_bytes(contents)


def refresh(block, now, previous, force=False, project_only=False, requested=False):
    name = block["id"]
    try:
        status, times = inspect(block, now, previous)
    except Exception as exc:
        status, times = {"status": "failed", "details": [str(exc).split("\n")[0][:180]]}, []
    due = force or requested or not times or any(not -2 <= age_minutes(t, now) < block["intervalMinutes"] for t in times)
    # A new completed session can appear between regular 55-minute polls.
    session_due = name in ("oversold", "breadth") and any(
        item.startswith("Daily observation differs") for item in status.get("details", []))
    prerequisite_ready = False
    if session_due and name == "breadth":
        daily = read_json(ROOT / "data/oversold.json", {})
        prerequisite_ready = (daily.get("asOf") == last_completed_session(now).isoformat()
                              and any("No validated completed cash session" in item
                                      for item in (previous or {}).get("details", [])))
    if name == "risk-model" and not project_only:
        try:
            from scripts.update_risk_model import sync_risk_evidence
            market = read_json(ROOT / block["outputs"][0], {})["market"]
            candidate = market.copy()
            sync_risk_evidence(candidate, now)
            if candidate != market and (previous or {}).get("status") != "failed":
                prerequisite_ready = True
                due = True
        except Exception as exc:
            print("Risk evidence unavailable:", str(exc)[:160])
    due = due or session_due
    if not project_only and (previous or {}).get("status") == "failed":
        due = True
    if project_only or not due:
        return status
    # Failed external feeds get a bounded retry delay, independently of other sources.
    prior = previous or {}
    if not force and not prerequisite_ready and prior.get("status") in ("failed", "partial") and 0 <= age_minutes(prior.get("lastAttemptAtUtc"), now) < min(15, block["intervalMinutes"]):
        status["status"] = prior["status"]
        status["details"] = list(dict.fromkeys(status.get("details", []) + prior.get("details", [])))
        retry = parse_utc(prior["lastAttemptAtUtc"]) + timedelta(minutes=min(15, block["intervalMinutes"]))
        status["retryAfterUtc"] = iso_utc(retry)
        print("Deferred", name, "until", status["retryAfterUtc"], flush=True)
        return status
    paths = [ROOT / p for p in block["outputs"]]
    before = {p: p.read_bytes() if p.exists() else None for p in paths}
    attempt = iso_utc(utc_now())
    try:
        print("Checking", name, flush=True)
        env = {**os.environ, "PYTHONPATH": str(ROOT)}
        run = subprocess.run([sys.executable, block["script"]], cwd=ROOT, env=env, timeout=180, capture_output=True, text=True)
        print(run.stdout, end="", flush=True)
        if run.stderr:
            print(run.stderr, end="", file=sys.stderr, flush=True)
        if run.returncode not in (0, 2):
            raise RuntimeError("source updater exit " + str(run.returncode) + ": " + ((run.stderr or run.stdout).strip().splitlines() or ["no error message"])[-1][:215])
        status, _ = inspect(block, utc_now(), previous)
        if run.returncode == 2:
            status["status"] = "partial"
            status["details"].append("One or more providers failed; last verified values retained")
        status["lastAttemptAtUtc"] = attempt
        return status
    except Exception as exc:
        restore(before)
        return {"status": "failed", "lastAttemptAtUtc": attempt,
                "lastSuccessAtUtc": status.get("lastSuccessAtUtc"),
                "details": [str(exc).split("\n")[0][:250]]}


def run(force=False, project_only=False):
    now = utc_now()
    old = read_json(ROOT / "data/status.json", {}).get("blocks", {})
    try:
        request = read_json(ROOT / "inbox/recheck.json", {})
        stamp = request.get("requestedAtUtc")
        names = request.get("blocks")
        if not isinstance(names, list) or not 0 <= age_minutes(stamp, now) <= 65:
            names = []
    except (ValueError, AttributeError, OSError):
        names = []
    status = {}
    for block in BLOCKS:
        key = block["id"]
        prior = old.get(key, {})
        requested = (key in names and not project_only and
                     age_minutes(prior.get("lastAttemptAtUtc"), now) > age_minutes(stamp, now))
        status[key] = refresh(block, now, prior, force, project_only, requested=requested)
        if key in names and not project_only:
            row = status[key]
            row["recheckRequestedAtUtc"] = stamp
            row["recheckResult"] = ("deferred" if requested and "retryAfterUtc" in row
                                    else "attempted" if requested else "already attempted")
            print("Recheck", key, stamp, row["recheckResult"], row["status"], flush=True)
    publish_reports(ROOT, utc_now(), status)
    reconcile_qqq(ROOT, utc_now(), status)
    eu = status.get("eu-news", {})
    if eu.get("status") in ("partial", "stale") and not eu.get("details"):
        eu["details"] = ["EU check incomplete or expired. Last full check: " + str(eu.get("lastSuccessAtUtc"))]
    result = {"schemaVersion": 1, "generatedAtUtc": iso_utc(utc_now()), "blocks": status}
    validate("status", result)
    atomic_json(ROOT / "data/status.json", result)
    bad = [name for name, row in status.items() if row["status"] != "ok"]
    if bad:
        print("PARTIAL/FAILED:", ", ".join(bad), flush=True)
    else:
        print("All source blocks verified", flush=True)
    return 2 if bad else 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--project-only", action="store_true", help="Validate and derive public views without requesting providers")
    args = parser.parse_args()
    raise SystemExit(run(args.force, args.project_only))
