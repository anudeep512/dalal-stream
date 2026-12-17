// Market capstones (C37–C52) for Dalal Stream, the NSE/BSE market platform — researched 2026-12-17
// C37 is the learner's own goal (src 'yours'). Regenerated from the built data after a bad text replace; content unchanged.
export const projects = [
  {
    "id": "C37",
    "name": "Dalal Stream — the NSE/BSE market platform and ultimate Flink testbed",
    "pitch": "\"a streaming application for indian stock market information across all the type of informations that we can get from the exchanges NSE and BSE ... so that we can use this data as the ultimate testbed for testing our flink skills\". Every data category (ticks, depth, option chains, indices and India VIX, pre-open, IPO subscription, announcements, corporate actions, insider trades, bhavcopy, participant OI, FII/DII flows, surveillance lists, circulars) is ingested from broker APIs, NSE/BSE endpoints and archives into Kafka, processed by Flink, and the results are stored in SQLite.",
    "hard": "Fourteen sources with different shapes and clocks in one platform: <code>KafkaSource</code> split assignment and per-partition <code>WatermarkStrategy</code> with idleness for sparse topics like <code>corp.actions</code>, keyed state on <code>EmbeddedRocksDBStateBackend</code> for books and chains, broadcast state for reference data, a single-writer SQLite sink behind <code>SinkWriter</code>/<code>Committer</code> with checkpoint ids in <code>sink_commits</code>, and replay determinism that only holds if every operator is event-time pure.",
    "phases": [
      "26",
      "27",
      "28",
      "29",
      "30",
      "31",
      "32",
      "33",
      "03",
      "15",
      "16",
      "17"
    ],
    "difficulty": 5,
    "milestones": [
      "Ingest and recorder: broker WebSocket clients, NSE/BSE pollers and the archive downloader publish to all 14 <code>md.*</code>, <code>ref.*</code>, <code>corp.*</code>, <code>ipo.*</code>, <code>stats.*</code>, <code>surv.*</code>, <code>reg.*</code> topics, and the recorder writes one full trading day to <code>testdata/</code>",
      "Core jobs to SQLite: 1-minute bars, latest quotes, book top, live option chain and index values land in <code>market.db</code>; <code>SELECT count(*) FROM bars_1m</code> for the recorded day equals the expected symbol × minute count",
      "Exactly-once and replay determinism: kill a TaskManager mid-replay three times; a diff of <code>market.db</code> against a failure-free replay of the same day is empty and <code>sink_commits</code> shows no duplicate checkpoint id",
      "Full coverage: every data family has a Flink job, a SQLite table and a dashboard panel; a coverage query lists zero empty tables after one live session plus one replayed day"
    ],
    "refs": [
      [
        "charlescol/market-streaming-infra-flink-microstructures-extractor: Flink order-book reconstruction and features",
        "https://github.com/charlescol/market-streaming-infra-flink-microstructures-extractor"
      ],
      [
        "AWS: publish and enrich real-time financial data feeds with MSK and Managed Flink",
        "https://aws.amazon.com/blogs/big-data/publish-and-enrich-real-time-financial-data-feeds-using-amazon-msk-and-amazon-managed-service-for-apache-flink"
      ],
      [
        "Kite Connect developer forum: discussions tagged kafka",
        "https://kite.trade/forum/discussions/tagged/kafka"
      ],
      [
        "r/IndiaAlgoTrading: which are the best brokers for market data feeds?",
        "https://www.reddit.com/r/IndiaAlgoTrading/comments/1wy9arx/which_are_the_best_brokers_for_market_data_feeds/"
      ]
    ],
    "src": "yours"
  },
  {
    "id": "C38",
    "name": "Order book rebuilt from Fyers TBT with spoofing-like pattern detection",
    "pitch": "Rebuild a 50-level limit order book per F&O contract from the Fyers TBT snapshot-plus-diff stream, store it in SQLite, and flag spoofing-like patterns: large resting orders that appear away from the touch and vanish before they could fill.",
    "hard": "A diff stream is only correct if applied in order: per-key sequencing in <code>KeyedProcessFunction</code> with a <code>MapState</code> book, gap detection that forces a resnapshot, event-time timers to age out levels, and a <code>CEP</code> <code>Pattern</code> with <code>within()</code> on derived add/cancel events. The book state must checkpoint fast enough on RocksDB that <code>CheckpointCoordinator</code> never times out at the open.",
    "phases": [
      "30",
      "26",
      "09",
      "15",
      "16",
      "04"
    ],
    "difficulty": 5,
    "milestones": [
      "Book builder: snapshot plus diffs give a book whose top 5 levels match the broker's own depth snapshot for 1,000 sampled timestamps",
      "Gap handling: inject dropped and reordered diffs in replay; the job detects every gap, requests a resnapshot and logs the count to <code>job_metrics</code>",
      "Pattern detector: a CEP rule emits <code>alerts</code> rows for large away-from-touch orders cancelled within N seconds, with imbalance and microprice context in <code>book_top</code>",
      "Measured: on a recorded expiry day, report alerts per hour, false positives on 50 hand-labelled cases, and checkpoint size and duration for the full book state"
    ],
    "refs": [
      [
        "Fyers API v3: Tick-by-Tick socket overview (50 market depth)",
        "https://fyers.in/api-docs/v3/api/websockets/tick-by-tick-socket/overview/"
      ],
      [
        "Learning the spoofability of limit order books with interpretable probabilistic neural networks",
        "https://arxiv.org/html/2504.15908v1"
      ],
      [
        "Do et al.: Detecting layering and spoofing in markets",
        "https://papers.ssrn.com/sol3/papers.cfm?abstract_id=4525036"
      ],
      [
        "charlescol: Flink service for order-book reconstruction and online features",
        "https://github.com/charlescol/market-streaming-infra-flink-microstructures-extractor"
      ]
    ],
    "src": "new"
  },
  {
    "id": "C39",
    "name": "Live option-chain Greeks, IV surface and max pain",
    "pitch": "Turn raw option ticks for NIFTY and BANKNIFTY into a live chain with implied volatility, Greeks, an IV surface by strike and expiry, and max pain, refreshed every few seconds into <code>option_chain_live</code>.",
    "hard": "IV needs the underlying, the futures forward and each option tick at one consistent instant: an interval join or <code>KeyedCoProcessFunction</code> with the forward in keyed state, a Newton solver inside a <code>RichMapFunction</code> that must not stall the mailbox, and a per-expiry window over thousands of strikes whose state blows up unless keys are designed around <code>maxParallelism</code> and key groups.",
    "phases": [
      "30",
      "29",
      "03",
      "15",
      "27",
      "12"
    ],
    "difficulty": 4,
    "milestones": [
      "Chain assembly: every strike for the current and next expiry appears in <code>option_chain_live</code> with LTP, OI and a timestamp no older than 5 s during market hours",
      "IV and Greeks: forward from put-call parity, IV by Newton with a fallback bracket; values match a reference Python library within 1% on a recorded day",
      "Surface and max pain: a per-expiry snapshot table of IV by moneyness and a max-pain strike per minute, queryable for any past minute of the replayed day",
      "Measured: end-to-end latency from tick to SQLite row, p50 and p99, and solver failure rate on deep out-of-the-money strikes at expiry"
    ],
    "refs": [
      [
        "sajal101agrawal/nse-option-chain-database: self-hosted NSE chain with IV and Greeks",
        "https://github.com/sajal101agrawal/nse-option-chain-database"
      ],
      [
        "SatvikBajpai/nifty-options-greeks: NIFTY IV and Greeks from bhavcopy, forward by put-call parity",
        "https://github.com/SatvikBajpai/nifty-options-greeks"
      ],
      [
        "GitHub topic: option-chain",
        "https://github.com/topics/option-chain"
      ]
    ],
    "src": "new"
  },
  {
    "id": "C40",
    "name": "Surveillance engine: trading ahead of announcements",
    "pitch": "Join ticks, depth, corporate announcements, insider disclosures and the ASM/GSM lists to flag unusual volume, price moves and book imbalance in the window before a price-sensitive filing reaches the exchange.",
    "hard": "The signal is in the past: the announcement arrives after the trades, so the job must hold a rolling per-symbol history in <code>ListState</code> with TTL and look back when the filing lands, or run a temporal join over a versioned table. Late filings, watermark skew between <code>md.ticks</code> and <code>corp.announcements</code>, and broadcast surveillance lists through <code>BroadcastProcessFunction</code> all have to agree.",
    "phases": [
      "33",
      "30",
      "03",
      "09",
      "15",
      "04"
    ],
    "difficulty": 5,
    "milestones": [
      "Pre-event baseline: per-symbol 20-day volume and return baselines in SQLite, refreshed from bhavcopy each evening",
      "Look-back join: when an announcement arrives, the job scores the previous 60 minutes of trading for that symbol and writes the score to <code>alerts</code>",
      "Context: the alert carries the symbol's ASM/GSM stage and any insider trade in the prior 30 days, joined from <code>surveillance</code> and <code>insider_trades</code>",
      "Measured: over a month of recorded filings, rank results/M&amp;A filings by pre-event abnormal volume and compare with a published Indian study's findings"
    ],
    "refs": [
      [
        "NSE-IGIDR working paper: corporate insider trading and earnings announcements in India",
        "https://nsearchives.nseindia.com/research/content/NSE-IGIDR-WP4-14-15.pdf"
      ],
      [
        "Who trades and who provides liquidity around unscheduled corporate announcements",
        "https://papers.ssrn.com/sol3/Delivery.cfm?abstractid=3937240&mirid=1"
      ],
      [
        "NSE FAQs: Graded Surveillance Measure (GSM)",
        "https://nsearchives.nseindia.com/web/sites/default/files/inline-files/FAQs%20-%20Graded%20Surveillance%20Measure%20(GSM)_15.4.25_NEWTEMP.pdf"
      ],
      [
        "Ververica: real-time fraud detection using complex event processing",
        "https://www.ververica.com/blog/real-time-fraud-detection-using-complex-event-processing"
      ]
    ],
    "src": "new"
  },
  {
    "id": "C41",
    "name": "IPO subscription nowcaster and listing-day pre-open predictor",
    "pitch": "Poll category-wise IPO bids through the subscription window, nowcast the final multiple per category, then on listing day track the special pre-open session's indicative equilibrium price and predict the opening price.",
    "hard": "Polled snapshots are not events: turning cumulative bid counts into deltas needs keyed state and dedup of repeated polls, session windows over irregular polls, processing-time vs event-time choices for a market that closes at 17:00, and a pre-open job that switches modes at a wall-clock boundary using event-time timers registered from <code>ref.calendar</code>.",
    "phases": [
      "33",
      "26",
      "03",
      "04",
      "29",
      "27"
    ],
    "difficulty": 4,
    "milestones": [
      "Subscription tracker: <code>ipo_subscription</code> holds a per-category time series for every open IPO, with duplicates from repeated polls removed",
      "Nowcast: at the end of day 2 predict the final multiple per category; store the prediction and error once the issue closes",
      "Listing day: IEP and indicative imbalance from the special pre-open stream land in <code>preopen_iep</code> each minute with a predicted open",
      "Measured: prediction error for all IPOs over three recorded months, split by mainboard and SME"
    ],
    "refs": [
      [
        "DewanshNehra/ipotrackr: live IPO GMP and subscription tracker",
        "https://github.com/Dewanshnehra/ipotrackr"
      ],
      [
        "NSE member FAQs on the special pre-open session (IPO equilibrium price)",
        "https://nsearchives.nseindia.com/web/sites/default/files/inline-files/Member_guide_and_FAQs_on_Special_Pre-Open_Session_in_Capital%20Market.pdf"
      ],
      [
        "Value Research: IPO subscription vs GMP, which predicts listing gains?",
        "https://www.valueresearchonline.com/learn/ipo-basics/ipo-subscription-status-vs-gmp-mainboard-listing-gains-india/"
      ]
    ],
    "src": "new"
  },
  {
    "id": "C42",
    "name": "Corporate-action-aware adjusted price store with retractions",
    "pitch": "Keep raw and adjusted daily and minute bars in SQLite, and when a split, bonus or dividend is announced or corrected, restate every affected historical row by retracting the old value and emitting the new one.",
    "hard": "This is a changelog problem: Flink SQL emits <code>-U</code>/<code>+U</code> rows, the upsert sink must turn them into SQLite <code>ON CONFLICT</code> updates without losing a retraction, and a backfill of years of bars must coexist with the live stream. It forces <code>ChangelogMode</code>, <code>SinkUpsertMaterializer</code> behaviour and a temporal join on a versioned corporate-actions table.",
    "phases": [
      "29",
      "27",
      "09",
      "02",
      "17",
      "33"
    ],
    "difficulty": 4,
    "milestones": [
      "Action ledger: <code>corp_actions</code> from NSE/BSE feeds with ex-date, kind and ratio, plus a cumulative adjustment factor per symbol",
      "Adjusted bars: a Flink SQL view joins bars with the factor; SQLite holds both raw and adjusted columns for <code>bars_1d</code> and <code>bars_1m</code>",
      "Corrections: replay a corrected bonus ratio; the changelog restates exactly the affected rows and the counts of <code>-U</code> and <code>+U</code> match",
      "Measured: compare adjusted closes for 20 symbols with a known split history against a vendor's adjusted series; zero rows differ by more than one paisa"
    ],
    "refs": [
      [
        "KX: temporal data, a kdb+ framework for corporate actions",
        "https://code.kx.com/q/wp/corporate-actions/"
      ],
      [
        "Quodd: corporate actions handling and adjustment methodology",
        "https://quodd.com/hubfs/corporate-actions-handling-in-globalhistorical-v3.pdf"
      ],
      [
        "Massive: splits and dividends endpoints and historical adjustment factors",
        "https://massive.com/blog/new-splits-and-dividends-endpoints"
      ]
    ],
    "src": "new"
  },
  {
    "id": "C43",
    "name": "NIFTY 50 recomputed live from constituents",
    "pitch": "Recompute NIFTY 50 every tick from its constituents' prices, free-float shares and the divisor, compare it with the official index value, and track the tracking error and its causes.",
    "hard": "Fifty keyed streams must combine into one value at a consistent instant: a global aggregation that does not become a parallelism-1 bottleneck, two-phase local/global aggregation in SQL (<code>table.optimizer.agg-phase-strategy</code>), mini-batch settings, and broadcast reference data for weights that change on rebalancing days.",
    "phases": [
      "29",
      "30",
      "09",
      "02",
      "03",
      "21"
    ],
    "difficulty": 3,
    "milestones": [
      "Reference data: free-float factors and share counts for all 50 constituents in SQLite, refreshed from NSE files",
      "Live index: the recomputed value in <code>index_live</code> every second, next to the official value from <code>md.index</code>",
      "Rebalance: replay a rebalance day; the job switches weights at the right timestamp and the error does not jump",
      "Measured: tracking error distribution for a month of replayed days, with the top causes (stale ticks, divisor drift) quantified"
    ],
    "refs": [
      [
        "NSE Indices: investible weight factors (free-float methodology)",
        "https://www.niftyindices.com/resources/investible-weight-factors"
      ],
      [
        "Investment performance and tracking efficiency of Indian equity index funds",
        "https://pmc.ncbi.nlm.nih.gov/articles/PMC9381399/"
      ]
    ],
    "src": "new"
  },
  {
    "id": "C44",
    "name": "Multi-broker feed reconciliation and feed latency race",
    "pitch": "Subscribe to the same instruments on Kite, Dhan, Upstox and Angel at once, align their ticks, report which feed is first, which drops or conflates updates, and merge them into one best-of feed.",
    "hard": "Arbitrating feeds is a union of streams with different clocks and no shared sequence number: per-source watermarks and the min-watermark rule in <code>StatusWatermarkValve</code>, idle sources, a <code>KeyedCoProcessFunction</code> that matches near-identical ticks within a tolerance, and processing-time vs exchange-time metrics through <code>MetricGroup</code> histograms.",
    "phases": [
      "26",
      "31",
      "03",
      "13",
      "32",
      "04"
    ],
    "difficulty": 4,
    "milestones": [
      "Four sources on one topic schema, each tick tagged with source, exchange time and receive time",
      "Matcher: identical updates across feeds are paired; each feed's lead or lag in ms per symbol goes to <code>job_metrics</code>",
      "Best-of feed: a merged <code>dv.ticks_best</code> topic that takes the earliest copy and fills gaps from the others",
      "Measured: one full session report of median lead, gap counts and conflation ratio per broker, plus behaviour when one WebSocket is killed"
    ],
    "refs": [
      [
        "Low latency FPGA acceleration of market data feed arbitration (A/B feeds)",
        "https://www.doc.ic.ac.uk/~wl/papers/14/asap14sd.pdf"
      ],
      [
        "Stack Overflow: comparing market data feed sources for quality and latency",
        "https://stackoverflow.com/questions/2239988/how-can-i-compare-market-data-feed-sources-for-quality-and-latency-improvement"
      ],
      [
        "Nanex: how do you benchmark a market data feed?",
        "https://www.nxcoredata.com/how-do-you-benchmark-a-market-data-feed/"
      ],
      [
        "r/IndiaAlgoTrading: which broker has the best API/WebSocket?",
        "https://www.reddit.com/r/IndiaAlgoTrading/comments/1ufbt7d/which_broker_has_the_best_apiwebsocket/"
      ]
    ],
    "src": "new"
  },
  {
    "id": "C45",
    "name": "F&O ban and MWPL early-warning system",
    "pitch": "Estimate each F&O stock's market-wide position utilisation intraday from live open interest, predict which stocks will enter or exit the ban list before NSE publishes it, and alert on the crossing.",
    "hard": "MWPL limits are published end of day while OI changes all day: the job joins a slowly changing dimension with a fast stream, keeps per-underlying aggregated OI across all expiries in keyed state, handles the ban-period hysteresis rules as a state machine in a <code>KeyedProcessFunction</code>, and must restart from a savepoint with a changed state schema when the rule changes.",
    "phases": [
      "30",
      "33",
      "04",
      "15",
      "22",
      "29"
    ],
    "difficulty": 3,
    "milestones": [
      "Limits and OI: MWPL per stock from NSE clearing files, live OI aggregated across expiries per underlying",
      "Utilisation: percent of MWPL per stock every minute in SQLite, with the ban and exit thresholds applied",
      "Predictions: an alert when a stock is forecast to enter or exit the ban, checked next morning against the published list",
      "Measured: precision and recall of ban predictions over two recorded months, and a savepoint upgrade that adds a new rule field without losing state"
    ],
    "refs": [
      [
        "NSE Clearing: equity derivatives position limits",
        "https://www.nseclearing.in/risk-management/equity-derivatives/position-limits"
      ],
      [
        "sandeep-jaiswar/financeindia: Rust-backed Python library for NSE data incl. F&O ban list",
        "https://github.com/sandeep-jaiswar/financeindia"
      ],
      [
        "NiftyTrader: F&O ban list and MWPL utilisation",
        "https://www.niftytrader.in/ban-list"
      ]
    ],
    "src": "new"
  },
  {
    "id": "C46",
    "name": "FII/DII and participant-OI regime detector",
    "pitch": "Combine end-of-day FII/DII cash flows and participant-wise OI with live index futures and options flow to label each session's regime (long build-up, short covering, distribution) and test whether yesterday's regime predicts today's open.",
    "hard": "Mixing a daily batch file with a live stream: hybrid sources (<code>HybridSource</code>) that read archives then switch to Kafka, bounded and unbounded execution modes, event-time alignment of a value published at 18:00 to the next session, and a stateful classifier whose state must be bootstrapped with the State Processor API from years of history.",
    "phases": [
      "29",
      "24",
      "17",
      "22",
      "03",
      "27"
    ],
    "difficulty": 4,
    "milestones": [
      "History: participant OI and FII/DII flows backfilled for three years into <code>participant_oi</code> and <code>fii_dii_flows</code>",
      "Regime job: a daily label per session from EOD data, written once with idempotent upserts",
      "Live layer: intraday futures OI change and price mix with yesterday's regime into a live label every 5 minutes",
      "Measured: state bootstrapped with the State Processor API matches state built by replaying the history; report the regime-to-next-open hit rate"
    ],
    "refs": [
      [
        "rejo-philip/fii_scrapper: participant-wise derivative OI from NSE",
        "https://github.com/rejo-philip/fii_scrapper"
      ],
      [
        "RuchiTanmay/nselib: NSE data library incl. participant-wise OI",
        "https://github.com/RuchiTanmay/nselib"
      ],
      [
        "QuantInsti: trend analysis using OI, rollover and FII/DII activity in Python",
        "https://blog.quantinsti.com/trend-analysis-open-interest-rollover-fii-dii-python/"
      ]
    ],
    "src": "new"
  },
  {
    "id": "C47",
    "name": "Deterministic 100× replay load test with chaos",
    "pitch": "Replay recorded trading days at up to 100× real speed through the whole platform while killing TaskManagers, the JobManager and the SQLite writer, and prove the output is identical to a calm 1× run.",
    "hard": "Speed exposes every hidden clock: processing-time timers, <code>System.currentTimeMillis()</code> in user code and wall-clock pollers all break determinism. You need a replayer that preserves per-partition order, watermark alignment groups (<code>withWatermarkAlignment</code>) so one fast partition does not flood state, unaligned checkpoints and buffer debloating under backpressure, and a byte-for-byte diff of SQLite.",
    "phases": [
      "28",
      "23",
      "16",
      "13",
      "32",
      "21"
    ],
    "difficulty": 5,
    "milestones": [
      "Replayer: reads <code>testdata/</code> and publishes with original inter-arrival gaps scaled by a speed factor, order preserved per partition",
      "Determinism: two 10× replays produce identical <code>market.db</code> checksums; any operator that breaks this is found and fixed",
      "Chaos: scripted kills of TaskManager, JobManager and the sink during 50× replay; recovery succeeds every time",
      "Measured: the speed at which the platform first falls behind, with the bottleneck operator named from busy and backpressured time"
    ],
    "refs": [
      [
        "Apache Flink: flink-jepsen fault-injection tests",
        "https://apache.googlesource.com/flink/+/cb26a2a2671ff9ce80df157c304fff8c9a5a695c/flink-jepsen"
      ],
      [
        "StreamShield: a production-proven resiliency solution for Flink at ByteDance",
        "https://arxiv.org/pdf/2602.03189"
      ],
      [
        "Benchmarking fault recovery in stream processing frameworks",
        "https://arxiv.org/html/2404.06203v3"
      ],
      [
        "FLINK-23814: test the KafkaSink exactly-once under TaskManager kills",
        "https://issues.apache.org/jira/browse/FLINK-23814"
      ]
    ],
    "src": "new"
  },
  {
    "id": "C48",
    "name": "Announcement classifier with ML_PREDICT and price-reaction study",
    "pitch": "Classify every NSE/BSE announcement as it arrives (results, order win, pledge, resignation, M&amp;A, noise) with an LLM through Flink SQL, then measure the abnormal return and volume in the following minutes and days by class.",
    "hard": "Remote model calls inside a stream: <code>CREATE MODEL</code> and <code>ML_PREDICT</code>, async lookup capacity and timeouts so slow calls do not backpressure the whole job, retries that stay exactly-once, then an event study that waits on future data with event-time timers and windows that close only when the reaction window has passed.",
    "phases": [
      "33",
      "29",
      "25",
      "17",
      "03",
      "02"
    ],
    "difficulty": 4,
    "milestones": [
      "Classifier: every row in <code>announcements</code> gets a category and a confidence from <code>ML_PREDICT</code>",
      "Robustness: inject a model endpoint outage; the job slows but neither drops nor duplicates a classification",
      "Reaction: abnormal return at 5 min, 30 min, 1 day and 5 days per announcement, written to SQLite",
      "Measured: mean abnormal return by class over two recorded months, and agreement of the LLM labels with 100 hand-labelled filings"
    ],
    "refs": [
      [
        "Apache Flink docs: model inference with ML_PREDICT",
        "https://nightlies.apache.org/flink/flink-docs-stable/docs/sql/reference/queries/model-inference/"
      ],
      [
        "Impact of LLM news sentiment analysis on stock price movement",
        "https://arxiv.org/html/2602.00086v1"
      ],
      [
        "Sehgal and Bijoy: stock price reactions to earnings announcements, evidence from India",
        "https://www.researchgate.net/publication/276167757_Stock_Price_Reactions_to_Earnings_Announcements_Evidence_from_India"
      ],
      [
        "Katya Gorshkova: Hands-on with Flink, calling LLMs from Flink",
        "https://medium.com/@katyagorshkova/hands-on-with-flink-part-6-calling-llms-from-flink-e5cc7e5f0440"
      ]
    ],
    "src": "new"
  },
  {
    "id": "C49",
    "name": "Custom FLIP-27 broker source with token-sharded splits",
    "pitch": "Write a native Flink source that connects to a broker WebSocket directly, shards instrument tokens into splits across readers, respects per-connection instrument limits, and survives reconnects and failover without Kafka in between.",
    "hard": "A WebSocket cannot rewind, so you design what a split and its checkpointed state mean: a <code>SplitEnumerator</code> that assigns token shards under the broker's connection limit, <code>SourceReaderBase</code> with a <code>SplitFetcherManager</code>, reconnect inside the fetcher thread, <code>SourceEvent</code>s to rebalance, and watermarks per split. Then you document why exactly-once is impossible here and at-least-once is the honest contract.",
    "phases": [
      "31",
      "17",
      "18",
      "12",
      "26",
      "03"
    ],
    "difficulty": 5,
    "milestones": [
      "Source skeleton: enumerator, reader, split and serializers; 500 tokens split into shards of at most the broker's limit",
      "Resilience: kill the WebSocket mid-session; the reader reconnects and resubscribes, and the gap is reported as a metric",
      "Failover: kill a TaskManager; the enumerator reassigns orphan shards and no token stays unsubscribed",
      "Measured: ticks per second and latency vs the Kafka path, with a written note on the delivery guarantee"
    ],
    "refs": [
      [
        "Apache Flink blog: how to create a source with the new Source framework",
        "https://flink.apache.org/2023/05/03/howto-create-a-batch-source-with-the-new-source-framework/"
      ],
      [
        "Apache Flink docs: data sources internals (SplitEnumerator and SourceReader)",
        "https://nightlies.apache.org/flink/flink-docs-stable/docs/internals/sources/"
      ],
      [
        "Fyers community: TBT 50-depth single-session limit with multiple consumers",
        "https://fyers.in/community/t/anyone-using-fyers-tbt-50-level-depth-for-nifty-options-handling-the-single-session-limit-with-multiple-consumers/25113"
      ],
      [
        "Kite forum: open-source Java WebSocket streaming quote library",
        "https://kite.trade/forum/discussion/128/open-source-web-socket-streaming-data-java-based-framework-library-checked-into-github"
      ]
    ],
    "src": "new"
  },
  {
    "id": "C50",
    "name": "SQLite exactly-once Sink V2 and an upstream JDBC dialect",
    "pitch": "Build an exactly-once SQLite sink on Sink V2 that commits each checkpoint's batch and its checkpoint id in one transaction, and contribute a SQLite dialect to apache/flink-connector-jdbc so Flink SQL can write to SQLite.",
    "hard": "SQLite has one writer and no XA, so two-phase commit becomes \"write batch plus checkpoint id atomically, skip ids already in <code>sink_commits</code>\": <code>SupportsCommitter</code>, <code>Committer</code> and <code>CommittableMessage</code> under <code>notifyCheckpointComplete</code>, a global committer to serialize writers, and a <code>JdbcDialectFactory</code>/<code>JdbcDialect</code> with SQLite upsert syntax and type mapping that passes the connector's test base.",
    "phases": [
      "31",
      "27",
      "17",
      "18",
      "16",
      "06"
    ],
    "difficulty": 5,
    "milestones": [
      "Sink V2 writer and committer: batches staged per checkpoint and committed with the checkpoint id in one SQLite transaction",
      "Recovery: kill the job between pre-commit and commit 20 times; row counts and <code>sink_commits</code> show no loss and no duplicate",
      "Dialect: <code>SqliteDialect</code> with upsert via <code>ON CONFLICT</code>, type mapping and the connector's dialect tests passing",
      "Upstream: a JIRA ticket and a pull request to flink-connector-jdbc, plus a benchmark of rows per second at sink parallelism 1, 2 and 4"
    ],
    "refs": [
      [
        "flink-connector-jdbc PR 171: ClickHouse dialect (a dialect contribution to copy)",
        "https://github.com/apache/flink-connector-jdbc/pull/171"
      ],
      [
        "Apache Flink docs: JDBC table connector and dialects",
        "https://nightlies.apache.org/flink/flink-docs-stable/docs/connectors/table/jdbc/"
      ],
      [
        "Stack Overflow: Flink JDBC sink and exactly-once with upserts",
        "https://stackoverflow.com/questions/66487033/flink-jdbc-sink"
      ],
      [
        "Decodable: Flink SQL misconfiguration and JDBC dialect factory mishaps",
        "https://www.decodable.co/blog/flink-sql-misconfiguration-misunderstanding-and-mishaps"
      ]
    ],
    "src": "new"
  },
  {
    "id": "C51",
    "name": "India VIX and event-day volatility study",
    "pitch": "Rebuild a VIX-style index from the live NIFTY option chain, compare it with official India VIX, and study how implied and realised volatility move around Budget, RBI policy, election and expiry days.",
    "hard": "The VIX formula needs a whole strip of near and next expiry quotes at one instant: a windowed snapshot of the chain per expiry, interpolation to a 30-day constant maturity, forward and strike selection with strict rules, and an event calendar joined as broadcast state so pre- and post-event windows line up across years of replayed data.",
    "phases": [
      "30",
      "29",
      "33",
      "03",
      "28",
      "27"
    ],
    "difficulty": 4,
    "milestones": [
      "Strip builder: near and next expiry strikes selected per the published method, snapshotted each 15 s",
      "VIX value: the recomputed index stored beside official India VIX; median gap under 0.5 points on a recorded month",
      "Event study: realised vs implied volatility for the days before and after each event in the calendar, stored in SQLite",
      "Measured: IV crush per event type across three years of replayed data, with the size of the job's state and the replay time"
    ],
    "refs": [
      [
        "RBI: is the implied volatility index (VIX) a forward-looking indicator?",
        "https://rbi.org.in/Scripts/PublicationsView.aspx?id=21337"
      ],
      [
        "TradeSmart: IV crush after results and events (India VIX on election day)",
        "https://tradesmartonline.in/blog/iv-crush/"
      ],
      [
        "FnOScope: IV crush around RBI policy and events",
        "https://fnoscope.in/learn/implied-volatility-crush-explained"
      ]
    ],
    "src": "new"
  },
  {
    "id": "C52",
    "name": "GIFT Nifty to Nifty open gap predictor",
    "pitch": "Use GIFT Nifty's overnight trading, global cues and the pre-open order book to predict NIFTY's opening gap, publish the prediction at 09:07, and score it against the actual open every day.",
    "hard": "Two venues with different sessions and calendars: event-time across a market that trades about 21 hours and one that trades six, a session-aware calendar in broadcast state, timers that fire at a fixed IST instant even in replay, and a pre-open book snapshot joined at exactly 09:08 without peeking past it, which is easy to break with a misplaced watermark.",
    "phases": [
      "03",
      "29",
      "30",
      "04",
      "28",
      "27"
    ],
    "difficulty": 3,
    "milestones": [
      "Overnight feed: GIFT Nifty futures bars and the previous NIFTY close in SQLite with IST timestamps and a holiday-aware calendar",
      "Pre-open features: IEP and imbalance for NIFTY constituents aggregated at 09:07 into one feature row",
      "Prediction: a gap forecast written at 09:07 and the actual open joined at 09:15 for each session",
      "Measured: error over six months of replayed sessions; a leakage test proves no feature uses data after 09:07"
    ],
    "refs": [
      [
        "Quantsapp: GIFT Nifty live and what it says about NIFTY's open",
        "https://www.quantsapp.com/gift-nifty"
      ],
      [
        "TradingView: GIFT Nifty futures (NSEIX)",
        "https://www.tradingview.com/symbols/NSEIX-NIFTY1!/"
      ],
      [
        "NSE: pre-open market watch (IEP)",
        "https://www.nseindia.com/market-data/pre-open-market-cm-and-emerge-market"
      ]
    ],
    "src": "new"
  }
];
export const searched = [
  [
    "GitHub (repos, topics, PRs)",
    "order-book reconstruction, option-chain Greeks, IPO trackers, FII/DII and F&O ban scrapers, JDBC dialect PRs",
    14
  ],
  [
    "Official docs (Flink, NSE, NSE Clearing, Fyers, niftyindices)",
    "FLIP-27 sources, ML_PREDICT, JDBC connector, pre-open FAQ, GSM FAQ, position limits, TBT socket",
    9
  ],
  [
    "Blogs (Flink, Ververica, AWS, KX, Decodable, QuantInsti, Indian broker blogs)",
    "CEP fraud detection, financial feeds on Flink, corporate-action adjustment, VIX and IV crush, GIFT Nifty",
    12
  ],
  [
    "Papers (arXiv, SSRN, NSE-IGIDR, RBI, PMC, ResearchGate)",
    "spoofing and layering, insider trading before announcements, LLM sentiment, fault recovery, VIX, tracking error",
    11
  ],
  [
    "Reddit (r/IndiaAlgoTrading)",
    "broker WebSocket quality and market data feeds",
    2
  ],
  [
    "Hacker News",
    "Indian broker tick data and Flink market data threads",
    0
  ],
  [
    "Forums (Kite Connect forum, Fyers community, Stack Overflow)",
    "Kafka with Kite ticks, TBT session limits, feed comparison, JDBC sink",
    5
  ],
  [
    "Issue trackers (Apache JIRA)",
    "KafkaSink exactly-once under TaskManager kills",
    1
  ],
  [
    "YouTube and talks",
    "Flink Forward trading talks, Flink CEP talks",
    0
  ]
];
