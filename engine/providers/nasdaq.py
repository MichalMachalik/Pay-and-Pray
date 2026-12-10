"""Official Nasdaq-100 constituents; quote fields are optional for membership."""
import json
import re
from datetime import datetime
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo
from engine.core import parse_utc

MEMBERS_URL = "https://api.nasdaq.com/api/quote/list-type/nasdaq100"
NY = ZoneInfo("America/New_York")
TICKER = re.compile(r"[A-Z][A-Z0-9.\-]{0,9}")


def fetch():
    req = Request(MEMBERS_URL, headers={
        "User-Agent": "Mozilla/5.0", "Accept": "application/json",
        "Accept-Language": "en-US,en;q=0.9", "Cache-Control": "no-cache",
        "Referer": "https://www.nasdaq.com/",
    })
    with urlopen(req, timeout=25) as response:
        raw = response.read(2_000_001)
        if len(raw) > 2_000_000:
            raise ValueError("Nasdaq membership response too large")
        return json.loads(raw)


def parse_date(value):
    for fmt in ("%b %d, %Y", "%b %d, %Y %I:%M %p", "%B %d, %Y", "%Y-%m-%d", "%m/%d/%Y"):
        try:
            return datetime.strptime(str(value or "").strip(), fmt).date()
        except ValueError:
            pass
    raise ValueError("Nasdaq: unrecognized source date: " + repr(value))


def validate_members(symbols, source_date, now):
    if (not isinstance(symbols, list) or not 99 <= len(symbols) <= 110
            or not all(isinstance(t, str) and TICKER.fullmatch(t) for t in symbols)
            or len(set(symbols)) != len(symbols)):
        raise ValueError("Nasdaq: incomplete, duplicate or malformed membership")
    age = (now.astimezone(NY).date() - source_date).days
    if not 0 <= age <= 7:
        raise ValueError("Nasdaq: stale or future membership source date: " + source_date.isoformat())


def parse_response(payload, now):
    try:
        data = payload["data"]
        rows = data["data"]["rows"]
        if not isinstance(rows, list) or int(data["totalrecords"]) != len(rows) or int(data.get("offset", 0)) != 0:
            raise ValueError("Nasdaq: paginated or truncated membership response")
        symbols = [str(row["symbol"]).strip().upper() for row in rows]
        source_date = parse_date(data["date"])
    except (KeyError, TypeError, AttributeError) as exc:
        raise ValueError("Nasdaq: missing membership response fields") from exc
    validate_members(symbols, source_date, now)
    return rows, sorted(symbols), source_date.isoformat()


def load_members(path, now):
    saved = json.loads(path.read_text(encoding="utf-8"))
    if saved.get("sourceUrl") != MEMBERS_URL or saved.get("index") != "NDX":
        raise ValueError("Nasdaq: unverified saved membership source")
    symbols = saved.get("symbols")
    validate_members(symbols, parse_date(saved.get("sourceDate")), now)
    checked = parse_utc(saved.get("checkedAtUtc"))
    if checked is None or not 0 <= (now - checked).total_seconds() <= 7 * 86400:
        raise ValueError("Nasdaq: saved membership verification is stale or invalid")
    return saved
