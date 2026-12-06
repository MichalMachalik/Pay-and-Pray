"""Offline regression fixtures for observed provider formats and revisions."""
import json
from datetime import datetime, timezone
from unittest.mock import patch
from urllib.error import URLError

import update_breadth as breadth
import update_members as members
import update_top10 as top
from engine import orchestrator
from engine.core import iso_utc
from engine.providers import nasdaq
from engine.validation import validate

NOW = datetime(2026, 12, 6, 15, tzinfo=timezone.utc)
DATE = "2026-12-04"
TICKERS = ["GOOGL", "GOOG"] + [f"T{i}" for i in range(99)]


class Clock(datetime):
    @classmethod
    def now(cls, tz=None):
        return NOW.astimezone(tz) if tz else NOW.replace(tzinfo=None)


def payload():
    rows = [{"symbol": t, "marketCap": f"{(200-i)*10**9:,}",
             "lastSalePrice": "$123.45", "percentageChange": "-1.25%",
             "deltaIndicator": "down", "companyName": t}
            for i, t in enumerate(TICKERS)]
    return {"data": {"date": "Dec 4, 2026", "totalrecords": len(rows),
                     "offset": 0, "data": {"rows": rows}}}


def saved_members(path, checked=None):
    record = {"index": "NDX", "sourceUrl": nasdaq.MEMBERS_URL, "sourceDate": DATE,
              "checkedAtUtc": checked or iso_utc(NOW), "symbols": TICKERS}
    path.write_text(json.dumps(record))
    return record


def global_html(new=True, count=50):
    rank, cap, day = ("Rank#", "Market Cap M. Cap", "Today 1d") if new else ("Rank", "Market Cap", "Today")
    rows = []
    for i in range(1, count+1):
        ticker = TICKERS[i-1] if i <= 12 else f"OTHER{i}"
        displayed_rank = f'<span>1</span> {i}' if new and i > 1 else str(i)
        price = '<div class="price">$123.45</div><div class="price-1d">1.25%</div>' if new else '$123.45'
        ticker_markup = f'<span class="rank">{i}</span>{ticker}' if new else ticker
        rows.append(f'<tr><td></td><td>{displayed_rank}</td><td><span class="company-name">{ticker}</span>'
                    f'<span class="company-code">{ticker_markup}</span></td><td>${201-i} B</td>'
                    f'<td>{price}</td><td class="percentage-red">1.25%</td></tr>')
    return f'<table><thead><tr><th></th><th>{rank}</th><th>Name</th><th>{cap}</th><th>Price</th><th>{day}</th></tr></thead><tbody>' + "".join(rows) + "</tbody></table>"


def test_nasdaq_rank_uses_company_not_share_class_and_full_coverage():
    data = payload()
    rows, symbols, _ = nasdaq.parse_response(data, NOW)
    items, compared = top.nasdaq_ranked(rows, symbols)
    assert compared == 100
    assert items[0]["ticker"] == "GOOG"
    assert items[0]["marketCapUsd"] == 199*10**9
    assert "GOOGL" not in {row["ticker"] for row in items}
    rows[-1]["marketCap"] = "N/A"
    import pytest
    with pytest.raises(ValueError, match="invalid quote for"):
        top.nasdaq_ranked(rows, symbols)


def test_membership_never_requires_quote_fields_and_rejects_duplicates(tmp_path):
    data = payload()
    data["data"]["data"]["rows"] = [{"symbol": t} for t in TICKERS]
    out = tmp_path/"ndx-constituents.json"
    with patch.object(members, "OUT", out), patch.object(members, "datetime", Clock), patch.object(nasdaq, "fetch", return_value=data):
        members.main()
        before = out.read_bytes()
        data["data"]["data"]["rows"][-1] = {"symbol": TICKERS[0]}
        import pytest
        with pytest.raises(ValueError, match="duplicate"):
            members.main()
        assert out.read_bytes() == before


def test_cmc_old_and_new_headers_preserve_sign_and_coverage():
    for version in (False, True):
        rows, checked, compared = top.ranked_page(global_html(version), set(TICKERS))
        assert checked == 50 and compared == 11
        assert rows[0]["ticker"] == "GOOG"
        assert rows[0]["priceUsd"] == 123.45 and rows[0]["changePercent"] == -1.25
        assert len(rows) == 10
    import pytest
    with pytest.raises(ValueError, match="coverage"):
        top.ranked_page(global_html(count=49), set(TICKERS))
    with pytest.raises(ValueError, match="headers"):
        top.ranked_page(global_html().replace("Today 1d", "Last week"), set(TICKERS))


def test_rankings_fallback_and_preserve_snapshot(tmp_path):
    import pytest
    member_path, output = tmp_path/"ndx-constituents.json", tmp_path/"top10.json"
    saved_members(member_path)
    member_bytes = member_path.read_bytes()
    with patch.object(top, "MEMBERS_OUT", member_path), patch.object(top, "OUT", output), patch.object(top, "datetime", Clock):
        with patch.object(nasdaq, "fetch", return_value=payload()):
            top.retrieve()
        official = json.loads(output.read_text())
        validate("top10", official)
        assert official["source"] == "Nasdaq"
        assert official["rankingSourceDate"] == DATE
        assert official["fetchedAtUtc"] == iso_utc(NOW)
        assert official["securitiesChecked"] == 101
        assert member_path.read_bytes() == member_bytes
        with patch.object(nasdaq, "fetch", side_effect=URLError("offline")), patch.object(top, "fetch", return_value=global_html()):
            top.retrieve()
        fallback = json.loads(output.read_text())
        assert fallback["source"] == "CompaniesMarketCap"
        assert "offline" in fallback["fallbackReason"]
        assert fallback["globalCompaniesChecked"] == 50
        before = output.read_bytes()
        with patch.object(nasdaq, "fetch", side_effect=URLError("offline")), patch.object(top, "fetch", return_value="<html>unavailable</html>"):
            with pytest.raises(ValueError, match="Both ranking providers failed"):
                top.retrieve()
        assert output.read_bytes() == before
        assert member_path.read_bytes() == member_bytes
        changed = payload()
        changed["data"]["data"]["rows"][-1]["symbol"] = "NEW"
        with patch.object(nasdaq, "fetch", return_value=changed), patch.object(top, "fetch") as backup:
            with pytest.raises(top.MembershipMismatch):
                top.retrieve()
            backup.assert_not_called()
        assert output.read_bytes() == before


def table(value):
    return '<table><tr><th>Date</th><th>Total Stocks</th><th>&gt; SMA50</th></tr>' + f'<tr><td>{DATE}</td><td>101</td><td>{value}</td></tr></table>'


def test_breadth_revision_requires_agreement_and_keeps_audit(tmp_path):
    import pytest
    output = tmp_path/"breadth.json"
    saved_members(tmp_path/"ndx-constituents.json")
    (tmp_path/"oversold.json").write_text(json.dumps({"instrument": "^NDX", "schemaVersion": 1, "ndxClose": 25000, "asOf": DATE}))
    old = breadth.stockcurry_snapshot(table("47.52%"), NOW, DATE)
    old.update(collectedAtUtc="2026-12-04T22:00:00Z", checkedAtUtc="2026-12-05T18:00:00Z")
    output.write_text(json.dumps(old))
    before = output.read_bytes()
    with patch.object(breadth, "OUT", output), patch.object(breadth, "datetime", Clock):
        for wrong in ("48 / 101", "49 / 100"):
            with patch.object(breadth, "fetch_stockcurry", side_effect=[table("48.51%"), table(wrong)]):
                with pytest.raises(ValueError):
                    breadth.main()
            assert output.read_bytes() == before
        with patch.object(breadth, "fetch_stockcurry", side_effect=[table("48.51%"), table("49 / 101")]):
            breadth.main()
        corrected = json.loads(output.read_text())
        validate("breadth", corrected)
        assert corrected["aboveCount"] == 49
        assert corrected["asOf"] == DATE
        assert corrected["collectedAtUtc"] == iso_utc(NOW)
        audit = corrected["revisionHistory"][0]
        assert audit["previous"]["aboveCount"] == 48 and audit["revised"]["aboveCount"] == 49
        assert audit["previous"]["collectedAtUtc"] == old["collectedAtUtc"]
        assert audit["countSourceUrl"] == breadth.COUNT_URL
        with patch.object(breadth, "fetch_stockcurry", return_value=table("48.51%")) as fetch:
            breadth.main()
            fetch.assert_called_once_with()
        assert json.loads(output.read_text()) == corrected


def test_breadth_separate_tables_do_not_inherit_header():
    import pytest
    html = table("48.51%").replace(f'<tr><td>{DATE}</td><td>101</td><td>48.51%</td></tr>', '')
    html += f'<table><tr><td>{DATE}</td><td>101</td><td>48.51%</td></tr></table>'
    with pytest.raises(ValueError, match="no verified"):
        breadth.stockcurry_snapshot(html, NOW, DATE)


def test_membership_has_independent_publication_boundary():
    blocks = {block["id"]: block for block in orchestrator.BLOCKS}
    assert blocks["ndx-constituents"]["outputs"] == ["data/ndx-constituents.json"]
    assert blocks["top10"]["outputs"] == ["data/top10.json"]
    ids = list(blocks)
    assert ids.index("ndx-constituents") < ids.index("top10") < ids.index("breadth")
    assert blocks["ndx-constituents"]["intervalMinutes"] == blocks["top10"]["intervalMinutes"] == 55


def test_failed_ranking_cannot_roll_back_successful_membership_and_keeps_diagnostic(tmp_path):
    from pathlib import Path
    from subprocess import CompletedProcess
    data_dir = tmp_path/"data"
    data_dir.mkdir()
    member_path = data_dir/"ndx-constituents.json"
    output = data_dir/"top10.json"
    old = saved_members(member_path, "2026-12-05T12:00:00Z")
    output.write_bytes((Path(__file__).resolve().parents[1]/"data/top10.json").read_bytes())
    before = output.read_bytes()
    blocks = {block["id"]: block for block in orchestrator.BLOCKS}

    def simulate(args, **kwargs):
        if args[-1] == "scripts/update_members.py":
            saved_members(member_path)
            return CompletedProcess(args, 0, "Verified membership", "")
        assert args[-1] == "scripts/update_top10.py"
        output.write_text("partial invalid output")
        return CompletedProcess(args, 1, "", "Traceback:\n  file.py line 178\nValueError: missing ranking table")

    with patch.object(orchestrator, "ROOT", tmp_path), patch.object(orchestrator, "utc_now", return_value=NOW), patch.object(orchestrator.subprocess, "run", side_effect=simulate):
        membership = orchestrator.refresh(blocks["ndx-constituents"], NOW, {}, force=True)
        ranking = orchestrator.refresh(blocks["top10"], NOW, {}, force=True)
    assert membership["status"] == "ok"
    assert ranking["status"] == "failed"
    assert "ValueError: missing ranking table" in ranking["details"][0]
    assert output.read_bytes() == before
    updated = json.loads(member_path.read_text())
    assert updated["checkedAtUtc"] == iso_utc(NOW)
    assert updated["checkedAtUtc"] != old["checkedAtUtc"]
