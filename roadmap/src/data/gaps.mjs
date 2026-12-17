// Coverage gaps found by the 2026-12-17 concept audit (418-item checklist); merged by index.mjs, appended only so ticks never move.
const W = 'flink-runtime/src/main/java/org/apache/flink/streaming/api/windowing/';
const WS = 'flink-streaming-java/src/main/java/org/apache/flink/streaming/api/windowing/';
const WO = 'flink-runtime/src/main/java/org/apache/flink/streaming/runtime/operators/windowing/';
const DS = 'flink-runtime/src/main/java/org/apache/flink/streaming/api/datastream/';
const TR = 'flink-table/flink-table-runtime/src/main/java/org/apache/flink/table/runtime/';
const TP = 'flink-table/flink-table-planner/src/main/';
const BIN = 'flink-table/flink-table-common/src/main/java/org/apache/flink/table/data/binary/';
const PARSER = 'flink-table/flink-sql-parser/src/main/java/org/apache/flink/sql/parser/ddl/';

export default {
  "01": {
    sub: [
      { t: "Two-input and keying primitives",
        pts: ["<code>KeySelector</code> and key types", "union vs connect", "<code>CoProcessFunction</code> and <code>KeyedCoProcessFunction</code>", "window coGroup and join"],
        how: ["Build every two-input shape once and read the Transformation each one appends", "Test a <code>KeyedCoProcessFunction</code> with the two-input keyed harness"],
        read: [["docs/dev/datastream/operators/overview/", "union, connect, coGroup, join and keyBy rules"], ["docs/dev/datastream/operators/joining/", "window join is coGroup underneath"]],
        code: [[DS + "ConnectedStreams.java — keyBy(), process(), transform()", "how a connected pair keys both sides and picks the two-input operator"],
               [DS + "CoGroupedStreams.java — WithWindow.apply(), TaggedUnion, UnionKeySelector", "coGroup is a union of tagged inputs fed to one window"],
               [DS + "JoinedStreams.java — WithWindow.apply(), JoinCoGroupFunction", "a window join is a nested loop inside coGroup"],
               ["flink-runtime/src/main/java/org/apache/flink/streaming/api/functions/co/KeyedCoProcessFunction.java — processElement1(), processElement2(), onTimer()", "both inputs share one key context, state and timer service"],
               [DS + "KeyedStream.java — KeyedStream(), validateKeyType()", "which key types are rejected and why"]] },
      { t: "Bounded test sources and sinks",
        pts: ["<code>fromData</code> and <code>fromSequence</code>", "<code>DataGeneratorSource</code> with rate limits", "print sink", "<code>executeAndCollect()</code>"],
        how: ["Replace Kafka with a generator source in every local experiment", "Assert job output with <code>executeAndCollect()</code> instead of reading logs"],
        read: [["docs/connectors/datastream/datagen/", "DataGeneratorSource and RateLimiterStrategy"], ["docs/dev/datastream/overview/", "data sources, sinks and collecting results"]],
        code: [["flink-core/src/main/java/org/apache/flink/api/connector/source/lib/NumberSequenceSource.java — createEnumerator(), splitNumberRange()", "a bounded FLIP-27 source split into ranges"],
               ["flink-connectors/flink-connector-datagen/src/main/java/org/apache/flink/connector/datagen/source/DataGeneratorSource.java — DataGeneratorSource(), createReader()", "a generator built on NumberSequenceSource plus a rate limiter"],
               ["flink-runtime/src/main/java/org/apache/flink/streaming/api/operators/collect/CollectSinkFunction.java — invoke(), notifyCheckpointComplete()", "how collected results stay consistent across checkpoints"],
               ["flink-streaming-java/src/main/java/org/apache/flink/streaming/api/functions/sink/PrintSink.java — createWriter()", "the Sink V2 print sink and its subtask prefix"]] },
    ],
    ex: [
      ["drill", "What key type did keyBy infer", "Write <code>keyBy(r -&gt; r.userId)</code> and <code>keyBy(r -&gt; new int[]{r.a})</code>. Predict which one is rejected, run both, and quote the check in <code>KeyedStream.validateKeyType()</code> that fires. Record the key <code>TypeInformation</code> printed for the valid one."],
      ["drill", "coGroup is a union", "Build a window <code>coGroup</code> of two streams and print the StreamGraph with <code>env.getStreamGraph().getStreamNodes()</code>. Name the union and the single window operator you find, then point to the line in <code>CoGroupedStreams.WithWindow.apply()</code> that tags each input."],
      ["drill", "One timer service for two inputs", "In a <code>KeyedTwoInputStreamOperatorTestHarness</code>, register an event-time timer from <code>processElement1()</code> and update a <code>ValueState</code> from <code>processElement2()</code> for the same key. Advance the watermark and assert that <code>onTimer()</code> sees the value written by input 2."],
      ["drill", "How fromSequence splits", "Run <code>env.fromSequence(0, 999)</code> at parallelism 4 and log each split's range from <code>NumberSequenceSource.createEnumerator()</code>. Predict the four ranges first and check them against <code>splitNumberRange()</code>."],
      ["warm", "A test that collects results", "Write a job over <code>DataGeneratorSource</code> with <code>RateLimiterStrategy.perSecond(100)</code> and a bounded count, then assert the exact output list with <code>executeAndCollect()</code>. Measure the wall-clock run time and show that it matches the rate limit."],
      ["deep", "Enrich with a keyed co-process", "Join a transaction stream with a slowly changing rule stream using <code>connect().keyBy().process(KeyedCoProcessFunction)</code>, buffering transactions in <code>ListState</code> until the rule arrives and expiring them with a timer. Prove ordering independence in a harness by feeding the two inputs in both orders and asserting identical output."],
    ],
    check: ["Which operator does <code>JoinedStreams</code> finally run, and how does <code>CoGroupedStreams</code> tell the two inputs apart inside it?"],
  },

  "02": {
    pts: { 2: ["sink NOT NULL enforcer"] },
    sub: [
      { t: "CREATE TABLE anatomy",
        pts: ["physical, computed and metadata columns", "<code>WATERMARK FOR</code> and <code>PROCTIME()</code>", "<code>PRIMARY KEY NOT ENFORCED</code>", "the LIKE clause", "CTAS and ALTER TABLE"],
        how: ["Write one DDL that uses every clause and read the resolved schema back with <code>DESCRIBE</code>", "Trace the DDL from <code>SqlCreateTable</code> to the catalog table"],
        read: [["docs/sql/reference/ddl/create/", "columns, watermarks, keys, LIKE and CTAS"], ["docs/sql/reference/ddl/alter/", "what ALTER TABLE can change"], ["docs/concepts/sql-table-concepts/time_attributes/", "rowtime and proctime attributes"]],
        code: [[PARSER + "table/SqlCreateTable.java — getColumnList(), getWatermark(), getTableConstraints()", "the parsed DDL pieces"],
               [PARSER + "SqlWatermark.java — getEventTimeColumnName(), getWatermarkStrategy()", "the watermark expression as a SqlNode"],
               [TP + "java/org/apache/flink/table/planner/operations/converters/MergeTableLikeUtil.java — mergeTables(), mergeOptions()", "INCLUDING, EXCLUDING and OVERWRITING per feature"],
               [PARSER + "table/SqlCreateTableAs.java — validate()", "what CTAS forbids in the column list"],
               [PARSER + "table/SqlAlterTable.java", "the ALTER TABLE family of parse nodes"]] },
      { t: "UDAFs and table aggregates",
        pts: ["accumulators and <code>accumulate()</code>", "when <code>retract()</code> and <code>merge()</code> are required", "<code>TableAggregateFunction</code> and <code>emitValue()</code>", "built-in and JSON functions"],
        how: ["Write a UDAF, then remove <code>retract()</code> and read the planner error under an updating input", "Compare a UDAF with the built-in function that does the same job"],
        read: [["docs/dev/table/functions/udfs/", "aggregate and table aggregate function contracts"], ["docs/sql/functions/built-in-functions/", "the full built-in catalog incl. JSON functions"]],
        code: [["flink-table/flink-table-common/src/main/java/org/apache/flink/table/functions/AggregateFunction.java — createAccumulator(), getValue()", "the UDAF contract, with accumulate() found by reflection"],
               ["flink-table/flink-table-common/src/main/java/org/apache/flink/table/functions/TableAggregateFunction.java — emitValue(), emitUpdateWithRetract()", "aggregates that emit many rows"],
               [TP + "scala/org/apache/flink/table/planner/codegen/agg/ImperativeAggCodeGen.scala — accumulate(), retract(), checkNeededMethods()", "how the user methods are called from generated code"],
               [TR + "operators/aggregate/GroupTableAggFunction.java — processElement()", "the runtime for table aggregates"],
               [TR + "functions/SqlJsonUtils.java — jsonValue(), jsonQuery()", "JSON_VALUE and JSON_QUERY at runtime"]] },
    ],
    ex: [
      ["drill", "What a metadata column reads", "Declare <code>ts TIMESTAMP_LTZ(3) METADATA FROM 'timestamp' VIRTUAL</code> on a Kafka table and an <code>INSERT</code> into it. Predict whether the insert compiles, run it, and record what VIRTUAL changes in the sink schema printed by <code>EXPLAIN</code>."],
      ["drill", "LIKE with OVERWRITING", "Create a base table and a second table <code>LIKE base (OVERWRITING OPTIONS EXCLUDING WATERMARKS)</code>. Predict the merged options and watermark, check with <code>SHOW CREATE TABLE</code>, and name the branch in <code>MergeTableLikeUtil</code> that decided each."],
      ["drill", "Computed column vs watermark", "Define <code>ts AS TO_TIMESTAMP_LTZ(epoch, 3)</code> with <code>WATERMARK FOR ts AS ts - INTERVAL '5' SECOND</code> and run <code>EXPLAIN</code>. Find the watermark assigner node in the plan and state whether the computed column is evaluated before or after it."],
      ["drill", "Retract is not optional", "Use a UDAF without <code>retract()</code> over the output of a non-windowed <code>GROUP BY</code>, which is updating. Copy the planner's error and add <code>retract()</code> to make it pass; name the class in the planner that checks for the method."],
      ["drill", "JSON_VALUE on bad input", "Run <code>JSON_VALUE</code> with <code>RETURNING INT</code> on a non-numeric field with the default and with <code>ERROR ON ERROR</code>. Record both outcomes and find the matching branch in <code>SqlJsonUtils</code>."],
      ["warm", "Top-2 per key as a table aggregate", "Implement a <code>TableAggregateFunction</code> that emits the two largest values per key, use it via <code>flatAggregate</code> in the Table API, and add <code>emitUpdateWithRetract()</code>. Show the changelog difference with <code>toChangelogStream()</code>."],
      ["deep", "CTAS end to end", "Run a <code>CREATE TABLE ... AS SELECT</code> into a filesystem table and inspect the catalog entry and the job graph it produces. Then try a primary key on the CTAS and record what <code>SqlCreateTableAs.validate()</code> allows."],
    ],
    check: ["When does the planner require <code>retract()</code> on a user aggregate, and when <code>merge()</code>?"],
  },

  "03": {
    pts: { 1: ["punctuated generators via <code>onEvent()</code>", "<code>TimestampAssigner</code> and source timestamps"], 4: ["SQL source idle-timeout"] },
    sub: [
      { t: "Incremental window aggregation",
        pts: ["<code>ReduceFunction</code> and <code>.reduce()</code>", "<code>AggregateFunction</code> and <code>.aggregate()</code>", "pairing with <code>ProcessWindowFunction</code>", "evictors force full buffering", "<code>windowAll</code> runs at parallelism 1"],
        how: ["Run the same window as apply(), reduce() and aggregate() and compare state size in a harness", "Read how WindowOperatorBuilder picks the state descriptor"],
        read: [["docs/dev/datastream/operators/windows/", "window functions, incremental aggregation and ProcessWindowFunction"]],
        code: [[DS + "WindowedStream.java — reduce(), aggregate(), process(), apply()", "the public window function overloads"],
               [WO + "WindowOperatorBuilder.java — reduce(), aggregate(), buildEvictingWindowOperator()", "ReducingState or AggregatingState named window-contents, or a ListState when an evictor is set"],
               [WO + "functions/InternalSingleValueProcessWindowFunction.java — process()", "the single pre-aggregated value handed to the user function"],
               [WO + "functions/InternalIterableProcessWindowFunction.java — process()", "the buffered-elements path"],
               [DS + "AllWindowedStream.java — AllWindowedStream()", "the non-keyed window and its forced parallelism"]] },
      { t: "Global and count windows",
        pts: ["<code>GlobalWindows</code> and <code>NeverTrigger</code>", "<code>countWindow</code> as trigger plus evictor", "<code>CountTrigger</code> and <code>PurgingTrigger</code>", "FIRE vs FIRE_AND_PURGE", "count, time and delta evictors"],
        how: ["Rebuild <code>countWindow(size, slide)</code> by hand from GlobalWindows, a trigger and an evictor", "Write a custom trigger against the trigger test harness"],
        read: [["docs/dev/datastream/operators/windows/", "global windows, triggers and evictors"]],
        code: [[W + "assigners/GlobalWindows.java — create(), createWithEndOfStreamTrigger(), NeverTrigger", "one window per key that only a custom trigger can fire"],
               [DS + "KeyedStream.java — countWindow()", "count windows are GlobalWindows plus CountTrigger and CountEvictor"],
               [W + "triggers/CountTrigger.java — onElement(), clear()", "a count kept in ReducingState named count"],
               [W + "triggers/PurgingTrigger.java — onElement(), onEventTime()", "turns FIRE into FIRE_AND_PURGE"],
               [W + "evictors/CountEvictor.java — evictBefore(), evict()", "how an evictor trims the buffered pane"],
               [WS + "triggers/DeltaTrigger.java — onElement()", "a data-driven trigger with its own state"]] },
      { t: "Session windows",
        pts: ["event and processing-time sessions", "dynamic gaps via a gap extractor", "<code>MergingWindowAssigner</code> and <code>mergeWindows()</code>", "<code>MergingWindowSet</code> and state windows", "SQL SESSION window TVF"],
        how: ["Feed out-of-order elements into a session window harness and draw each merge", "Compare DataStream sessions with the SQL SESSION TVF on the same data"],
        read: [["docs/dev/datastream/operators/windows/", "session windows, dynamic gaps and merging"], ["docs/sql/reference/queries/window-tvf/", "the SESSION window TVF and its PARTITION BY"]],
        code: [[WS + "assigners/EventTimeSessionWindows.java — assignWindows(), mergeWindows(), withDynamicGap()", "one TimeWindow per element, merged afterwards"],
               [WS + "assigners/DynamicEventTimeSessionWindows.java — assignWindows()", "the per-element gap from SessionWindowTimeGapExtractor"],
               [W + "assigners/MergingWindowAssigner.java — mergeWindows(), MergeCallback", "the merge contract"],
               [W + "windows/TimeWindow.java — mergeWindows(), intersects(), cover()", "sort then merge overlapping windows"],
               [WO + "MergingWindowSet.java — addWindow(), getStateWindow(), persist()", "window to state-window mapping kept in merging-window-set"],
               [TR + "operators/window/tvf/unslicing/UnsliceAssigners.java — session()", "how the SQL SESSION TVF runs without slicing"]] },
    ],
    ex: [
      ["drill", "Which state holds a reduce window", "Build <code>window(...).reduce(f)</code> and <code>window(...).evictor(CountEvictor.of(3)).reduce(f)</code> in a harness. Print the state descriptor type of window-contents for each and point to the branch in <code>WindowOperatorBuilder.reduce()</code> that chose it."],
      ["drill", "aggregate() with a ProcessWindowFunction", "Use <code>aggregate(new AvgAgg(), new TagWithWindow())</code> on a tumbling window and send 1000 elements to one key. Assert the iterable passed to <code>process()</code> has exactly one element and name the internal wrapper class that guarantees it."],
      ["drill", "State size: apply vs aggregate", "Run the same 10,000-element tumbling window once with <code>apply()</code> and once with <code>aggregate()</code> on RocksDB in a harness and compare the bytes of keyed state before the window fires. Explain the ratio from the descriptors used."],
      ["drill", "windowAll parallelism", "Set job parallelism 8 and add <code>windowAll(TumblingEventTimeWindows.of(Duration.ofSeconds(1)))</code>. Read the operator parallelism in the JobGraph and try <code>setParallelism(4)</code> on it; record the exception and where it is thrown."],
      ["drill", "GlobalWindows never fires alone", "Put <code>window(GlobalWindows.create())</code> with no custom trigger on a bounded stream. Predict the output, run it, then switch to <code>createWithEndOfStreamTrigger()</code> and record what changes and which trigger method made it fire."],
      ["drill", "Rebuild countWindow(5, 2)", "Write the equivalent of <code>countWindow(5, 2)</code> using <code>GlobalWindows</code>, a trigger and an evictor, then assert both produce identical output for 1..12. Copy the expression from <code>KeyedStream.countWindow()</code> to prove you matched it."],
      ["drill", "FIRE vs FIRE_AND_PURGE", "Wrap <code>CountTrigger.of(3)</code> in <code>PurgingTrigger</code> and not, over 9 elements with a sum reduce. Write the two output sequences and show which <code>TriggerResult</code> each returns from <code>onElement()</code>."],
      ["drill", "Session gap merge with a late bridge", "With <code>EventTimeSessionWindows.withGap(10s)</code>, send t=0, t=30, then t=15. Draw the windows before and after the third element and show which state window survives in <code>MergingWindowSet.addWindow()</code>."],
      ["drill", "Dynamic gap per element", "Use <code>withDynamicGap()</code> where the gap is a field of the element. Send elements with gaps 5s and 20s and predict the session boundaries, then assert them in a harness."],
      ["drill", "SQL SESSION TVF", "Run <code>SESSION(TABLE clicks PARTITION BY user_id, DESCRIPTOR(ts), INTERVAL '5' MINUTES)</code> on a small dataset and compare its window_start and window_end with the DataStream session result. Name the operator the plan uses."],
      ["warm", "A custom early-firing trigger", "Write a trigger that fires every 100 elements and at the watermark, purging only at the end, and test it with <code>TriggerTestHarness</code>. Assert the exact fire sequence for 250 elements followed by a watermark past the window end."],
      ["deep", "Sessions across a restore", "Snapshot a session-window harness mid-merge, restore it at a different parallelism and continue feeding elements that bridge two sessions. Show that <code>MergingWindowSet</code> restores from merging-window-set and that the merged result is identical to an uninterrupted run."],
    ],
    check: [
      "In <code>WindowOperatorBuilder.reduce()</code>, what state does the window use when an evictor is set, and why can it not pre-aggregate?",
      "In <code>MergingWindowSet</code>, why is the state window kept separate from the visible merged window, and what does <code>mergePartitionedState()</code> do on a merge?",
    ],
  },

  "04": {
    sub: [
      { t: "Reducing and aggregating state",
        pts: ["<code>ReducingState</code> with a ReduceFunction", "<code>AggregatingState</code> with an accumulator", "read-modify-write on RocksDB", "namespace merging for windows"],
        how: ["Implement a running average three ways: ValueState, ReducingState and AggregatingState", "Compare the heap and RocksDB <code>add()</code> paths"],
        read: [["docs/dev/datastream/fault-tolerance/state/", "the keyed state primitives incl. reducing and aggregating"]],
        code: [["flink-core/src/main/java/org/apache/flink/api/common/state/ReducingStateDescriptor.java — getReduceFunction()", "the reducer travels with the descriptor"],
               ["flink-core/src/main/java/org/apache/flink/api/common/state/AggregatingStateDescriptor.java — getAggregateFunction()", "IN, ACC and OUT types"],
               ["flink-runtime/src/main/java/org/apache/flink/runtime/state/heap/HeapAggregatingState.java — add(), get(), AggregateTransformation", "a transform in place on the state table"],
               ["flink-state-backends/flink-statebackend-rocksdb/src/main/java/org/apache/flink/state/rocksdb/RocksDBReducingState.java — add(), mergeNamespaces()", "get, reduce, serialize, put on every add"],
               ["flink-core-api/src/main/java/org/apache/flink/api/common/state/v2/AggregatingState.java", "the async State V2 form"]] },
    ],
    ex: [
      ["drill", "What get() returns", "Register an <code>AggregatingState&lt;Long, Tuple2&lt;Long,Long&gt;, Double&gt;</code> for an average and add 2, 4, 9. Predict <code>get()</code> and the stored accumulator, then read the stored type from the descriptor's serializer to show the accumulator, not the output, is persisted."],
      ["drill", "Cost of add() on RocksDB", "Count RocksDB gets and puts for 1000 <code>ReducingState.add()</code> calls versus 1000 <code>ListState.add()</code> calls with the native statistics enabled. Explain the difference from <code>RocksDBReducingState.add()</code>."],
      ["drill", "Reducing state and TTL", "Enable TTL on a <code>ReducingState</code>, add values across the TTL boundary and call <code>get()</code>. Record whether the old partial sum survives and find the TTL wrapper class that decided it."],
      ["deep", "Merge namespaces by hand", "Write a harness test that adds to an <code>AggregatingState</code> in namespaces A and B and then calls <code>mergeNamespaces(A, [B])</code> through the internal state API. Assert the merged accumulator and show that this is the call session windows rely on."],
    ],
    check: ["Why can a <code>ReducingState.add()</code> on RocksDB not use the merge operator the way <code>ListState.add()</code> does?"],
  },

  "07": {
    pts: { 3: ["KeyedPartitionStream, NonKeyedPartitionStream, BroadcastStream, GlobalStream"], 4: ["PyFlink DataStream API", "Python async I/O"] },
    sub: [
      { t: "RowData internal format",
        pts: ["<code>RowData</code> and <code>GenericRowData</code>", "<code>BinaryRowData</code> null bits and RowKind header", "fixed-length and variable-length parts", "<code>BinaryStringData</code> and segments", "<code>LogicalType</code> vs <code>DataType</code>"],
        how: ["Write a BinaryRowData with BinaryRowWriter and hex-dump its segment", "Map every SQL type to its internal data class"],
        read: [["docs/sql/reference/data-types/", "logical types and their internal conversion classes"], ["docs/dev/table/data_stream_api/", "where external rows become RowData"]],
        code: [[BIN + "BinaryRowData.java — calculateBitSetWidthInBytes(), calculateFixPartSizeInBytes(), isInFixedLengthPart(), getRowKind()", "the 8-bit header, null bits and 8 bytes per field"],
               ["flink-table/flink-table-type-utils/src/main/java/org/apache/flink/table/data/writer/BinaryRowWriter.java — writeString(), complete()", "how variable-length values land after the fixed part"],
               [BIN + "BinaryStringData.java — fromString(), toString()", "UTF-8 bytes over memory segments"],
               [BIN + "BinarySegmentUtils.java — bitGet(), copyToBytes()", "reads that can span segments"],
               ["flink-table/flink-table-type-utils/src/main/java/org/apache/flink/table/runtime/typeutils/BinaryRowDataSerializer.java — serialize(), toBinaryRow()", "the serializer used for network and state"],
               ["flink-table/flink-table-common/src/main/java/org/apache/flink/table/types/logical/LogicalTypeRoot.java", "the type roots behind every DataType"]] },
    ],
    ex: [
      ["drill", "Size of a BinaryRowData", "Compute by hand the fixed-part size of a row of arity 3 and of arity 57 using <code>calculateFixPartSizeInBytes()</code>. Then build both with <code>BinaryRowWriter</code> and assert <code>getSizeInBytes()</code> for rows with no variable-length fields."],
      ["drill", "Where RowKind lives", "Create a <code>BinaryRowData</code>, set <code>RowKind.UPDATE_BEFORE</code> and dump the first byte of the segment. Show which bits are the header and which are null bits by setting field 0 to null and dumping again."],
      ["drill", "Short strings stay inline", "Write a 5-byte and a 20-byte string into a BinaryRowData and dump the fixed slot for each. Explain the difference using the string writing code in <code>AbstractBinaryWriter</code>."],
      ["drill", "Generic vs binary in a plan", "Print the class of each row a generated <code>Calc</code> receives and emits in a small SQL job by adding a debug UDF that logs <code>getClass()</code> of its row argument. Record where GenericRowData and BinaryRowData appear."],
      ["deep", "A hand-written RowData comparator", "Write a comparator over two <code>BinaryRowData</code> instances that compares an INT and a STRING field directly on the memory segments, without converting to Java objects. Benchmark it with JMH against a comparator that calls <code>getString().toString()</code>."],
      ["drill", "Which V2 stream do you get", "In DataStream V2, call <code>keyBy</code>, <code>shuffle</code>, <code>global</code> and <code>broadcast</code> on a NonKeyedPartitionStream and record the returned interface for each. Then try to apply a two-input non-broadcast function to a GlobalStream and a KeyedPartitionStream and record what the API allows."],
    ],
    check: ["In <code>BinaryRowData</code>, why is the null bit for field i at bit <code>i + HEADER_SIZE_IN_BITS</code>, and what occupies the first 8 bits?"],
  },

  "08": {
    pts: { 2: ["sub-plan reuse across multiple sinks"] },
    ex: [
      ["drill", "One source, two sinks", "Add two INSERT statements reading the same table into one <code>StatementSet</code> and run <code>explain()</code> with and without <code>table.optimizer.reuse-sub-plan-enabled</code>. Count the source scans in each plan and name the class in <code>SubplanReuser.scala</code> that merged them."],
    ],
  },

  "09": {
    pts: { 1: ["GROUPING SETS, ROLLUP and CUBE via Expand"], 2: ["processing-time temporal join", "delta joins", "UNNEST and lateral table joins"], 3: ["window Top-N and window dedup"], 4: ["<code>within()</code> and timed-out partial matches"] },
    ex: [
      ["drill", "GROUPING SETS become Expand", "Run <code>EXPLAIN</code> on a <code>GROUP BY CUBE(a, b)</code> query and find the Expand node. Count the rows it emits per input row and point to the rule <code>DecomposeGroupingSetsRule</code> that introduced it."],
      ["drill", "Window Top-N keeps no retractions", "Run a window Top-N (<code>ROW_NUMBER() OVER (PARTITION BY window_start, window_end ...)</code>) and a plain Top-N on the same data. Compare the changelog modes in <code>EXPLAIN CHANGELOG_MODE</code> and name the runtime processor in <code>operators/rank/window</code>."],
      ["drill", "Processing-time temporal join", "Join against a versioned table with <code>FOR SYSTEM_TIME AS OF o.proc_time</code>, update the right side and send left rows. Record which version each left row sees and find the state the <code>TemporalProcessTimeJoinOperator</code> keeps for the right side."],
      ["drill", "UNNEST is a correlate", "Run <code>SELECT o.id, t.item FROM orders o CROSS JOIN UNNEST(o.items) AS t(item)</code> through <code>EXPLAIN</code>. Name the plan node it becomes and the rule <code>UncollectToTableFunctionScanRule</code> that rewrote it."],
      ["warm", "When a delta join is chosen", "Read <code>DeltaJoinUtil</code> and list the conditions for a delta join, then set <code>table.optimizer.delta-join.strategy</code> and run <code>EXPLAIN</code> on a join that meets them and one that does not. Record which plan contains <code>StreamPhysicalDeltaJoin</code> and why the other was rejected."],
      ["drill", "CEP within() timeouts", "Write a pattern <code>begin(\"a\").next(\"b\").within(Duration.ofSeconds(5))</code> with a <code>TimedOutPartialMatchHandler</code>. Feed a then no b and advance the watermark; assert the timed-out match and find where <code>CepOperator</code> prunes it."],
    ],
    check: ["What does a delta join avoid keeping in state compared with a regular streaming join, and what must the source support for it?"],
  },

  "10": {
    pts: { 2: ["<code>StreamConfig</code> serialized into each vertex"] },
    ex: [
      ["drill", "Read a vertex's StreamConfig", "Build a JobGraph for a two-operator chain and wrap each vertex's configuration in <code>new StreamConfig(vertex.getConfiguration())</code>. Print the chained operator count, the head operator name and the state key serializer, and name the method in <code>StreamingJobGraphGenerator</code> that wrote them."],
    ],
  },

  "11": {
    pts: { 1: ["JobResultStore and dirty results"] },
    ex: [
      ["drill", "Dirty then clean", "Run a job to completion with file-based HA and list the job result store directory before and after cleanup. Explain the dirty and clean entries from <code>FileSystemJobResultStore</code> and what a restarted Dispatcher does with a dirty one."],
    ],
  },

  "13": {
    pts: { 0: ["buffer timeout flushes", "latency markers"] },
    ex: [
      ["drill", "Buffer timeout vs latency", "Run a low-rate pipeline with <code>setBufferTimeout(-1)</code>, 0 and 100 ms and measure end-to-end latency per record. Explain the three results from the output flusher in <code>RecordWriter</code>."],
      ["drill", "Latency markers in metrics", "Enable <code>metrics.latency.interval</code> and read the latency histogram for a source-to-sink pair. State which time the marker measures and why it skips the time records wait in user functions."],
    ],
  },

  "16": {
    pts: { 0: ["max concurrent checkpoints and min pause", "subsuming older checkpoints"] },
    ex: [
      ["drill", "Who delays the next trigger", "Set <code>execution.checkpointing.min-pause</code> larger than the interval and log trigger times. Explain the gaps from <code>CheckpointRequestDecider.chooseRequestToExecute()</code>."],
      ["drill", "What subsuming discards", "With <code>execution.checkpointing.num-retained</code> set to 1, complete three checkpoints and list the checkpoint directory after each. Name the call in <code>CheckpointSubsumeHelper.subsume()</code> that discarded each older one."],
    ],
  },

  "17": {
    pts: { 1: ["bucket assigners and partition commit policies"], 3: ["watermark, partition and dynamic filtering push-down", "<code>FactoryUtil</code> SPI discovery"] },
    sub: [
      { t: "The Async Sink base",
        pts: ["buffered request entries", "batching by count, bytes and time", "rate limiting and congestion control", "flush before the barrier"],
        how: ["Build a toy async sink to an HTTP mock and watch the batches", "Read how Kinesis and DynamoDB sinks reuse it"],
        read: [["docs/connectors/datastream/kinesis/", "an Async Sink user with its batching options"], ["docs/connectors/datastream/dynamodb/", "another Async Sink user"]],
        code: [["flink-connectors/flink-connector-base/src/main/java/org/apache/flink/connector/base/sink/writer/AsyncSinkWriter.java — write(), flush(), submitRequestEntries(), snapshotState()", "buffering, in-flight requests and retries"],
               ["flink-connectors/flink-connector-base/src/main/java/org/apache/flink/connector/base/sink/AsyncSinkBase.java", "the knobs every async sink exposes"],
               ["flink-connectors/flink-connector-base/src/main/java/org/apache/flink/connector/base/sink/writer/strategy/CongestionControlRateLimitingStrategy.java — registerCompletedRequest(), shouldBlock()", "AIMD on in-flight messages"]] },
    ],
    ex: [
      ["drill", "Which bucket does a record land in", "Write a FileSink with <code>DateTimeBucketAssigner</code> in a fixed time zone and send records across an hour boundary. Predict the bucket directories and check them on disk."],
      ["drill", "Partition commit policy", "Write a partitioned filesystem SQL sink with <code>sink.partition-commit.policy.kind = 'success-file'</code> and a partition-time trigger. Record when the _SUCCESS file appears relative to the watermark and find the policy class that wrote it."],
      ["drill", "Is the watermark pushed down", "Run <code>EXPLAIN</code> on a Kafka table with a WATERMARK clause and find the watermark inside the source scan. Name the rule <code>PushWatermarkIntoTableSourceScanRule</code> and the interface the source implements."],
      ["drill", "How a connector is found", "Put a typo in <code>'connector' = 'kafkaa'</code> and copy the error. Find the method in <code>FactoryUtil</code> that lists the available identifiers and the service file it reads."],
      ["warm", "A toy async sink", "Subclass <code>AsyncSinkWriter</code> to post batches to a local HTTP mock, set max batch size 10 and max buffered requests 50. Fail every third request and assert that all records arrive at least once after a checkpoint."],
    ],
    check: ["What does <code>AsyncSinkWriter</code> do with in-flight requests when a checkpoint barrier arrives, and which guarantee does that give?"],
  },

  "18": {
    pts: { 2: ["Canal and Maxwell CDC JSON", "ORC and raw formats"] },
    sub: [
      { t: "Externalized connectors",
        pts: ["connectors in their own repos", "Elasticsearch and OpenSearch sinks", "Kinesis, DynamoDB and MongoDB", "Pulsar and HBase"],
        how: ["Check each connector's own release against your Flink version before using it", "Read one externalized connector's sink end to end"],
        read: [["docs/connectors/table/elasticsearch/", "upsert and append sinks with document ids"], ["docs/connectors/table/opensearch/", "the OpenSearch variant"], ["docs/connectors/datastream/pulsar/", "Pulsar source and sink"], ["docs/connectors/table/hbase/", "HBase lookup and sink"], ["docs/connectors/datastream/mongodb/", "MongoDB source and sink"]],
        code: [["flink-formats/flink-json/src/main/java/org/apache/flink/formats/json/canal/CanalJsonDeserializationSchema.java — deserialize()", "a CDC envelope turned into RowKinds"],
               ["flink-table/flink-table-runtime/src/main/java/org/apache/flink/formats/raw/RawFormatFactory.java — createDecodingFormat()", "single-column raw bytes"],
               ["flink-formats/flink-orc/src/main/java/org/apache/flink/orc/OrcColumnarRowInputFormat.java", "vectorized ORC reads"]] },
    ],
    ex: [
      ["drill", "Document id from a primary key", "Declare an Elasticsearch table with and without a primary key and record the write mode each uses from the connector docs. Insert updates and confirm the document count in the index."],
      ["drill", "Canal vs Debezium envelopes", "Feed the same update as a Canal JSON and a Debezium JSON message to two tables and print the changelog. Point to the field each format reads to decide UPDATE_BEFORE and UPDATE_AFTER."],
      ["drill", "Which connector version fits", "For Flink 2.3, find the matching release of the Kafka, Elasticsearch and JDBC connectors on Maven Central. Record the version naming scheme and what happens when you put a 1.x connector on a 2.3 classpath."],
      ["warm", "Raw format pipeline", "Read a Kafka topic with <code>'format' = 'raw'</code> into a single BYTES column and parse it with a UDF. Compare throughput with the JSON format on the same messages."],
    ],
  },

  "19": {
    pts: { 0: ["typed <code>ConfigOption</code> and fallback keys"] },
    ex: [
      ["drill", "Fallback and deprecated keys", "Pick a <code>ConfigOption</code> with fallback keys, set only the old key in config.yaml and read the value. Find <code>withFallbackKeys()</code> or <code>withDeprecatedKeys()</code> on it and record the log line Flink prints."],
    ],
  },

  "21": {
    pts: { 2: ["OpenTelemetry metrics and events"] },
    ex: [
      ["drill", "Metrics over OpenTelemetry", "Configure the OpenTelemetry metric reporter from <code>flink-metrics-otel</code> against a local collector and find one counter and one gauge in its output. Record how <code>OpenTelemetryMetricAdapter</code> names and types them."],
    ],
  },

  "22": {
    pts: { 0: ["stop-with-savepoint and <code>--drain</code>"] },
    ex: [
      ["drill", "Stop with and without drain", "Stop a windowed job with <code>flink stop</code> and with <code>flink stop --drain</code>, then restore each savepoint. Record which one emitted the open windows and why the drained savepoint is unsafe to resume."],
    ],
  },

  "24": {
    pts: { 3: ["blocklist for slow nodes"] },
    sub: [
      { t: "Batch join strategies",
        pts: ["broadcast and shuffle hash joins", "sort-merge and nested-loop joins", "join hints and broadcast threshold", "dynamic partition pruning", "runtime filters"],
        how: ["Force each join strategy with a hint and compare plans and run times", "Watch DPP shrink a partitioned scan"],
        read: [["docs/sql/reference/queries/hints/", "BROADCAST, SHUFFLE_HASH, SHUFFLE_MERGE and NEST_LOOP"], ["docs/dev/table/tuning/", "batch tuning options"], ["docs/sql/reference/queries/joins/", "join semantics"]],
        code: [[TP + "java/org/apache/flink/table/planner/hint/JoinStrategy.java", "the hint names and which joins they apply to"],
               [TP + "scala/org/apache/flink/table/planner/plan/rules/physical/batch/BatchPhysicalJoinRuleBase.scala — checkBroadcast(), checkJoinStrategyValid(), getFirstValidJoinHint()", "broadcast threshold and build side"],
               [TR + "operators/join/HashJoinOperator.java — processElement1(), endInput()", "build then probe over BinaryHashTable"],
               [TR + "operators/join/SortMergeJoinOperator.java — processElement1(), endInput()", "sort both sides then merge"],
               [TP + "java/org/apache/flink/table/planner/plan/optimize/program/FlinkDynamicPartitionPruningProgram.java — optimize()", "where DPP is added to the plan"],
               [TP + "java/org/apache/flink/table/planner/plan/nodes/exec/batch/runtimefilter/BatchExecRuntimeFilter.java", "the probe-side filter"]] },
      { t: "Hash and sort operators",
        pts: ["<code>BinaryHashTable</code> and spilling", "<code>BinaryExternalSorter</code>", "hash vs sort aggregation"],
        how: ["Shrink managed memory until the hash table spills and read the spill metrics"],
        read: [["docs/dev/table/tuning/", "batch operator memory and options"]],
        code: [[TR + "hashtable/BinaryHashTable.java — putBuildRow(), tryProbe(), spillPartition()", "hybrid hash join partitions in managed memory"],
               [TR + "operators/sort/BinaryExternalSorter.java — write(), getIterator()", "sort, spill and merge threads"],
               [TP + "scala/org/apache/flink/table/planner/codegen/agg/batch/HashAggCodeGenerator.scala", "generated hash aggregation with fallback to sort"]] },
    ],
    ex: [
      ["drill", "Broadcast threshold", "Join a 500 KB table with a large one, then set <code>table.optimizer.join.broadcast-threshold</code> below and above its size. Record which physical join <code>EXPLAIN</code> shows each time."],
      ["drill", "A hint the planner ignores", "Put <code>/*+ BROADCAST(big) */</code> on a full outer join and run <code>EXPLAIN</code>. Record the chosen strategy and find in <code>BatchPhysicalJoinRuleBase.checkJoinStrategyValid()</code> why the hint was not valid for that join type."],
      ["drill", "Disable a strategy", "Set <code>table.exec.disabled-operators</code> to <code>HashJoin</code> and re-run a hash join query. Record the replacement strategy and its run time."],
      ["drill", "DPP prunes partitions", "Join a fact table partitioned by date with a filtered dimension table and run <code>EXPLAIN</code> with <code>table.optimizer.dynamic-filtering.enabled</code> on and off. Find the <code>DynamicFilteringDataCollector</code> node and count the partitions read in the web UI."],
      ["drill", "Runtime filter on", "Enable <code>table.optimizer.runtime-filter.enabled</code> and run a selective join. Find the local and global runtime filter builder nodes in the plan and record the probe-side row count before and after."],
      ["warm", "Make the hash table spill", "Run a shuffle hash join with low managed memory and find the spill in logs and metrics. Then raise memory until it stops spilling and plot run time against memory."],
      ["deep", "Choose the join yourself", "For three join pairs of different sizes and skew, predict the cheapest strategy, force each with hints and time them. Write down where your prediction was wrong and what <code>BatchPhysicalJoinRuleBase</code> would have picked."],
      ["drill", "Hash agg falls back to sort", "Run a GROUP BY with millions of distinct keys and low managed memory. Find in the generated code from <code>HashAggCodeGenerator</code> where it falls back to sort-based aggregation and confirm it in the logs."],
    ],
    check: [
      "When the hash table cannot fit the build side, what does <code>BinaryHashTable</code> do, and how does that differ from a sort-merge join under the same memory?",
      "How does dynamic partition pruning get the filtering values from the dimension side to the fact source at runtime?",
    ],
  },
};
