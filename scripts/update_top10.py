#!/usr/bin/env python3
"""Rank verified Nasdaq-100 constituents by company market cap, across all sectors.
Membership: independently verified official Nasdaq snapshot.
Quotes: official Nasdaq constituent table; global CompaniesMarketCap ranking as backup.
Fail closed on stale membership, incomplete coverage or ambiguous quote signs.
"""
import math
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urljoin
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo
from bs4 import BeautifulSoup

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from engine.calendar import last_completed_session
from engine.core import atomic_json, iso_utc, parse_utc, read_json
from engine.providers import nasdaq

MEMBERS_URL = nasdaq.MEMBERS_URL
SOURCE_URL = 'https://companiesmarketcap.com/'
OUT = Path('data/top10.json')
MEMBERS_OUT = Path('data/ndx-constituents.json')
HEADERS = {'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'en-US,en;q=0.9',
           'Cache-Control': 'no-cache', 'Pragma': 'no-cache'}


def fetch(url, accept='text/html'):
    request = Request(url, headers={**HEADERS, 'Accept': accept})
    with urlopen(request, timeout=25) as response:
        raw = response.read(5_000_001)
        if len(raw) > 5_000_000:
            raise ValueError('CompaniesMarketCap response too large')
        return raw.decode('utf-8')


def money(text):
    text = text.replace(',', '').replace('\u00a0', ' ').strip()
    match = re.fullmatch(r'\$?\s*(\d+(?:\.\d+)?)\s*([TBM])?', text, re.I)
    if not match:
        raise ValueError('Unparseable USD value: '+repr(text))
    unit = (match.group(2) or '').upper()
    value = float(match.group(1))*{'T': 1e12, 'B': 1e9, 'M': 1e6, '': 1}[unit]
    if not math.isfinite(value) or value <= 0:
        raise ValueError('Invalid USD value')
    return value


def daily_change(cell):
    text = cell.get_text(' ', strip=True).replace('\u2212', '-').replace(',', '.')
    match = re.search(r'([+\-]?\d+(?:\.\d+)?)\s*%', text)
    if not match:
        raise ValueError('Missing daily percentage')
    value = float(match.group(1))
    if abs(value) > 100:
        raise ValueError('Unexpected daily percentage')
    if value == 0 or match.group(1).startswith(('+', '-')):
        return value
    tokens = ' '.join(' '.join(node.get('class', [])) for node in [cell, *cell.find_all(True)]).lower()
    down = bool(re.search(r'(?:^|[ _-])(?:red|negative|down)(?:$|[ _-])', tokens)) or any(c in text for c in ('▼','▾','↘'))
    up = bool(re.search(r'(?:^|[ _-])(?:green|positive|up)(?:$|[ _-])', tokens)) or any(c in text for c in ('▲','▴','↗'))
    if down == up:
        raise ValueError('Ambiguous daily percentage sign')
    return -value if down else value


def company_key(ticker):
    # Company-level market cap counts Alphabet once, not once per share class.
    return 'ALPHABET' if ticker in ('GOOG', 'GOOGL') else ticker


# The site changed its visible headers to include responsive abbreviations.
HEADER_ALIASES = {
    'rank': {'rank', 'rank#', 'rank #', '#'},
    'name': {'name', 'company', 'company name'},
    'market cap': {'market cap', 'market cap m. cap', 'm. cap', 'market capitalization'},
    'price': {'price'},
    'today': {'today', 'today 1d', '1d', 'daily change', 'change (1d)'},
}


def header_positions(table):
    labels = [' '.join(th.get_text(' ', strip=True).lower().split())
              for th in table.select('thead th')]
    positions = {}
    for key, aliases in HEADER_ALIASES.items():
        matches = [i for i, label in enumerate(labels) if label in aliases]
        if len(matches) != 1:
            return None, labels
        positions[key] = matches[0]
    return positions, labels


def rank_number(cell):
    for attr in ('data-sort', 'data-order'):
        value = cell.get(attr, '')
        if re.fullmatch(r'\d+', value):
            return int(value)
    # A change-in-rank badge precedes the actual rank in the new layout.
    text = cell.get_text(' ', strip=True).replace(',', '')
    match = re.search(r'(\d+)$', text)
    if not match:
        raise ValueError('CompaniesMarketCap: missing numeric global rank')
    return int(match.group(1))


def price_value(cell):
    price_node = cell.select_one('.price')
    text = (price_node if price_node is not None else cell).get_text(' ', strip=True)
    # Mobile markup can repeat the daily return after the price.
    match = re.fullmatch(r'(\$?\s*[\d,.]+)(?:\s+[+−-]?[\d.,]+\s*%)?', text)
    if not match:
        raise ValueError('CompaniesMarketCap: unparseable price cell: '+repr(text))
    return money(match.group(1))


def ranked_page(html, eligible):
    soup = BeautifulSoup(html, 'html.parser')
    observed_headers = []
    for table in soup.select('table'):
        positions, headers = header_positions(table)
        observed_headers.append(headers)
        if positions is None:
            continue
        all_rows, included = [], {}
        for tr in table.select('tbody tr'):
            cells = tr.find_all('td', recursive=False)
            if len(cells) < len(headers):
                continue
            rank = rank_number(cells[positions['rank']])
            name_cell = cells[positions['name']]
            ticker_node = name_cell.select_one('.company-code')
            if ticker_node is None:
                raise ValueError('Missing exact ticker field at global rank '+str(rank))
            # Responsive CMC markup embeds a mobile rank badge inside
            # .company-code; remove only that explicit decoration.
            for badge in ticker_node.select('.rank'):
                badge.decompose()
            ticker = ticker_node.get_text('', strip=True).strip()
            if not re.fullmatch(r'[A-Z0-9][A-Z0-9.\-]{0,19}', ticker):
                raise ValueError('Invalid exact ticker at global rank '+str(rank))
            cap = money(cells[positions['market cap']].get_text(' ', strip=True))
            all_rows.append((rank,cap))
            if ticker not in eligible:
                continue
            price = price_value(cells[positions['price']])
            change = daily_change(cells[positions['today']])
            name_node = name_cell.select_one('.company-name')
            name = name_node.get_text(' ', strip=True) if name_node else ticker
            link = name_cell.select_one('a[href]')
            item = {'ticker':ticker,'name':name,'marketCapUsd':round(cap),
                    'priceUsd':round(price,2),'changePercent':round(change,2),
                    'sourceUrl':urljoin(SOURCE_URL,link['href']) if link else SOURCE_URL,
                    'indexMembershipVerified':True}
            key = company_key(ticker)
            # Preserve the displayed class's own price, without adding duplicate company caps.
            if key not in included or ticker == 'GOOG':
                included[key] = item
        all_rows.sort()
        ranks = [rank for rank,_ in all_rows]
        if len(ranks) < 50 or ranks != list(range(1,len(ranks)+1)):
            raise ValueError('Global company ranking coverage is incomplete')
        caps = [cap for _,cap in all_rows]
        if any(a < b*0.999 for a,b in zip(caps,caps[1:])):
            raise ValueError('Global ranking is not sorted by market cap')
        top = sorted(included.values(),key=lambda item:item['marketCapUsd'],reverse=True)[:10]
        if len(top) != 10 or top[-1]['marketCapUsd'] <= caps[-1]:
            raise ValueError('Insufficient global ranking coverage for the full Top 10')
        return top, len(all_rows), len(included)
    raise ValueError('CompaniesMarketCap: global ranking headers not found; observed ' + repr(observed_headers)[:160])


def nasdaq_ranked(rows, eligible):
    """Full constituent coverage; one company per ticker except Alphabet."""
    if {str(row['symbol']).strip().upper() for row in rows} != set(eligible):
        raise ValueError('Nasdaq ranking membership differs from independently verified snapshot')
    included = {}
    for row in rows:
        ticker = str(row['symbol']).strip().upper()
        try:
            cap = money(str(row['marketCap']))
            price = money(str(row['lastSalePrice']))
            if cap < 1e6 or not re.fullmatch(r'[+−-]?\d+(?:\.\d+)?%', str(row['percentageChange'])):
                raise ValueError('invalid market cap or daily change')
            change = float(str(row['percentageChange']).replace('−', '-').rstrip('%'))
            if not math.isfinite(change) or abs(change) > 100:
                raise ValueError('invalid daily change')
            if change and row.get('deltaIndicator') != ('up' if change > 0 else 'down'):
                raise ValueError('daily change sign conflicts with deltaIndicator')
            name = row['companyName'].strip()
            if not name:
                raise ValueError('missing company name')
        except (KeyError, TypeError, AttributeError, ValueError) as exc:
            raise ValueError(f'Nasdaq ranking: invalid quote for {ticker}: {exc}') from exc
        item = {'ticker': ticker, 'name': name, 'marketCapUsd': round(cap),
                'priceUsd': round(price, 2), 'changePercent': round(change, 2),
                'sourceUrl': MEMBERS_URL, 'indexMembershipVerified': True}
        key = company_key(ticker)
        # Nasdaq reports issuer-level caps for both Alphabet classes; choose
        # the same canonical class as our CompaniesMarketCap ranking, never sum.
        if key not in included or ticker == 'GOOG':
            included[key] = item
    if len(included) < 10:
        raise ValueError('Nasdaq ranking has fewer than ten distinct companies')
    return sorted(included.values(), key=lambda x: x['marketCapUsd'], reverse=True)[:10], len(included)


class MembershipMismatch(ValueError):
    """A fresh authoritative list contradicts the previously verified list."""


def retrieve():
    now = datetime.now(timezone.utc)
    membership = nasdaq.load_members(MEMBERS_OUT, now)
    eligible = set(membership['symbols'])
    source_date = membership['sourceDate']
    checked = parse_utc(membership['checkedAtUtc'])
    membership_lookup = 'verified-snapshot' if (now-checked).total_seconds() <= 65*60 else 'cached'
    try:
        rows, symbols, quote_date = nasdaq.parse_response(nasdaq.fetch(), datetime.now(timezone.utc))
        if set(symbols) != eligible or quote_date < source_date:
            raise MembershipMismatch('Nasdaq ranking membership differs from verified snapshot or predates it')
        previous = read_json(OUT, {}) or {}
        if quote_date < previous.get('rankingSourceDate', ''):
            raise MembershipMismatch('Nasdaq ranking source predates previous official ranking')
        if quote_date < last_completed_session(datetime.now(timezone.utc)).isoformat():
            raise ValueError('Nasdaq ranking source date predates last completed cash session')
        top, candidates = nasdaq_ranked(rows, eligible)
        source, source_url = 'Nasdaq', MEMBERS_URL
        extra = {'rankingUniverse': 'complete Nasdaq-100 membership',
                 'rankingSourceDate': quote_date, 'securitiesChecked': len(rows)}
        membership_lookup = 'retrieved'
    except MembershipMismatch:
        raise
    except (OSError, ValueError, TypeError, KeyError) as exc:
        reason = f'{type(exc).__name__}: {exc}'
        print('Nasdaq ranking unavailable:', reason, file=sys.stderr)
        # The membership snapshot remains independent of the fallback. The
        # global table must prove its coverage beyond our tenth-ranked company.
        try:
            top, coverage, candidates = ranked_page(fetch(SOURCE_URL), eligible)
        except (OSError, ValueError, TypeError, KeyError) as backup:
            raise ValueError(f'Both ranking providers failed: Nasdaq: {reason[:100]}; CompaniesMarketCap: {backup}') from backup
        source, source_url = 'CompaniesMarketCap', SOURCE_URL
        extra = {'rankingUniverse': 'global ranking filtered to Nasdaq-100',
                 'globalCompaniesChecked': coverage, 'fallbackReason': reason[:200]}
    now = datetime.now(timezone.utc)
    output = {'source':source,'sourceUrl':source_url,'market':'Nasdaq-100','currency':'USD',
              'fetchedAtUtc':iso_utc(now),
              'fetchedAtPrague':now.astimezone(ZoneInfo('Europe/Prague')).strftime('%d. %m. %Y %H:%M'),
              'timestampKind':'retrieval; quote time not supplied by source',
              'constituentsSourceUrl':MEMBERS_URL,'constituentsAsOf':source_date,
              'constituentsCheckedAtUtc':membership['checkedAtUtc'],
              'membershipLookup':membership_lookup,
              'constituentSecurityCount':len(eligible),'rankingScope':'all sectors; company market cap',
              'eligibleCompaniesCompared':candidates,'companies':top, **extra}
    atomic_json(OUT,output)
    print('Verified Top 10 via '+source+': '+', '.join(item['ticker'] for item in top))


if __name__ == '__main__':
    try:
        retrieve()
    except Exception as exc:
        print('Top10 update FAILED; previous snapshot preserved: '+type(exc).__name__+': '+str(exc),file=sys.stderr)
        raise SystemExit(1)
