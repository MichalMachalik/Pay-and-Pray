# Pay & Pray reporting contract (2.0)

This file is the single editorial policy; numerical limits and source rules are in rules.json and sources.json.
All timestamps are UTC ISO 8601 for machine use; Czech display dates use Europe/Prague.
Never use external GitHub repositories, social media, unverified aggregators, broker/CFD or personal account data.

## Responsibilities

- ChatGPT searches and verifies financial and macro news, performs analysis and writes only the public input files in inbox/.
- The central GitHub publisher independently checks market data, validates inputs, merges history, publishes data/ and requests Pages deployment.
- Main and backup retain their hourly schedules. The backup must inspect each independent block, not only the age of the Nasdaq report.
- Never edit HTML, workflows, scripts or public output files as part of routine reporting. Never manufacture timestamps or quotes to hide a source outage.

## Inputs

- inbox/report.json: complete compatible report object based on current data/latest.json (keep its schema and all still-valid fields). Include reportAtUtc and updatedAtPrague corresponding to the actual report minute; include one dated archive record for this check, with 1–3 directly supporting HTTPS sourceLinks. Existing archive is kept by the publisher. Cash NDX (not NQ or CFD) must include actual quote time, state, source and isDailyClose=true only if the closing quote is verified. Preserve original quote date when closed or unavailable.
- inbox/eu-news.json: schemaVersion 1, id eu-market-news, checkedAtUtc = time of last COMPLETE successful check, lastAttemptAtUtc = actual attempt time, checkStatus complete/partial/unavailable, news. On partial/unavailable, preserve checkedAtUtc exactly; keep verified in-window events and add verified new ones. Do not equate no new news with search failure.
- inbox/economy.json: verified official rates (FED target range, ECB deposit facility, ČNB 2W repo) and GDP for USA, EU, ČR as real quarterly year-on-year y/y, not q/q or SAAR. Update checkedAtUtc only if all six references have actually been checked. Preserve effectiveDate/releaseDate if unchanged.

Before each write fetch the latest SHA; never overwrite a newer report or input. Verify the input after writing. Publisher status is in data/status.json; a GitHub commit or successful run alone is not proof every source succeeded.

## Both news rankings

Actively search every hour including weekends/holidays. NDX candidates have ndxRelevant:true, EU candidates euRelevant:true, a unique stable eventKey, title (complete factual Czech summary), importanceScore integer, source, direct HTTPS url, sourceLinks (1–3 verified links), time/publishedAtPrague and publishedAtUtc with true original publication time, publicationTimeVerified:true. No time guessed from retrieval or republication. Keep valid old candidates, merge new evidence, expire after 24 h; use the shared settings in rules.json (NDX 5 visible/20 candidates; EU 10 visible/40 candidates; score 40–100 and common decay). Base score 90–100 systemic policy or major index earnings; 70–89 substantial macro, corporate or sector event; 50–69 relevant economic/market catalyst; 40–49 minor proven relevance. Do not alter base score just because time passes. Do not pad the list.
Use approved domains in sources.json; if an official issuer is missing, cite approved official release distribution or Reuters, do not add unverified hosts. For syndication identify the actual publisher. Search relevance is not proof of causal impact.
Include all material facts, complete sentences, explicit objects and mechanisms. Example: own shares repurchased **and cancelled**, not simply “for cancellation.” No character or sentence limit. For results include comparable consensus vs actual revenue, adjusted EPS and guidance when available; beat/miss = (actual/consensus−1)×100, one decimal, only comparable positive metrics; never invent consensus. Preserve signed numerical values in JSON. No filler, repeated basic definitions or unrelated news.
NDX: AI, CAPEX/FCF, chips, export restrictions, orders, data centers, major weighted companies, Fed and relevant macro/market catalysts. EU: ECB and other EU central banks, HICP, PMI, GDP, employment, EU fiscal/regulatory/trade policy, energy, DAX/CAC/EURO STOXX/STOXX 600 and European issuers. Politics only with concrete economic relevance. AI regulation belongs in the relevant ranking, no standalone section.

## Dashboard views

The website has five presentation-only views. The default is Overview. Each hash route opens a view without reloading or unmounting its data-bearing nodes.

| View | Existing content |
| --- | --- |
| #overview | NQ futures, overall sentiment, key driver, Nasdaq TOP 5, next catalyst |
| #analysis | ATH estimate, oversold score, downside scenario, RSI, MA50 breadth, VXN |
| #markets | Nasdaq Top 10 by company market cap, commodities, FX |
| #macro | Macro narrative, official central-bank rates and GDP |
| #eu | European TOP 10 news |

All blocks must be refreshed regardless of the visible view. The views consume the same existing JSON contracts; do not create per-view reports, duplicate data files or change the ranking, timing, formulas or source policy. Keep the 11-line hourly chat report, backup behavior and full report archive unchanged. For web publication verification, inspect the latest deployment and per-block data health; visibility on the default page is not evidence that a different view is missing or stale. Use the existing hash routes for links. Routine reporting must never edit navigation, HTML, CSS, JavaScript or workflows.

## Bilingual presentation (English default / Czech)

The website defaults to English on a fresh browser. Czech text remains canonical. Each existing text-bearing object may contain an additive translations object. Each key is the original field name and the value is an object {"cs": "<exact current Czech field value>", "en": "<complete faithful English translation>"}. Report-level keys: driver, macro. Each news item in both rankings: title. Catalyst object: event and timePrague (including qualifiers, time zone and uncertainty). Each newly authored archive row: summary. Translate every retained in-window candidate, not just the visible ranking, and each new editorial field. Use the same eventKey, scores, numbers, uncertainty, sourceLinks and observation/publication timestamps. Translate text only; never revise or truncate facts to make an English version. On changes to the Czech text regenerate the pair; never copy a translation for a different source string. Keep existing translated archive entries. Older untranslated history remains in Czech. Missing/invalid translations fall back to the canonical Czech original with an explicit English notice; do not block the Czech report or update source-check timestamps solely for translation. The browser uses a single set of data, with local language/theme preferences. No external translation APIs or independent English report. Chat reports remain Czech. Both main and backup must follow this contract on every normal input write; do not edit application code during reporting.

## Report presentation

Czech technical style. Sentiment.label exactly Medvědí/Neutrální/Býčí; use matching validated indicator observations in reasoning (VXN from risk model, RSI from oversold, MA50 breadth from breadth). Keep all observation dates and distinguish intraday vs completed session. No duplicated NQ quote in the narrative. Macro one line with indicator, dated observation, comparison and signed change; no delta glyph or basic definitions. Archive entries include a dated summary and direct sources. Preserve all history. Forecast.downside is percentage range only, not duplicate points; use the existing 25th percentile model, not a directional forecast or worst-case drawdown. Do not invent a new model/probability. Subjective ATH return probability/estimate over six months is labeled as an estimate; change only with evidence. Catalyst uses verified Prague time.
Main chat report: always deliver, every hour including weekends, max 11 compact lines: date/state, cash NDX quote/time/daily change/distance from ATH, sentiment/trend, key driver, 1–2 verified headlines or Bez zásadních novinek, up to 2 verified weighted movers, relevant macro, optional technical level, ATH estimate, model downside range and cash-based points, next catalyst. Do not enlarge chat report with the web tables or EU ranking. If a source is missing, say so, retain old observations, never fabricate. Backup is silent on full success and reports concrete unresolved stale/failed blocks.

## Source and data integrity

Use rules.json limits and the data engine's actual source checks. Daily RSI/breadth/VXN refer to completed sessions, not an intraday timestamp. Treasury uses same-date 2Y/10Y/30Y CMT values; official XML and Fed H.15 fallback. Market quotes have individual timestamps; no blanket timestamp refresh. Keep cash NDX and continuous NQ=F separate; Top10 is company capitalization of verified Nasdaq constituents (Alphabet once). User-facing sources must be financial/official, not other repos. Preserve original quote/observation date, successful check date, and attempted check date as distinct metadata. Alert on actual unresolved failures without marking partial checks successful.

## EU coverage and fallback sources

Check the rolling 24-hour window for central banks, statistics, policy and trade, markets and energy, and issuer disclosures. If a dynamic archive fails, check dated official listings and direct releases for the same period. For ECB press releases check the dated Press releases section at https://www.ecb.europa.eu/home/html/index.en.html (including the latest release date) even when the JavaScript archive is blank. For the ECB use https://www.ecb.europa.eu/press/calendars/weekly/html/index.en.html plus dated ECB publications and newsroom searches. For the Commission use https://commission.europa.eu/news-and-media/news_en and relevant directorates, Eurostat and Council releases. For Euronext use https://live.euronext.com/en/financial-news plus https://live.euronext.com/en/listview/company-press-releases-by-mkt (find the relevant dates in the release table, follow pagination or market-specific lists if needed) and direct issuer announcements. Verify dates in the content. Search snippets, empty HTML and a full candidate pool cannot establish completeness.

Record the actual source URLs used by area in coverageSources (centralBanks, statistics, policyTrade, marketsEnergy, issuerDisclosures) and any remaining gaps in coverageGaps on each EU input. Only mark complete after checking all areas, including alternatives for unavailable sources. If gaps remain, use the last published data/eu-news.json checkedAtUtc, not an unpublished inbox timestamp, set partial or unavailable, and prioritize those gaps in the backup run. Do not invent missing publication times.

## QQQ forward P/E

At each main check read Forward PE on https://stockanalysis.com/etf/qqq/. Store the positive numeric value, source URL, actual verifiedAtUtc (ISO 8601 UTC) and asOf (UTC date of that check) under riskEvidence.qqqForwardPE. Preserve the entire prior observation if unavailable. The backup checks the published market.qqqForwardPE against the accepted report and may correct the evidence with a fresh verification. Never advance reportAtUtc just to correct this field.
