// Market build threads for topics P00–P12: one continuous NSE/BSE → Kafka → Flink → SQLite build.
// Each step uses the outputs of the previous ones. See BRIEF.md for canonical names.

const F = 'https://github.com/apache/flink-connector-jdbc/blob/main/flink-connector-jdbc-core/src/main/java/org/apache/flink/connector/jdbc';
const K = 'https://github.com/apache/flink-connector-kafka/blob/main/flink-connector-kafka/src/main/java/org/apache/flink/connector/kafka';

export default {
  "00": {
    sub: {
      t: "Market build · Java tick decoder and feed client",
      pts: [
        "Binary feed framing: packet count, packet length, big-endian (Kite) vs little-endian (Dhan)",
        "<code>ByteBuffer</code> views, <code>order()</code>, absolute vs relative reads, paise to rupees",
        "Reconnect with <code>CompletableFuture</code> and exponential backoff",
        "A bounded queue between the socket thread and the Kafka producer; backpressure or drop policy",
        "JFR allocation profiling of the decode path",
      ],
      how: [
        "Port <code>KiteTicker.parseBinary()</code> and Dhan's <code>struct.unpack('&lt;BHBI…')</code> layouts to one Java <code>TickDecoder</code>",
        "Put an <code>ArrayBlockingQueue</code> between the WebSocket callback and a single producer thread writing <code>md.ticks</code>",
        "Record a session with JFR and remove the top allocation site",
      ],
      read: [
        ["https://kite.trade/docs/connect/v3/websocket/", "Kite binary message layout: packet count, per-packet length, modes LTP/quote/full"],
        ["https://docs.dhanhq.co/api/v2/live-market-feed", "Dhan feed: 8-byte response header, little-endian payloads"],
        ["https://docs.dhanhq.co/api/v2/full-market-depth", "Dhan 20/200-level depth packets: header plus per-level bid/ask records"],
      ],
      code: [
        ["https://github.com/zerodha/javakiteconnect/blob/master/kiteconnect/src/com/zerodhatech/ticker/KiteTicker.java", "<code>splitPackets()</code>, <code>parseBinary()</code>, <code>getBytes()</code>, <code>convertToLong()</code>, <code>doReconnect()</code>: the reference decoder and reconnect loop to beat"],
        ["https://github.com/dhan-oss/DhanHQ-py/blob/main/src/dhanhq/marketfeed.py", "<code>process_ticker()</code>, <code>process_quote()</code>, <code>process_full()</code>, <code>process_market_depth()</code>: every <code>struct.unpack('&lt;…')</code> format string is a packet spec"],
        ["flink-core/src/main/java/org/apache/flink/util/concurrent/FutureUtils.java — retryWithDelay(), retrySuccessfulWithDelay()", "How Flink retries an async operation with a scheduled delay; copy the shape for reconnects"],
        ["flink-core/src/main/java/org/apache/flink/core/memory/MemorySegment.java — getIntBigEndian(), getIntLittleEndian(), getLongBigEndian()", "Flink's own endian-explicit reads; compare with <code>ByteBuffer.order()</code>"],
      ],
      further: [
        ["FORUM", "Kite forum: decoding the binary WebSocket data", "https://kite.trade/forum/discussion/1481/possibly-receiving-encrypted-websocket-binary-data-how-to-decrypt", "Users tripping on the 2-byte count and 2-byte length prefixes"],
        ["DOCS", "JDK Mission Control: Flight Recorder", "https://docs.oracle.com/en/java/java-components/jdk-mission-control/9/user-guide/using-jdk-flight-recorder.html", "Reading allocation and TLAB pages for the decoder"],
        ["ISSUE", "JDK-8257602: jdk.ObjectAllocationSample", "https://bugs.openjdk.org/browse/JDK-8257602", "Why throttled allocation sampling is cheap enough to leave on during market hours"],
      ],
    },
    ex: [
      ["build", "Record raw frames before decoding", "In <code>ingest/</code>, write every WebSocket binary frame with its arrival nanos to <code>testdata/raw/&lt;date&gt;.bin</code> (length-prefixed). Done when a 10-minute capture replays frame-for-frame with identical byte counts."],
      ["build", "Kite decoder with explicit endianness", "Write <code>KiteDecoder</code> using a <code>ByteBuffer</code> in BIG_ENDIAN: read the packet count, then each length-prefixed packet, dispatching on length to LTP/quote/full. Done when its output equals <code>pykiteconnect</code>'s <code>_parse_binary()</code> on the same captured frames, row for row."],
      ["build", "Dhan decoder, same Tick record", "Write <code>DhanDecoder</code> in LITTLE_ENDIAN that parses the 8-byte header (code, length, segment, security id) and the ticker/quote/full payloads into the same <code>Tick</code> record. Done when a unit test with a hand-built packet flips to wrong prices if you switch the byte order."],
      ["build", "Reconnect with backoff and jitter", "Wrap connect in a <code>CompletableFuture</code> chain that retries with doubling delay capped at 30 s plus jitter, resubscribing the instrument list on success. Done when killing the network for 60 s produces a log of delays you can match to the formula and no duplicate subscriptions."],
      ["build", "Bounded queue to the producer", "Put an <code>ArrayBlockingQueue&lt;Tick&gt;</code> (capacity 65,536) between the socket thread and one Kafka producer thread writing <code>md.ticks</code> keyed by symbol. Done when a replay at 50x speed shows a non-zero <code>dropped</code> counter only when you shrink the queue, never a blocked socket thread."],
      ["build", "Prove per-symbol ordering in Kafka", "Consume <code>md.ticks</code> and assert exchange timestamps never go backwards within a symbol's partition. Done when the check passes for a full recorded day, and fails when you key by token modulo instead of symbol."],
      ["build", "JFR the decode path", "Run the replayer at max speed under <code>-XX:StartFlightRecording</code>, open it in JMC and find the top <code>jdk.ObjectAllocationSample</code> stack. Done when reusing one <code>ByteBuffer</code> and a pooled <code>Tick</code> cuts allocated bytes per tick by at least half on the same recording."],
    ],
    check: [
      "In Kite's full-mode packet, at which byte offset does the exchange timestamp start, and what breaks if you read it as little-endian?",
      "When your queue is full, which thread blocks or drops, and what does Kite do to a client that stops reading its socket?",
    ],
  },

  "01": {
    sub: {
      t: "Market build · first bars job into SQLite",
      pts: [
        "<code>KafkaSource</code> on <code>md.ticks</code>, deserializer, starting offsets",
        "<code>keyBy(symbol)</code> and a 1-minute OHLCV + VWAP aggregate",
        "Side output (<code>OutputTag</code>) for malformed ticks",
        "<code>JdbcSink</code> into <code>bars_1m</code> on SQLite at parallelism 1; batch size and flush interval",
      ],
      how: [
        "Read the recorded day from Kafka with <code>setBounded()</code> so the job ends and you can count rows",
        "Write bars through <code>JdbcSink</code> with an <code>INSERT … ON CONFLICT(symbol, ts) DO UPDATE</code> statement",
        "Route parse failures to a side output and a <code>dv.bad_ticks</code> topic",
      ],
      read: [
        ["https://github.com/apache/flink-connector-jdbc/blob/main/docs/content/docs/connectors/datastream/jdbc.md", "DataStream JdbcSink: statement builder, execution options, exactly-once options"],
        ["https://github.com/xerial/sqlite-jdbc/blob/master/README.adoc", "The SQLite JDBC driver used for <code>market.db</code>"],
      ],
      code: [
        [`${K}/source/KafkaSourceBuilder.java`, "<code>setTopics()</code>, <code>setStartingOffsets()</code>, <code>setValueOnlyDeserializer()</code>, <code>setBounded()</code>: everything the first job needs from Kafka"],
        [`${F}/core/datastream/sink/JdbcSink.java`, "<code>builder()</code>, <code>createWriter()</code>: how a sink is assembled from statement, options and connection provider"],
        [`${F}/internal/JdbcOutputFormat.java`, "<code>writeRecord()</code>, <code>flush()</code>, <code>attemptFlush()</code>, the <code>scheduledFuture</code> flush timer: when your SQLite transaction actually commits"],
        ["flink-core/src/main/java/org/apache/flink/util/OutputTag.java — OutputTag(String, TypeInformation)", "Why the anonymous-subclass form is needed to keep the side output's type"],
      ],
      further: [
        ["BLOG", "Processing financial market data in real time with Flink", "https://streamkap.com/resources-and-guides/flink-financial-market-data", "Tick ingestion and VWAP in Flink, a baseline to compare your job with"],
        ["COURSE", "Building Apache Flink Applications in Java", "https://developer.confluent.io/courses/flink-java/", "Kafka source, POJO serialization and a first DataStream job, step by step"],
        ["REDDIT", "Getting started with Flink for real-time stock data", "https://www.reddit.com/r/softwarearchitecture/comments/1gursat/getting_started_with_apache_flink_for_realtime/", "The same raw-to-Kafka-to-Flink layout, with pitfalls from replies"],
      ],
    },
    ex: [
      ["build", "Create market.db and bars_1m", "Write <code>sqlite/schema.sql</code> with <code>bars_1m</code> as a STRICT table and <code>PRAGMA journal_mode=WAL</code>. Done when <code>sqlite3 market.db '.schema bars_1m'</code> prints the primary key <code>(symbol, ts)</code> and <code>PRAGMA journal_mode</code> returns <code>wal</code>."],
      ["build", "Bounded Kafka source over a day", "Build a <code>KafkaSource&lt;Tick&gt;</code> on <code>md.ticks</code> from earliest to the offsets at end of the replay, using <code>setBounded()</code>. Done when the job finishes on its own and the tick count it logs equals the line count of the day's JSONL."],
      ["build", "OHLCV and VWAP per symbol-minute", "<code>keyBy(symbol)</code>, a 1-minute tumbling window and an <code>AggregateFunction</code> carrying first/max/min/last price, volume and sum(price·qty). Done when 10 hand-picked (symbol, minute) bars match a pandas resample of the same ticks exactly."],
      ["build", "Upsert sink at parallelism 1", "Add <code>JdbcSink</code> with <code>INSERT … ON CONFLICT(symbol, ts) DO UPDATE</code>, <code>setParallelism(1)</code>, batch size 500. Done when <code>SELECT COUNT(*) FROM bars_1m</code> equals the number of distinct (symbol, minute) pairs in the JSONL."],
      ["build", "Side output for malformed ticks", "Inject 100 bad records (zero price, negative qty, unknown symbol) into the replay and route them via an <code>OutputTag</code> to <code>dv.bad_ticks</code>. Done when that topic holds exactly 100 records and <code>bars_1m</code> is unchanged."],
      ["build", "Break the sink with parallelism 4", "Set the sink to parallelism 4 without <code>busy_timeout</code>. Done when you capture the <code>SQLITE_BUSY</code> stack trace, then fix it with a 5 s busy timeout and record how the job's runtime changes."],
      ["build", "Find when SQLite commits", "Set the batch interval to 0 and batch size to 10,000, run, then reverse. Done when you can show, with a <code>SELECT COUNT(*)</code> loop during the run, which setting makes rows appear only at the end, and name the line in <code>JdbcOutputFormat</code> responsible."],
    ],
    check: [
      "With batch size 500 and no flush interval, which rows are still in memory when the bounded job reaches end of input, and which method flushes them?",
      "Why does the 1-minute window still use processing or event time here, and which one did your job end up using by default?",
    ],
  },

  "02": {
    sub: {
      t: "Market build · same bars in Flink SQL",
      pts: [
        "Kafka table over <code>md.ticks</code> with a watermark",
        "JDBC table on SQLite and the missing SQLite dialect",
        "<code>TUMBLE</code> TVF for OHLCV and VWAP",
        "Row-by-row diff against the DataStream output",
      ],
      how: [
        "Write a SQLite dialect and register it through the connector's <code>JdbcFactory</code> SPI (the former <code>JdbcDialectFactory</code>)",
        "Run <code>sql/bars_1m.sql</code> in the SQL client into a second table and diff it against the DataStream output",
      ],
      read: [
        ["https://nightlies.apache.org/flink/flink-docs-stable/docs/connectors/table/jdbc/", "JDBC SQL connector: upsert mode needs a primary key and a dialect"],
        ["https://www.sqlite.org/wal.html", "One writer, many readers: why both jobs cannot write at once"],
      ],
      code: [
        [`${F}/core/database/dialect/JdbcDialect.java`, "<code>dialectName()</code>, <code>quoteIdentifier()</code>, <code>getUpsertStatement()</code>, <code>getInsertIntoStatement()</code>, <code>validate()</code>: what a SQLite dialect must implement"],
        [`${F}/core/database/JdbcFactory.java`, "<code>acceptsURL()</code>, <code>createDialect()</code>: the SPI that picks your dialect for <code>jdbc:sqlite:</code> URLs"],
        [`${F}/derby/database/dialect/DerbyDialect.java`, "A small embedded-DB dialect to copy; notice how it declines upsert"],
        ["flink-table/flink-table-api-java/src/main/java/org/apache/flink/table/api/internal/TableEnvironmentImpl.java — executeSql()", "Where your DDL and INSERT become operations and a submitted job"],
      ],
      further: [
        ["DOCS", "DeepWiki: flink-connector-jdbc Table API and SQL", "https://deepwiki.com/apache/flink-connector-jdbc/3.1-table-api-and-sql", "Map of the connector's table-side classes"],
        ["HN", "Beyond the SQLite single-writer limitation", "https://news.ycombinator.com/item?id=45508462", "Sharding into several DB files when one writer is not enough"],
        ["BLOG", "SQLITE_BUSY despite a timeout", "https://berthub.eu/articles/posts/a-brief-post-on-sqlite3-database-locked-despite-timeout/", "Why deferred transactions still fail under WAL, and BEGIN IMMEDIATE"],
      ],
    },
    ex: [
      ["build", "Kafka table with watermark", "In <code>sql/ticks.sql</code> declare <code>ticks</code> over <code>md.ticks</code> with <code>ts TIMESTAMP_LTZ(3)</code> and <code>WATERMARK FOR ts AS ts - INTERVAL '2' SECOND</code>. Done when <code>SELECT COUNT(*) FROM ticks</code> in batch mode equals the JSONL line count."],
      ["build", "Write the SQLite dialect", "Implement <code>SqliteDialect</code> (double-quote identifiers, <code>INSERT … ON CONFLICT(pk) DO UPDATE SET col=excluded.col</code>) and <code>SqliteFactory</code>, registered in <code>META-INF/services</code>. Done when a JDBC table with <code>url='jdbc:sqlite:market.db'</code> and a primary key accepts an upsert INSERT without 'dialect not found'."],
      ["build", "Bars as a TUMBLE TVF", "Write <code>sql/bars_1m.sql</code>: <code>TUMBLE(TABLE ticks, DESCRIPTOR(ts), INTERVAL '1' MINUTE)</code> grouped by symbol with FIRST_VALUE, MAX, MIN, LAST_VALUE, SUM(qty), SUM(price*qty)/SUM(qty). Done when it runs to completion into <code>bars_1m_sql</code>."],
      ["build", "Diff SQL against DataStream", "Run <code>SELECT * FROM bars_1m EXCEPT SELECT * FROM bars_1m_sql</code> and the reverse in sqlite3. Done when both return 0 rows, or every difference is explained (FIRST_VALUE order, VWAP rounding) and fixed."],
      ["build", "Pin VWAP precision", "Store VWAP as DECIMAL(18,4) in Flink and REAL in SQLite, then as TEXT. Done when you can show the one symbol-minute whose value differs between the two runs, and you pick the type that makes the diff empty."],
      ["build", "Two writers, one database", "Run the DataStream job and the SQL job at the same time against one <code>market.db</code>. Done when you reproduce a lock error, then fix it either with <code>busy_timeout</code> or by writing to two DB files, and justify the choice in a comment in <code>schema.sql</code>."],
    ],
    check: [
      "Which method of your dialect decides the upsert SQL, and what does the connector do with a JDBC table that has no primary key?",
      "Why can FIRST_VALUE in the SQL bars disagree with the DataStream open price on the same input?",
    ],
  },

  "03": {
    sub: {
      t: "Market build · event-time bars in IST",
      pts: [
        "Bounded out-of-orderness tuned from measured disorder",
        "<code>withIdleness</code> for illiquid symbols and quiet partitions",
        "IST (Asia/Kolkata) window alignment and <code>table.local-time-zone</code>",
        "Pre-open session window 09:00–09:08",
        "Late ticks to a side output, counted per minute",
      ],
      how: [
        "Measure per-symbol disorder in a recorded day before picking the bound",
        "Run the bars job with a watermark strategy and compare bar counts with and without idleness",
        "Count late ticks per minute into <code>job_metrics</code>",
      ],
      read: [
        ["https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/event-time/generating_watermarks/", "Bounded out-of-orderness, idleness and alignment"],
        ["https://nightlies.apache.org/flink/flink-docs-master/docs/dev/table/timezone", "TIMESTAMP_LTZ and session time zone, for IST bars in SQL"],
      ],
      code: [
        ["flink-core/src/main/java/org/apache/flink/api/common/eventtime/BoundedOutOfOrdernessWatermarks.java — onEvent(), onPeriodicEmit()", "The watermark is max timestamp minus the bound minus 1 ms, emitted periodically"],
        ["flink-core/src/main/java/org/apache/flink/api/common/eventtime/WatermarksWithIdleness.java — onPeriodicEmit(), IdlenessTimer.checkIfIdle()", "Idleness is measured in processing time since the last record"],
        ["flink-runtime/src/main/java/org/apache/flink/streaming/runtime/operators/windowing/WindowOperator.java — processElement(), isWindowLate(), sideOutput(), cleanupTime()", "Exactly when a tick counts as late and goes to the side output"],
        ["flink-table/flink-table-runtime/src/main/java/org/apache/flink/table/runtime/util/TimeWindowUtil.java — toUtcTimestampMills(), getShiftTimeZone()", "How SQL windows shift by the session time zone"],
      ],
      further: [
        ["BLOG", "Fix Flink windows that never fire or drop late events", "https://factorhouse.io/resources/flink/troubleshooting/flink-watermarks-late-data/", "Idle partitions and late data, with fixes"],
        ["FORUM", "Watermark idleness vs bounded duration", "https://stackoverflow.com/questions/68297047/apache-flink-understanding-of-watermark-idleness-and-relation-to-bounded-duratio", "How the two settings interact on a Kafka source"],
        ["REDDIT", "Missed a 3-second spike on the Kite WebSocket", "https://www.reddit.com/r/IndiaAlgoTrading/comments/1tojqcu/missed_a_3second_677_715_spike_on_kite_websocket/", "Kite batches ticks in volatile bursts, the source of disorder you are measuring"],
      ],
    },
    ex: [
      ["build", "Measure disorder in a recorded day", "Write a small job or script over <code>md.ticks</code> that records, per symbol, max(seen exchange ts) minus each tick's ts. Done when you have the p50, p99 and max lateness for the day and a chosen bound written in <code>jobs/README</code>."],
      ["build", "Event-time bars aligned to IST", "Switch the bars job to <code>WatermarkStrategy.forBoundedOutOfOrderness(bound)</code> with exchange time. Done when every <code>bars_1m.ts</code> is a whole minute in IST and the first bar of the session is 09:15:00, not 03:45:00."],
      ["build", "Stall the job with one illiquid symbol", "Replay a day with 5 Kafka partitions where one partition only carries an illiquid SME stock. Done when you show via the web UI that the window operator's watermark stops advancing and <code>bars_1m</code> stops growing."],
      ["build", "Unstick it with withIdleness", "Add <code>withIdleness(Duration.ofSeconds(30))</code> and rerun. Done when bars resume, and you count how many ticks of the illiquid symbol became late as a result."],
      ["build", "Pre-open bars from md.preopen", "Bar the 09:00–09:08 pre-open orders from <code>md.preopen</code> into <code>preopen_iep</code> with one event-time window per symbol ending 09:08. Done when <code>preopen_iep</code> has one row per symbol for the day and none after 09:08."],
      ["build", "Late ticks counted per minute", "Use <code>sideOutputLateData</code> and a second 1-minute count over that stream, upserting into <code>job_metrics(name, ts, value)</code>. Done when the sum of late counts plus ticks in bars equals the total tick count."],
      ["build", "Same bars in SQL with IST", "Set <code>table.local-time-zone</code> to <code>Asia/Kolkata</code> and run the SQL bars job. Done when <code>bars_1m_sql</code> equals the DataStream event-time bars row for row."],
    ],
    check: [
      "If one partition is idle and then sends a tick older than the current watermark, does the window operator drop it, and which method decides?",
      "With a bound of 2 s and a 200 ms auto-watermark interval, what is the earliest wall-clock moment the 09:15 bar can be emitted on a replay at real speed?",
    ],
  },

  "04": {
    sub: {
      t: "Market build · keyed state and restarts",
      pts: [
        "<code>ValueState</code> for running VWAP and day high/low",
        "Circuit-limit hits from <code>ref.instruments</code> bands",
        "State TTL reset by trading day",
        "Checkpoints, retained checkpoints and restore",
        "Proving the SQLite output is unchanged after a restart",
      ],
      how: [
        "Keep day-level state in a <code>KeyedProcessFunction</code> and expire it with TTL or an explicit day roll",
        "Kill the job mid-day, restore from a retained checkpoint and diff <code>bars_1m</code> with a clean run",
      ],
      read: [
        ["https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/ops/state/savepoints/", "Restore modes (CLAIM, NO_CLAIM) when resuming from a snapshot"],
        ["https://www.sqlite.org/wal.html", "What a crash mid-transaction leaves in the WAL file, and what recovery replays"],
      ],
      code: [
        ["flink-core/src/main/java/org/apache/flink/api/common/state/StateTtlConfig.java — newBuilder(), setUpdateType(), setStateVisibility(), cleanupFullSnapshot(), cleanupIncrementally()", "Which TTL options fit a value that must die at 15:30"],
        ["flink-runtime/src/main/java/org/apache/flink/runtime/state/ttl/AbstractTtlDecorator.java — getWrappedWithTtlCheckAndUpdate(), expired()", "Expiry is checked lazily on read, so yesterday's high can linger in the snapshot"],
        ["flink-runtime/src/main/java/org/apache/flink/runtime/checkpoint/CheckpointCoordinator.java — triggerCheckpoint(), completePendingCheckpoint(), restoreLatestCheckpointedStateToAll(), restoreSavepoint()", "What happens between the barrier and the restore you trigger"],
      ],
      further: [
        ["BLOG", "State TTL in Flink 1.8.0", "https://flink.apache.org/2019/05/17/state-ttl-in-flink-1.8.0-how-to-automatically-cleanup-application-state-in-apache-flink/", "Cleanup strategies and their costs"],
        ["DOCS", "FLIP-193: snapshots ownership", "https://cwiki.apache.org/confluence/spaces/FLINK/pages/195726444/FLIP-193+Snapshots+ownership", "Why a restored job does not delete the checkpoint it started from"],
        ["REDDIT", "SQLite in production: WAL, busy_timeout, one-writer pools", "https://www.reddit.com/r/Python/comments/1wowf4q/sqlite_in_production_why_wal_mode_busy_timeout/", "The connection settings your sink should open with"],
      ],
    },
    ex: [
      ["build", "Running VWAP in ValueState", "Write <code>DayStatsFunction</code> keyed by symbol holding cumulative price·qty, qty, high and low, emitting to <code>quotes_latest</code> every tick. Done when the 15:30 VWAP for 5 symbols matches the bhavcopy-derived value from <code>stats.eod</code> to 2 decimals."],
      ["build", "Circuit hits from reference data", "Join ticks with <code>ref.instruments</code> price bands (broadcast state) and write an <code>alerts</code> row whenever LTP touches the upper or lower circuit. Done when a replay of a day with a known circuit stock yields the expected alert count."],
      ["build", "Reset state by trading day", "Expire day state with <code>StateTtlConfig</code> (or an explicit day key), then replay two consecutive days. Done when day 2's first high equals its first tick, not day 1's high."],
      ["build", "Retained checkpoints every 10 s", "Enable checkpointing every 10 s with retention on cancellation and a local filesystem checkpoint dir. Done when cancelling the job leaves a <code>chk-N</code> directory you can list."],
      ["build", "Kill at 11:00 and restore", "Replay at 20x, <code>kill -9</code> the TaskManager when replay time passes 11:00, then restart with <code>flink run -s &lt;chk-N&gt;</code>. Done when the job completes the day without manual edits."],
      ["build", "Prove bars_1m unchanged", "Copy <code>market.db</code> from a clean run and from the killed-and-restored run, then run <code>EXCEPT</code> both ways on <code>bars_1m</code>. Done when both return 0 rows, and you explain why the upsert key makes replayed bars harmless."],
      ["build", "Break it with an append sink", "Replace the upsert with plain INSERT into a table without a primary key and repeat the kill. Done when you count the duplicate bars and relate the number to the minutes between the last checkpoint and the kill."],
    ],
    check: [
      "After restore, which ticks does the Kafka source re-read, and where is the offset it restarts from stored?",
      "With <code>OnCreateAndWrite</code> TTL and <code>NeverReturnExpired</code>, can yesterday's high survive in a full snapshot taken at 09:16? Which method answers it?",
    ],
  },

  "05": {
    sub: {
      t: "Market build · toy engine vs Flink",
      pts: [
        "A recorded day as the shared test input",
        "Watermarks and tumbling windows in the toy engine",
        "Barrier snapshot and restore in the toy engine",
        "Diffing bars from two engines",
      ],
      how: [
        "Feed <code>testdata/&lt;date&gt;.jsonl</code> through your toy processor and write <code>bars_1m_toy</code> into the same <code>market.db</code>",
        "Diff toy bars with Flink's, and explain every mismatch by pointing at a line in either engine",
      ],
      read: [],
      code: [
        ["flink-runtime/src/main/java/org/apache/flink/streaming/runtime/operators/windowing/WindowOperator.java — processElement(), onEventTime(), isWindowLate()", "The behaviour your toy window must copy to agree with Flink"],
        ["flink-core/src/main/java/org/apache/flink/api/common/eventtime/BoundedOutOfOrdernessWatermarks.java — onPeriodicEmit()", "The minus-one-millisecond detail toy engines usually miss"],
        ["flink-runtime/src/main/java/org/apache/flink/runtime/checkpoint/CheckpointCoordinator.java — triggerCheckpoint()", "Compare with your toy coordinator's barrier injection"],
      ],
      further: [
        ["PAPER", "Detecting trading trends in streaming financial data (DEBS 2022)", "https://kvombatkere.github.io/assets/DEBS22_TechnicalPaper.pdf", "A Flink solution to the DEBS 2022 market-data challenge, with EMA windows"],
        ["BLOG", "Tick data and OHLC candlesticks", "https://www.tigerdata.com/learn/tick-data-ohlc-candlesticks-postgresql", "Bar semantics written down, to settle open/close edge cases"],
        ["REDDIT", "1-minute live data and Kite tick snapshots", "https://www.reddit.com/r/IndiaAlgoTrading/comments/1yejezf/api_for_1_minute_live_data_during_trading_hours/", "Why broker ticks are snapshots and bars differ from broker charts"],
      ],
    },
    ex: [
      ["build", "Toy engine reads the recorded day", "Give your toy processor a JSONL source over <code>testdata/&lt;date&gt;.jsonl</code> with a per-symbol key. Done when it prints the same tick count per symbol as a <code>jq</code> group-by."],
      ["build", "Toy bars into market.db", "Add tumbling 1-minute event-time windows and a SQLite writer to <code>bars_1m_toy</code>. Done when the table has one row per (symbol, minute) seen in the input."],
      ["build", "Diff toy vs Flink bars", "Run <code>EXCEPT</code> both ways between <code>bars_1m_toy</code> and <code>bars_1m</code>. Done when the diff is empty, or each remaining row is explained by a named difference (lateness rule, window end exclusivity)."],
      ["build", "Same late-tick count in both", "Use the same out-of-orderness bound in both engines and count dropped ticks. Done when the counts match exactly, after you copy Flink's watermark formula into the toy."],
      ["build", "Kill the toy, restore, diff", "Snapshot the toy engine with barriers, kill it at 12:00 replay time, restore, finish the day. Done when <code>bars_1m_toy</code> still equals the clean run's output."],
      ["build", "Shuffle the input order", "Shuffle ticks within 1-second buckets and rerun both engines. Done when both still agree with each other, and you can say which bars changed versus the unshuffled run and why."],
    ],
    check: [
      "What does your toy engine do with a tick whose timestamp equals the window end, and which Flink method makes the same decision?",
      "Which state did your toy snapshot that Flink keeps in timers instead?",
    ],
  },

  "06": {
    sub: {
      t: "Market build · debug the job from source",
      pts: [
        "Flink built from source and the market job compiled against it",
        "MiniCluster in the IDE with the web UI",
        "Breakpoints in the window operator on a recorded day",
        "Attaching to a TaskManager on a local cluster",
      ],
      how: [
        "Point <code>jobs/pom.xml</code> at your local Flink SNAPSHOT and run the bars job from the IDE on a recorded day",
        "Set conditional breakpoints in <code>WindowOperator</code> for one symbol and step through a window firing",
      ],
      read: [
        ["https://cwiki.apache.org/confluence/display/FLINK/Remote+Debugging+of+Flink+Clusters", "JVM debug options for JobManager and TaskManager"],
      ],
      code: [
        ["flink-runtime/src/main/java/org/apache/flink/runtime/minicluster/MiniCluster.java — submitJob(), executeJobBlocking(), terminateTaskManager()", "What runs when you press Run in the IDE"],
        ["flink-runtime/src/main/java/org/apache/flink/streaming/api/environment/StreamExecutionEnvironment.java — createLocalEnvironmentWithWebUI(), getExecutionPlan()", "Local environment with the UI on port 8081"],
        ["flink-runtime/src/main/java/org/apache/flink/streaming/runtime/operators/windowing/WindowOperator.java — processElement(), onEventTime()", "Where to put the conditional breakpoint for symbol RELIANCE"],
        ["flink-dist/src/main/flink-bin/bin/flink", "The CLI script that launches your fat jar on the local cluster"],
      ],
      further: [
        ["BOOK", "Stream Processing with Apache Flink, chapter 4: Run and Debug Flink Applications in an IDE", "https://www.oreilly.com/library/view/stream-processing-with/9781491974285/ch04.html", "Running and debugging Flink jobs in an IDE"],
        ["FORUM", "Web UI not showing when run from the IDE", "https://go.mail-archive.com/user@flink.apache.org/msg50240.html", "The runtime-web dependency trap"],
      ],
    },
    ex: [
      ["build", "Market job on a Flink SNAPSHOT", "Build Flink with <code>-Dfast -DskipTests</code>, install it locally and change <code>jobs/pom.xml</code> to the SNAPSHOT version. Done when <code>mvn -pl jobs package</code> resolves Flink jars from <code>~/.m2</code> with the SNAPSHOT timestamp."],
      ["build", "IDE run with the web UI", "Run the bars job with <code>createLocalEnvironmentWithWebUI</code> on a bounded recorded day. Done when you screenshot the job graph at <code>localhost:8081</code> before the job finishes."],
      ["build", "Break on one symbol's window", "Set a conditional breakpoint in <code>WindowOperator.onEventTime()</code> for key <code>RELIANCE</code> and window end 10:00 IST. Done when you read the accumulator's high and VWAP in the debugger and they match <code>bars_1m</code> for that minute."],
      ["build", "Watch a late tick get dropped", "Inject one tick 2 minutes late for a symbol and break in <code>isWindowLate()</code>. Done when you capture the watermark value at that moment and the late counter in <code>job_metrics</code> goes up by one."],
      ["build", "Remote-debug a TaskManager", "Start a local cluster with JDWP options on the TaskManager, submit the jar, attach the IDE. Done when a breakpoint in your <code>DayStatsFunction</code> hits inside the TaskManager process."],
      ["build", "Patch Flink, see it in the job", "Add a log line in <code>WatermarksWithIdleness</code> when a split goes idle, rebuild only <code>flink-core</code>, rerun the illiquid-symbol replay. Done when your log line prints with that symbol's partition."],
    ],
    check: [
      "In the IDE run, which thread executes <code>WindowOperator.onEventTime()</code>, and what is its name in the debugger?",
      "Which single Maven module did you rebuild for the idleness log line, and how did the job pick it up?",
    ],
  },

  "07": {
    sub: {
      t: "Market build · tick types and serializers",
      pts: [
        "POJO, Avro and Protobuf tick types; the Upstox v3 protobuf feed",
        "Kryo fallback and <code>pipeline.generic-types: false</code>",
        "A custom <code>TypeSerializer</code> for packed 20-level depth",
        "Measuring bytes per record and state size",
      ],
      how: [
        "Disable generic types first and fix every type the job rejects",
        "Write a packed depth serializer with a snapshot class and compare checkpoint sizes",
      ],
      read: [
        ["https://upstox.com/developer/api-documentation/v3/get-market-data-feed/", "Upstox v3 feed: decode with the provided .proto"],
        ["https://nightlies.apache.org/flink/flink-docs-stable/docs/connectors/table/formats/protobuf/", "Flink protobuf format options"],
        ["https://nightlies.apache.org/flink/flink-docs-release-1.13/docs/dev/datastream/fault-tolerance/custom_serialization/", "TypeSerializerSnapshot contract for custom serializers"],
      ],
      code: [
        ["https://github.com/upstox/upstox-python/blob/master/upstox_client/feeder/proto/MarketDataFeedV3.proto", "<code>FeedResponse</code>, <code>Feed</code>, <code>MarketFullFeed</code>, <code>MarketLevel</code>, <code>OptionGreeks</code>: the tick schema to generate Java classes from"],
        ["flink-core/src/main/java/org/apache/flink/api/java/typeutils/GenericTypeInfo.java — createSerializer(); flink-core/src/main/java/org/apache/flink/configuration/PipelineOptions.java — GENERIC_TYPES", "Where 'Generic types have been disabled' is thrown"],
        ["flink-core/src/main/java/org/apache/flink/api/common/typeutils/TypeSerializerSnapshot.java — writeSnapshot(), readSnapshot(), resolveSchemaCompatibility(), restoreSerializer()", "What your depth serializer must write into every checkpoint"],
        ["flink-formats/flink-protobuf/src/main/java/org/apache/flink/formats/protobuf/PbFormatFactory.java", "Entry point of the protobuf format for the SQL tick table"],
      ],
      further: [
        ["BLOG", "Flink serialization tuning vol. 1", "https://flink.apache.org/2020/04/15/flink-serialization-tuning-vol.-1-choosing-your-serializer-if-you-can/", "Throughput of POJO, Avro, Kryo and others measured"],
        ["ISSUE", "FLINK-30093: protobuf well-known types codegen error", "https://issues.apache.org/jira/browse/FLINK-30093", "A trap if your tick proto uses google.protobuf.Timestamp"],
        ["DOCS", "FLIP-538: custom generic type serializer", "https://cwiki.apache.org/confluence/display/FLINK/FLIP-538:+Support+Custom+Generic+Type+Serializer", "Where the serializer API is heading"],
      ],
    },
    ex: [
      ["build", "Turn off generic types", "Set <code>pipeline.generic-types: false</code> and run the bars and day-stats jobs. Done when you list every class Flink rejected (likely <code>BigDecimal</code> fields, <code>List&lt;Level&gt;</code> depth) and fixed each one."],
      ["build", "Tick as POJO, Avro, Protobuf", "Define the tick three ways and replay one day through a pass-through job for each. Done when you record records/second and the checkpoint size for a keyed last-tick state in a table in <code>jobs/README</code>."],
      ["build", "Upstox protobuf straight into Flink", "Generate Java from <code>MarketDataFeedV3.proto</code>, write recorded Upstox frames to <code>md.ticks.upstox</code>, read them with a protobuf deserializer. Done when the job's LTPs for 5 instruments match the Upstox SDK's decoded output."],
      ["build", "Packed 20-level depth serializer", "Write <code>DepthSerializer</code> storing 20 bid/ask levels as delta-encoded ints in paise, plus <code>DepthSerializerSnapshot</code>. Done when a <code>book_top</code> job's checkpoint is smaller than with the POJO serializer, with both sizes reported."],
      ["build", "Evolve the depth schema", "Add an order-count field per level, bump the snapshot version and restore an old checkpoint. Done when <code>resolveSchemaCompatibility()</code> returns compatible-after-migration and the job continues."],
      ["build", "Bytes per record in Kafka and state", "Measure average bytes per tick in <code>md.ticks</code> and per key in RocksDB state for each format. Done when you have six numbers and choose one format for the rest of the build."],
    ],
    check: [
      "Which exact type in your tick POJO forced Kryo before you disabled generic types, and why did <code>TypeExtractor</code> not treat it as a POJO?",
      "What does your <code>DepthSerializerSnapshot</code> write, and what happens on restore if you forget to bump its version after a layout change?",
    ],
  },

  "08": {
    sub: {
      t: "Market build · read the market SQL plans",
      pts: [
        "EXPLAIN for bars, the instruments temporal join and Top-N movers",
        "Optimized physical plan, changelog modes, PLAN_ADVICE",
        "Generated code for the VWAP aggregate",
        "Mini-batch and two-phase aggregation effects",
      ],
      how: [
        "EXPLAIN each market query with all details and keep the plans in <code>sql/plans/</code>",
        "Toggle mini-batch and agg-phase strategy and compare plans and output",
      ],
      read: [
        ["https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/table/sql/explain/", "EXPLAIN details: ESTIMATED_COST, CHANGELOG_MODE, PLAN_ADVICE, JSON_EXECUTION_PLAN"],
        ["https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/table/tuning/", "Mini-batch and local-global aggregation"],
        ["https://nightlies.apache.org/flink/flink-docs-stable/docs/sql/reference/queries/joins/", "Event-time temporal join against a versioned table"],
      ],
      code: [
        ["flink-table/flink-table-api-java/src/main/java/org/apache/flink/table/api/internal/TableEnvironmentImpl.java — explainSql(), explainInternal()", "Where your EXPLAIN goes"],
        ["flink-table/flink-table-planner/src/main/scala/org/apache/flink/table/planner/delegation/PlannerBase.scala", "Optimize and translate to ExecNodes"],
        ["flink-table/flink-table-runtime/src/main/java/org/apache/flink/table/runtime/generated/CompileUtils.java — compile(), doCompile()", "Where generated aggregate code is compiled; log the source here"],
        ["flink-table/flink-table-runtime/src/main/java/org/apache/flink/table/runtime/operators/aggregate/MiniBatchLocalGroupAggFunction.java — addInput(), finishBundle(); MiniBatchGlobalGroupAggFunction.java", "The two halves of a two-phase VWAP"],
      ],
      further: [
        ["BLOG", "Flink SQL performance tuning, part 2", "https://lazypro.medium.com/flink-sql-performance-tuning-part-2-c102177b1ce1", "Local-global aggregation explained with skewed keys"],
        ["ISSUE", "FLINK-31025: release testing of PLAN_ADVICE", "https://issues.apache.org/jira/browse/FLINK-31025", "What PLAN_ADVICE is meant to detect"],
        ["DOCS", "Table configuration: table.optimizer.agg-phase-strategy", "https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/table/config/", "AUTO, ONE_PHASE, TWO_PHASE"],
      ],
    },
    ex: [
      ["build", "EXPLAIN the bars query", "Run <code>EXPLAIN CHANGELOG_MODE, ESTIMATED_COST</code> on <code>sql/bars_1m.sql</code> and save it. Done when you mark the window aggregate node and state that its output changelog is insert-only."],
      ["build", "Temporal join with instruments", "Declare <code>ref_instruments</code> as a versioned table over <code>ref.instruments</code> and join ticks <code>FOR SYSTEM_TIME AS OF ts</code> to add lot size and band. Done when EXPLAIN shows a temporal join node and a lot-size change mid-day applies only to later ticks."],
      ["build", "Top-N movers plan", "Write a query ranking symbols by percent change from previous close with <code>ROW_NUMBER() … &lt;= 10</code>. Done when EXPLAIN shows a Rank node and you name its update strategy."],
      ["build", "Read the generated VWAP code", "Enable debug logging for code generation, run the bars query, and find the generated aggregate class. Done when you point to the lines adding price·qty and qty to the accumulator."],
      ["build", "Mini-batch on group VWAP", "Run a non-windowed running VWAP <code>GROUP BY symbol</code> into <code>quotes_latest</code> with mini-batch off, then on (2 s, 5000). Done when you report state accesses or updates per second from metrics, and the count of UPDATE messages reaching the sink, for both runs."],
      ["build", "Force TWO_PHASE and compare", "Set <code>table.optimizer.agg-phase-strategy</code> to TWO_PHASE with mini-batch on. Done when EXPLAIN shows LocalGroupAggregate and GlobalGroupAggregate, and final VWAPs match the one-phase run exactly."],
      ["build", "PLAN_ADVICE on the market queries", "Run <code>EXPLAIN PLAN_ADVICE</code> on the running VWAP and Top-N queries. Done when you apply at least one advice item, or explain why none was given."],
    ],
    check: [
      "Why can't the planner use two-phase aggregation for FIRST_VALUE in your bars, and where is that decided?",
      "In the temporal join plan, which side's watermark holds back output, and what does an idle <code>ref.instruments</code> topic do to it?",
    ],
  },

  "09": {
    sub: {
      t: "Market build · changelogs into SQLite",
      pts: [
        "Corporate actions as an upsert-kafka versioned table",
        "Upserts and retractions written to SQLite as UPDATE and DELETE",
        "MATCH_RECOGNIZE: results announced, then gap down",
        "Top-N gainers maintained in <code>quotes_latest</code>",
      ],
      how: [
        "Feed <code>corp.actions</code> and <code>corp.announcements</code> as upsert tables and join them with bars",
        "Watch every changelog row reach SQLite through your dialect, including deletes",
      ],
      read: [
        ["https://nightlies.apache.org/flink/flink-docs-master/docs/connectors/table/upsert-kafka", "Upsert Kafka: primary key, tombstones as DELETE"],
        ["https://nightlies.apache.org/flink/flink-docs-stable/docs/concepts/sql-table-concepts/versioned_tables/", "Versioned tables for point-in-time corporate actions"],
        ["https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/sql/reference/queries/topn/", "Top-N emits updates and retractions downstream"],
      ],
      code: [
        ["flink-table/flink-table-runtime/src/main/java/org/apache/flink/table/runtime/operators/join/temporal/TemporalRowTimeJoinOperator.java — processElement1(), processElement2(), onEventTime(), emitResultAndCleanUpState()", "How a split or bonus version applies to bars after its ex-date"],
        ["flink-table/flink-table-runtime/src/main/java/org/apache/flink/table/runtime/operators/rank/RetractableTopNFunction.java — processElement(), retractRecordWithRowNumber(), emitRecordsWithRowNumber()", "Where the gainers list produces its DELETE and INSERT pairs"],
        ["flink-table/flink-table-runtime/src/main/java/org/apache/flink/table/runtime/operators/sink/SinkUpsertMaterializer.java — processElement()", "The hidden state before your SQLite sink when keys don't match"],
        ["flink-libraries/flink-cep/src/main/java/org/apache/flink/cep/operator/CepOperator.java — processElement(), onEventTime(), processMatchedSequences()", "The operator under MATCH_RECOGNIZE"],
      ],
      further: [
        ["BLOG", "Flink SQL: detecting patterns with MATCH_RECOGNIZE", "https://www.ververica.com/developers/flink-sql-match-recognize", "Stock-trend patterns in SQL"],
        ["VIDEO", "Pattern matching with MATCH_RECOGNIZE", "https://www.youtube.com/watch?v=5TK8UrmU83I", "Short walk-through of the clause"],
        ["BLOG", "Flink SQL joins, part 2", "https://www.ververica.com/developers/flink-sql-joins-part-2-0", "Event-time temporal joins and their determinism"],
      ],
    },
    ex: [
      ["build", "corp.actions as upsert-kafka", "Declare <code>corp_actions_src</code> with <code>PRIMARY KEY(symbol, ex_date)</code> over <code>corp.actions</code> and write it to SQLite <code>corp_actions</code>. Done when publishing a corrected ratio for one action updates exactly one SQLite row."],
      ["build", "Tombstone becomes DELETE", "Publish a Kafka tombstone for a withdrawn action. Done when the SQLite row disappears, and you show the DELETE statement your dialect issued in the driver log."],
      ["build", "Split-adjusted daily bars", "Temporal-join <code>bars_1d</code> with <code>corp_actions_src</code> to adjust prices before a split's ex-date. Done when a stock with a known 1:5 split shows continuous adjusted closes across the ex-date."],
      ["build", "Top-N gainers into quotes_latest", "Rank symbols by percent change and upsert the top 10 into a <code>gainers</code> view of <code>quotes_latest</code>. Done when <code>SELECT COUNT(*)</code> on it is always 10 during a replay, never 11 or 9."],
      ["build", "Count retractions reaching SQLite", "Wrap the sink writer to count INSERT, UPDATE and DELETE per checkpoint into <code>job_metrics</code>. Done when the counts for the gainers query explain the churn you see in the table."],
      ["build", "Results announced, then gap down", "Write MATCH_RECOGNIZE over announcements joined with <code>bars_1d</code>: a 'Financial Results' announcement followed by next open below prior close by 3%. Done when the matches land in <code>alerts</code> and a known case from your recorded period is among them."],
      ["build", "Find the upsert materializer", "Make the sink primary key differ from the query's unique key and EXPLAIN. Done when the plan shows the materializer, and you remove it by aligning the keys."],
    ],
    check: [
      "For an update to the gainers list, which rows does <code>RetractableTopNFunction</code> emit, and in what order do they reach SQLite?",
      "Why does the temporal join need a watermark on <code>corp_actions_src</code>, and what happens to bars when no new corporate action arrives for days?",
    ],
  },

  "10": {
    sub: {
      t: "Market build · graphs and chaining",
      pts: [
        "StreamGraph and JobGraph of the market pipeline",
        "Chaining decisions around decoder, window and sink",
        "Slot sharing groups to isolate the SQLite sink",
        "Key groups and max parallelism for symbols",
      ],
      how: [
        "Dump the execution plan JSON and compare it with the web UI's job graph",
        "Move the SQLite sink into its own slot sharing group and measure the effect",
      ],
      read: [
        ["https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/dev/datastream/operators/overview/", "Chaining rules: startNewChain, disableChaining, slot sharing groups"],
        ["https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/deployment/finegrained_resource/", "Slot sharing groups with resource profiles"],
      ],
      code: [
        ["flink-runtime/src/main/java/org/apache/flink/streaming/api/graph/StreamGraph.java — getStreamingPlanAsJSON(), addOperator(), addEdge()", "The plan you dump in the first exercise"],
        ["flink-runtime/src/main/java/org/apache/flink/streaming/api/graph/StreamingJobGraphGenerator.java — isChainable(), areOperatorsChainable(), createChain(), setSlotSharingAndCoLocation()", "Every rule that keeps the decoder and sink in or out of a chain"],
        ["flink-runtime/src/main/java/org/apache/flink/runtime/jobmanager/scheduler/SlotSharingGroup.java", "What the JobGraph records for your sink group"],
        ["flink-runtime/src/main/java/org/apache/flink/runtime/state/KeyGroupRangeAssignment.java — assignToKeyGroup(), computeOperatorIndexForKeyGroup()", "Which subtask owns RELIANCE"],
      ],
      further: [
        ["BLOG", "Operator chains, task slots, slot sharing and colocation", "https://besthub.dev/articles/understanding-flink-execution-resources-operator-chains-task-slots-slot-sharing-and-colocation-d3ccccaa2a76", "The resource model in one read"],
        ["VIDEO", "Real-time stock trading analysis with Ververica and Flink", "https://www.youtube.com/watch?v=a2ydN4gCaQ8", "A stock pipeline shown as a job graph"],
        ["HN", "If you need stream processing, start with Flink", "https://news.ycombinator.com/item?id=27821082", "Practitioner view of Flink's job model"],
      ],
    },
    ex: [
      ["build", "Dump the market plan", "Call <code>getExecutionPlan()</code> on the full pipeline (decode, bars, day stats, alerts, sinks) and save JSON. Done when you list each node with parallelism and the ship strategy on each edge."],
      ["build", "Predict chains, then check", "From the plan, predict which operators chain, then submit and compare with the web UI. Done when every misprediction is explained by a rule in <code>isChainable()</code>."],
      ["build", "Break the chain before the sink", "Call <code>disableChaining()</code> on the JDBC sink and rerun a replay. Done when you report the change in throughput and in busy time of the window operator."],
      ["build", "Isolate SQLite in its own group", "Put the sink in <code>slotSharingGroup('sqlite')</code> with 1 slot and the rest in default. Done when the UI shows the sink in a separate slot and the TaskManager needs one more slot."],
      ["build", "Find RELIANCE's subtask", "Compute the key group and operator index of three symbols at max parallelism 128 and parallelism 4. Done when your numbers match the subtask that logs those symbols."],
      ["build", "Rescale and keep state", "Take a savepoint at parallelism 4, restart at 6. Done when day stats continue correctly and you explain why max parallelism must not change."],
    ],
    check: [
      "Why does the JDBC sink at parallelism 1 never chain to a parallelism-4 window, and which check in <code>isChainable()</code> says so?",
      "What changes in the JobGraph when you add a slot sharing group but keep parallelism the same?",
    ],
  },

  "11": {
    sub: {
      t: "Market build · failover across pipelines",
      pts: [
        "Several market pipelines in one job and their failover regions",
        "Restart strategies tuned for the 09:15 burst",
        "TaskManager loss and the SQLite sink",
        "Restart counts and backoff observed from logs",
      ],
      how: [
        "Split the job into independent pipelines (equity bars, options chain, announcements) and see their regions",
        "Kill a TaskManager at 09:16 replay time and trace the restart in the JobManager log",
      ],
      read: [
        ["https://nightlies.apache.org/flink/flink-docs-release-1.18/docs/ops/state/task_failure_recovery", "Restart strategies and the region failover strategy"],
        ["https://cwiki.apache.org/confluence/spaces/FLINK/pages/263428792/FLIP-364+Improve+the+exponential-delay+restart-strategy", "Exponential-delay defaults and attempt counting with regions"],
      ],
      code: [
        ["flink-runtime/src/main/java/org/apache/flink/runtime/executiongraph/failover/RestartPipelinedRegionFailoverStrategy.java — getTasksNeedingRestart()", "Which market pipelines restart when the options decoder fails"],
        ["flink-runtime/src/main/java/org/apache/flink/runtime/executiongraph/failover/SchedulingPipelinedRegionComputeUtil.java — computePipelinedRegions()", "How regions are cut"],
        ["flink-runtime/src/main/java/org/apache/flink/runtime/executiongraph/failover/ExponentialDelayRestartBackoffTimeStrategy.java — notifyFailure(), canRestart(), getBackoffTime()", "The backoff and jitter you tune"],
        ["flink-runtime/src/main/java/org/apache/flink/runtime/scheduler/DefaultScheduler.java — handleTaskFailure(), maybeRestartTasks(), restartTasksWithDelay()", "From failure to redeploy"],
      ],
      further: [
        ["DOCS", "Amazon EMR: optimizing Flink job restart times", "https://docs.aws.amazon.com/emr/latest/ReleaseGuide/flink-restart.html", "Region failover plus restart strategy settings"],
        ["ISSUE", "FLINK-33735", "https://issues.apache.org/jira/browse/FLINK-33735", "Exponential-delay restart behaviour change"],
        ["HN", "Things that surprised me running SQLite in production", "https://news.ycombinator.com/item?id=36579347", "Single writer behaviour when the writer restarts"],
      ],
    },
    ex: [
      ["build", "Three pipelines in one job", "Add independent options-chain (<code>md.optionchain</code> to <code>option_chain_live</code>) and announcements pipelines next to bars. Done when the web UI shows three disconnected subgraphs."],
      ["build", "See the failover regions", "Throw from the options decoder once per 10,000 records. Done when the log shows only the options pipeline restarting and <code>bars_1m</code> keeps growing during the restart."],
      ["build", "Tune restarts for 09:15", "Configure exponential-delay with an initial backoff and cap you choose, then replay 09:14–09:20 with injected failures at 09:15. Done when you plot restart times from the log and the job stays up through the burst."],
      ["build", "Kill a TaskManager mid-burst", "Run two TaskManagers, kill the one holding the SQLite sink at 09:16. Done when the job recovers, and you count rows in <code>bars_1m</code> for 09:15–09:17 matching a clean run."],
      ["build", "Leave a SQLite lock behind", "Kill the TaskManager during an open write transaction. Done when you show the restarted sink waits on or recovers from the hot journal, and state which <code>busy_timeout</code> stops the restart loop."],
      ["build", "One region with a shared sink", "Route all three pipelines into one SQLite sink operator. Done when a failure in options now restarts bars too, and you explain the new region from <code>computePipelinedRegions()</code>."],
    ],
    check: [
      "Does the restart attempt counter go up once or three times when all three pipelines fail together, and which class decides?",
      "When the TaskManager with the sink dies, which checkpoint does the sink restart from, and which rows does it rewrite?",
    ],
  },

  "12": {
    sub: {
      t: "Market build · timers, watermarks, mailbox",
      pts: [
        "Per-symbol event-time and processing-time timers for the 15:30 close",
        "Watermark propagation with idle Kafka partitions",
        "Mailbox latency when the SQLite sink blocks",
        "Backpressure, busy and idle metrics on the market job",
      ],
      how: [
        "Close each symbol's day with an event-time timer and a processing-time fallback",
        "Make the SQLite sink slow on purpose and measure where time goes in each task",
      ],
      read: [
        ["https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/operators/process_function", "Timers: one per key and timestamp, synchronized with processElement"],
        ["https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/ops/monitoring/back_pressure/", "backPressured, idle and busy time per second"],
      ],
      code: [
        ["flink-runtime/src/main/java/org/apache/flink/streaming/api/operators/InternalTimerServiceImpl.java — registerEventTimeTimer(), registerProcessingTimeTimer(), onProcessingTime(), tryAdvanceWatermark()", "Where the 15:30 timers wait and fire"],
        ["flink-runtime/src/main/java/org/apache/flink/streaming/runtime/watermarkstatus/StatusWatermarkValve.java — inputWatermark(), inputWatermarkStatus(), findAndOutputNewMinWatermarkAcrossAlignedSubpartitions()", "How idle partitions drop out of the minimum"],
        ["flink-runtime/src/main/java/org/apache/flink/streaming/runtime/tasks/mailbox/MailboxProcessor.java — runMailboxLoop(), processMail(), suspendDefaultAction()", "Why a blocked sink delays timers in the same task"],
        ["flink-runtime/src/main/java/org/apache/flink/streaming/runtime/operators/sink/SinkWriterOperator.java — processElement(), prepareSnapshotPreBarrier()", "Where a slow SQLite write blocks the task thread"],
      ],
      further: [
        ["BLOG", "How to identify the source of backpressure", "https://flink.apache.org/2021/07/07/how-to-identify-the-source-of-backpressure/", "Reading busy and backpressured time"],
        ["ISSUE", "FLINK-20868: mail time counted as idle", "https://issues.apache.org/jira/browse/FLINK-20868", "Why mailbox work showed up in the wrong metric"],
        ["BLOG", "Best practices for timers in DataStream", "https://www.alibabacloud.com/help/en/flink/use-cases/best-practices-for-using-timers-in-datastream", "Timer counts, deduplication and checkpoint cost"],
      ],
    },
    ex: [
      ["build", "Close the day at 15:30", "In <code>DayStatsFunction</code> register an event-time timer at 15:30 IST per symbol on first tick, and write <code>bars_1d</code> in <code>onTimer()</code>. Done when <code>bars_1d</code> has one row per traded symbol after a replay."],
      ["build", "Processing-time fallback", "Add a processing-time timer at 15:35 wall clock in live mode for symbols whose watermark never reaches 15:30. Done when an illiquid symbol still gets its <code>bars_1d</code> row and you log which timer fired."],
      ["build", "Trace one watermark through idle partitions", "With one partition idle, log watermark and status at the window operator input. Done when you show the minimum switching when the partition goes idle and back to active."],
      ["build", "Make the sink slow", "Add a 50 ms sleep per batch in the SQLite writer. Done when the web UI shows the sink busy near 1000 ms/s and upstream backpressured, with screenshots."],
      ["build", "Mailbox delay on timers", "Chain the slow sink with <code>DayStatsFunction</code>, then measure how late the 15:30 timers fire versus watermark arrival. Done when you report the lag and it drops after you break the chain."],
      ["build", "Timers in checkpoints", "Count registered timers at 15:00 and the checkpoint size before and after 15:30. Done when you show timers are part of keyed state and vanish after firing."],
      ["build", "Async lookups without blocking", "Replace a synchronous instrument lookup with async I/O. Done when busy time drops and output order per symbol still holds."],
    ],
    check: [
      "If 2,000 symbols register a timer for the same 15:30 timestamp, how many timer firings happen and in which thread?",
      "While the sink sleeps inside <code>processElement()</code>, can a checkpoint barrier or a timer for the same task run? Which loop decides?",
    ],
  },
};

export const searched = [
  ["Broker API docs (Kite, Dhan, Upstox, Fyers)", "Kite WebSocket binary packet layout; Dhan live feed endianness; Upstox v3 protobuf feed; Fyers TBT 50-depth", 6],
  ["Official Flink docs", "watermarks and idleness; timezone; JDBC SQL connector; upsert-kafka; versioned tables; Top-N; temporal joins; EXPLAIN; tuning; config; process function; back pressure; chaining; fine-grained resources; task failure recovery; savepoints; protobuf format; custom serialization", 17],
  ["GitHub source (apache/flink, flink-connector-jdbc, flink-connector-kafka, sqlite-jdbc, broker SDKs)", "verified paths and method names with raw.githubusercontent.com and the trees API", 20],
  ["GitHub docs/READMEs", "flink-connector-jdbc DataStream doc; xerial sqlite-jdbc README", 2],
  ["Apache JIRA / FLIPs / wiki", "FLINK-30093, FLINK-31025, FLINK-33735, FLINK-20868, FLIP-193, FLIP-364, FLIP-538, remote debugging page", 7],
  ["Courses", "Confluent Building Flink Applications in Java", 1],
  ["YouTube", "Flink stock trading demo; MATCH_RECOGNIZE video", 2],
  ["Reddit", "r/softwarearchitecture Flink stock data; r/IndiaAlgoTrading Kite tick batching and snapshots; r/Python SQLite WAL", 4],
  ["Hacker News", "SQLite single writer and production; Flink stream processing", 3],
  ["X", "Flink watermark idleness and market data posts", 0],
  ["Blogs", "Streamkap market data with Flink; factorhouse watermarks; berthub SQLITE_BUSY; Flink state TTL; serialization tuning; backpressure; Flink SQL tuning; Ververica MATCH_RECOGNIZE and joins; besthub chaining; tigerdata OHLC; Alibaba timers", 11],
  ["Forums / Stack Overflow / mailing lists", "Kite forum packet decoding; SO watermark idleness; Flink user list web UI in IDE", 3],
  ["Papers", "DEBS 2022 trading trends with Flink", 1],
  ["Books", "Stream Processing with Apache Flink, ch. 4", 1],
  ["JDK docs and bugs", "JFR in JMC; JDK-8257602 ObjectAllocationSample", 2],
  ["Vendor docs", "Amazon EMR Flink restart tuning; DeepWiki flink-connector-jdbc", 2],
];
