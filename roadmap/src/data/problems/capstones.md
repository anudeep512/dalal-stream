@@ capstone-c01 | A billion events a day on Kubernetes | C01
## The problem

One job on a laptop proves nothing about a platform. You have to choose sizes before you build, run for hours, survive failures, and show with numbers that no row was lost.

A billion a day is about 11,600 events per second on average. With a burst of 2 million per second, the peak is 170 times the average, so the peak decides the design.

## What goes in and comes out

| | |
| --- | --- |
| input | a Kafka topic with numbered events per key, from your own generator |
| job | one keyed aggregation with large state on RocksDB |
| output | an Iceberg table, committed once per checkpoint |
| proof | a checker that compares the numbers sent with the rows in the table |

## How to check it

For each key, the sequence numbers in Iceberg run from 1 to N without a gap or a repeat, after every kind of failure. "The job is green again" is not a check.

## Build these first

[Capacity calculator](capacity-calculator.html), [compose platform](compose-platform.html), [chaos harness](chaos-harness.html).

@@ capstone-c02 | A small Flink of your own | C02
## The problem

You know Flink's parts by name. Building an engine in another language shows which parts are essential, and which are there only because of Java.

## What you build

```
engine run job.toml --workers 3 --checkpoint-dir ./cp
engine run job.toml --workers 5 --restore ./cp/17
```

A job is: read numbered lines, map, key, sum per 10-second window, write.

## Example

| Input (key, time, value) | Output |
| --- | --- |
| a,1,5 | |
| a,12,1 | |
| a,9,4 | |
| end | (a, 0-10, 9), (a, 10-20, 1) |

## How to check it

A 30-line batch program computes the right answer. For thousands of seeds, the engine is killed at a random point and restored, perhaps with another number of workers. Its final output must equal the batch answer.

## Build these first

[Toy engine](toy-engine.html), [mini barrier handler](mini-barrier-handler.html), [credit-based channel](mini-credit-channel.html).

@@ capstone-c03 | State on an engine built for object storage | C03
## The problem

RocksDB wants a local disk. In the cloud, disks are small and cost money, while object storage is large and cheap, but slow for each request. Put Flink's keyed state on an engine made for it.

## What you build

`state.backend.type: com.you.SlateStateBackendFactory`, and everything behind it: keyed state, checkpoints, restore.

## The core idea

Every entry is stored under `key group | key | namespace`. So a checkpoint is a list of files the engine has anyway, and rescaling is reading a range of keys.

## How to check it

| Check | With |
| --- | --- |
| correct | a suite derived from `StateBackendTestBase` |
| incremental | a second checkpoint without changes uploads almost nothing |
| rescaling | 2 → 3 → 1 subtasks, with every key read once |
| useful | the same query on RocksDB and ForSt, with recovery times |

A file may only be deleted when no checkpoint needs it. Test this one with special care.

## Build these first

[Toy state backend](toy-state-backend.html), [_metadata dumper](metadata-dumper.html).

@@ capstone-c04 | Replay any failure from a seed | C04
## The problem

"It fails once in 500 runs" is the worst kind of bug. If time, threads and network all follow one random seed, then a failure is a number, and you can run it again under the debugger.

## What you build

```
sim --job bars --seed 8213            # runs, prints a hash of the trace
sim --job bars --seeds 1..10000       # searches
sim --shrink 8213                     # the smallest run that still fails
```

## How to check it

- The same seed gives the same trace hash, 100 times in a row. Until this holds, nothing else matters.
- Another seed gives another order of events.
- A planted bug, such as an acknowledgement before the state is written, is found and can be repeated.

Start with one operator in a harness, which has only one thread. A whole MiniCluster has dozens, and each one that you do not control ruins the promise. Keep a list of those you have not covered.

## Build these first

[Property-based harness](property-harness.html), [seeded fault simulator](seeded-fault-simulator.html).

@@ capstone-c05 | From a planner rule to a running operator | C05
## The problem

A rewrite in the optimizer is only half an improvement. Often the new plan needs an operator that does not exist yet. Go through all layers once: rule, node, code, state, upgrade.

## Example of a target

"The two latest orders for each customer, joined with the customer." The default plan ranks all orders, then joins. A combined operator needs to keep only two orders per customer, and no second copy for the join.

## What you build

| Layer | Piece |
| --- | --- |
| optimizer | a rule that matches the pattern |
| physical plan | a node, with its cost |
| exec plan | an `ExecNode` that can be written as JSON and read back |
| runtime | an operator with keyed state |

## How to check it

- On random inserts, updates and deletes, the new plan and the default plan give the same final table.
- Queries that look similar but do not fit keep their old plan.
- A savepoint of version 1 works with version 2.

## Build these first

[Planner rule](planner-rule.html), [top two](top2-aggregate.html), [harness tests](property-harness.html).

@@ capstone-c06 | A shuffle that outlives its TaskManagers | C06
## The problem

In a batch job, the output of a stage lies on the TaskManager's disk. The TaskManager must stay until everyone has read it, and if it dies, the work is done again. Put the output into object storage, and both problems are gone.

## What you build

A `ShuffleServiceFactory` with a `ShuffleMaster` on the JobManager and a `ShuffleEnvironment` on the TaskManagers.

## Example

Map stage with 100 tasks, reduce stage with 100 tasks:

| Way | Objects in storage |
| --- | --- |
| one for each pair | 10,000 |
| one per map task, plus an index | 100 + 100 |

## How to check it

- Kill every map TaskManager after its stage has finished. The job completes, and no map task runs twice.
- A partition that was only half written is never read.
- After the job, the bucket is empty, also when the job was cancelled.

## Build these first

[Toy sort-merge shuffle](sort-merge-shuffle.html).

@@ capstone-c07 | Look inside a savepoint | C07
## The problem

The checkpoint has grown from 2 to 40 GiB, and nobody knows why. The files hold the answer, but there is no tool that opens them without a running job.

## What you build

```
statex show  s3://cp/chk-812
statex size  s3://cp/chk-812 --by state
statex diff  s3://cp/chk-700 s3://cp/chk-812
```

## Example of a diff

```
operator bars          uid ok        +0.1 GiB
operator dedup         uid ok       +37.4 GiB   state "seen": no TTL
operator 9ab0...       only in the first
key group 96           holds 41 % of "seen"
```

## How to check it

Sizes per key group from your tool match a scan with the State Processor API. In incremental checkpoints, count shared files once, and say how much is really new.

## Build these first

[_metadata dumper](metadata-dumper.html), [state rewrite](state-rewrite.html).

@@ capstone-c08 | Put exactly-once on trial | C08
## The problem

The documentation says exactly-once. You are the auditor. Build a test that could prove it wrong, and run it until you believe the result.

## What you build

| Part | Job |
| --- | --- |
| workload | writes unique ids to the input topic, and keeps a list |
| job | Kafka → keyed counter → Kafka, in transactions |
| nemesis | kills, cuts the network, pauses |
| checker | reads the output as `read_committed` |

## Verdicts

| Output | Verdict |
| --- | --- |
| every id once | pass |
| an id is missing | loss |
| an id appears twice | duplicate |
| the job makes no progress after healing | stuck |

## How to check the checker

Run the same rig with `AT_LEAST_ONCE`. It has to find duplicates. Then pause the job for longer than the transaction timeout, and it has to find loss. A rig that never says "fail" is worthless.

## Build these first

[Exactly once, Kafka to Kafka](kafka-exactly-once-itcase.html), [chaos harness](chaos-harness.html).

@@ capstone-c09 | Exactly-once without transactions | C09
## The problem

Many stores have no transactions. All you get is "write this under that name", and sometimes "but only if it does not exist yet". Build exactly-once on top of that.

## What you build

A source and a sink for a store of your choice, for example a folder in S3:

```
data/epoch-17/writer-0.jsonl      written, but nobody reads it yet
commits/17.json                   lists the files. When it exists, epoch 17 is visible
```

## Three attacks to survive

| Attack | Defence |
| --- | --- |
| the commit is sent twice | the name `17.json` can exist only once |
| an old process wakes up and commits epoch 17 again with other files | a fencing number, which rises with each start |
| the job restarts from an older savepoint | decide what happens to epochs that are visible already |

The third has no perfect answer. Say what your connector does.

## How to check it

Readers see each record once, after kills at every step of the writer and the committer.

## Build these first

[Two-phase commit with crashes](two-phase-sink.html), [file log source](file-log-source.html).

@@ capstone-c10 | ForSt on S3 or RocksDB on disk? | C10
## The problem

With ForSt, state lives in object storage and the local disk is only a cache. Recovery is fast, but a cache miss takes milliseconds and not microseconds. When is it a good trade? Answer with measurements.

## What you build

One keyed operator in two versions, sync and async, a load generator, and scripts that run all combinations.

| | RocksDB, local | ForSt, S3 |
| --- | --- | --- |
| state fits into the cache | ? | ? |
| state is 10 times the cache | ? | ? |
| recovery after a kill | ? | ? |
| 4 → 8 subtasks | ? | ? |

Write down what you expect before you measure.

## How to check it

- Both versions give equal output for the same input.
- Each number is the median of at least 3 runs, with the spread.
- After recovery, measure how long it takes until the *old throughput* is back, and not only until the job is running.

## Build these first

[Async Greeks](async-greeks.html), [market benchmark](market-benchmark.html).

@@ capstone-c11 | When does the changelog backend win? | C11
## The problem

Incremental RocksDB checkpoints upload files whenever RocksDB compacts, so some checkpoints are suddenly slow. The changelog backend writes each change to a log at once, so checkpoints are short, but the data is written twice. Find out when it pays off.

## What you build

One job with three knobs: state size, updates per second, and the share of keys that change. Then a sweep that runs it with both backends.

## What to report

| | Incremental RocksDB | Changelog |
| --- | --- | --- |
| checkpoint time, p50 and p99 | | |
| bytes uploaded per hour | | |
| CPU | | |
| recovery time, and how much log was replayed | | |

The result is a small decision table: "if ..., use ...".

## How to check it

Run one cell twice on different days. If the two results differ more than the two backends do, your setup is not controlled well enough. Look for other load, warm-up and different compaction states.

## Build these first

[Capacity calculator](capacity-calculator.html), [JMH benchmark](jmh-benchmark.html) for the habit of reporting errors.

@@ capstone-c12 | Checkpoints under pressure | C12
## The problem

A slow sink fills all buffers, and the barrier waits behind them. Three settings help in different ways, and each has a price. Make the pressure adjustable, and measure all of them.

## The matrix

| Mode | Barrier | Saved in the checkpoint | Price |
| --- | --- | --- | --- |
| aligned | waits | state only | a long wait |
| aligned with timeout | waits, then overtakes | state, sometimes records | two cases to understand |
| unaligned | overtakes | state and records | larger checkpoints, slower restore |
| each of them with debloating | | | fewer records in flight, throughput can drop |

## Example of a prediction

8 MB are in flight in front of the slow operator, which processes 1 MB/s. An aligned checkpoint then takes about 8 s. With debloating to 1 s, about 1 MB is in flight, so about 1 s.

## How to check it

Compare each prediction with the measured time, and explain every one that is off by more than a factor of 2. For one checkpoint, follow the barrier through each channel by hand.

## Build these first

[Mini barrier handler](mini-barrier-handler.html), [toy unaligned barriers](toy-unaligned.html).

@@ capstone-c13 | Split hot keys automatically | C13
## The problem

[Salting](salted-aggregation.html) spreads all keys, also the thousands that do not need it, and you must know in advance that there is a hot one. Build a pair of operators that finds hot keys while running, and splits only those.

## What you build

```
partitioner ─▶ partial aggregate ─▶ keyBy(key) ─▶ merge
```

| Key | Goes to |
| --- | --- |
| normal | its one subtask |
| hot | the less loaded of 2 (or d) candidates |

## Example

Subtask loads are 900 and 300. The next record of a hot key whose candidates are these two goes to the second one.

## The hard moment

A key becomes hot at 10:07. Before that, all its parts were in one place, and now they are in two. Later it cools down. The merge step must be right in every phase, and after a restore with another parallelism.

## How to check it

The totals per key equal those of a plain `keyBy`, for random Zipf streams with crashes. Then compare the busiest subtask with the average.

## Build these first

[Salted aggregation](salted-aggregation.html), [key-group skew metric](key-group-skew-metric.html).

@@ capstone-c14 | Who is holding back the time? | C14
## The problem

No window fires. The watermark is stuck, and somewhere one channel among hundreds is to blame. Flink's UI shows a number per subtask, but not the reason.

## What you build

```
$ wmdoctor --job bars
window operator is at 11:59:57, 6 min behind
  held back by  subtask 2, channel 3
  comes from    source subtask 3, partition md.ticks-3
  reason        no records for 6 min, and idleness is not configured
```

## The reasons it must know

| Reason | Sign |
| --- | --- |
| idle partition | no records in, not marked idle |
| slow partition | records come, but with old times |
| alignment | the source has paused itself, because it was too far ahead |
| finished subtask | its last watermark is the maximum |

## How to check it

Cause each of these four on purpose, and also a healthy job. The tool must name the right one five times out of five, and say "nothing wrong" for the healthy job.

## Build these first

[Disorder meter](disorder-meter.html), [per-device watermarks](skew-watermarks.html).

@@ capstone-c15 | Find the bottleneck by yourself | C15
## The problem

An expert looks at the graph, finds the first busy operator after the backpressured ones, opens a flame graph and names the cause. Teach a program to do the same.

## Example

```
source   busy 5 %    backpressured 90 %
parse    busy 15 %   backpressured 80 %
enrich   busy 99 %   backpressured 0 %      <- here
sink     busy 20 %   idle 80 %
```

`enrich` is the bottleneck. Everything before it waits, everything after it is bored.

| What you see at the bottleneck | Cause |
| --- | --- |
| all subtasks at 99 % | the operator is slow. The flame graph says where |
| one at 99 %, the others at 20 % | skew |
| high GC time | memory |
| all subtasks waiting in a call to a database | external system |

## What you build

A program that reads the REST API and answers with the operator, the cause and the evidence.

## How to check it

Build jobs with a known fault, and keep some of them secret from yourself while you write the rules. Report how often the operator and the cause were right.

## Build these first

[Credit gauge](credit-gauge.html), [mini autoscaler](mini-autoscaler.html).

@@ capstone-c16 | Stop CEP from eating memory | C16
## The problem

The pattern "A, then B within a day" keeps every A until its B comes or the day is over. If B is rare and A is frequent, nearly the whole stream is stored.

## Example

1,000 events of type A per minute and key, no B: after a day, 1.44 million partial matches are waiting. With a cap of 100 per key, 100 are, and you must say which ones you keep and that others are lost.

## What you build

1. A smaller shared buffer for the same patterns, without any change in the results.
2. One new feature, for example `maxPartialMatches(100, KEEP_NEWEST)`.

## How to check it

- For part 1, old and new code give the same matches on random streams.
- For part 2, below the cap the results do not change. Above it, a counter shows how much was dropped.
- `NFATestHarness` tests are green, and an old savepoint can be restored.

## Build these first

[A small pattern matcher](mini-nfa.html).

@@ capstone-c17 | Where does my SQL query spend its time? | C17
## The problem

You wrote a query, and Flink runs a graph with other names. If it is slow, you do not know which line of the SQL to change. Join both worlds.

## Example output

```
Sink(bars)                      rows   120/s   busy  4 %
└ Rank(top 10)                  rows  9.8k/s   busy 71 %   state 3.1 GiB   <- here
  └ Join(symbol)                rows  9.8k/s   busy 22 %   state 1.2 GiB
    ├ Source(ticks)             rows  9.8k/s   busy  8 %
    └ Source(instruments)       rows    2/s    busy  0 %
```

## The difficulty

Several plan nodes run in one chain, and the busy time belongs to the whole chain. Records per operator exist, but time per operator does not. Split it with an estimate, such as flame graph samples, and mark it as an estimate.

## How to check it

- The sums over the nodes equal the job's metrics.
- For Nexmark queries where you know the expensive part, the tool names it.
- A join without TTL is flagged.

## Build these first

[Backpressure analyzer](capstone-c15.html), [_metadata dumper](metadata-dumper.html).

@@ capstone-c18 | Migrate a savepoint from a recipe | C18
## The problem

[Rewriting state by hand](state-rewrite.html) means a new program for every change. Describe the change in a file instead, and let one tool carry it out and check it.

## Example

```yaml
from: s3://sp/bars-v1
to:   s3://sp/bars-v2
steps:
  - rename-uid:    { from: dedup, to: dedup-announcements }
  - drop-operator: { uid: old-metrics }
  - convert:       { uid: bars, state: volume, from: INT, to: BIGINT }
  - rekey:         { uid: quotes, from: token, to: symbol, using: tokens.csv }
```

## The hard case

`rekey`: a new key belongs to another key group, and so perhaps to another subtask. Two old keys can become the same new one, so you need a rule for merging.

## How to check it

1. A report per state: number of entries before and after, and samples.
2. A test start in a MiniCluster before the real one.
3. The new job, continued from the migrated savepoint, gives the same result as the new job run from the beginning.

## Build these first

[State rewrite](state-rewrite.html), [compatibility matrix](compatibility-matrix.html).

@@ capstone-c19 | Checkpoints that nobody can change | C19
## The problem

A checkpoint contains customer data and lies in a bucket. Whoever can read the bucket can read the data. And if one byte changes, the job may crash hours later, or silently calculate with it.

## What you build

A Flink file system for its own scheme, `sealed://bucket/path`, which wraps another one. Flink itself does not notice.

## File format

| Part | Content |
| --- | --- |
| header | version, id of the main key, the file's own key in encrypted form |
| blocks | for example 64 KiB each, encrypted, each with its own check value |
| end | number of blocks, so that a file that was cut off is noticed |

RocksDB reads from the middle of files. That is why it is blocks, and not one long stream.

## How to check it

| Attack | Expected |
| --- | --- |
| flip one bit, anywhere | error with file and block |
| cut the file at a block border | error |
| swap two blocks | error |
| exchange two files | error |

Use a known library and a standard mode such as AES-GCM. Do not invent encryption. Then measure checkpoint time with and without it.

@@ capstone-c20 | The same job on fewer machines | C20
## The problem

By default, every slot can hold one subtask of every operator, and all slots are the same size. If one operator needs 8 GiB and the others need nothing, each slot has to be large. Find a better division.

## Example

| Group | Subtasks | CPU each | Memory each |
| --- | --- | --- | --- |
| source and parse | 4 | 0.5 | 1 GiB |
| window | 16 | 1.0 | 4 GiB |

Separate: 4 × 1 + 16 × 4 = 68 GiB. With default sharing there are 16 equal slots, sized for the largest: 16 × 5 = 80 GiB.

## What you build

A program that reads the job graph and measured metrics, prints a proposal with its reasons, and writes it as code or configuration.

## Limits to respect

- Two operators in different groups can no longer be in one chain or share memory, so more data goes over the network.
- Measure at the peak, and leave room.

## How to check it

Run the job with the old and the new setting at the same load. Throughput and p99 latency must be the same, and the number of TaskManagers lower. If not, the proposal is wrong, however good the calculation looks.

## Build these first

[Capacity calculator](capacity-calculator.html), [memory model](memory-model.html).

@@ capstone-c21 | When updates arrive in the wrong order | C21
## The problem

A changelog says `-old`, `+new`. If the two take different ways through the network and arrive as `+new`, `-old`, the sink deletes the row it should keep.

## Example

A row with id 1 moves from group A to group B. The sink's key is the id:

| Order at the sink | Table |
| --- | --- |
| `-(1, A)`, `+(1, B)` | (1, B), right |
| `+(1, B)`, `-(1, A)` | empty, wrong |

A delete must remove only the row it means, not whatever is stored under the key at the moment.

## What you build

1. A job that shows the error reliably, and not one time in a hundred.
2. A fix, and its cost in state. Compare with Flink's `SinkUpsertMaterializer`.
3. A way for late data: do not drop it, but correct the result with a retraction.

## How to check it

Shuffle the changelog as the network could: any order between different senders, but not within one. The final table must always equal a batch calculation.

## Build these first

[Bounded materializer](bounded-materializer.html), [change counter](change-counter.html).

@@ capstone-c22 | Exactly-once into ClickHouse | C22
## The problem

ClickHouse is fast with large batches and has no transactions across several inserts. But it can recognise a batch that it has already seen, if the batch is exactly the same. Use this.

## The idea

| Step | |
| --- | --- |
| the writer | collects a batch for a checkpoint |
| its name | `job-subtask-checkpoint-number` |
| commit | insert the batch with this name as its token |
| commit again | the same token, so nothing is added |

## Traps

- The repeated batch must hold the same rows in the same order.
- ClickHouse remembers only a limited number of tokens, for a limited time. How long can your job be down before a repeat is no longer recognised?
- Small batches cause many parts, and then errors. How many rows per insert do you need?

## How to check it

Kill the job between write and commit, and between commit and confirmation. `count()` and `uniqExact(id)` must both equal the number sent. Then stay down for longer than the memory for tokens lasts, and see what happens.

## Build these first

[Why a committer must be idempotent](idempotent-committer.html), [two-phase commit with crashes](two-phase-sink.html).

@@ capstone-c23 | A doctor for RocksDB | C23
## The problem

RocksDB has hundreds of options. The usual way is to copy settings from a blog. A better way: read what RocksDB says about itself, and change one thing for a reason.

## Example of advice

```
operator bars, subtask 3
  finding   writes stalled for 41 s in the last 10 min
  evidence  LOG: "Stalling writes because we have 20 level-0 files"
  cause     flushes come faster than compaction can work
  try       state.backend.rocksdb.thread.num: 4 (now 2)
  check     stall time should fall below 5 s
```

## What you build

A collector for metrics and `LOG` files, a set of rules, and a runner that applies a proposal to a test deployment and measures again.

## How to check it

A rule stays only if it helps on a job that it was not made for. Measure throughput, checkpoint time and disk use. Better reads often mean worse writes, so always report all three.

## Build these first

[RocksDB budget gauge](rocksdb-budget-gauge.html), [market benchmark](market-benchmark.html).

@@ capstone-c24 | An autoscaler that looks ahead | C24
## The problem

You have a [mini autoscaler](mini-autoscaler.html) and a [forecast](forecast-scaling.html). Now make them one policy inside the real autoscaler, and show on Kubernetes that it is better, and not merely different.

## What it must weigh

| Decision | Cost |
| --- | --- |
| scale up too late | lag |
| scale up for nothing | a restart and more machines |
| scale down too early | two restarts |

## Example

A restart takes 40 s. At 50,000 records per second, 2 million records wait after it. With 20,000 per second to spare, catching up takes 100 s. So scale at least 140 s before the load comes, and scale down only if the saving is worth that.

## How to check it

Run the default and your policy on the same recorded traffic: a normal day, a day with a burst nobody could foresee, and a day that is unlike the ones it learned from. Report minutes of lag above the limit, restarts and slot hours.

On the unforeseen burst, your policy must not be worse than the default.

@@ capstone-c25 | Upgrade without a gap | C25
## The problem

A normal upgrade stops the job, takes a savepoint and starts the new version. For a minute or more there is no output. If the new version is broken, it takes longer. Start the new one next to the old, compare, then switch.

## The course of an upgrade

| Step | Blue (old) | Green (new) | Users read |
| --- | --- | --- | --- |
| 1 check | runs | restored in a MiniCluster as a test | blue |
| 2 start | runs, savepoint S | starts from S | blue |
| 3 compare | writes to `out` | writes to `out.shadow` | blue |
| 4 switch at T | output up to T | output from T | both, joined at T |
| 5 end | stops | runs | green |

## The hard step

The switch. If blue stops at T and green begins at T, both must mean the same T: an event time or an offset, never the wall clock. Otherwise records are missing or doubled.

## How to check it

A numbered stream passes through three upgrades: a good one, one with incompatible state, and one that is stopped in step 3. Readers see every number once, and in the last two cases blue goes on as if nothing had happened.

## Build these first

[Compatibility matrix](compatibility-matrix.html), [golden database](golden-market-db.html).

@@ capstone-c26 | Enrichment that respects the service | C26
## The problem

You call a service as fast as it can answer. But you do not know how fast that is, and it changes: at night it can do more, and when it is ill, almost nothing. Find the limit while running, as TCP does.

## The rule (AIMD)

Success: a little more. Overload: half.

| Event | Calls allowed at once |
| --- | --- |
| start | 10 |
| 10 rounds without errors | 20 |
| answer 429, or a timeout | 10 |
| again | 5 |

## What you build

An async operator with a cache, retries with growing pauses, and this rule. The limit is per subtask, and the service sees the sum of all.

## How to check it

A mock service whose capacity follows a script: 100, then 20 for a minute, then 100 again.

- The number of allowed calls follows it, down within seconds and up within a minute.
- Every input gives exactly one output, also with TaskManagers killed.
- The retries do not keep the ill service from recovering.

## Build these first

[Ask a slow website politely](announcement-lookup.html), [HTTP budget](http-budget.html).

@@ capstone-c27 | Why is my Python UDF slow? | C27
## The problem

"Python is slow" is not an explanation. Is it the function itself, the way of the data to the Python process and back, or the conversion of each value? Take it apart.

## What you build

The same three functions, each written four times:

| | Java | Python, process | Python, thread | pandas |
| --- | --- | --- | --- | --- |
| trivial: `x + 1` | | | | |
| heavy: parse JSON | | | | |
| with state: count per key | | | | not available for all kinds |

The trivial function measures the way, and the heavy one the work.

## Example of an explanation

If `x + 1` runs at 2 million per second in Java and 200,000 in process mode, each record costs 5 µs instead of 0.5 µs. The function did not change, so 4.5 µs are overhead. Profiles on both sides show how they divide up.

Those numbers only show the calculation. Use your own.

## How to check it

For each cell: the median and spread of several runs, and a profile that accounts for most of the time. Then use your advice on another job, and see if it holds.

@@ capstone-c28 | Always know where the CPU goes | C28
## The problem

When a job gets slow, you attach a profiler, and by then it is fast again. Profile all TaskManagers all the time, at low cost, and look back later.

## What you build

Profiles from each TaskManager pod in Pyroscope or Parca, with the labels `job`, `operator` and `subtask`, so that you can ask:

- Which operator uses the most CPU in the whole cluster?
- What changed between version 41 and version 42?

## The difficulty

The profiler sees threads, not operators. The task thread's name contains both, for example `enrich -> Sink: db (3/8)#0`. RocksDB's compaction and the garbage collector have threads of their own, which belong to no operator. Show them as such.

## How to check it

- The cost: the same job with and without profiling, several runs each. State the difference with its error.
- Put a slow serializer into version 42. Someone who has not seen the change must find it from the profiles alone.

@@ capstone-c29 | Large state on machines that disappear | C29
## The problem

Spot machines cost a fraction of the price, and can be taken away after a short warning. With 500 GiB of state, each loss means loading everything again from S3. Make it cheap to lose a machine.

## Example

500 GiB over 10 TaskManagers, each loading at 200 MB/s:

| | One TaskManager is lost |
| --- | --- |
| without local recovery | all 10 load 50 GiB each: about 4.5 min |
| with it | nine have their data already, and one loads: also about 4.5 min |
| with it, and the volume moves to the new pod | nobody loads |

The second row surprises people: the slowest one decides.

## What you build

TaskManagers with stable names and volumes that stay, local recovery, and a handler that reacts to the warning, for example with a checkpoint.

## How to check it

End a machine every 20 minutes for some hours. Report the recovery time, the share of time with full throughput, and the cost compared with normal machines. A volume is bound to one zone, so test what happens when the new pod starts in another.

@@ capstone-c30 | Lose a whole region | C30
## The problem

The region is gone, and with it Kafka, Flink and the bucket. In a second region you have copies, but each is a little behind, and not by the same amount.

## Two numbers

| | Question | Example |
| --- | --- | --- |
| RPO | how much data can be missing? | the last 90 s |
| RTO | how long until it runs again? | 8 min |

## The hard parts

1. A checkpoint is many files. If the copy has only some of them, it is useless. Find the newest *complete* one.
2. The mirrored topic has other offsets. Offset 5,000,000 here may be 4,999,120 there. The offsets inside the checkpoint have to be translated.
3. The mirror may lack records that the checkpoint has already counted.
4. The old region comes back and still thinks that it is in charge.

## How to check it

A drill: stop region A without a warning, run the runbook, and measure both numbers. A numbered stream shows what is missing and what came twice. Then go back to A, which is usually harder.

## Build these first

[State rewrite](state-rewrite.html), [leader election](configmap-leader.html).

@@ capstone-c31 | Hundreds of tables into the lakehouse | C31
## The problem

Copying one table is a tutorial. With 300, some are huge, some change their columns while you copy them, and every checkpoint adds a small file for each.

## Example: a column is added during the snapshot

| Time | Source | Target must show |
| --- | --- | --- |
| 1 | rows (id, name) | (id, name) |
| 2 | `ALTER TABLE ADD city` | |
| 3 | new row with city | the new column, and `NULL` in old rows |

## Policy for changes

| Change | Action |
| --- | --- |
| add a column | apply it |
| `INT` → `BIGINT` | apply it |
| rename | can look like drop + add: decide |
| `TEXT` → `INT` | stop this table, tell someone, and go on with the others |

One bad table must not stop the other 299.

## How to check it

Compare source and target row by row at a common position in the change log, after `ALTER`s, restarts and backfills. Then count the files, and how long a commit takes.

## Build these first

[Read a table while it changes](mini-dblog.html).

@@ capstone-c32 | The same feature, online and offline | C32
## The problem

A model is trained with "number of orders in the last hour" from the warehouse, and in production it gets the number from Flink. If the two are not calculated in the same way, the model is wrong, and there is no error message.

## Example: no looking into the future

| Time | Event |
| --- | --- |
| 10:00 | order 1 |
| 10:20 | **prediction** |
| 10:30 | order 2 |

For the training row at 10:20, the feature is 1. A simple join with the final table gives 2, and the model learns from the future.

## What you build

One definition per feature, from which you make a streaming job for the online store and a batch job for training data with values *as of* each time.

## How to check it

Replay a day. For random keys and times, the value in the online store at that time equals the offline value. For late events, they differ for a good reason: online did not know them yet. Decide what training should see, and record it.

## Build these first

[Temporal join](temporal-join-ptf.html), [instrument join](instrument-join.html).

@@ capstone-c33 | Rules and order for many jobs | C33
## The problem

Fifty teams deploy to one cluster. Some forget the operator ids, others use half of the memory. And job B, which reads the topic of job A, has to be upgraded after A.

## What you build

1. **Policies** that refuse a bad deployment with a helpful message:

```
denied: bars-job
  - operator "Map" has no uid. State would be lost on the next change
  - checkpointing is off
  - 96 GiB requested, the team's limit is 64
```

2. **A graph of jobs** as a custom resource. It upgrades in order, each with a savepoint, and goes back when one fails.

The spec does not contain the job's operators, so think about how the first rule can be checked at all.

## Example

A → B → C. B fails. C has not been touched, B goes back to its savepoint. And A? It runs in the new version already. Whether it must go back too depends on whether its output has changed. Make it a setting.

## How to check it

Kill the operator in the middle of an upgrade. After its restart, it goes on, and starts nothing twice. After each failure, each job has a savepoint that works.

@@ capstone-c34 | Which column comes from where? | C34
## The problem

"Can we delete the column `segment`?" To answer, you need to know which columns of which tables are calculated from it, over several jobs.

## Example

```sql
INSERT INTO bars SELECT symbol, SUM(price * qty) / SUM(qty) AS vwap
FROM ticks WHERE segment = 'EQ' GROUP BY symbol
```

| Column | Values come from | Also depends on |
| --- | --- | --- |
| `bars.symbol` | `ticks.symbol` | `ticks.segment` |
| `bars.vwap` | `ticks.price`, `ticks.qty` | `ticks.segment`, `ticks.symbol` |

`segment` does not appear in the output, but it decides which rows do. Keep the two kinds apart.

## What you build

A listener that sends OpenLineage events to Marquez, with columns for SQL jobs and at least the datasets for DataStream jobs. If something is not known, it says "unknown" and does not guess.

## How to check it

Write down the right answer for 20 queries by hand first, with joins, windows and nested functions. Then report how many columns were right, wrong and unknown.

## Build these first

[OpenLineage listener](openlineage-listener.html).

@@ capstone-c35 | One SQL platform for many teams | C35
## The problem

Everyone wants to run a quick query. If all share one cluster, one bad query stops all others. If each has their own, most stand empty. Build something in between.

## What a team sees

```
POST /sessions        with a token for team "options"
→ sees the catalogs of "options" and "shared", at most 8 slots, at most 5 queries
```

## Expected

| Attempt | Result |
| --- | --- |
| read a table of another team | "table not found" |
| a sixth query | refused, with the reason, before it starts |
| a query that fills the heap | only this team's cluster is affected |
| `ADD JAR` with foreign code | decide: this runs in your cluster |

## What you build

A layer in front of the SQL Gateway for login and quotas, catalogs per team, and a rule for which query goes to which cluster.

## How to check it

20 teams with normal load, one of them with the worst queries you can think of. Compare the latency of the other 19 with and without it. And read the audit log: who ran what, and when?

@@ capstone-c36 | Nexmark, done properly | C36
## The problem

Everyone publishes benchmark numbers, and few can be repeated. Run Nexmark so carefully that someone else gets the same table.

## What you build

`sweep.yaml` → runs → one table, without a step by hand.

```yaml
queries:  [q4, q5, q8, q18]
backend:  [heap, rocksdb, forst]
checkpoint: [aligned, unaligned]
runs: 5
events: 1_000_000_000
```

That is 4 × 3 × 2 × 5 = 120 runs. At 20 minutes each, it is 40 hours of cluster time, so choose what you need.

## Rules

- The same machines, the same seed, and the first minutes left out.
- A restart of the cluster between runs, or a reason why not.
- For each cell: median, smallest and largest.

## How to check it

Run one configuration at the beginning and again at the end of the sweep. They must agree. Then choose one surprising result for each group of queries, and explain it with a profile or metrics.

## Build these first

[Market benchmark](market-benchmark.html), [regression gate](regression-gate.html).

@@ capstone-c37 | Dalal Stream, the whole platform | C37
## The problem

Every topic of this roadmap adds a piece. Here all pieces run together: from the exchange's feeds to a database that you can query, for a whole trading day, without gaps and without doubt.

## What goes in and comes out

| Family | From | To |
| --- | --- | --- |
| prices | `md.ticks`, `md.depth`, `md.index`, `md.preopen` | `bars_1m`, `bars_1d`, `quotes_latest`, `book_top`, `index_live`, `preopen_iep` |
| options | `md.optionchain` | `option_chain_live` |
| companies | `corp.*`, `ipo.status` | `announcements`, `corp_actions`, `insider_trades`, `ipo_subscription` |
| exchange | `stats.eod`, `surv.lists`, `reg.circulars`, `ref.*` | `eod_stats`, `participant_oi`, `surveillance` |

## Example of a check

A symbol that trades in every minute from 09:15 to 15:29 has 375 rows in `bars_1m`. One with fewer rows had minutes without a trade, or you lost data. Your check has to tell which.

## Order of work

1. [Bars](first-bars-job.html) with the [replayer](market-replayer.html).
2. [Exactly-once writes](sqlite-exactly-once.html) and the [kill harness](sqlite-kill-harness.html).
3. [Quotes](quotes-latest-sink.html), [books](imbalance-microprice.html), the [option chain](option-chain-job.html).
4. [Live feeds](kite-kafka-bridge.html) and the [pollers](exchange-poller-source.html).
5. [One command](compose-platform.html), [the schedule](daily-schedule.html), and [a day on which everything breaks](market-game-day.html).

@@ capstone-c38 | Orders that vanish before they trade | C38
## The problem

Somebody shows a very large buy order some levels below the best price, others follow, and the order disappears. This is called spoofing. From public data you can see the *pattern*, but never who it was or why.

## The pattern

1. A level grows by more than 10 times its usual size, at least 3 levels away from the best price.
2. It shrinks again within 5 seconds.
3. No trade took place at that price meanwhile.

## Example

| Time | Bid level 4 | Trades there | Result |
| --- | --- | --- | --- |
| 0 s | 500 | | |
| 1 s | 25,000 | none | candidate |
| 3 s | 600 | none | alert |
| 3 s | 600 | 24,000 traded | no alert: it was real |

A level is the sum of many orders. One large order and fifty small ones look the same here.

## What you build

The [book](fyers-tbt-book.html), a CEP rule on its changes, and rows in `alerts` with imbalance and microprice at that moment.

## How to check it

Label 50 cases by hand before you look at the rule's answer. Call the output "spoofing-like", in the code and in the dashboard. It is a reason to look closer, not proof against anyone.

@@ capstone-c39 | A live volatility surface | C39
## The problem

Single option prices say little. All of them together, turned into implied volatility, show what the market expects for each price and each date. Keep this picture up to date all day.

## The pipeline

```
option ticks ─▶ chain ─▶ forward ─▶ IV and Greeks ─▶ surface, max pain ─▶ SQLite
```

## Example: the forward

NIFTY options with 7 days left, rate 6.5 %, strike 24,000: call 187.62, put 157.73.

`F = K + e^(rT) × (C - P) = 24,000 + 1.00125 × 29.90 = 24,029.94`

So you do not need the index price. The options themselves say where they see it.

## Parts that you have

[IV solver](iv-solver.html), [Greeks pipeline](greeks-pipeline.html), [option chain](option-chain-job.html), [max pain](pcr-max-pain.html), [skew](iv-skew.html).

## How to check it

| Check | Limit |
| --- | --- |
| IV against a Python library | 1 % |
| age of each row in the session | 5 s |
| the surface for any past minute | can be queried |
| strikes where the solver found nothing | counted, with the reason |

An option that has not traded for an hour has an old price. Its IV together with the current index price is nonsense. Use bid and ask, or leave it out.

@@ capstone-c40 | Unusual trading before the news | C40
## The problem

If a stock trades at ten times its normal volume in the hour before good results are published, one may ask why. Find such cases as soon as the announcement arrives.

## Example

| | Volume 10:00 to 11:00 |
| --- | --- |
| the last 20 days in the same hour, average | 40,000 |
| standard deviation | 10,000 |
| today | 90,000 |

Score = (90,000 - 40,000) / 10,000 = 5. The announcement comes at 11:00, and the alert at 11:00 plus a few seconds.

Compare with the *same hour*, because the first and last hours are always busier.

## What you build

A job that keeps the last 60 minutes per symbol, and on an announcement looks **back**. The alert also carries the surveillance stage and insider trades of the last 30 days.

## How to check it

- Put a made-up case into a replay. It must be found.
- Count alerts per day. With thousands of symbols, some have a score of 5 by chance alone.
- Compare the ranking over a month with a published study.

An alert shows unusual volume, not wrongdoing. News may have been known already, or the whole sector moved. Word it that way.

## Build these first

[Merge filings](merge-filings.html), [reaction window](reaction-window.html).

@@ capstone-c41 | How will the IPO end? | C41
## The problem

Most large investors bid in the last hours. On day two an IPO can look like a failure and end 60 times subscribed. Predict the final number from the curve so far, and later the opening price.

## Example of a simple forecast

In past IPOs, 10 % of all QIB bids were in by the end of day two. Today QIB stands at 0.8×. Forecast: 0.8 / 0.10 = 8×.

It is crude, but it is your *baseline*. Any better model has to beat it.

## What you build

1. The [curves](ipo-change-events.html) per category.
2. A forecast at the end of day two, stored **before** the end is known.
3. On the listing day, the indicative price each minute, and a forecast of the opening price.

## How to check it

| | |
| --- | --- |
| error | forecast / actual, because 8 against 16 is as wrong as 32 against 16 |
| separate | main board and SME, and each category |
| fair | the model for an IPO uses only IPOs that ended before it |

Three months give only a few dozen IPOs. Report how many, and do not claim more than they can show. It is a forecasting exercise, not advice.

@@ capstone-c42 | History that corrects itself | C42
## The problem

After a split, all older prices have to be restated. If the exchange corrects the ratio, they have to be restated again, and only the right ones. Do it as a stream of retractions, so that every reader downstream follows along.

## Example

A stock with a bonus of 1:1, ex-date 10 December. Two days later it is corrected to 1:2 (one new share for two old ones):

| | Factor before the ex-date | Close on 9 Dec, raw 300 |
| --- | --- | --- |
| before | 1 | 300 |
| bonus 1:1 | 2 | 150 |
| corrected to 1:2 | 1.5 | 200 |

The correction gives `-U 150` and `+U 200` for each bar before the ex-date, and nothing for later bars or other symbols.

## What you build

A ledger of actions, a factor per symbol and date, and a view that joins bars with it. SQLite holds raw and adjusted values side by side.

## How to check it

- The number of `-U` equals the number of `+U`, and equals the number of affected bars.
- 20 symbols with known splits match another source to one paisa.
- One symbol with 5 years of minute bars has about 465,000 rows. What does a restatement do to the SQLite writer, and to the other sinks?

## Build these first

[Split-adjusted bars](split-adjusted-bars.html), [upsert actions](upsert-actions.html).

@@ capstone-c43 | Calculate NIFTY 50 yourself | C43
## The problem

The index is a formula. If you know the parts, you can compute it on each tick, and compare it with the official one. Where they differ, you learn something about your data.

## The formula

`index = Σ (price × free-float shares) / divisor`

## Example with two stocks

| | Price | Shares | Value |
| --- | --- | --- | --- |
| A | 100 | 10 | 1,000 |
| B | 200 | 5 | 1,000 |

With divisor 20, the index is 2,000 / 20 = 100. If A rises to 102, it is 2,020 / 20 = 101.

Now B is replaced by C, with price 50 and 30 shares, so value 1,500. The sum becomes 1,020 + 1,500 = 2,520. The index must not jump, so the new divisor is 2,520 / 101 = 24.95.

## What you build

A job with reference data as broadcast state that writes both values to `index_live` every second.

## How to check it

Report the difference in index points as a distribution, not only the average. Then find the causes: an old price of one stock, a changed number of shares, or a different moment of calculation. On a rebalancing day, the error must not jump.

@@ capstone-c44 | Which broker is the fastest? | C44
## The problem

Four brokers send the same market. One is faster, another leaves out updates. Measure it, and build one feed that is better than each of them.

## Example

The same change of INFY to 1500.05, exchange time 10:00:01:

| Broker | Received | Behind the first |
| --- | --- | --- |
| Kite | .412 | 22 ms |
| Dhan | .390 | first |
| Upstox | .431 | 41 ms |
| Angel | never, the next update already shows 1500.10 | conflated |

## The difficulty

When are two ticks "the same"? There is no common number. Price, quantity and exchange time in whole seconds can match by chance. Volume for the day helps, because it only rises. State your rule, and how often it is ambiguous.

## What you build

1. All feeds with one schema and the source's name, received on **one** machine with one clock.
2. The matcher, and statistics per broker in `job_metrics`.
3. `dv.ticks_best`: the first copy of each tick, and no tick twice.

## How to check it

Send one recorded feed four times through the [simulator](kite-simulator.html), with known delays and gaps. The report must show those. Then switch one feed off: the merged feed goes on.

Check each broker's terms before you connect, record or merge its feed.

@@ capstone-c45 | Who will be on the ban list tomorrow? | C45
## The problem

If the open positions in a stock exceed 95 % of its limit (MWPL), it goes on the F&O ban list, until they fall to 80 % or below. The list appears in the evening. With live open interest, you can know earlier.

## Example, limit 100 million shares

| Day | Open interest | Share | State |
| --- | --- | --- | --- |
| 1 | 93 M | 93 % | free, but close: warn |
| 2 | 96 M | 96 % | banned |
| 3 | 88 M | 88 % | still banned, as it is above 80 % |
| 4 | 79 M | 79 % | free |

On day 3 and on day 1 the share is similar, but the state is different. So the state has to be stored.

## What you build

Limits from the clearing files, open interest summed over all contracts of a stock, the share every minute, and a forecast for the evening.

Check the exact rule in the current circular. How the open interest is counted has changed in the past.

## How to check it

| | Is on the list | Is not |
| --- | --- | --- |
| predicted | right | false alarm |
| not predicted | missed | right |

Report precision and recall over two months. Compare with the simple rule "the same as yesterday", which is hard to beat.

## Build these first

[Ban list gate](ban-list-gate.html).

@@ capstone-c46 | What kind of day is it? | C46
## The problem

Prices rise. Do people open new positions, or close old bets against the market? Price and open interest together tell the difference.

## The labels

| Price | Open interest | Label |
| --- | --- | --- |
| up | up | long build-up |
| down | up | short build-up |
| up | down | short covering |
| down | down | long unwinding |

Example: NIFTY futures +0.8 %, open interest -3 %: short covering.

If both hardly move, there is no label. Set the limits before you look at the results.

## What you build

1. Three years of end-of-day data, loaded into the database and as state into the job.
2. One label per day.
3. During the day, a preliminary label every 5 minutes.

## How to check it

- State from the [State Processor API](bootstrap-state.html) equals the state from replaying everything.
- The question "does yesterday's label predict today's opening?" gets an honest answer: the hit rate, the number of days, and the rate you would get by always saying "up".

If the hit rate is no better than that, this is a valid result. Report it.

@@ capstone-c47 | One hundred times faster, with failures | C47
## The problem

If a run at 100× speed with crashes gives the same database as a quiet run at 1×, then your results do not depend on speed, timing or luck. That is the strongest test this platform has.

## What can break it

| Cause | Why the result changes |
| --- | --- |
| processing-time timers | 200 ms of real time are 20 s of market time at 100× |
| `now()` in a query | another value in each run |
| order between partitions | not fixed, unless event time decides |
| first or last by arrival | two ticks with the same time |

## Example

At 1×, a tick 1 second late is on time for a 2-second bound. At 100× it still is, because lateness is measured in event time. But an idleness timeout of 30 s is 50 *minutes* of market time at 100×.

## What you build

One script: replay at a given speed, a plan of kills from a seed, and a comparison by table.

## How to check it

1. Two runs at 10× without kills are equal. Start here.
2. 50× with kills of TaskManager, JobManager and sink.
3. Raise the speed until lag grows. Name the operator that is the limit, with its busy time.

## Build these first

[Replayer](market-replayer.html), [kill harness](sqlite-kill-harness.html), [fault simulator](seeded-fault-simulator.html).

@@ capstone-c48 | Which news moves prices? | C48
## The problem

Two halves: a model gives each announcement a label, and a study measures what prices did afterwards. The second is only as good as the first.

## Example of the result

| Label | n | Average abnormal return after 30 min | Standard error |
| --- | --- | --- | --- |
| order win | 140 | +0.6 % | 0.2 % |
| resignation | 85 | -0.1 % | 0.3 % |

These numbers are invented. They show the form: for the second row, the error is larger than the effect, so you cannot say anything.

## Parts that you have

[Classify with a model](classify-announcements.html), [cache the calls](llm-cache.html), [merge filings](merge-filings.html), [event study](event-study.html).

## What is new here

1. **The model is down for 10 minutes.** Every announcement gets its label later. None is lost, and none is labelled twice.
2. **Confidence**: a model that says "90 % sure" is not right in 90 % of cases. Check that on your labelled rows.
3. The time that counts is when the filing became public, not when you received it.

## How to check it

Label 100 announcements by hand, without seeing the model's answer. Report the agreement per label. Then compute the study twice, with your labels and with the model's, on these 100.

@@ capstone-c49 | A broker source without Kafka | C49
## The problem

The [simple version](broker-socket-source.html) had fixed splits. A real one must share many instruments among several readers, keep to the broker's limits, and move the work when a reader dies.

## Example

500 tokens, at most 100 per connection, 2 readers:

| | Reader 0 | Reader 1 |
| --- | --- | --- |
| start | shards 0, 2, 4 | shards 1, 3 |
| reader 1 dies | shards 0, 2, 4 | (restarting) |
| it is back | shards 0, 2, 4 | shards 1, 3 |

Between the last two rows, 200 tokens have no connection. How long that lasts is the number you want to make small.

## The honest part

A socket cannot repeat the past. After a failure, state is exact for the ticks that were *received*, and some were never received. Write the guarantee as one precise sentence.

## What you build

Enumerator, reader, split and serializers, reconnect with new subscriptions, and metrics for gaps: how many, how long, which tokens.

## How to check it

- After each failure, the set of subscribed tokens is complete again, and no token is on two connections.
- Against the [simulator](kite-simulator.html): received + reported missing = sent.
- Latency compared with the way through Kafka.

@@ capstone-c50 | SQLite for Flink, given back | C50
## The problem

You have an [exactly-once sink](sqlite-exactly-once.html) and a [dialect](sqlite-dialect.html) that work for you. Make them good enough for strangers, and offer the dialect to the Flink project.

## What changes for strangers

| For you | For everyone |
| --- | --- |
| your tables | any table, any key, reserved words as names |
| your types | each Flink type is supported, or refused with a clear message |
| you know about parallelism 1 | the documentation says so, and says what happens otherwise |
| your tests | the connector's own test suite for dialects |

## What you build

1. The sink, with a crash test of 20 kills between pre-commit and commit.
2. The dialect in the structure of `flink-connector-jdbc`, with its tests and documentation.
3. A benchmark at parallelism 1, 2 and 4. More writers are not faster here, and the numbers should show why.

## Before the pull request

Look for existing tickets on SQLite, and ask on the ticket or the dev list if the community wants this dialect. The answer may be no. Then it can live in its own repository, and the work is the same.

## How to check it

A stranger can use it with only your documentation. Find one who tries.

@@ capstone-c51 | Rebuild India VIX | C51
## The problem

India VIX says how much movement the options market expects over the next 30 days. The method is published. Compute it from your own option chain, and see how close you get.

## What the number means

A VIX of 15 means about 15 % per year. For one trading day: 15 / √252 = 0.94 %.

## The method in short

1. Take the near and the next expiry.
2. For each: the forward price, then all out-of-the-money puts below it and calls above it.
3. Sum up their prices, each weighted with `strike step / strike²`. This gives a variance.
4. Interpolate between the two expiries to exactly 30 days.
5. Take the square root, times 100.

Take the details from the exchange's own document: how strikes without quotes are left out, how prices are smoothed, and when it moves on to the next expiry. Most of the error comes from these.

## What you build

A job that takes a snapshot of the chain every 15 seconds, and stores your value next to the official one. Then a study of days with events, such as the Budget: expected movement before, real movement after.

## How to check it

- One snapshot in a spreadsheet, step by step.
- Over a month, the median difference is below 0.5 points.
- For the study: how many events of each kind do three years really contain? For the Budget it is only a handful.

## Build these first

[Greeks pipeline](greeks-pipeline.html), [capstone C39](capstone-c39.html).

@@ capstone-c52 | Guess the opening before it happens | C52
## The problem

While India sleeps, GIFT Nifty is traded. At 09:07, the pre-open auction shows a first price. How much of the gap at 09:15 can you know eight minutes earlier?

## Example

| | |
| --- | --- |
| NIFTY, yesterday's close | 24,000 |
| GIFT Nifty future at 09:07 | 24,120 |
| the future's usual premium over the index | 40 |
| forecast for the opening | 24,080, so **+0.33 %** |
| actual opening | 24,066, so +0.28 % |
| error | 0.06 percentage points |

If you forget the premium, you are wrong in the same direction every day.

## What you build

1. Overnight bars with the right date. A bar at 01:00 on Tuesday belongs to the night after Monday's session.
2. One row of features at 09:07.
3. The forecast, stored at 09:07, and the result, joined at 09:15.

## The most important test: no future

Cut all input at 09:07:00 and run it again. The forecast must be **the same**, bit by bit. If it changes, something has looked ahead.

## How to check it

Six months of sessions. Compare with two simple forecasts: "no gap", and "GIFT Nifty minus the usual premium". Report the errors of all three. This measures a pipeline, and is not a trading signal.
