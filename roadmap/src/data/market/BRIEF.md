# Market build: brief for every content module

The Flink roadmap (26 topics P00–P25, served as a tech tree) is being re-centred on ONE project the learner builds while learning Flink:

> **Dalal Stream, the NSE/BSE market platform**: ingest every category of Indian exchange data (ticks, 5/20/200-level depth, Fyers TBT, option chains, indices and India VIX, pre-open auction, IPO subscription, corporate announcements and filings, corporate actions, insider/SAST, bhavcopy and EOD stats, F&O participant OI, FII/DII flows, surveillance lists ASM/GSM/ESM and F&O ban, circulars) from broker APIs (Dhan, Zerodha Kite Connect, Fyers, Upstox, Angel One SmartAPI), NSE/BSE JSON endpoints and RSS, and NSE archives → Kafka → Flink → **SQLite** (the serving database for every processed result).

Every exercise you write must make the learner build or probe a real piece of this platform AND learn the Flink concept of the topic. Exercises end in something checkable (a SQL query on `market.db` returning an exact row count, a test passing, a metric value, a screenshot of the web UI, a printed plan, a diff of two outputs).

## Canonical names (use exactly these, so modules agree)

Project repo: `dalal-stream/` (repo: github.com/anudeep512/dalal-stream) with `ingest/` (connectors: broker WebSocket clients, pollers, archive downloader; Java or Python), `replay/` (recorder + replayer), `jobs/` (Flink Java jobs, Maven), `sql/` (Flink SQL scripts), `sqlite/schema.sql`, `testdata/` (recorded trading days as Parquet/JSONL).

Kafka (Redpanda in Docker is fine) topics: `md.ticks`, `md.depth`, `md.index`, `md.preopen`, `md.optionchain`, `ref.instruments`, `ref.calendar`, `corp.announcements`, `corp.actions`, `corp.insider`, `ipo.status`, `stats.eod`, `surv.lists`, `reg.circulars`. Derived topics start with `dv.` (e.g. `dv.bars_1m`, `dv.alerts`).

SQLite serving DB `market.db` (WAL mode). Tables (extend freely, keep these names):
`bars_1m(symbol, ts, o, h, l, c, v, vwap, PRIMARY KEY(symbol, ts))`, `bars_1d`, `quotes_latest(symbol PK, ltp, bid, ask, ts)`, `book_top(symbol, ts, levels JSON, imbalance, microprice)`, `option_chain_live(underlying, expiry, strike, type, ltp, oi, iv, delta, gamma, theta, vega, ts)`, `index_live(index_name PK, value, ts)`, `preopen_iep`, `announcements(id PK, exchange, symbol, category, headline, ts, url)`, `corp_actions(symbol, ex_date, kind, ratio, amount)`, `insider_trades`, `ipo_subscription(ipo_id, category, times_subscribed, ts)`, `eod_stats`, `participant_oi`, `fii_dii_flows`, `surveillance(symbol, list, stage, from_date)`, `alerts(id, ts, symbol, rule, detail)`, `sink_commits(job, sink_id, checkpoint_id, committed_at)` (for exactly-once commits), `job_metrics`.

Time: exchange timestamps are IST (Asia/Kolkata, UTC+05:30); equity session 09:15–15:30, pre-open 09:00–09:08, F&O same, currency to 17:00, MCX to 23:30/23:55. Trading calendar from NSE holiday list.

Facts already verified (Dec 2026) — do not contradict: Dhan Data API ₹499/month (20-level depth), Pro ₹999/month (200-level depth, 1 instrument per connection); Kite Connect ₹500/month per app for WebSocket + historical, up to 3,000 instruments per connection; Fyers v3 has a TBT WebSocket with 50-level depth for NSE F&O; Upstox v3 market feed is protobuf (30-level depth on Upstox Plus); Angel SmartAPI WebSocket 2.0 with a 20-depth stream; Groww API ₹499/month; NSE TBT full order book only via NSE paid feed / authorised vendors; NSE moved bhavcopy to UDiFF in July 2024; SEBI retail algo framework in force since 1 April 2026 (affects orders, not data). NSE website JSON endpoints are unofficial and rate-limited.

SQLite facts to build on: one writer at a time (WAL allows concurrent readers), `PRAGMA journal_mode=WAL`, `synchronous=NORMAL`, `busy_timeout`, `INSERT … ON CONFLICT(…) DO UPDATE` upserts, STRICT tables, no XA/2PC support. Driver: xerial `sqlite-jdbc`. Flink's JDBC connector lives in the separate repo `apache/flink-connector-jdbc` (dialects via the `JdbcFactory` SPI on main — `flink-connector-jdbc-core/.../core/database/JdbcFactory.java`, which replaced the older `JdbcDialectFactory`; there is no built-in SQLite dialect → the learner writes one). Exactly-once into SQLite therefore needs either idempotent upserts or a custom Sink V2 that commits the batch and the checkpoint id in one SQLite transaction (`sink_commits` table). Sink parallelism vs single writer is a core design tension.

## Output shape (ES module, plain JS, no imports except constants you define)

Exercise `[tier, title, bodyHTML]`; tier is `drill|warm|deep|brutal` for new topics, `build` for the per-topic project threads. Bodies: 1–3 sentences, inline HTML allowed (`<code>`), escape `<`/`>` in code as `&lt;`/`&gt;`. Titles ≤ 7 words.

Code entries `[path, what]`: a Flink path relative to the apache/flink repo root (e.g. `flink-runtime/src/main/java/...Foo.java — bar(), baz()`), OR a full `https://github.com/<org>/<repo>/blob/<branch>/<path>` URL for other repos (flink-connector-jdbc, flink-connector-kafka, xerial/sqlite-jdbc, broker SDKs). Only paths you have confirmed exist (search or scrape GitHub).

Read entries `[urlOrDocKey, note]`: absolute URLs (broker API docs, SQLite docs, Flink docs `https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/...`, connector docs).

Further `[TYPE, title, url, note]`, TYPE ∈ `DOCS SOURCE REPO ISSUE COURSE VIDEO TALK HN REDDIT X BLOG POST PAPER BOOK FORUM TOOL`. **Every URL must come from a search result or a scrape in this session, never from memory.** Prefer practitioner material on Indian market data engineering, Flink + market data (order books, VWAP, CEP on ticks), SQLite performance.

Style: minimal text, short sentences, no time estimates, no day counts.
