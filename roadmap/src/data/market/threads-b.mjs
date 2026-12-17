// Market build threads for P13–P25 — researched 2026-12-17.
// Flink paths checked against apache/flink master; connector, operator and sqlite-jdbc paths checked
// against the GitHub trees of apache/flink-connector-jdbc (main), apache/flink-connector-kafka (main),
// apache/flink-kubernetes-operator (main) and xerial/sqlite-jdbc (master). Every URL came from a search in this run.
// Note: on flink-connector-jdbc main the dialect SPI is JdbcFactory (the successor of JdbcDialectFactory).

const JDBC = 'https://github.com/apache/flink-connector-jdbc/blob/main/flink-connector-jdbc-core/src/main/java/org/apache/flink/connector/jdbc';
const KAFKA = 'https://github.com/apache/flink-connector-kafka/blob/main/flink-connector-kafka/src/main/java/org/apache/flink';
const OP = 'https://github.com/apache/flink-kubernetes-operator/blob/main';
const SQLITE = 'https://github.com/xerial/sqlite-jdbc/blob/master/src/main/java/org/sqlite';

export default {
  "13": {
    sub: {
      t: "Market build · Backpressure from the SQLite writer",
      pts: [
        "busy, idle and back-pressured time per second on the sink",
        "credit flow stalling from the sink back to the Kafka source",
        "buffer debloating at the 09:15 burst",
        "batching and latest-value compaction before the single writer",
      ],
      how: [
        "Replay a recorded day at 20× into <code>md.ticks</code> and watch the <code>quotes_latest</code> sink go red at 09:15.",
        "Walk the stall upstream through the network metrics, then fix the sink, not the buffers.",
      ],
      read: [
        ["docs/ops/monitoring/back_pressure/", "Busy and back-pressured ratios, the first thing to open when the open burst lags."],
        ["docs/deployment/memory/network_mem_tuning/", "Buffer debloating and in-flight data; the knobs you try before fixing the sink."],
        ["https://www.sqlite.org/wal.html", "Why one WAL writer serialises every commit while dashboards read."],
      ],
      code: [
        ["flink-runtime/src/main/java/org/apache/flink/runtime/metrics/groups/TaskIOMetricGroup.java — getBusyTimePerSecond(), getSoftBackPressuredTimePerSecond(), getHardBackPressuredTimePerSecond()", "Where the sink's busy ratio and the upstream back-pressure ratios come from."],
        ["flink-runtime/src/main/java/org/apache/flink/runtime/throughput/BufferDebloater.java — recalculateBufferSize()", "How the buffer size shrinks when the writer slows; read it before trusting debloating to help."],
        ["flink-runtime/src/main/java/org/apache/flink/runtime/io/network/netty/PartitionRequestQueue.java — addCreditOrResumeConsumption(), writeAndFlushNextMessageIfPossible()", "The producer side waits here for credit when the SQLite sink stops reading."],
        [SQLITE + "/jdbc3/JDBC3PreparedStatement.java — addBatch()", "The xerial driver's batching entry point the fixed sink uses."],
      ],
      further: [
        ["BLOG", "How to identify the source of backpressure?", "https://flink.apache.org/2021/07/07/how-to-identify-the-source-of-backpressure/", "The busy-vs-backpressured method used to blame the SQLite sink."],
        ["BLOG", "Flink backpressure and the bottleneck operator", "https://factorhouse.io/resources/flink/troubleshooting/flink-backpressure-bottleneck/", "Practitioner walkthrough of finding the first non-backpressured busy operator."],
        ["REDDIT", "SQLite in Production: WAL, busy_timeout and 1-writer pools", "https://www.reddit.com/r/Python/comments/1wowf4q/sqlite_in_production_why_wal_mode_busy_timeout/", "Why one writer connection beats a pool of writers."],
      ],
    },
    ex: [
      ["build", "Write per-row upserts first", "Make the naive <code>quotes_latest</code> sink: one <code>INSERT … ON CONFLICT(symbol) DO UPDATE</code> and one commit per tick. Replay a recorded day at 20× and record the sink's <code>busyTimeMsPerSecond</code> at 09:15:30 (expect close to 1000)."],
      ["build", "Trace the stall to the source", "With the naive sink running, screenshot the web UI back-pressure tab and list every vertex from the Kafka source to the sink with its back-pressured ratio; the first vertex not back-pressured but busy is the culprit."],
      ["build", "Watch credits run out", "Log <code>outPoolUsage</code> and <code>inPoolUsage</code> for the bars operator and the sink every second from 09:14 to 09:17. Plot both; the usage should hit 1.0 within seconds of the open."],
      ["build", "Try buffer debloating alone", "Enable <code>taskmanager.network.memory.buffer-debloat.enabled</code> and replay again. Report checkpoint alignment time before and after; throughput into <code>market.db</code> should not change, which proves buffers were not the bottleneck."],
      ["build", "Batch rows per transaction", "Change the sink to collect rows and commit every 500 rows or 200 ms in one <code>BEGIN … COMMIT</code> with <code>synchronous=NORMAL</code>. The sink's busy ratio at 09:15 must fall below 600 ms/s."],
      ["build", "Compact to latest value", "Before the sink, keep only the last tick per symbol per 200 ms flush window (a keyed map flushed on a processing-time timer). Count rows written per second before and after with a <code>job_metrics</code> row."],
      ["build", "Prove nothing was lost", "After the compacted replay, <code>SELECT count(*) FROM quotes_latest</code> must equal the number of distinct symbols in the recorded day, and every <code>ltp</code> must match the last tick in <code>testdata/</code>."],
    ],
    check: [
      "In your replay, which vertex first shows a hard back-pressured time above zero, and what value did <code>getHardBackPressuredTimePerSecond()</code> return for it?",
      "Why did buffer debloating shrink in-flight data without raising rows per second into <code>market.db</code>?",
    ],
  },

  "14": {
    sub: {
      t: "Market build · Size memory for depth books",
      pts: [
        "per-symbol heap cost of a 200-level book",
        "managed memory fraction for RocksDB option-chain state",
        "network memory for the <code>md.depth</code> fan-out",
        "reading the derived memory layout from the TaskManager log",
      ],
      how: [
        "Measure one book and one option chain in bytes, multiply by the universe, then derive the TaskManager config.",
        "Break the config on purpose and read which memory pool failed.",
      ],
      read: [
        ["docs/deployment/memory/mem_setup_tm/", "Every TaskManager pool you size here."],
        ["docs/deployment/memory/mem_tuning/", "Managed memory for RocksDB, and when to give it more."],
        ["docs/deployment/memory/mem_trouble/", "The error each wrong guess will produce."],
      ],
      code: [
        ["flink-runtime/src/main/java/org/apache/flink/runtime/util/config/memory/taskmanager/TaskExecutorFlinkMemoryUtils.java — deriveFromTotalFlinkMemory(), deriveManagedMemoryAbsoluteOrWithFraction()", "How your total size is split into heap, managed and network."],
        ["flink-state-backends/flink-statebackend-rocksdb/src/main/java/org/apache/flink/state/rocksdb/RocksDBMemoryControllerUtils.java — calculateActualCacheCapacity(), calculateWriteBufferManagerCapacity()", "How the slot's managed memory becomes RocksDB block cache and write buffers."],
        ["flink-core/src/main/java/org/apache/flink/configuration/TaskManagerOptions.java — MANAGED_MEMORY_FRACTION, NETWORK_MEMORY_MIN, NETWORK_MEMORY_MAX, NETWORK_MEMORY_FRACTION", "The exact options the depth and option-chain jobs set."],
      ],
      further: [
        ["BLOG", "Memory Management Improvements with Apache Flink 1.10", "https://flink.incubator.apache.org/2020/04/21/memory-management-improvements-with-apache-flink-1.10", "Why RocksDB is charged to managed memory."],
        ["TALK", "Demystifying Flink memory allocation and tuning (Uber)", "https://fr.slideshare.net/FlinkForward/demystifying-flink-memory-allocation-and-tuning-roshan-naik-uber", "A production team's sizing method, close to what you do for depth books."],
        ["DOCS", "Operator autotuning", "https://nightlies.apache.org/flink/flink-kubernetes-operator-docs-main/docs/custom-resource/autotuning", "Lets the operator return unused heap to managed memory later in P20."],
      ],
    },
    ex: [
      ["build", "Measure one 200-level book", "Serialize one Dhan 200-level <code>md.depth</code> snapshot into your <code>BookState</code> POJO and measure its heap size with JOL or a heap dump. Write the bytes per symbol into <code>docs/capacity.md</code>."],
      ["build", "Measure one option chain", "Do the same for one NIFTY expiry in <code>option_chain_live</code> shape (all strikes, CE and PE, greeks). Record bytes per chain and the number of live chains on an expiry day."],
      ["build", "Derive the TaskManager size", "From the two numbers, pick <code>taskmanager.memory.process.size</code>, managed fraction and network min/max for 4 slots. Start the TaskManager and paste the memory table it logs; managed memory must cover the RocksDB option-chain state you computed."],
      ["build", "Starve the network pool", "Set <code>taskmanager.memory.network.max</code> to 32m and run the <code>md.depth</code> fan-out job at parallelism 8. Record the exact exception text and the pool it names."],
      ["build", "Watch RocksDB stay in budget", "Enable RocksDB native metrics for block cache usage on the option-chain job and replay an expiry day. The reported block cache usage must stay below the slot's managed memory share."],
      ["build", "Find the heap culprit", "Run the heap-state book job with too little task heap and take a heap dump on OOM. Name the class holding the most retained bytes and its count; it should be your book level objects."],
    ],
    check: [
      "For your chosen config, what managed memory did each slot get, and how much of it did <code>calculateWriteBufferManagerCapacity()</code> give RocksDB write buffers?",
    ],
  },

  "15": {
    sub: {
      t: "Market build · RocksDB option-chain state",
      pts: [
        "keyed state by <code>underlying|expiry</code> with a MapState per strike",
        "key groups and maxParallelism against NIFTY/BANKNIFTY hot keys",
        "heap vs RocksDB vs ForSt on a replayed expiry day",
        "rescaling keyed state from a savepoint",
      ],
      how: [
        "Key the option-chain job by underlying and expiry, store strikes in MapState, then benchmark the three backends on the same recorded day.",
        "Print the key group of every hot key before picking maxParallelism.",
      ],
      read: [
        ["docs/ops/state/state_backends/", "Heap, RocksDB and ForSt options you compare."],
      ],
      code: [
        ["flink-runtime/src/main/java/org/apache/flink/runtime/state/KeyGroupRangeAssignment.java — assignToKeyGroup(), computeOperatorIndexForKeyGroup(), computeDefaultMaxParallelism()", "Which subtask owns NIFTY and BANKNIFTY."],
        ["flink-state-backends/flink-statebackend-rocksdb/src/main/java/org/apache/flink/state/rocksdb/RocksDBMapState.java — put(), entries(), iterator()", "Per-strike reads and writes; each entry is a separate RocksDB key."],
        ["flink-state-backends/flink-statebackend-rocksdb/src/main/java/org/apache/flink/state/rocksdb/RocksDBKeyedStateBackend.java — createOrUpdateInternalState(), setCurrentKey()", "Column family per state and the key prefix per underlying."],
        ["flink-state-backends/flink-statebackend-forst/src/main/java/org/apache/flink/state/forst/ForStKeyedStateBackend.java — createStateInternal(), snapshot()", "The third backend in the comparison."],
      ],
      further: [
        ["TALK", "Evening out the uneven: dealing with skew in Flink", "https://www.slideshare.net/slideshow/evening-out-the-uneven-dealing-with-skew-in-flink-252485368/252485368", "Hot key vs hot key group, and the fixes you choose between."],
        ["BLOG", "Ten Flink gotchas we wish we had known", "https://engineering.contentsquare.com/2021/ten-flink-gotchas/", "The default maxParallelism skew you will reproduce."],
        ["DOCS", "Data skew (Managed Service for Apache Flink)", "https://docs.aws.amazon.com/managed-flink/latest/java/troubleshooting-data-skew.html", "Short checklist for spotting skew in metrics."],
      ],
    },
    ex: [
      ["build", "Key the chain job", "Build <code>OptionChainJob</code>: key <code>md.optionchain</code> by <code>underlying + \"|\" + expiry</code>, keep <code>MapState&lt;strikeType, Greeks&gt;</code>, emit to <code>option_chain_live</code>. A replayed expiry day must leave one row per live strike."],
      ["build", "Print the hot key groups", "Call <code>KeyGroupRangeAssignment.assignToKeyGroup()</code> for every key in a day with maxParallelism 128 and parallelism 6. Print the subtask for each NIFTY and BANKNIFTY expiry key and count keys per subtask."],
      ["build", "Pick maxParallelism on purpose", "Try maxParallelism 9, 128 and 720 at parallelism 6 and record the records-in spread across subtasks from the web UI. Choose one and write the reason in <code>jobs/README.md</code>."],
      ["build", "Benchmark three backends", "Replay the same expiry day with hashmap, rocksdb and forst backends. Record throughput, checkpoint size and p99 tick-to-row latency in a <code>job_metrics</code> row per run."],
      ["build", "Split the hottest key", "Salt the NIFTY weekly key by strike bucket for the greeks stage, then merge per underlying downstream. Show the busiest subtask's busy ratio drop in a before/after screenshot."],
      ["build", "Rescale from a savepoint", "Take a savepoint at parallelism 6, restart at 4, and diff <code>option_chain_live</code> after the rest of the replay against a run that never rescaled. The diff must be empty."],
    ],
    check: [
      "Which subtask owned the NIFTY nearest-weekly key at maxParallelism 128 and parallelism 6, and what did <code>computeOperatorIndexForKeyGroup()</code> compute for it?",
      "Why did the RocksDB run spend more time per strike update than heap, as seen in <code>RocksDBMapState.put()</code>?",
    ],
  },

  "16": {
    sub: {
      t: "Market build · Checkpoints through the open burst",
      pts: [
        "checkpoint duration and alignment during 09:15",
        "aligned vs unaligned checkpoints under SQLite backpressure",
        "incremental RocksDB checkpoint sizes across the day",
        "exactly-once into SQLite with <code>sink_commits</code> after kill -9",
      ],
      how: [
        "Checkpoint every 10 s through a replayed open, then kill the TaskManager and prove <code>market.db</code> has no duplicate or missing bars.",
      ],
      read: [
        ["docs/ops/state/checkpointing_under_backpressure/", "Unaligned checkpoints and debloating when the sink is slow."],
        ["docs/ops/monitoring/checkpoint_monitoring/", "The checkpoint tab you screenshot."],
      ],
      code: [
        ["flink-runtime/src/main/java/org/apache/flink/streaming/runtime/io/checkpointing/SingleCheckpointBarrierHandler.java — processBarrier(), registerAlignmentTimer()", "Where alignment waits at 09:15 and where the switch to unaligned happens."],
        ["flink-state-backends/flink-statebackend-rocksdb/src/main/java/org/apache/flink/state/rocksdb/snapshot/RocksIncrementalSnapshotStrategy.java — asyncSnapshot(), uploadSnapshotFiles()", "Why later checkpoints upload only new SST files."],
        ["flink-runtime/src/main/java/org/apache/flink/runtime/checkpoint/CheckpointCoordinator.java — receiveAcknowledgeMessage(), completePendingCheckpoint(), restoreLatestCheckpoint()", "The moment the SQLite commit is allowed to happen."],
        ["flink-core/src/main/java/org/apache/flink/configuration/CheckpointingOptions.java — ENABLE_UNALIGNED, ALIGNED_CHECKPOINT_TIMEOUT, INCREMENTAL_CHECKPOINTS", "The options you flip in each run."],
      ],
      further: [
        ["BLOG", "From aligned to unaligned checkpoints, part 1", "https://flink.apache.org/2020/10/15/from-aligned-to-unaligned-checkpoints-part-1-checkpoints-alignment-and-backpressure/", "Why alignment stalls under a slow sink."],
        ["BLOG", "Optimize checkpointing with buffer debloating and unaligned checkpoints, part 2", "https://aws.amazon.com/blogs/big-data/optimize-checkpointing-in-your-amazon-managed-service-for-apache-flink-applications-with-buffer-debloating-and-unaligned-checkpoints-part-2", "Measured comparisons you can mirror on your replay."],
        ["BLOG", "Generic log-based incremental checkpoints", "https://flink.apache.org/2022/05/30/improving-speed-and-stability-of-checkpointing-with-generic-log-based-incremental-checkpoints/", "The changelog option and its recovery cost."],
      ],
    },
    ex: [
      ["build", "Checkpoint through the open", "Run the bars and option-chain jobs with 10 s checkpoints and replay 09:10–09:20. Export the checkpoint history; record the longest end-to-end duration and its alignment time."],
      ["build", "Turn on unaligned checkpoints", "Repeat with <code>execution.checkpointing.unaligned.enabled=true</code> and the naive SQLite sink from P13. Compare checkpoint duration and persisted in-flight bytes against the aligned run in a table."],
      ["build", "Chart incremental sizes", "With incremental RocksDB checkpoints, chart checkpointed data size for every checkpoint of a full replayed day. Explain the size change after 15:30 when ticks stop."],
      ["build", "Add the sink_commits table", "Make the bars sink write rows and <code>INSERT INTO sink_commits(job, sink_id, checkpoint_id, committed_at)</code> in one transaction on <code>notifyCheckpointComplete</code>, skipping a checkpoint id already present."],
      ["build", "Kill -9 at 09:16", "Kill the TaskManager process mid-burst and let the job restore. Then <code>SELECT symbol, ts, count(*) FROM bars_1m GROUP BY 1,2 HAVING count(*) &gt; 1</code> must return 0 rows, and the bar count must match a run without the kill."],
      ["build", "Time the recovery", "From the job exceptions and checkpoint tabs, measure time from kill to the first new row in <code>bars_1m</code>. Record it for aligned and unaligned runs."],
      ["build", "Break exactly-once on purpose", "Commit SQLite rows in <code>snapshotState</code> instead of on checkpoint completion, kill -9 after a snapshot but before completion, and show the duplicate or gap it causes."],
    ],
    check: [
      "Which checkpoint id was last in <code>sink_commits</code> before the kill, and which checkpoint did <code>restoreLatestCheckpoint()</code> restore? Explain any gap.",
    ],
  },

  "17": {
    sub: {
      t: "Market build · Kafka source and SQLite committer",
      pts: [
        "starting offsets by trading-day timestamp",
        "split assignment of topic partitions to readers",
        "a Sink V2 writer that stages rows and a committer that commits them",
        "one SQLite transaction holding rows and the checkpoint id",
      ],
      how: [
        "Start every job at 09:00 IST of a chosen trading day, then replace the hand-rolled commit from P16 with a real Sink V2 committer.",
      ],
      read: [
        ["docs/internals/sinks/", "Writer, committer and committable flow you implement."],
        ["docs/connectors/datastream/kafka/", "Starting offsets and partition discovery."],
        ["docs/connectors/datastream/guarantees/", "Why idempotent upserts and a committer give different guarantees."],
      ],
      code: [
        [KAFKA + "/connector/kafka/source/enumerator/initializer/OffsetsInitializer.java — timestamp(), committedOffsets()", "The trading-day start position."],
        [KAFKA + "/connector/kafka/source/enumerator/KafkaSourceEnumerator.java — initializePartitionSplits(), assignPendingPartitionSplits()", "Which reader gets which <code>md.ticks</code> partition."],
        ["flink-runtime/src/main/java/org/apache/flink/streaming/runtime/operators/sink/CommitterOperator.java — notifyCheckpointComplete(), commitAndEmitCheckpoints()", "When your SQLite committer is called, and what it gets on restore."],
        [JDBC + "/core/datastream/sink/writer/JdbcWriter.java — write(), prepareCommit(), snapshotState()", "The official JDBC writer to compare against your design."],
      ],
      further: [
        ["DOCS", "FLIP-191: extend the unified sink interface", "https://cwiki.apache.org/confluence/display/FLINK/FLIP-191:+Extend+unified+Sink+interface+to+support+small+file+compaction", "Why Sink V2 is split into mix-in interfaces."],
        ["ISSUE", "FLINK-25555", "https://issues.apache.org/jira/browse/FLINK-25555", "Sink V2 design thread to read before writing your committer."],
        ["DOCS", "SeaTunnel sink architecture", "https://seatunnel.apache.org/docs/architecture/api-design/sink-architecture", "Another engine's 2PC for databases, for contrast."],
      ],
    },
    ex: [
      ["build", "Start at 09:00 IST", "Build the ticks source with <code>OffsetsInitializer.timestamp()</code> for 09:00 Asia/Kolkata of a chosen recorded day. The first record's exchange timestamp printed must be ≥ 09:00:00 that day."],
      ["build", "Map partitions to readers", "Create <code>md.ticks</code> with 12 partitions, run the source at parallelism 5, and log which subtask got each partition. Match it to the owner logic in the enumerator."],
      ["build", "Add a partition live", "Add 4 partitions to <code>md.ticks</code> while the job runs with discovery enabled. Show in logs when the new splits were assigned and that their ticks reach <code>bars_1m</code>."],
      ["build", "Write the staging writer", "Implement <code>SqliteBarWriter</code> (a <code>CommittingSinkWriter</code>) that buffers bars and returns a committable holding the rows and the checkpoint id from <code>prepareCommit()</code>."],
      ["build", "Write the SQLite committer", "Implement <code>SqliteCommitter.commit()</code>: one transaction that upserts the rows and inserts into <code>sink_commits</code>, skipping ids already committed. A retried commit must leave row counts unchanged."],
      ["build", "Force the committer to parallelism 1", "Run writers at parallelism 4 and the committer at 1 so only one connection writes <code>market.db</code>. Confirm with <code>PRAGMA</code> lock checks or logs that no <code>SQLITE_BUSY</code> occurred during a full replay."],
      ["build", "Compare against JdbcSink", "Run the same bars through <code>JdbcSink</code> with upserts, kill -9 mid-run in both, and diff <code>bars_1m</code>. Both diffs must be empty; explain which one re-wrote rows."],
    ],
    check: [
      "On restore, how many committables did <code>CommitterOperator</code> hand to your committer, and which checkpoint id did they carry?",
    ],
  },

  "18": {
    sub: {
      t: "Market build · Right connector per topic",
      pts: [
        "a custom SQLite dialect through the JDBC <code>JdbcFactory</code> SPI",
        "FileSystem Parquet recorder sink for every raw topic",
        "async HTTP lookup for NSE reference JSON",
        "upsert-kafka for <code>ref.instruments</code> and <code>surv.lists</code>",
      ],
      how: [
        "Write the SQLite dialect first, then pick a connector per topic and justify each choice in a table.",
      ],
      read: [
        ["docs/connectors/table/jdbc/", "Options your SQLite dialect must support."],
        ["docs/connectors/table/upsert-kafka/", "Changelog semantics for reference topics."],
        ["docs/connectors/table/formats/parquet/", "The recorder sink's format."],
      ],
      code: [
        [JDBC + "/core/database/JdbcFactory.java — acceptsURL(), createDialect()", "The SPI your <code>SqliteFactory</code> implements and registers in META-INF/services."],
        [JDBC + "/core/database/dialect/JdbcDialect.java — getUpsertStatement(), quoteIdentifier(), getLimitClause()", "Methods the SQLite dialect overrides for <code>ON CONFLICT DO UPDATE</code>."],
        [JDBC + "/core/table/source/JdbcRowDataLookupFunction.java — lookup()", "The lookup join you use against <code>corp_actions</code> in SQLite."],
        [KAFKA + "/streaming/connectors/kafka/table/UpsertKafkaDynamicTableFactory.java", "How upsert-kafka turns a compacted reference topic into a changelog."],
      ],
      further: [
        ["REPO", "flink-connector-jdbc-elasticsearch-dialect", "https://github.com/getindata/flink-connector-jdbc-elasticsearch-dialect", "An out-of-tree dialect module to copy the layout from."],
        ["SOURCE", "FLINK-37834: ClickHouse dialect PR", "https://github.com/apache/flink-connector-jdbc/pull/171", "A recent dialect contribution showing every file a dialect needs."],
        ["FORUM", "Could not find any JDBC dialect factories", "https://stackoverflow.com/questions/76019246/flink-could-not-find-any-jdbc-dialect-factories-that-implement-org-apache-flink", "The error you hit when the SPI file is missing."],
      ],
    },
    ex: [
      ["build", "Write the SQLite dialect", "Implement <code>SqliteDialect extends AbstractDialect</code> with <code>getUpsertStatement()</code> producing <code>INSERT … ON CONFLICT(pk) DO UPDATE SET …</code>, and a <code>SqliteFactory</code> accepting <code>jdbc:sqlite:</code>. A Flink SQL <code>INSERT INTO bars_1m</code> must succeed."],
      ["build", "Map types honestly", "List the Flink types SQLite cannot store natively (TIMESTAMP_LTZ, DECIMAL) and decide the storage form in <code>supportedTypes()</code> and the converter. A round-trip test must preserve IST timestamps to the millisecond."],
      ["build", "Record raw topics to Parquet", "Add a FileSink with Parquet writers for every <code>md.*</code> topic, partitioned by trading day. After a replay, <code>testdata/</code> must hold one directory per day with row counts equal to the topic's."],
      ["build", "Upsert the reference topics", "Declare <code>ref.instruments</code> and <code>surv.lists</code> as upsert-kafka tables keyed by symbol. Update one ASM stage and show the changelog row reaching <code>surveillance</code>."],
      ["build", "Async lookup for announcements", "Enrich <code>corp.announcements</code> with an async HTTP lookup to the attachment metadata, capacity 20 and timeout 5 s. Show timeouts counted in a metric, not failing the job."],
      ["build", "Lookup corp actions from SQLite", "Join live ticks with <code>corp_actions</code> through a JDBC lookup on your dialect with a lookup cache. Prove the cache by counting SQLite queries per minute."],
      ["build", "Write the connector table", "Make <code>docs/connectors.md</code>: one row per Kafka topic with the source, sink, format and guarantee chosen and one reason each."],
    ],
    check: [
      "What SQL did your <code>getUpsertStatement()</code> generate for <code>bars_1m</code>, and what happens without the SPI service file?",
    ],
  },

  "19": {
    sub: {
      t: "Market build · Platform in Compose, then Kubernetes",
      pts: [
        "docker compose with Redpanda, ingest, a Flink session cluster and SQLite on a volume",
        "native Kubernetes application mode with Kubernetes HA",
        "single-writer placement for the SQLite sink",
        "a ReadWriteOnce volume and what it forbids",
      ],
      how: [
        "Bring the whole platform up with one compose file, then move it to native Kubernetes and keep exactly one pod writing <code>market.db</code>.",
      ],
      read: [
        ["docs/deployment/resource-providers/standalone/docker/", "Session cluster in compose."],
        ["docs/deployment/resource-providers/native_kubernetes/", "Application mode on Kubernetes."],
        ["docs/deployment/ha/kubernetes_ha/", "Leader election and checkpoint pointers in ConfigMaps."],
      ],
      code: [
        ["flink-kubernetes/src/main/java/org/apache/flink/kubernetes/KubernetesResourceManagerDriver.java", "How TaskManager pods are requested; where you add the volume."],
        ["flink-kubernetes/src/main/java/org/apache/flink/kubernetes/highavailability/KubernetesStateHandleStore.java", "What HA stores and why the JobManager survives a pod kill."],
        ["flink-clients/src/main/java/org/apache/flink/client/deployment/application/ApplicationClusterEntryPoint.java", "Entry point for the bars job in application mode."],
      ],
      further: [
        ["BLOG", "Stream ETL with Redpanda and Flink: quick start", "https://redpanda.com/blog/stream-processing-apache-flink-etl", "Compose layout for Redpanda plus Flink to start from."],
        ["BLOG", "Building streaming applications using Flink SQL and Redpanda", "https://www.redpanda.com/blog/redpanda-flink-docker", "A ready compose file with the SQL client."],
        ["BLOG", "The state of Flink on Docker", "https://flink.apache.org/2020/08/20/the-state-of-flink-on-docker/", "Session vs application images explained."],
      ],
    },
    ex: [
      ["build", "Compose the whole platform", "Write <code>deploy/compose.yml</code> with Redpanda, the ingest service, the replayer, a JobManager, two TaskManagers and a <code>market-data</code> volume. <code>docker compose up</code> then a replay must fill <code>bars_1m</code>."],
      ["build", "Pin the SQLite writer", "Give only one TaskManager the volume and set slot sharing so the SQLite committer lands there. Show the committer's TaskManager id in the web UI matches the one with the mount."],
      ["build", "Kill the JobManager in compose", "Without HA, kill the JobManager container mid-replay and note what is lost. Add file-based HA storage and repeat; the job must resume from the last checkpoint."],
      ["build", "Move to native Kubernetes", "Deploy the bars job in application mode on kind or minikube with Kubernetes HA. List the ConfigMaps Flink created and what each holds."],
      ["build", "Use a ReadWriteOnce volume", "Mount <code>market.db</code> on a ReadWriteOnce PVC through a pod template for the committer's TaskManager. Try scheduling a second writer pod on another node and record the attach error."],
      ["build", "Survive a node drain", "Drain the node running the SQLite TaskManager. Record how long until the volume re-attaches and rows resume, and confirm no duplicate bars."],
    ],
    check: [
      "Which ConfigMap held the latest checkpoint pointer after the JobManager restart, and what did <code>KubernetesStateHandleStore</code> write to it?",
    ],
  },

  "20": {
    sub: {
      t: "Market build · Operator-managed market jobs",
      pts: [
        "FlinkDeployment and FlinkSessionJob for each market job",
        "autoscaler targets for the 09:15 burst and expiry days",
        "scheduled savepoints after 15:30",
        "stateful upgrades with <code>upgradeMode: savepoint</code>",
      ],
      how: [
        "Hand every market job to the operator, then replay an expiry day and read each scaling decision it made.",
      ],
      read: [
        ["https://nightlies.apache.org/flink/flink-kubernetes-operator-docs-main/docs/custom-resource/overview", "FlinkDeployment and FlinkSessionJob specs."],
        ["https://nightlies.apache.org/flink/flink-kubernetes-operator-docs-main/docs/custom-resource/autoscaler", "Autoscaler options you tune."],
        ["https://nightlies.apache.org/flink/flink-kubernetes-operator-docs-main/docs/custom-resource/snapshots", "FlinkStateSnapshot resources for the after-close savepoint."],
      ],
      code: [
        [OP + "/flink-autoscaler/src/main/java/org/apache/flink/autoscaler/ScalingMetricEvaluator.java", "How busy time and lag become target rates at 09:15."],
        [OP + "/flink-autoscaler/src/main/java/org/apache/flink/autoscaler/ScalingExecutor.java", "When it decides to rescale and when it holds back."],
        [OP + "/flink-kubernetes-operator/src/main/java/org/apache/flink/kubernetes/operator/controller/FlinkSessionJobController.java", "Reconcile loop for the smaller jobs on the shared session cluster."],
        [OP + "/flink-kubernetes-operator/src/main/java/org/apache/flink/kubernetes/operator/observer/SnapshotObserver.java", "Where periodic savepoints are triggered and tracked."],
      ],
      further: [
        ["DOCS", "FLIP-271: Autoscaling", "https://cwiki.apache.org/confluence/spaces/FLINK/pages/231117250/FLIP-271+Autoscaling", "The algorithm behind each scaling decision."],
        ["BLOG", "Beam, Flink and Kubernetes part 3: an autoscaler for high volume", "https://beam.apache.org/blog/apache-beam-flink-and-kubernetes-part3/", "Peak vs off-peak trade-offs like the market open."],
        ["POST", "Netflix moves to the Flink autoscaler", "https://infoq.com/news/2026/09/netflix-flink-autoscaler", "Production context for trusting it."],
      ],
    },
    ex: [
      ["build", "Declare the market jobs", "Write a FlinkDeployment for the bars and option-chain jobs and FlinkSessionJobs for announcements, IPO and surveillance. <code>kubectl get flinkdeployment,flinksessionjob</code> must show all RUNNING."],
      ["build", "Enable the autoscaler", "Turn on the autoscaler for the bars job with target utilization 0.7 and a short stabilization window. Replay 09:10–09:30 at 10× and list every scaling event with its time and new parallelism."],
      ["build", "Pre-scale for expiry days", "Read <code>ref.calendar</code> and raise the option-chain job's minimum parallelism on expiry days through a spec change. Show the operator applying it before 09:15 on a replayed expiry."],
      ["build", "Savepoint after the close", "Schedule a savepoint after 15:30 IST (periodic interval or a FlinkStateSnapshot created by a CronJob). <code>kubectl get flinkstatesnapshot</code> must list one per replayed day."],
      ["build", "Upgrade with savepoint mode", "Change the bars job image with <code>upgradeMode: savepoint</code> and confirm in the status that it restored from the new savepoint, and that <code>bars_1m</code> continues without gaps."],
      ["build", "Check SQLite under rescale", "During an autoscaler rescale, confirm the SQLite committer stayed at parallelism 1 and <code>sink_commits</code> has no skipped checkpoint ids beyond the restart."],
    ],
    check: [
      "For the first scaling event at the open, what true processing rate and target rate did <code>ScalingMetricEvaluator</code> compute for the bars vertex?",
    ],
  },

  "21": {
    sub: {
      t: "Market build · Capacity at 50× replay",
      pts: [
        "a capacity model for the full NSE F&amp;O universe",
        "skew from hot underlyings at scale",
        "tick-to-SQLite latency histogram",
        "Prometheus and Grafana dashboards for the platform",
      ],
      how: [
        "Drive the replayer at 50× over a full expiry day, measure every stage, and write the capacity model from the numbers.",
      ],
      read: [
        ["docs/ops/production_ready/", "Checklist you apply before the 50× run."],
        ["docs/ops/metrics/", "Latency tracking and custom histograms."],
        ["docs/deployment/metric_reporters/", "Prometheus reporter setup."],
      ],
      code: [
        ["flink-runtime/src/main/java/org/apache/flink/streaming/util/LatencyStats.java — reportLatency()", "Flink's built-in latency markers, which skip your SQLite commit time."],
        ["flink-runtime/src/main/java/org/apache/flink/runtime/metrics/DescriptiveStatisticsHistogram.java", "A histogram you can register for tick-to-commit latency."],
        ["flink-metrics/flink-metrics-prometheus/src/main/java/org/apache/flink/metrics/prometheus/PrometheusReporter.java", "How your histogram becomes Prometheus series."],
        ["flink-runtime/src/main/java/org/apache/flink/runtime/state/KeyGroupRangeAssignment.java", "Where skew comes from when NIFTY dominates."],
      ],
      further: [
        ["BLOG", "Monitoring Apache Flink applications 101", "https://flink.apache.org/2019/02/21/monitoring-apache-flink-applications-101/", "Which metrics to graph first."],
        ["TOOL", "Grafana dashboard 14161: Flink job metrics", "https://grafana.com/grafana/dashboards/14161", "A starting dashboard to extend with SQLite panels."],
        ["ISSUE", "FLINK-10244", "https://issues.apache.org/jira/browse/FLINK-10244", "Why latency histograms are costly; keep yours sampled."],
      ],
    },
    ex: [
      ["build", "Replay at 50×", "Run the replayer at 50× over a full expiry day of the F&amp;O universe into Redpanda. Record peak records/s per topic and whether the replayer, Kafka or Flink was the limit."],
      ["build", "Measure tick-to-row latency", "Stamp each tick at ingest and register a histogram in the SQLite committer for <code>commit_time − ingest_ts</code>. Export p50, p99 and p99.9 for the open and for 11:00."],
      ["build", "Compare with latency markers", "Enable <code>metrics.latency.interval</code> and compare its sink-side numbers with your histogram. Explain the difference in one sentence."],
      ["build", "Find the skew at scale", "From Prometheus, chart records-in per subtask of the option-chain job at 50×. Name the hottest subtask and the underlying it owns."],
      ["build", "Build the dashboard", "Make a Grafana dashboard with lag per topic, busy ratio per vertex, checkpoint duration, tick-to-SQLite p99 and SQLite rows/s. Export its JSON into <code>deploy/grafana/</code>."],
      ["build", "Write the capacity model", "In <code>docs/capacity.md</code>, give slots, memory and Kafka partitions needed for 1×, 10× and 50× with the measured numbers behind each line."],
      ["build", "Prove the model", "Deploy exactly the 10× config from the model and replay at 10×. p99 tick-to-SQLite must stay within the target you wrote."],
    ],
    check: [
      "Why does <code>LatencyStats</code> never include the SQLite commit time, and how far apart were its p99 and yours?",
    ],
  },

  "22": {
    sub: {
      t: "Market build · Day-2 operations after close",
      pts: [
        "savepoint upgrades after 15:30 with stable operator uids",
        "state schema evolution when a broker adds fields",
        "State Processor API fixes after a corporate action",
        "idempotent reprocessing of a day into SQLite",
      ],
      how: [
        "Treat every change as an after-close upgrade: savepoint, change, restore, diff <code>market.db</code>.",
      ],
      read: [
        ["docs/ops/state/savepoints/", "Uids and savepoint restore."],
        ["docs/dev/datastream/fault-tolerance/state_migration/", "What schema changes are allowed."],
        ["docs/libs/state_processor_api/", "Reading and rewriting the option-chain and bar state."],
      ],
      code: [
        ["flink-runtime/src/main/java/org/apache/flink/streaming/api/graph/StreamGraphHasherV2.java", "Why a missing uid breaks restore after a code change."],
        ["flink-core/src/main/java/org/apache/flink/api/java/typeutils/runtime/PojoSerializerSnapshot.java", "How a new field in the tick POJO is resolved on restore."],
        ["flink-libraries/flink-state-processing-api/src/main/java/org/apache/flink/state/api/SavepointReader.java", "Read keyed state from the after-close savepoint."],
        ["flink-libraries/flink-state-processing-api/src/main/java/org/apache/flink/state/api/SavepointWriter.java — fromExistingSavepoint(), removeOperator(), withOperator(), write()", "Rewrite the adjusted state."],
      ],
      further: [
        ["BLOG", "The State Processor API", "https://flink.apache.org/2019/09/13/the-state-processor-api-how-to-read-write-and-modify-the-state-of-flink-applications/", "Original walkthrough of read, modify, write."],
        ["SOURCE", "Kryo migration (Confluent Flink cookbook)", "https://github.com/confluentinc/flink-cookbook/blob/master/kryo-migration", "Moving state off Kryo before you need to evolve it."],
        ["ISSUE", "FLINK-28653", "https://issues.apache.org/jira/browse/FLINK-28653", "A real POJO evolution restore failure to reproduce."],
      ],
    },
    ex: [
      ["build", "Set uids everywhere", "Give every stateful operator a stable <code>uid()</code>, take a savepoint after a replayed close, reorder two stateless operators and restore. Then remove one uid and record the restore error."],
      ["build", "Evolve the tick schema", "Add <code>oi_change</code> to the tick POJO as Dhan's feed would, restore from yesterday's savepoint, and show old state reads with the new field null."],
      ["build", "Hit an incompatible change", "Change a POJO field type from <code>int</code> to <code>long</code> and restore. Record the error and fix it by a migration through the State Processor API."],
      ["build", "Adjust state for a split", "Read the bar and VWAP state of a symbol from the savepoint, apply a 1:5 split from <code>corp_actions</code>, write a new savepoint and restore. The first bar after restore must be continuous with adjusted history."],
      ["build", "Reprocess a day idempotently", "Reset the bars job to a day's 09:00 offsets with a fresh state and replay into <code>market.db</code> twice. Both runs must give identical <code>bars_1m</code> checksums for that day."],
      ["build", "Archive job history", "Run the HistoryServer and keep every day's finished replay job. Show yesterday's checkpoint stats from it after the cluster restarted."],
    ],
    check: [
      "Which operator id did <code>StreamGraphHasherV2</code> assign after you removed the uid, and why could the savepoint no longer map to it?",
    ],
  },

  "23": {
    sub: {
      t: "Market build · Tests and benchmarks",
      pts: [
        "operator test harnesses fed with recorded ticks",
        "golden-file comparison of <code>market.db</code>",
        "MiniCluster end-to-end tests with Kafka and SQLite",
        "a Nexmark-style benchmark driven by the replayer",
      ],
      how: [
        "Test every operator with harnesses on recorded ticks, then lock the whole pipeline with golden <code>market.db</code> files.",
      ],
      read: [
        ["docs/dev/datastream/testing/", "Harnesses and MiniCluster."],
      ],
      code: [
        ["flink-runtime/src/test/java/org/apache/flink/streaming/util/KeyedOneInputStreamOperatorTestHarness.java", "Keyed harness for the bar and option-chain operators."],
        ["flink-runtime/src/test/java/org/apache/flink/streaming/util/AbstractStreamOperatorTestHarness.java — snapshot(), initializeState(), setProcessingTime()", "Snapshot-restore tests for the 200 ms flush timer."],
        ["flink-test-utils-parent/flink-test-utils/src/main/java/org/apache/flink/test/junit5/MiniClusterExtension.java", "End-to-end test cluster."],
        ["https://github.com/nexmark/nexmark/blob/master/nexmark-flink/src/main/java/com/github/nexmark/flink/Benchmark.java — main(), runQueries()", "The benchmark loop your market benchmark copies."],
      ],
      further: [
        ["BLOG", "A guide for unit testing in Apache Flink", "https://flink.apache.org/2020/02/03/a-guide-for-unit-testing-in-apache-flink/", "Harness patterns for timers and state."],
        ["REPO", "knaufk/flink-junit", "https://github.com/knaufk/flink-junit", "JUnit helpers for Flink jobs."],
        ["TOOL", "Nexmark benchmark for Flink setup", "https://learn.arm.com/learning-paths/servers-and-cloud-computing/flink/setup_nexmark/", "How a Nexmark run is set up and measured."],
      ],
    },
    ex: [
      ["build", "Harness the bar operator", "Feed 10 minutes of recorded RELIANCE ticks into the bar operator through a keyed harness with watermarks. The emitted bars must equal a hand-checked CSV, including the late tick case."],
      ["build", "Test snapshot and restore", "Snapshot the compaction operator mid-window, restore into a new harness and finish. Output must equal an uninterrupted run."],
      ["build", "Test the SQLite committer", "Unit test <code>SqliteCommitter</code> with a temp <code>market.db</code>: commit, retry the same committable, commit the next. Row counts and <code>sink_commits</code> must match expectations exactly."],
      ["build", "MiniCluster end to end", "Start Redpanda in Testcontainers, a MiniCluster and a temp SQLite file; replay 09:15–09:20 of a recorded day and assert row counts per table."],
      ["build", "Golden market.db", "Commit a golden dump of every table for one recorded day. CI must rebuild it from <code>testdata/</code> and fail on any <code>sqldiff</code> output."],
      ["build", "Market benchmark", "Write <code>bench/</code> with five queries (bars, VWAP, book imbalance, option greeks, alerts) run by the replayer at fixed rates. Report throughput and p99 per query for two Flink configs."],
    ],
    check: [
      "Which harness call made your 200 ms flush timer fire, and why did <code>setProcessingTime()</code> not need a real clock?",
    ],
  },

  "24": {
    sub: {
      t: "Market build · Backfill years in BATCH",
      pts: [
        "the same job in BATCH mode over bhavcopy and UDiFF archives",
        "participant OI and FII/DII history into SQLite",
        "HybridSource from files to Kafka",
        "adaptive batch scheduler parallelism",
      ],
      how: [
        "Run the bars and EOD jobs unchanged in BATCH mode over years of archives, then join history to live with a HybridSource.",
      ],
      read: [
        ["docs/dev/datastream/execution_mode/", "What changes for state and timers in BATCH."],
        ["docs/connectors/datastream/hybridsource/", "Switching from files to Kafka."],
        ["docs/deployment/adaptive_batch/", "Parallelism decided from data size."],
        ["https://www.nseindia.com/all-reports", "NSE reports page with the CM-UDiFF common bhavcopy."],
      ],
      code: [
        ["flink-connectors/flink-connector-base/src/main/java/org/apache/flink/connector/base/source/hybrid/HybridSource.java — builder(), createEnumerator()", "Files first, then <code>md.ticks</code>, in one source."],
        ["flink-runtime/src/main/java/org/apache/flink/streaming/api/operators/sorted/state/BatchExecutionKeyedStateBackend.java", "Why BATCH needs no RocksDB: one key at a time after sorting."],
        ["flink-runtime/src/main/java/org/apache/flink/runtime/scheduler/adaptivebatch/AdaptiveBatchScheduler.java — tryDecideParallelismAndInputInfos()", "Parallelism chosen per vertex from archive size."],
        ["flink-core/src/main/java/org/apache/flink/configuration/ExecutionOptions.java — RUNTIME_MODE", "The one switch between live and backfill."],
      ],
      further: [
        ["DOCS", "NSE circular NSE/INVG/61292", "https://nsearchives.nseindia.com/content/circulars/INVG61292.pdf", "Old-format discontinuation; tells you which parser handles which years."],
        ["BLOG", "Bootstrap a data pipeline via Flink HybridSource", "https://www.ververica.com/blog/bootstrap-data-pipeline-via-flink-hybridsource", "Files then Kafka, with a lab repo."],
        ["TOOL", "nse-archives", "https://pypi.org/project/nse-archives/", "Downloader for bhavcopy and UDiFF F&amp;O files."],
      ],
    },
    ex: [
      ["build", "Download the archives", "Fetch CM and F&amp;O bhavcopy for the years you want into <code>testdata/archives/</code>, old format before July 2024 and UDiFF after. Count files per year."],
      ["build", "Parse both formats", "Write one source format that reads old bhavcopy and UDiFF into the same <code>EodRow</code>. A unit test on one file of each must give identical fields for a symbol traded on both dates."],
      ["build", "Run the EOD job in BATCH", "Run the <code>bars_1d</code> and <code>eod_stats</code> job unchanged with <code>execution.runtime-mode=BATCH</code>. <code>SELECT count(DISTINCT ts) FROM bars_1d</code> must equal the number of trading days downloaded."],
      ["build", "Backfill participant OI", "Load F&amp;O participant-wise OI and FII/DII flows into <code>participant_oi</code> and <code>fii_dii_flows</code> in BATCH. Check one day by hand against the exchange file."],
      ["build", "Same result both modes", "Run one recorded day of ticks through the bars job in STREAMING and in BATCH. The two <code>bars_1m</code> dumps must be identical."],
      ["build", "Join history to live", "Build a HybridSource: Parquet ticks from <code>testdata/</code> up to yesterday, then <code>md.ticks</code> from today's 09:00 timestamp. No bar may be missing or doubled at the switch."],
      ["build", "Let the scheduler choose", "Run the multi-year backfill with the adaptive batch scheduler and no fixed parallelism. Record the parallelism it chose per vertex and the total run time."],
    ],
    check: [
      "Why did the BATCH run produce the same <code>bars_1m</code> without watermarks advancing in real time? Point to the sorting input or state backend that made it work.",
    ],
  },

  "25": {
    sub: {
      t: "Market build · Flink 2.x features",
      pts: [
        "ForSt disaggregated state for option chains",
        "async state API in the option-chain operator",
        "<code>ML_PREDICT</code> to classify announcements",
        "materialized tables as refreshable views feeding SQLite",
      ],
      how: [
        "Port the option-chain job to ForSt with async state, then move announcement classification and summary views into SQL.",
      ],
      read: [
        ["docs/ops/state/disaggregated_state/", "ForSt setup with remote primary storage."],
        ["docs/dev/datastream/fault-tolerance/state_v2/", "Async state API."],
        ["docs/sql/reference/queries/model-inference/", "<code>ML_PREDICT</code> syntax."],
        ["docs/sql/materialized-table/overview/", "Freshness and refresh modes."],
      ],
      code: [
        ["flink-state-backends/flink-statebackend-forst/src/main/java/org/apache/flink/state/forst/ForStStateBackend.java", "Remote primary directory and local cache."],
        ["flink-runtime/src/main/java/org/apache/flink/runtime/asyncprocessing/AsyncExecutionController.java — handleRequest(), triggerIfNeeded(), drainInflightRecords()", "Why per-key order holds while state reads are in flight."],
        ["flink-table/flink-table-runtime/src/main/java/org/apache/flink/table/runtime/operators/ml/AsyncMLPredictRunner.java", "How each announcement row calls the model."],
        ["flink-table/flink-sql-parser/src/main/java/org/apache/flink/sql/parser/ddl/materializedtable/SqlCreateMaterializedTable.java", "The DDL you write for the daily summary."],
      ],
      further: [
        ["PAPER", "Disaggregated State Management in Apache Flink 2.0", "https://www.vldb.org/pvldb/vol18/p4846-mei.pdf", "The design and the numbers you compare against."],
        ["BLOG", "Flink disaggregated state: ForSt and async execution", "https://mohakchugh.is-a.dev/blog/flink-disaggregated-state-forst-async-execution", "Practitioner reading of the cache vs remote trade-off."],
        ["DOCS", "Flink 2.3 docs: model inference (ML_PREDICT)", "https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/sql/reference/queries/model-inference/", "How model calls run inside SQL."],
      ],
    },
    ex: [
      ["build", "Put chains on ForSt", "Run the option-chain job on ForSt with the primary directory on MinIO and a local cache. Replay an expiry day and compare throughput and checkpoint duration with your P15 RocksDB numbers."],
      ["build", "Shrink the cache", "Cut the ForSt cache size until throughput drops by half. Record the cache size at that point and the remote read rate."],
      ["build", "Use the async state API", "Rewrite the greeks operator with the v2 state API (<code>StateFuture</code> chains) and enable async state. Output in <code>option_chain_live</code> must match the sync version row for row."],
      ["build", "Classify announcements", "Register a model with <code>CREATE MODEL</code> and run <code>ML_PREDICT</code> over <code>corp.announcements</code> to label each as results, dividend, order win, pledge or other. Write labels to <code>announcements.category</code> and hand-check 50."],
      ["build", "Define a materialized summary", "Create a materialized table for per-symbol daily VWAP, volume and announcement count with a 1-minute freshness. Show its refresh job and the rows it produces."],
      ["build", "Feed SQLite from the view", "Sink the materialized table's changes into <code>bars_1d</code> through your SQLite dialect. Suspend and resume it and confirm no row is duplicated."],
    ],
    check: [
      "With async state on, how did <code>AsyncExecutionController</code> keep two ticks of the same underlying in order while a ForSt read was pending?",
    ],
  },
};

export const searched = [
  ["firecrawl web", "flink-connector-jdbc JdbcDialectFactory custom dialect", 3],
  ["firecrawl web", "Flink backpressure, buffer debloating, busy time, slow DB sink", 2],
  ["firecrawl web", "Flink order book / market data / stock ticks", 0],
  ["firecrawl web", "SQLite WAL single writer, batched inserts", 2],
  ["GitHub API trees", "apache/flink-connector-jdbc, flink-connector-kafka, flink-kubernetes-operator, xerial/sqlite-jdbc (path checks)", 21],
  ["GitHub raw source", "apache/flink master files (method checks: HybridSource, SavepointWriter, CommitterOperator, LatencyStats, AsyncExecutionController, options)", 14],
  ["web (docs)", "TaskManager memory tuning, RocksDB managed memory", 3],
  ["web (talks/blogs)", "Flink skew, hot keys, maxParallelism", 3],
  ["web (FLIPs/JIRA)", "Sink V2 custom committer for databases", 3],
  ["web (blogs)", "Unaligned checkpoints, incremental checkpoints, recovery time", 3],
  ["web (docs/FLIPs)", "Kubernetes operator autoscaler", 3],
  ["web (docs)", "Operator periodic savepoints, FlinkSessionJob, snapshots", 1],
  ["web (blogs/JIRA)", "State Processor API, schema evolution", 3],
  ["web (NSE/BSE)", "UDiFF bhavcopy archives", 3],
  ["web (blogs)", "HybridSource files then Kafka", 1],
  ["web (papers)", "Flink 2.0 ForSt disaggregated state", 2],
  ["web (docs/FLIPs)", "ML_PREDICT and CREATE MODEL", 1],
  ["web (docs)", "Materialized tables freshness", 0],
  ["web (blogs/repos)", "Flink testing harness, MiniCluster", 2],
  ["web (blogs/tools)", "Nexmark for Flink", 1],
  ["web (blogs)", "Docker compose Flink session cluster with Redpanda", 3],
  ["web (dashboards/JIRA)", "Latency tracking, Prometheus, Grafana", 3],
  ["YouTube", "Flink Forward network stack / backpressure talks", 0],
  ["Reddit", "Flink SQLite sink; IndiaAlgoTrading tick storage at the open", 1],
  ["Hacker News", "Flink 2.0 disaggregated state, Nexmark", 0],
  ["X", "Flink autoscaler / buffer debloating threads", 0],
  ["news", "Netflix Flink autoscaler (InfoQ)", 1],
];
