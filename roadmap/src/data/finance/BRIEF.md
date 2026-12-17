# Finance track: brief for every glossary module

The learner is building **Dalal Stream** (NSE/BSE market data → Kafka → Flink → SQLite) to learn Apache Flink, and wants to learn finance at the same time. The roadmap site teaches every market term the project touches inside its topics, each explained clearly in our own words and linked to good articles. `placement.mjs` gives every term (and reading-path stage) its one home subtopic; the build fails if any is missing or placed twice. Read `../market/BRIEF.md` for the project (Kafka topics, SQLite tables, verified facts).

## Audience and voice

A software engineer who knows no finance. Explain from zero, in plain English, with a concrete Indian example (₹ amounts, NIFTY/RELIANCE-style numbers, IST times) wherever it helps. 2–4 short sentences per definition. No jargon left unexplained: if a definition needs another term, it names it and that term must exist somewhere in the glossary (mention it in `see`). Write every explanation yourself; never copy sentences from a source.

## Shape (ES module)

```js
export const groups = [
  { id: 'orders', name: 'Orders, trading and settlement', blurb: '<one sentence>', terms: [
    { id: 'ltp',                         // kebab-case, unique across the whole glossary, stable (progress ticks use it)
      term: 'Last traded price (LTP)',
      aka: ['LTP'],                      // optional
      def: '<2–4 sentences, plain English, example>',
      formula: 'VWAP = Σ(price × qty) / Σ qty',   // optional, plain text
      why: '<1 sentence: where it appears in Dalal Stream — Kafka topic, SQLite table/column, or job>',
      topics: ['26', '01'],              // roadmap topics where the learner meets it (00–33)
      see: ['bid-ask-spread'],           // optional related term ids
      links: [['TYPE', 'title', 'url'], ...],   // 2–3: at least one in-depth explainer
    },
  ]},
];
export const searched = [[channel, whatWasSearched, numberKept], ...];
```

`TYPE` ∈ `DOCS BLOG COURSE VIDEO BOOK PAPER POST FORUM TOOL`. Prefer, in order: **Zerodha Varsity** (zerodha.com/varsity, best plain-language Indian source), **NSE/BSE** official pages and FAQs, **SEBI investor** pages (investor.sebi.gov.in), **NISM / NSE Academy**, **Investopedia** (clear general definitions), **RBI**, good practitioner blogs and YouTube explainers (e.g. Zerodha Varsity videos, CA Rachana Ranade). Avoid SEO spam and affiliate pages.

**Every URL must come from a search result or a fetched page in this session, never from memory.** Firecrawl is out of credits: use WebSearch and WebFetch (load with ToolSearch). Check each link resolves.

Roadmap topics for `topics`: 00 Java/JVM · 01 DataStream · 02 Flink SQL · 03 time/watermarks/windows · 04 state · 05 toy processor · 06 workbench · 07 types · 08 SQL planner · 09 streaming SQL/CEP · 10 graphs · 11 cluster · 12 tasks/timers · 13 network/backpressure · 14 memory · 15 state backends · 16 checkpoints · 17 sources/sinks · 18 connectors · 19 deployment · 20 k8s operator · 21 production scale · 22 day-2 ops · 23 testing · 24 batch/backfill · 25 Flink 2.x/AI · 26 market data sources · 27 SQLite store · 28 replay testbed · 29 market SQL · 30 order books/option chains · 31 custom connectors · 32 running the platform · 33 corporate events/CEP/AI.

## Groups and the terms each must cover (add more inside your groups; never define a term owned by another group)

**A — `market` Market structure and participants:** stock exchange, NSE, BSE, SEBI, stock broker, clearing corporation (NSE Clearing/ICCL), depository (NSDL/CDSL), demat account, ISIN, symbol/scrip code, segments (cash/CM, F&O, currency, commodity, debt), market participants (retail, HNI, FPI/FII, DII, QIB, NII, proprietary traders), market maker, algorithmic trading and SEBI retail algo rules, colocation, authorised data vendor, trading holidays and sessions, Muhurat trading, GIFT City / NSE IX.
**A — `orders` Orders, trading and settlement:** order, market order, limit order, stop-loss order, IOC/DAY validity, AMO, tick size, lot size (equity vs F&O), LTP, bid, ask, bid-ask spread, volume, turnover, VWAP / ATP, OHLC, candlestick, intraday vs delivery, delivery percentage, T+1 settlement, T+0, short selling, auction (short delivery), price band, circuit limits (upper/lower circuit), market-wide circuit breaker, pre-open session and call auction, equilibrium price (IEP), closing price vs last price, block deal, bulk deal, MTF (margin trading facility), leverage, liquidity, impact cost, slippage.
**A — `micro` Market microstructure and order books:** order book, market depth (5/20/200 levels), Level 1 / Level 2 data, tick-by-tick (TBT) data, order-level vs aggregated depth, best bid/offer (BBO), order-book imbalance, microprice, queue position, price-time priority (matching engine), trade vs quote, conflation, latency, spoofing, layering, front-running, market manipulation surveillance.
**A also writes `path.mjs`** (see below).

**B — `equity` Equity basics and valuation:** share/equity, face value, market capitalisation (large/mid/small cap and AMFI classification), free float, promoter, public shareholding, EPS, P/E, P/B, book value, dividend yield, ROE, ROCE, revenue/EBITDA/PAT, standalone vs consolidated results, quarterly results, XBRL filings, shareholding pattern.
**B — `corp` Corporate actions:** corporate action, dividend (interim/final/special), ex-date, record date, book closure, bonus issue, stock split, consolidation, rights issue and rights entitlements (REs), buyback (tender/open market), merger, demerger, scheme of arrangement, price adjustment (adjusted vs unadjusted prices, adjustment factor), name/symbol change.
**B — `ipo` Primary market and IPOs:** primary vs secondary market, IPO, DRHP, RHP, SEBI observation, price band, book building, lot (IPO), retail/NII/QIB/employee categories, anchor investors, subscription (times subscribed), bid book, basis of allotment, allotment status and registrar, listing day and special pre-open, listing gains, grey market premium (GMP, unofficial), SME IPO and SME platforms, FPO, OFS via stock exchange, QIP, NCD public issue.
**B — `disc` Disclosures, governance and surveillance:** SEBI LODR, Regulation 30 material events, corporate announcement, board meeting, UPSI, insider trading (PIT regulations), trading window closure, SAST (substantial acquisition), open offer, pledge / encumbrance, credit rating action, AGM/EGM, postal ballot, ASM, GSM, ESM, trade-for-trade (T2T), IBC/insolvency flag, suspended and delisted securities, exchange circular, SEBI order/debarment.

**C — `fno` Futures and options:** derivative, futures contract, forward vs futures, underlying, expiry (weekly/monthly), lot size (F&O), contract value, mark-to-market (MTM), long and short positions, open interest (OI), change in OI and build-up types (long build-up, short build-up, short covering, long unwinding), basis, cost of carry, rollover, rollover %, physical settlement, cash settlement, call option, put option, strike price, premium, option buyer vs writer, ITM/ATM/OTM, moneyness, intrinsic value, time value, option chain, put-call ratio (PCR), max pain, index vs stock options, options exercise and assignment, spread strategies (straddle, strangle) briefly.
**C — `vol` Option pricing, volatility and Greeks:** option pricing model, Black–Scholes(-Merton), risk-free rate (as used for India, e.g. T-bill/MIBOR), historical volatility, implied volatility (IV), IV solving (Newton–Raphson), IV percentile/rank, volatility smile and skew, volatility surface, IV crush, delta, gamma, theta, vega, rho, delta hedging, India VIX (what it measures and how it is computed), event volatility.
**C — `risk` Margins, clearing and risk:** margin, initial margin, SPAN margin, exposure margin (ELM), VaR margin, peak margin rules, MTM settlement, collateral and haircut, margin call, ban period, market-wide position limit (MWPL), F&O ban list, position limits (client/TM), clearing and settlement cycle, settlement price, novation and counterparty risk, default/auction, STT and transaction charges (as they affect data like turnover).

**D — `index` Indices and benchmarks:** stock index, NIFTY 50, Sensex, Bank Nifty, sectoral and thematic indices, index methodology (free-float market-cap weighting), index weight, index divisor, index rebalancing and reconstitution, index fund and ETF, iNAV, tracking error, total return index (TRI) vs price return, index P/E P/B dividend yield, GIFT Nifty.
**D — `flows` Market data, flows and statistics:** bhavcopy, UDiFF format, end-of-day (EOD) data, security-wise delivery position, FII/FPI flows (provisional vs NSDL final), DII flows, participant-wise OI (client/DII/FII/Pro), FII derivative statistics, advance-decline ratio and market breadth, top gainers/losers, 52-week high/low, most active securities, short-selling disclosure, SLB (securities lending and borrowing), market turnover statistics, contract master / instrument file.
**D — `macro` Macro, debt, currency, commodities and funds:** repo rate and RBI policy, inflation (CPI), government securities (G-secs), T-bills, bond yield, yield curve, corporate bonds and RFQ, currency derivatives (USD-INR), commodity derivatives and MCX, mutual fund and NAV (AMFI), ETF, REIT, InvIT, sovereign gold bond, electronic gold receipt, rupee/dollar effect on markets, taxes on trading (STCG/LTCG briefly).
**D — `quant` Quant and analysis:** return (simple vs log), volatility (standard deviation), annualisation, beta, alpha, correlation, Sharpe ratio, drawdown, moving average, RSI, momentum, mean reversion, event study, abnormal return, backtesting and look-ahead/survivorship bias, market regime.

Target 14–22 terms per group.

## path.mjs (agent A only)

```js
export const path = [ { t: '<stage title>', note: '<one sentence: what you will understand after>', groups: ['market','orders'], links: [['COURSE'|'BOOK'|'VIDEO'|'DOCS', 'title', 'url', 'note'], ...3–6] }, ...6–9 stages ];
export const searched = [...];
```
An ordered reading path from zero to options and market microstructure, built mostly on Zerodha Varsity modules (Introduction to Stock Markets, Fundamental Analysis, Futures Trading, Option Theory, Option Strategies, Markets and Taxation, Currency/Commodity, Risk Management & Trading Psychology, Trading Systems), NISM certification workbooks, NSE Academy, SEBI investor education, and 2–3 classic books (e.g. Hull's *Options, Futures and Other Derivatives*, Larry Harris's *Trading and Exchanges*). Each stage lists the glossary groups it unlocks.

## Done means

The module parses (`node -e "import('file:///<path>').then(m=>console.log(m.groups.map(g=>[g.id,g.terms.length])))"`), every term has def/why/topics/links, ids are unique within your file, every `see` id is a term in the glossary plan above (kebab-case of the listed term), and you changed no other file.
