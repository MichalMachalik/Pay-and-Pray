"""Single publication boundary for report inboxes, compact frontend data and archive."""
import json
from datetime import timedelta
from pathlib import Path
from engine.core import age_minutes, atomic_json, config, iso_utc, parse_prague, parse_utc, read_json
from engine.validation import filter_news, news_time, validate

RULES = config("rules")


def report_time(report):
    return parse_utc(report.get("reportAtUtc")) or parse_prague(report.get("updatedAtPrague"))


def archive_time(row):
    return parse_utc(row.get("reportAtUtc")) or parse_prague(row.get("time"))


def merge_archive(*lists):
    unique = {}
    for items in lists:
        for row in items or []:
            if not isinstance(row, dict):
                continue
            original = {k: v for k, v in row.items() if k != "translations"}
            key = json.dumps(original, sort_keys=True, ensure_ascii=False)
            previous = unique.get(key)
            translations = row.get("translations")
            pair = translations.get("summary") if isinstance(translations, dict) else None
            if (isinstance(pair, dict) and isinstance(row.get("summary"), str)
                    and pair.get("cs") == row["summary"] and isinstance(pair.get("en"), str)
                    and pair["en"].strip()):
                unique[key] = row
            elif previous is None:
                unique[key] = row
    dated, unknown = [], []
    for row in unique.values():
        at = archive_time(row)
        if at:
            dated.append((at, row))
        else:
            unknown.append(row)
    dated.sort(key=lambda x: x[0], reverse=True)
    return [row for _, row in dated] + unknown


def checked_status(stamp, now, limit, details=None):
    minutes = age_minutes(stamp, now)
    status = "ok" if -2 <= minutes <= limit else "stale"
    return {"status": status, "lastSuccessAtUtc": stamp, "details": details or []}


def ingest_report(root, now, status):
    path = root / "data/latest.json"
    old = read_json(path, {})
    candidate = read_json(root / "inbox/report.json")
    report = old
    error = []
    if candidate is not None:
        try:
            validate("report", candidate)
            at = report_time(candidate)
            local = parse_prague(candidate["updatedAtPrague"])
            if not at or at > now + timedelta(minutes=2) or not local or abs((local - at).total_seconds()) >= 60:
                raise ValueError("invalid report time")
            if not report_time(old) or at >= report_time(old):
                report = {**old, **candidate}
        except Exception as exc:
            error.append("NDX inbox: " + str(exc).split("\n")[0][:160])
    validate("report", report)
    at = report_time(report)
    archived = read_json(root / "archive/reports.json", {})
    archive = merge_archive(archived.get("archive"), old.get("archive"), report.get("archive"))
    full_history = archived.get("history", [])
    hist = {}
    for row in full_history + old.get("history", []) + report.get("history", []):
        hist[json.dumps(row, ensure_ascii=False, sort_keys=True)] = row
    atomic_json(root / "archive/reports.json", {"schemaVersion": 1, "archive": archive, "history": list(hist.values())})
    valid, problems = filter_news(report.get("news", []), "ndx", now)
    report = dict(report)
    report["news"] = valid
    report["archive"] = archive[:RULES["history"]["display"]]
    if at:
        report["reportAtUtc"] = iso_utc(at)
    atomic_json(path, report)
    projection = {k: v for k, v in report.items() if k not in ("archive", "history")}
    atomic_json(root / "data/current.json", projection)
    info = checked_status(iso_utc(at) if at else None, now, RULES["freshness"]["reportMinutes"], error + problems)
    if error or problems:
        info["status"] = "partial"
    status["report"] = info


def ingest_eu(root, now, status):
    path = root / "data/eu-news.json"
    old = read_json(path, {})
    row = old
    error = []
    candidate = read_json(root / "inbox/eu-news.json")
    if candidate is not None:
        try:
            validate("eu-news", candidate)
            attempt = parse_utc(candidate.get("lastAttemptAtUtc"))
            complete = parse_utc(candidate.get("checkedAtUtc"))
            prev_attempt = parse_utc(old.get("lastAttemptAtUtc"))
            kind = candidate.get("checkStatus")
            if not attempt or attempt > now + timedelta(minutes=2) or kind not in ("complete", "partial", "unavailable"):
                raise ValueError("EU source check status/attempt time missing")
            old_complete = parse_utc(old.get("checkedAtUtc"))
            if old_complete and (not complete or complete < old_complete):
                raise ValueError("complete check time regresses")
            if complete and complete > attempt + timedelta(minutes=1):
                raise ValueError("full check after actual attempt")
            if kind == "complete" and (not complete or abs((attempt - complete).total_seconds()) > 60):
                raise ValueError("complete check must use actual successful check time")
            if kind != "complete" and complete != parse_utc(old.get("checkedAtUtc")):
                # The prior inbox may have been replaced before its publisher ran.
                # Accept the verified items, never the uncommitted success timestamp.
                candidate = {**candidate, "checkedAtUtc": old.get("checkedAtUtc")}
                error.append("Partial EU check retained the last published complete-check timestamp")
            if kind == "complete" and candidate.get("coverageGaps"):
                raise ValueError("EU coverage gaps remain")
            if kind == "complete":
                dates = [news_time(x) for x in candidate["news"] if isinstance(x, dict)]
                if any(t and t > complete + timedelta(minutes=1) for t in dates):
                    raise ValueError("news after purported complete check")
            if not prev_attempt or attempt >= prev_attempt:
                row = {**old, **candidate}
                for key in ("coverageGaps", "coverageSources"):
                    if key not in candidate:
                        row.pop(key, None)
                if kind != "complete":
                    # Retain previously verified in-window events after partial outages.
                    keyed = {x.get("eventKey"): x for x in old.get("news", []) if isinstance(x, dict)}
                    keyed.update({x.get("eventKey"): x for x in candidate["news"] if isinstance(x, dict)})
                    row["news"] = list(keyed.values())
        except Exception as exc:
            error.append("EU inbox: " + str(exc).split("\n")[0][:160])
    valid, problems = filter_news(row.get("news", []), "eu", now)
    row = dict(row)
    row["news"] = valid
    full = parse_utc(row.get("checkedAtUtc"))
    latest = max((t for t in map(news_time, valid) if t), default=None)
    if not row.get("checkStatus"):
        row["checkStatus"] = "partial" if latest and (not full or latest > full + timedelta(minutes=1)) else "complete"
    if row["checkStatus"] == "complete" and latest and (not full or latest > full + timedelta(minutes=1)):
        row["checkStatus"] = "partial"
        error.append("Stored complete-check timestamp predates news; retain original timestamp")
    atomic_json(path, row)
    info = checked_status(row.get("checkedAtUtc"), now, RULES["freshness"]["sourceCheckMinutes"], error + problems)
    info["lastAttemptAtUtc"] = row.get("lastAttemptAtUtc")
    if row.get("checkStatus") != "complete" or error or problems:
        info["status"] = "partial" if valid else "stale"
        gaps = row.get("coverageGaps")
        if isinstance(gaps, list):
            info["details"].extend("EU coverage gap: " + gap[:140] for gap in gaps[:8] if isinstance(gap, str))
    status["eu-news"] = info


def ingest_economy(root, now, status):
    path = root / "data/economy.json"
    data = read_json(path, {})
    candidate = read_json(root / "inbox/economy.json")
    errors = []
    if candidate is not None:
        try:
            validate("economy", candidate)
            at = parse_utc(candidate["checkedAtUtc"])
            old = parse_utc(data.get("checkedAtUtc"))
            if not at or at > now + timedelta(minutes=2):
                raise ValueError("invalid economy check time")
            if not old or at >= old:
                old_rates = {x["id"]: x for x in data.get("rates", [])}
                old_gdp = {x["id"]: x for x in data.get("gdp", [])}
                if any(x["effectiveDate"] < old_rates.get(x["id"], {}).get("effectiveDate", "") for x in candidate["rates"]) or any((x["period"], x["releaseDate"]) < (old_gdp.get(x["id"], {}).get("period", ""), old_gdp.get(x["id"], {}).get("releaseDate", "")) for x in candidate["gdp"]):
                    raise ValueError("economy input regresses official observation")
                data = candidate
                atomic_json(path, data)
        except Exception as exc:
            errors.append(str(exc).split("\n")[0][:160])
    info = checked_status(data.get("checkedAtUtc"), now, RULES["freshness"]["sourceCheckMinutes"], errors)
    if errors:
        info["status"] = "partial"
    status["economy"] = info


def publish_reports(root, now, status):
    root = Path(root)
    for name, ingest in (("report", ingest_report), ("eu-news", ingest_eu), ("economy", ingest_economy)):
        try:
            ingest(root, now, status)
        except Exception as exc:
            status[name] = {"status": "failed", "details": [str(exc).split("\n")[0][:200]]}
