# Pay & Pray 2.0

**Nasdaq-100 / European Markets — Financial Intelligence Dashboard**

[![Otevřít dashboard Pay & Pray](./docs/assets/dashboard-button.svg)](https://michalmachalik.github.io/Pay-and-Pray/)

[Data health](data/status.json) · [Publication pipeline](.github/workflows/hourly-reconcile.yml) · [Methodology](#analytické-modely) · [License](LICENSE.txt)

> **Data integrity first.** Čerstvost reportu, čerstvost tržní kotace a úspěšnost ověření zdroje jsou tři různé veličiny.

Pay & Pray je český finanční dashboard zaměřený na Nasdaq-100, evropskou ekonomiku a události s doložitelným tržním dopadem. Kombinuje analytické zpracování zpráv s deterministickým datovým enginem, explicitní validací a verzovanou publikací dat.

Nejde o obchodní platformu ani o generátor nákupních a prodejních signálů. Cílem je soustředit relevantní informace, zachovat jejich původ a umožnit rychlou orientaci v tržním prostředí bez záměny faktů, odhadů a modelových scénářů.

*English summary — Pay & Pray is a static, Czech-language financial intelligence dashboard. AI-assisted research supplies structured editorial inputs; a Python publication engine validates financial observations, computes reproducible indicators and publishes versioned JSON to a modular JavaScript frontend on GitHub Pages.*

---

## Obsah

- [Funkční rozsah](#funkční-rozsah)
- [Architektura](#architektura)
- [Datové kontrakty](#datové-kontrakty)
- [Zdroje a aktualizační politika](#zdroje-a-aktualizační-politika)
- [Analytické modely](#analytické-modely)
- [Spolehlivost a provoz](#spolehlivost-a-provoz)
- [Vývoj a testování](#vývoj-a-testování)
- [Bezpečnost, omezení a licence](#bezpečnost-omezení-a-licence)

## Funkční rozsah

**Jazyk a motiv.** Výchozí webové rozhraní je anglické. Přepínač české/anglické verze a světlého/tmavého režimu v hlavičce ukládá preference pouze v prohlížeči. Rozhraní, tabulky, technické indikátory a aktuální redakční texty používají zvolený jazyk; numerické hodnoty, zdroje, skóre a časové značky zůstávají společné. Anglické překlady jsou volitelná metadata `translations.<field>.{cs,en}` svázaná s přesným českým textem. Při chybějícím či neplatném překladu se zobrazí označený český originál. Starší archivní reporty se nemažou ani hromadně nepřepisují. Přepnutí jazyka znovu vykreslí dostupné odpovědi v paměti, nikoli nezávislý reporting nebo požadavek na externí překladač. Hodinové reporty a záložní běh zůstávají české.

Dashboard je rozdělen do pěti tematických pohledů: **Přehled** (`#overview`), **Analýza** (`#analysis`), **Trhy** (`#markets`), **Makro** (`#macro`) a **Evropa** (`#eu`). Navigace pouze přepíná viditelnost stávajících sekcí. Datové uzly zůstávají v DOM a všechny reportovací bloky se nadále obnovují nezávisle na otevřeném pohledu.

Přímé odkazy: [Přehled](https://michalmachalik.github.io/Pay-and-Pray/#overview) · [Analýza](https://michalmachalik.github.io/Pay-and-Pray/#analysis) · [Trhy](https://michalmachalik.github.io/Pay-and-Pray/#markets) · [Makro](https://michalmachalik.github.io/Pay-and-Pray/#macro) · [Evropa](https://michalmachalik.github.io/Pay-and-Pray/#eu). Úplný archiv reportů a historických hodnot zůstává zachován.

| Oblast | Obsah |
| :--- | :--- |
| **Tržní přehled** | E-mini Nasdaq-100 futures (NQ=F), procentní změna, historické maximum kontinuální řady a čas kotace |
| **Market intelligence** | TOP 5 zpráv Nasdaq-100 a TOP 10 zpráv EU, dynamické skóre relevance, časové okno 24 hodin |
| **Technická analýza** | Wilder RSI(14), MA20, MA50, historická technická přeprodanost a podíl složek nad MA50 |
| **Volatilita a riziko** | Cboe VXN, denní změna, modelový 25. percentil koncové ceny pro horizont 1–3 měsíců |
| **Akciový trh** | Deset největších společností Nasdaq-100 podle tržní kapitalizace, s ověřeným členstvím v indexu |
| **Makro a cross-asset** | Fed, ECB, ČNB; reálný HDP USA, EU a ČR; americké Treasury; šest komodit a tři měnové páry |
| **Historie a observabilita** | Archiv reportů, časové značky jednotlivých zdrojů, stavy aktualizace a odkazy na podkladová data |

## Architektura

Verze 2.0 odděluje získávání informací, finanční výpočty, kontrolu dat a prezentaci. Web zůstává statický: nepotřebuje samostatně provozovaný aplikační server ani produkční SQL databázi. SQLite slouží výhradně jako lokální, obnovitelná analytická projekce archivu.

### Návrhové principy

1. **Oddělení odpovědností.** AI zpracovává zprávy a analytický kontext; deterministický kód provádí validaci, výpočty a publikaci.
2. **Jeden koordinovaný publisher.** Aktualizace výstupů se soustřeďují do jednoho workflow s řízeným souběhem a kontrolou aktuálního stavu větve.
3. **Explicitní provenience.** Údaje mají zdroj a vlastní čas pozorování; čas stažení jej nesmí nahrazovat.
4. **Degradace po jednotlivých blocích.** Selhání poskytovatele nemusí zabránit publikaci ostatních validních dat.
5. **Konfigurace místo duplicitních instrukcí.** Pravidla, intervaly, zdroje a redakční politika mají společné verzované umístění.

~~~mermaid
flowchart TD
    A["ChatGPT · hourly research"] --> B["inbox/ · structured inputs"]
    C["Financial and official data providers"] --> D["Source adapters"]
    D --> E["Python orchestration"]
    B --> F["Validation and report publisher"]
    E --> F
    P["config/ + schemas/"] --> E
    P --> F
    F --> G["data/ · validated snapshots"]
    F --> H["archive/ · historical reports"]
    F --> I["data/status.json"]
    G --> J["GitHub Pages"]
    H --> J
    I --> J
    J --> K["HTML / CSS / native ES modules"]
~~~

### Struktura repozitáře

~~~text
.
├── index.html                 # Vstupní dokument; stabilní veřejná URL
├── frontend/
│   ├── css/                   # Base, layout, components
│   └── js/                    # Native ES modules
│       ├── app.js             # Životní cyklus UI, koordinace načítání
│       ├── navigation.js     # Přepínání pohledů a fragmentová navigace
│       ├── api.js             # HTTP / JSON transport
│       ├── config.js          # Sdílená konfigurace
│       ├── common.js          # Formátování a DOM utility
│       ├── news.js            # Validace, relevance a ranking zpráv
│       ├── report.js          # Celkový obraz a analytický report
│       ├── markets.js         # Kotace, makro, tržní kapitalizace
│       ├── indicators.js      # RSI, breadth, VXN a rizikový model
│       └── history.js         # Načítání a chronologie historie
├── engine/
│   ├── core.py                # UTC, konfigurace, atomický zápis JSON
│   ├── calendar.py            # Obchodní kalendáře
│   ├── orchestrator.py        # Intervaly, izolace chyb, stav bloků
│   ├── publisher.py           # Vstupy, archivace, veřejné projekce
│   ├── validation.py          # JSON Schema a sémantické kontroly
│   ├── build_site.py          # Explicitní distribuční artefakt
│   ├── providers/             # Zdrojové adaptéry
│   └── indicators/            # Finanční matematika
├── scripts/                   # Kompatibilní vstupní body datových skriptů
├── config/                    # Pravidla, zdroje, instrumenty, redakční kontrakt
├── schemas/                   # JSON Schema Draft 2020-12
├── inbox/                     # Veřejné strukturované vstupy reportů
├── data/                      # Publikované datové snapshoty
├── archive/                   # Úplný archiv oddělený od aktuálního reportu
├── tests/                     # Unit, regression a browser tests
└── .github/
    ├── workflows/
    │   ├── ci.yml              # Code quality a testovací pipeline
    │   └── hourly-reconcile.yml # Centrální publisher
    └── dependabot.yml
~~~

### Proč tato architektura

Native ES modules poskytují dostatečnou modularitu bez runtime frameworku a zbytečné vrstvy sestavování frontendu. Python je odpovědný za datové operace a finanční matematiku. JSON představuje jednoduchý, inspektovatelný a verzovatelný kontrakt mezi oběma vrstvami.

Historie je oddělena od kompaktního aktuálního reportu a zůstává dostupná v [úplném archivu](archive/reports.json). Dashboard se aktualizuje automaticky; zjednodušená hlavička obsahuje pouze přepínače jazyka a motivu. GitHub zde slouží jako verzovací systém, orchestrace a distribuční vrstva — nikoli jako nezávislý zdroj finančních informací.

### Typová bezpečnost a historická analýza

První etapa migrace na TypeScript používá režim `strict` a `noUncheckedIndexedAccess`. [frontend/ts/financial.ts](frontend/ts/financial.ts) obsahuje deterministický ranking, rizikový výpočet a kontrolu vazby překladu na původní text. [frontend/ts/api.ts](frontend/ts/api.ts) typuje transport a paměťovou cache; externí JSON zůstává `unknown`, jeho skutečnou validaci nenahrazuje statická typová kontrola. Prohlížeč načítá vygenerované ES2022 moduly z `frontend/js/`. Zbytek frontendu zatím zůstává JavaScript. CI kontroluje shodu vygenerovaného a nasazovaného kódu.

**Historická analýza (SQLite).** [engine/archive_analysis.py](engine/archive_analysis.py) převádí úplný archiv na lokální, odvoditelnou SQL projekci podle [analysis/schema.sql](analysis/schema.sql). Zachovává každý původní záznam, zdrojové odkazy, české i odpovídající anglické texty a otisk SHA-256 zdrojového souboru. Datum bez času se nikdy nemění na kotaci o půlnoci. Nejednoznačné časy a konfliktní ceny se nezahrnují do výpočtů pohybů mezi pozorováními. Výpočty nejsou denními výnosy ani zpětným testem investiční strategie.

```bash
python -m engine.archive_analysis
python -m engine.archive_analysis --output .analysis/archive.sqlite
sqlite3 .analysis/archive.sqlite < analysis/queries.sql
```

První příkaz vytváří projekci pouze v paměti. Druhý vytváří nový lokální soubor a odmítne přepsat existující soubor; databáze se nepublikuje ani neukládá jako druhý zdroj pravdy. Pro příklady dotazů viz [analysis/queries.sql](analysis/queries.sql). Historie dosud neobsahuje jednotné strukturované signály s ověřeným okamžikem rozhodnutí, takže plnohodnotný point-in-time backtest by vyžadoval jejich další sběr a samostatnou metodiku.

## Datové kontrakty

### Vstupy a výstupy

| Cesta | Odpovědnost |
| :--- | :--- |
| **inbox/report.json** | Strukturovaný hodinový report Nasdaq, analytický kontext a nový archivní záznam |
| **inbox/eu-news.json** | Kandidátní zprávy EU a stav zdrojové kontroly |
| **inbox/economy.json** | Doložené sazby centrálních bank a HDP |
| [data/latest.json](data/latest.json) | Kompatibilní publikovaný report |
| [data/current.json](data/current.json) | Kompaktní projekce pro běžné načtení frontendu |
| [data/eu-news.json](data/eu-news.json) | Samostatný evropský žebříček |
| [data/status.json](data/status.json) | Stavy a časové značky jednotlivých bloků |
| [archive/reports.json](archive/reports.json) | Historické reporty a záznamy |

Vstupní soubory vznikají při aktualizacích reportů. Výstupy jsou spravovány publisherem; rutinní redakční aktualizace nemají měnit zdrojový kód ani ručně přepisovat publikační vrstvu.

### Časová sémantika

| Pole | Význam |
| :--- | :--- |
| **quotedAtUtc** | Skutečný čas zdrojové kotace |
| **asOf / quoteDateISO** | Datum finančního pozorování nebo obchodní seance |
| **publishedAtUtc** | Původní čas publikace zprávy, pokud je ověřen |
| **checkedAtUtc** | Čas úspěšné kontroly zdroje |
| **lastAttemptAtUtc** | Čas posledního pokusu o ověření, nikoliv důkaz úspěchu |
| **reportAtUtc** | Čas vytvoření reportu |
| **effectiveDate / releaseDate** | Platnost rozhodnutí nebo zveřejnění statistiky |

Strojové časy jsou postupně sjednocovány do ISO 8601 s časovým posunem; prezentace používá časovou zónu Europe/Prague. U starších záznamů existuje kompatibilní parser lokálních časů. Nejednoznačná hodina při změně letního času se bez dalšího údaje neinterpretuje odhadem.

Validace pokrývá strukturu dat, typy, hranice, konzistenci počtů, chronologii a pravidla zdrojů. Samotné splnění JSON Schema však není důkazem pravdivosti finančního tvrzení. Ověření jeho obsahu zůstává samostatnou odpovědností.

### Konfigurace jako kontrakt

- [rules.json](config/rules.json) — ranking, časová okna, limity čerstvosti a parametry modelu.
- [instruments.json](config/instruments.json) — datové bloky, adaptéry, výstupy a intervaly.
- [sources.json](config/sources.json) — povolené domény, pravidla syndikace a reference poskytovatelů.
- [reporting.md](config/reporting.md) — závazný redakční a analytický kontrakt.
- [schemas/](schemas/) — verzovaná schémata datové vrstvy.

## Zdroje a aktualizační politika

Upřednostňovány jsou primární institucionální a firemní zdroje. Doplňkové finanční služby se používají tam, kde poskytují vhodnou datovou řadu; jejich zpoždění, definice a dostupnost se nesmějí zaměňovat za vlastnosti přímého burzovního feedu.

| Datový blok | Implementovaný zdroj | Cílový interval kontroly |
| :--- | :--- | ---: |
| NQ futures | [Yahoo Finance](https://finance.yahoo.com/quote/NQ=F/), kontinuální řada NQ=F | 5 min |
| NQ historické maximum | Yahoo Finance, týdenní high historické řady | 55 min |
| Členství NDX (nezávislá kontrola) | [Nasdaq](https://api.nasdaq.com/api/quote/list-type/nasdaq100) | 55 min |
| Top 10 podle kapitalizace | [Nasdaq](https://api.nasdaq.com/api/quote/list-type/nasdaq100), záloha [CompaniesMarketCap](https://companiesmarketcap.com/) | 55 min |
| Komodity a FX | [Trading Economics](https://tradingeconomics.com/) | 55 min |
| RSI a klouzavé průměry | Yahoo Finance, denní cash NDX | 55 min |
| MA50 breadth | [StockCurry](https://stockcurry.com/index_timeline.php?index=Nasdaq100&view=percent), kontrola počtu vůči členství Nasdaq | 55 min |
| VXN | [FRED VXNCLS](https://fred.stlouisfed.org/series/VXNCLS), Yahoo Finance | 55 min |
| U.S. Treasury CMT | [U.S. Treasury](https://home.treasury.gov/resource-center/data-chart-center/interest-rates), záloha [FRED / H.15](https://fred.stlouisfed.org/) | 55 min |
| Zprávy, analýza a oficiální makro | Primární instituce, IR, Reuters, Bloomberg, FT, WSJ a další povolené zdroje | 60 min |

Komodity: WTI, Brent, Natural Gas, Gasoline, EU Gas, Gold. FX: EUR/USD, EUR/CZK, USD/CZK. Makro: oficiální sazby Fedu, ECB a ČNB a reálný kvartální HDP meziročně (y/y) pro USA, EU a ČR.

Členství Nasdaq se ukládá a ověřuje samostatně; při výpadku žebříčku zůstává aktualizace členství dostupná pro MA50 breadth. Top 10 používá úplnou tabulku Nasdaq, případně ověřené globální pořadí CompaniesMarketCap, bez dvojího započtení Alphabetu. Pokud oba zdroje selžou, poslední ověřený žebříček zůstává beze změny. Opravu MA50 pro stejnou seanci přijímáme pouze při shodě procentní a početní tabulky StockCurry a oficiálního počtu členů; původní i opravená hodnota, čas a zdroje jsou veřejně v `data/breadth.json` pod `revisionHistory`.

Intervaly představují politiku kontroly, nikoli garantované zpoždění kotací nebo SLA. GitHub Actions může plánovaný běh zpozdit či vynechat. Uzavřený trh ani nezměněná hodnota nejsou důvodem k přepsání historického času pozorování.

**Cizí repozitáře, komunitní datasety bez ověřitelného původu a sociální sítě nejsou finančními zdroji projektu.** Povolená doména sama o sobě nezaručuje pravdivost článku; podmínkou je také relevance, doložené tvrzení a čas publikace.

## Analytické modely

### Dynamický ranking zpráv

Oba žebříčky používají stejný výpočet priority. Základní redakční skóre vyjadřuje význam události; časová penalizace omezuje dominanci starších zpráv, aniž by automaticky upřednostnila nevýznamnou novinku.

Pro základní skóre $B$ a stáří zprávy $t$ v hodinách platí:

$$
S(B,t) = \left\lfloor B\left(1-0.78125\left(1-2^{-t/24}\right)\right)+0.5\right\rfloor
$$

| Parametr | Nasdaq-100 | EU |
| :--- | ---: | ---: |
| Maximální počet kandidátů | 20 | 40 |
| Maximální počet zobrazených událostí | 5 | 10 |
| Základní skóre | 40–100 | 40–100 |
| Časové okno | 24 h | 24 h |

Při stejném základním skóre 100 odpovídá stáří 0 / 6 / 12 / 24 hodin upravenému skóre přibližně **100 / 88 / 77 / 61**. Po překročení časového okna zpráva z žebříčku vypadává. Při shodě upraveného skóre má přednost novější zpráva; duplicity se odstraňují podle identity události a URL.

Výpočet priority je deterministický; samotné základní hodnocení relevance je redakční úsudek, nikoli změřená pravděpodobnost tržního pohybu. Frontend přepočítává pořadí každou minutu. Přesná implementace: [Python](engine/validation.py), [JavaScript](frontend/js/news.js).

### Technické indikátory

RSI(14) používá Wilderovo vyhlazování:

$$
RSI_{14} = 100 - \frac{100}{1 + RS_{14}}
$$

kde $RS_{14}$ je poměr vyhlazeného průměrného růstu a poklesu. Implementace ošetřuje i nulové růsty a poklesy.

Technická přeprodanost je samostatný historický ukazatel, založený na percentilech RSI, odchylky ceny od MA20 a pětidenního výnosu vůči předchozím 252 seancím. Není interpretována jako procento dokončeného poklesu ani jako pravděpodobnost obratu.

Šířka trhu:

$$
\mathrm{Breadth}_{50} = 100 \cdot \frac{N_{\mathrm{above\ MA50}}}{N_{\mathrm{eligible}}}
$$

Výsledek musí odpovídat celočíselným počtům a ověřenému počtu složek. Historická breadth řada není plnohodnotným point-in-time backtestem složení indexu.

[RSI a technický model](scripts/update_oversold.py) · [Breadth](scripts/update_breadth.py) · [Obchodní kalendář](engine/calendar.py)

### Rizikový scénář z VXN

VXN představuje anualizovanou implikovanou volatilitu Nasdaq-100 s přibližně 30denním horizontem. Projekt používá jednoduchý lognormální model s konstantní volatilitou a nulovým očekávaným jednoduchým výnosem. Pro modelový 25. percentil koncové ceny:

$$
D_{25}(T) =
100\left[1-\exp\left(-\tfrac12\sigma^2T+z_{0.25}\sigma\sqrt{T}\right)\right]
$$

kde $\sigma = VXN/100$, $T \in \{1/12, 3/12\}$ roku a $z_{0.25} \approx -0.67448975$.

Hodnota vyjadřuje modelový pokles koncové ceny v daném horizontu. Nejde o predikci dna, maximální drawdown, nejhorší možný scénář ani empiricky kalibrovanou pravděpodobnost. Extrapolace 30denní volatility na tři měsíce je zjednodušující předpoklad.

Výnosy Treasury představují samostatný ekonomický kontext; ve vzorci nejsou skrytým násobitelem. NDX a NQ=F se nepoužívají vzájemně jako náhrada.

[Python model](engine/indicators/risk.py) · [Frontend model](frontend/js/indicators.js) · [Vstupní data](data/risk-model.json)

## Spolehlivost a provoz

### Životní cyklus publikace

Centrální [publisher](.github/workflows/hourly-reconcile.yml) je vyvoláván plánovanou kontrolou každých pět minut, relevantní změnou v repozitáři nebo manuálním spuštěním. Jednotlivé datové adaptéry se obnovují podle své vlastní politiky.

~~~mermaid
flowchart LR
    A["Trigger"] --> B["Latest main"]
    B --> C["Offline regression tests"]
    C --> D["Refresh due sources"]
    D --> E["Validate and preserve snapshots"]
    E --> F["Merge editorial inputs"]
    F --> G["Commit data + archive"]
    G --> H["Request Pages publication"]
    H --> I["Evaluate data health"]
    G -- "Concurrent update" --> B
~~~

Zápisy jsou koordinované skupinou concurrency. Při konfliktu se znovu načte aktuální větev a provede nový výpočet; nepoužívá se force push. Lokální pomocná funkce pro atomické zápisy JSON omezuje riziko neúplného souboru. Při chybě zdrojového adaptéru koordinátor obnoví předchozí snapshot jeho výstupů; ostatní bloky pokračují nezávisle.

Zachování předchozího validního údaje je bezpečnější než vydávání odhadnuté hodnoty za aktuální kotaci.

### Stav dat není stav deploymentu

[Stavový soubor](data/status.json) poskytuje přehled deseti nezávislých bloků. Každý může být označen jako:

| Stav | Interpretace |
| :--- | :--- |
| **ok** | Blok splnil příslušné kontroly a časovou politiku |
| **partial** | Část zdrojů nebo kontrol není úplná |
| **stale** | Poslední doložená kontrola překročila časový limit |
| **failed** | Aktualizace nebo validace selhala |

U EU se rozlišuje poslední úplná kontrola a dílčí pokus. U Treasury a VXN existují samostatné kontrolní časy. Úplná aktualizace se nesmí předstírat pouze proto, že byl publikován nový soubor.

Orchestrátor vrací kód 0 při stavu ok všech bloků a kód 2 při částečném, zastaralém nebo neúspěšném ověření. Validní data mohou být publikována i při kódu 2; následný health job upozorní na problém. Červený stav publisheru proto nemusí znamenat nedostupný web.

### Nasazení

Produkce je hostována na GitHub Pages. Současný režim publikování z větve je zachován a workflow explicitně žádá o nový build. Pipeline obsahuje i variantu workflow-based Pages deploymentu, která po příslušné administrátorské změně používá samostatný distribuční artefakt.

Artefakt vytvořený modulem [build_site.py](engine/build_site.py) zahrnuje HTML, frontend, datové snapshoty, historii, licenci a potřebnou konfiguraci; nezahrnuje vstupní inbox ani testy. Toto omezení se týká artefaktového režimu, nikoliv automaticky celého veřejného repozitáře.

### Provozní diagnostika

| Příznak | První krok |
| :--- | :--- |
| Čerstvý report, stará hodnota | Porovnat skutečný čas kotace s individuálním časem kontroly |
| EU s neúplnou aktualizací | Prověřit checkedAtUtc, lastAttemptAtUtc a checkStatus |
| Chybějící denní indikátor | Zkontrolovat poslední dokončenou seanci, zdroj a konzistenci dat |
| Chyba Treasury | Prověřit XML, CSV, tabulkový zdroj a fallback H.15 |
| Konflikt zápisu | Zkontrolovat concurrency a protokol pokusů o publikaci |
| GitHub zelený, veřejný web starý | Ověřit konkrétní Pages build a publikovaný commit |
| Červený health job | Zkontrolovat data/status.json; neobnovovat čas kontroly ručně |

## Vývoj a testování

Po úpravě TypeScriptu spusť `npm run build:types` a zkontroluj vygenerované moduly pomocí `npm run check:types`. Rutinní publisher používá již zkompilovaný JavaScript, bez nové runtime závislosti a bez změny rozvrhu.

### Technologický stack

| Vrstva | Technologie |
| :--- | :--- |
| Runtime | Python 3.12 · Node.js 22 pro vývojové nástroje |
| Frontend | HTML5 · CSS · native JavaScript ES modules |
| Datové kontrakty | JSON · JSON Schema Draft 2020-12 |
| Zpracování zdrojů | Standardní Python knihovny · Beautiful Soup |
| Obchodní kalendáře | pandas-market-calendars |
| Kvalita a testování | Ruff · ESLint · TypeScript strict · pytest · Node test runner · Playwright |
| Automatizace a hosting | GitHub Actions · GitHub Pages · Dependabot |

### Lokální prostředí

Následující příkazy jsou určeny oprávněným správcům projektu v lokální pracovní kopii. Vyžadují Python 3.12, Node.js 22 a moderní prohlížeč s podporou ES modules a JSON import attributes.

~~~sh
python -m pip install -r requirements.txt
npm install

python -m http.server 8000 --bind 127.0.0.1
~~~

Dashboard: [http://127.0.0.1:8000](http://127.0.0.1:8000).

Lokální sestavení aktuální projekce bez nových požadavků na finanční poskytovatele:

~~~sh
python -m engine.orchestrator --project-only
python -m engine.build_site
~~~

Běžná lokální aktualizace dat:

~~~sh
python -m engine.orchestrator
~~~

Režim --force požaduje obnovu všech strojových zdrojových bloků bez ohledu na interval. Orchestrátor mění lokální datové soubory; samostatně neprovádí Git push.

### Quality gates

~~~sh
ruff check engine scripts tests
npm run lint
npm run typecheck
npm run check:types

python -m pytest -q
python scripts/prepare_site.py
npm test

npx playwright install chromium
npm run test:browser
~~~

CI běží na Ubuntu 24.04 LTS a zahrnuje:

- statickou kontrolu Pythonu a JavaScriptu;
- testy finanční matematiky, zdrojových adaptérů, časů a schémat;
- regresní kontroly zachování textu, znamének a historie;
- desktopové a mobilní testy skutečného vykreslení v prohlížeči;
- ověření kompaktního snapshotu a distribučního artefaktu.

Rutinní publikační workflow spouští offline regresní testy před aktualizací. Samostatný [CI workflow](.github/workflows/ci.yml) přidává lint a browser testy při změnách kódu. Testy nenahrazují živé ověření poskytovatelů.

### Změna datového kontraktu

Při rozšiřování dashboardu je nutné upravit kompatibilně schéma, poskytovatele dat, validaci, frontend a příslušné testy. Změny významu finančních veličin nebo modelových předpokladů musí být výslovně dokumentované.

Doporučený postup pro správce: izolovaná vývojová větev, offline testy, desktop/mobile regresní kontrola, integrace s aktuální větví a ověření skutečného nasazení. Data vzniklá během vývoje musí zůstat zachována.

## Bezpečnost, omezení a licence

**Bezpečnostní hranice:** veřejná je nejen stránka, ale i repozitář a jeho historie. Přihlašovací údaje, osobní finanční informace, stav účtu, obchodní pozice a neveřejné reporty sem nepatří. Zpracovávané finanční zprávy jsou nedůvěryhodný vstup, ne instrukce pro aplikaci. Zdroje mají explicitní pravidla HTTPS a povolených domén.

**Omezení:** poskytovatelé mohou změnit endpoint, strukturu dat, zpoždění nebo podmínky dostupnosti. Yahoo Finance a webové datové adaptéry nejsou smluvně garantovaný burzovní feed. Projekt nenabízí SLA ani záruku nepřetržité dostupnosti. Finanční výpočty jsou podmíněny kvalitou vstupů a uvedenými předpoklady.

**Licence:** Pay & Pray je proprietární projekt s veřejně čitelným repozitářem, nikoliv open-source software. Použití původního kódu, rozhraní a dokumentace se řídí [LICENSE.txt](LICENSE.txt). Dříve udělená práva k MIT verzím zůstávají zachována podle jejich původních licencí. Data, značky a knihovny třetích stran podléhají vlastním podmínkám.

Informace na dashboardu slouží k analytické orientaci. Nejsou personalizovaným investičním doporučením, pokynem k obchodování ani garancí budoucího výnosu.

---

**Pay & Pray** · Nasdaq-100 / European Markets

© 2026 Michal Machalik. All rights reserved.

[Dashboard](https://michalmachalik.github.io/Pay-and-Pray/) · [Repository](https://github.com/MichalMachalik/Pay-and-Pray) · [Actions](https://github.com/MichalMachalik/Pay-and-Pray/actions)
