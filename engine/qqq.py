"""Apply QQQ valuation evidence from the accepted report independently of VXN and rates."""
from datetime import date
from engine.core import atomic_json, iso_utc, parse_utc, read_json


def merge_qqq(market, report, now):
    item = (report.get("riskEvidence") or {}).get("qqqForwardPE")
    if item is None:
        return False
    value = item["value"]
    source = item["source"]
    day = date.fromisoformat(item["asOf"])
    stamp = parse_utc(report.get("reportAtUtc"))
    if source not in ("https://stockanalysis.com/etf/qqq/", "https://stockanalysis.com/etf/qqq"):
        raise ValueError("unexpected QQQ source")
    if type(value) not in (int, float) or not 0 < value < 100:
        raise ValueError("invalid QQQ valuation")
    if not stamp or stamp > now or not 0 <= (stamp.date() - day).days <= 7:
        raise ValueError("invalid QQQ observation or report date")
    checked = parse_utc(item.get("verifiedAtUtc"))
    if "verifiedAtUtc" in item and (not checked or checked > now or checked.date() != day):
        raise ValueError("invalid QQQ verification time")
    previous = market.get("qqqForwardPEAsOf", "")
    prior_check = parse_utc(market.get("qqqForwardPEVerifiedAtUtc"))
    prior_report = parse_utc(market.get("qqqForwardPEReportAtUtc"))
    if day.isoformat() < previous or (prior_report and stamp < prior_report):
        raise ValueError("older QQQ evidence")
    if day.isoformat() == previous:
        # Legacy records have no individual timestamp. Order those by report time
        # only until a source-specific verification has been received.
        if prior_check and (not checked or checked <= prior_check):
            if market.get("qqqForwardPE") != value:
                raise ValueError("QQQ revision lacks a newer source check")
            return False
        if not checked and prior_report and stamp <= prior_report:
            if market.get("qqqForwardPE") != value:
                raise ValueError("conflicting QQQ values for the same report")
            return False
    if prior_check and not checked:
        raise ValueError("missing QQQ verification time")
    market.update(qqqForwardPE=value, qqqForwardPEAsOf=day.isoformat(),
                  qqqForwardPESource=source, qqqForwardPEReportAtUtc=iso_utc(stamp))
    if checked:
        market["qqqForwardPEVerifiedAtUtc"] = iso_utc(checked)
    return True


def reconcile_qqq(root, now, status):
    if "risk-model" not in status:
        return
    row = status["risk-model"]
    try:
        report = read_json(root / "data/current.json", {})
        path = root / "data/risk-model.json"
        model = read_json(path, {})
        if not model or not report.get("riskEvidence"):
            return
        if merge_qqq(model["market"], report, now):
            from engine.validation import validate
            validate("risk-model", model)
            atomic_json(path, model)
        item = report["riskEvidence"].get("qqqForwardPE")
        if item and read_json(path)["market"]["qqqForwardPE"] != item["value"]:
            raise ValueError("published QQQ valuation differs from report")
    except Exception as exc:
        if row.get("status") == "ok":
            row["status"] = "partial"
        row.setdefault("details", []).append("QQQ forward P/E: " + str(exc)[:160])
