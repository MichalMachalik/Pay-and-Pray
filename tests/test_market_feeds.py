"""Regression checks for provider outages and dated quote fallbacks."""
import io
import json
import os
import runpy
import sys
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch
from urllib.error import URLError

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"
sys.path.insert(0, str(SCRIPTS))
import update_top10 as ranking


class QuoteTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        previous = Path.cwd()
        os.chdir(tmp.name)
        self.addCleanup(os.chdir, previous)
        self.file = Path("data/futures.json")
        self.now = int(datetime.now(timezone.utc).timestamp()) - 60

    def update(self, *, market_time=None, timestamps=(), closes=(), price=26000, symbol="NQ=F"):
        meta = {"symbol": symbol, "regularMarketTime": market_time, "regularMarketPrice": price,
                "chartPreviousClose": 25000}
        result = {"meta": meta, "timestamp": timestamps, "indicators": {"quote": [{"close": closes}]}}
        response = io.BytesIO(json.dumps({"chart": {"result": [result]}}).encode())
        with patch("urllib.request.urlopen", return_value=response):
            runpy.run_path(str(SCRIPTS / "update_futures.py"))

    def test_timestamped_market_price_fills_missing_bars(self):
        self.update(market_time=self.now)
        row = json.loads(self.file.read_text())
        self.assertEqual((row["price"], row["changePercent"], row["quoteField"]), (26000, 4, "regularMarketPrice"))
        self.assertEqual(datetime.fromisoformat(row["quotedAtUtc"].replace("Z", "+00:00")).timestamp(), self.now)

    def test_invalid_or_older_metadata_preserves_last_quote(self):
        self.update(timestamps=[self.now], closes=[26100])
        before = self.file.read_bytes()
        for args in ({"market_time": self.now - 10}, {"price": 0, "market_time": self.now},
                     {"market_time": self.now - 90000}, {"market_time": self.now + 3600},
                     {"market_time": self.now, "symbol": "OTHER"}, {}):
            with self.subTest(args=args), self.assertRaises(SystemExit):
                self.update(**args)
            self.assertEqual(self.file.read_bytes(), before)


class ConstituentsTests(unittest.TestCase):
    def test_current_nasdaq_response_can_include_a_time(self):
        now = datetime(2026, 11, 23, 20, 6, tzinfo=timezone.utc)
        rows = [{"symbol": f"TEST{i}"} for i in range(101)]
        payload = {"data": {
            "date": "Nov 23, 2026 3:05 PM",
            "totalrecords": len(rows),
            "data": {"rows": rows},
        }}
        with patch.object(ranking, "fetch", return_value=json.dumps(payload)):
            symbols, source_date, refreshed = ranking.current_members(now)
        self.assertEqual(symbols, {row["symbol"] for row in rows})
        self.assertEqual(source_date, "2026-11-23")
        self.assertTrue(refreshed)

    def test_only_recent_official_snapshot_can_substitute_for_unavailable_feed(self):
        now = datetime(2026, 4, 14, 16, tzinfo=timezone.utc)
        with tempfile.TemporaryDirectory() as tmp:
            members = Path(tmp) / "members.json"
            with patch.object(ranking, "MEMBERS_OUT", members), patch.object(ranking, "fetch", side_effect=URLError("offline")):
                for age, source, count, valid in [(7, ranking.MEMBERS_URL, 100, True),
                                                  (8, ranking.MEMBERS_URL, 100, False),
                                                  (1, "https://example.invalid/", 100, False),
                                                  (1, ranking.MEMBERS_URL, 3, False)]:
                    date = (now - timedelta(days=age)).date().isoformat()
                    record = {"sourceDate": date, "sourceUrl": source, "index": "NDX",
                              "symbols": [f"TEST{i}" for i in range(count)]}
                    members.write_text(json.dumps(record))
                    with self.subTest(age=age, source=source, count=count):
                        if valid:
                            symbols, actual, refreshed = ranking.current_members(now)
                            self.assertEqual((len(symbols), actual, refreshed), (count, date, False))
                        else:
                            with self.assertRaises(ValueError):
                                ranking.current_members(now)
                    self.assertEqual(json.loads(members.read_text()), record)


class RankingTableTests(unittest.TestCase):
    """Both the legacy and the current responsive table markup must remain valid."""

    def table(self, responsive=True, broken_rank=False, omitted_rank=None, ambiguous_change=False):
        headers = [
            '', '<span class="th-long">Rank</span><span class="th-short">#</span>',
            'Name', '<span class="th-long">Market Cap</span><span class="th-short">M. Cap</span>',
            'Price', '<span class="th-long">Today</span><span class="th-short">1d</span>',
            'Price (30 days)', 'Country',
        ] if responsive else ['', 'Rank', 'Name', 'Market Cap', 'Price', 'Today', 'Price (30 days)', 'Country']
        rows = []
        for i in range(1, 61):
            if i == omitted_rank:
                continue
            ticker = f'TEST{i}'
            rank = f'<span class="mover up"><i></i>1</span>{i}' if responsive else str(i)
            code = f'<span class="rank">{i}</span>{ticker}' if responsive else ticker
            pct = f'<span class="percentage-{"red" if i % 2 else "green"}">1.25%</span>'
            if ambiguous_change and i == 1:
                pct = '1.25%'
            price = f'<div class="price">$123.45</div><div class="price-1d">{pct}</div>' if responsive else '$123.45'
            sort_rank = i + 1 if broken_rank and i == 7 else i
            rows.append(f'<tr><td></td><td data-sort="{sort_rank}">{rank}</td>'
                        f'<td><a href="/test{i}/overview/"><div class="company-name">Company {i}</div>'
                        f'<div class="company-code">{code}</div></a></td>'
                        f'<td><span>$</span>{1000-i} B</td><td>{price}</td><td>{pct}</td><td></td><td>USA</td></tr>')
        head = ''.join(f'<th>{h}</th>' for h in headers)
        return '<table><thead><tr>'+head+'</tr></thead><tbody>'+''.join(rows)+'</tbody></table>'

    def test_responsive_and_legacy_table_have_identical_financial_rows(self):
        eligible = {f'TEST{i}' for i in range(1, 12)}
        modern = ranking.ranked_page(self.table(), eligible)
        legacy = ranking.ranked_page(self.table(responsive=False), eligible)
        self.assertEqual(modern, legacy)
        top, count, candidates = modern
        self.assertEqual((count, candidates), (60, 11))
        self.assertEqual([x['ticker'] for x in top], [f'TEST{i}' for i in range(1, 11)])
        self.assertEqual((top[0]['priceUsd'], top[0]['marketCapUsd'], top[0]['changePercent']), (123.45, 999_000_000_000, -1.25))
        self.assertEqual(top[1]['changePercent'], 1.25)
        self.assertTrue(all(x['indexMembershipVerified'] for x in top))

    def test_malformed_rank_gap_or_ambiguous_change_fails_closed(self):
        eligible = {f'TEST{i}' for i in range(1, 12)}
        for options in ({'broken_rank': True}, {'omitted_rank': 7}, {'ambiguous_change': True}):
            with self.subTest(options=options), self.assertRaises(ValueError):
                ranking.ranked_page(self.table(**options), eligible)

