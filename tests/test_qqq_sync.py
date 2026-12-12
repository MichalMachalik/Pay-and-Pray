import unittest
from engine.core import parse_utc
from engine.qqq import merge_qqq


class TestQQQ(unittest.TestCase):
    def setUp(self):
        self.now = parse_utc("2026-12-12T06:00:00Z")
        self.market = {"qqqForwardPE": 18.44, "qqqForwardPEAsOf": "2026-12-12"}
        self.item = {"value": 18.36, "asOf": "2026-12-12", "source": "https://stockanalysis.com/etf/qqq/"}
        self.report = {"reportAtUtc": "2026-12-12T03:59:48Z", "riskEvidence": {"qqqForwardPE": self.item}}

    def apply(self):
        return merge_qqq(self.market, self.report, self.now)

    def test_correct_legacy_and_ignore_repeat(self):
        self.assertTrue(self.apply())
        self.assertEqual(self.market["qqqForwardPE"], 18.36)
        self.assertFalse(self.apply())
        self.item["value"] = 18.44
        with self.assertRaises(ValueError):
            self.apply()
        self.report["reportAtUtc"] = "2026-12-12T03:00:00Z"
        with self.assertRaises(ValueError):
            self.apply()
        self.assertEqual(self.market["qqqForwardPE"], 18.36)

    def test_newer_intraday_check_only(self):
        self.item["verifiedAtUtc"] = "2026-12-12T03:59:00Z"
        self.apply()
        self.item["value"] = 18.31
        self.report["reportAtUtc"] = "2026-12-12T05:30:00Z"
        for stamp in ("2026-12-12T03:58:00Z", "2026-12-12T03:59:00Z", "2026-12-12T07:00:00Z"):
            self.item["verifiedAtUtc"] = stamp
            with self.assertRaises(ValueError):
                self.apply()
        self.assertEqual(self.market["qqqForwardPE"], 18.36)
        self.item["verifiedAtUtc"] = "2026-12-12T05:20:00Z"
        self.assertTrue(self.apply())
        self.assertEqual(self.market["qqqForwardPE"], 18.31)

    def test_reject_invalid_evidence(self):
        for key, value in [("source", "https://stockanalysis.com/etf/spy/"), ("value", True),
                           ("value", -1), ("asOf", "2026-12-11"), ("asOf", "2026-12-13")]:
            with self.subTest(key=key, value=value):
                original = self.item[key]
                self.item[key] = value
                with self.assertRaises(ValueError):
                    self.apply()
                self.assertEqual(self.market["qqqForwardPE"], 18.44)
                self.item[key] = original
