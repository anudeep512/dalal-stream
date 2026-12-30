# Flink atlas — research brief (shared by every research agent)

The learner wants **full Flink internals, every concept, and production deployment strategies for 1B+ events** (per day and bursts of millions per second). They start from scratch on internals (~2 h/day, never shown), learn by doing, and want to end able to read, change and extend Apache Flink itself.

Before writing anything, read these three files in full (they are the standard you are judged against):
- `C:\Users\anude\.claude\skills\roadmap\references\content-standards.md`
- `C:\Users\anude\.claude\skills\roadmap\references\research-playbook.md`
- `C:\Users\anude\.claude\skills\roadmap\references\data-contract.md`

The official docs are already inventoried and assigned to topics: `C:\Users\anude\peranu\flink\src\data\docs-by-phase.md` (Flink 2.3 docs, keys relative to `https://nightlies.apache.org/flink/flink-docs-release-2.3/`, operator pages as absolute URLs). For each of your topics, pick the 3–12 essential pages from that topic's list for `read` (use the exact keys); the rest show up automatically as "more to skim". Don't put docs from other topics in `read`.

## Versions and code

- Docs: Flink **2.3** (stable). Source: `apache/flink` **master** (2.x: no DataSet API, no Scala API, no legacy SourceFunction/SinkFunction, Pekko RPC, Java 11/17/21).
- `code` paths for apache/flink are written relative to the repo root starting with a module name, e.g. `flink-runtime/src/main/java/org/apache/flink/runtime/checkpoint/CheckpointCoordinator.java — triggerCheckpoint(), receiveAcknowledgeMessage()`. These auto-link. Module roots: flink-annotations, flink-architecture-tests, flink-clients, flink-connectors, flink-core, flink-core-api, flink-datastream, flink-datastream-api, flink-dist, flink-dstl, flink-end-to-end-tests, flink-examples, flink-filesystems, flink-formats, flink-kubernetes, flink-libraries, flink-metrics, flink-python, flink-rpc, flink-runtime, flink-runtime-web, flink-state-backends, flink-streaming-java, flink-table, flink-test-utils-parent, flink-tests, flink-yarn, tools, docs.
- Code in other repos (apache/flink-connector-kafka, apache/flink-kubernetes-operator, apache/flink-benchmarks, ververica/frocksdb, ververica/ForSt, apache/flink-cdc, …): use the full `https://github.com/<org>/<repo>/blob/<branch>/<path>` URL as the path.
- **Verify every path and class name exists on the current branch** (`gh api repos/apache/flink/contents/<path>` works in Bash, or GitHub search results). Files moved a lot in 2.x. Never guess a path.

## Topics and sectors (the 3D model)

Core layers, top to bottom = the path of an event: API → SQL planner → graphs/scheduler → task runtime → network → state → checkpoints.

| # | Topic | Sector |
|---|---|---|
| P00 | Java, the JVM and concurrency underneath Flink | Foundations (orbit) |
| P01 | DataStream API as a power user | Foundations |
| P02 | Flink SQL and the Table API as a power user | Foundations |
| P03 | Time, watermarks and windows | Foundations |
| P04 | State and fault tolerance from the user's side | Foundations |
| P05 | Theory: build a toy stream processor (Dataflow model, Chandy-Lamport / ABS) | Foundations |
| P06 | Workbench: build, run, debug and test Flink from source | Foundations |
| P07 | Types, serialization and the API layer (TypeInformation, serializers, DataStream V2, PyFlink architecture) | APIs & types (core) |
| P08 | The SQL planner: parser, Calcite, optimization, code generation | SQL planner (core) |
| P09 | Streaming SQL runtime: changelogs, joins, aggregations, CEP / MATCH_RECOGNIZE | SQL planner |
| P10 | From program to graphs: Transformations, StreamGraph, JobGraph, ExecutionGraph, chaining | Graphs & scheduling (core) |
| P11 | The cluster runtime: Dispatcher, JobMaster, ResourceManager, slots, schedulers, failover, RPC | Graphs & scheduling |
| P12 | Task execution: StreamTask, the mailbox, operator chains, timers, watermark propagation | Task runtime (core) |
| P13 | The network stack: result partitions, input gates, credit-based flow control, backpressure, buffer debloating | Network (core) |
| P14 | Memory: TaskManager/JobManager memory model, MemorySegment, managed and network memory | Memory & JVM (orbit) |
| P15 | State backends: keyed state, key groups, heap, RocksDB, ForSt, rescaling | State backends (core) |
| P16 | Checkpointing and recovery: barriers, alignment, unaligned, incremental, changelog, local recovery | Checkpoints (core) |
| P17 | Sources, sinks and end-to-end exactly-once (FLIP-27 Source, Sink V2, 2PC, Kafka connector internals) | Connectors (orbit) |
| P18 | The connector ecosystem: Kafka at scale, CDC, Iceberg/Paimon/Fluss, formats, Hive | Connectors |
| P19 | Deployment: standalone, Docker, YARN, native Kubernetes, application vs session mode, HA, security | Deployment (orbit) |
| P20 | The Kubernetes operator and the autoscaler (FlinkDeployment, upgrades, blue/green, autoscaler algorithm) | Deployment |
| P21 | Production at 1B+ events: capacity planning, parallelism, skew, RocksDB and checkpoint tuning, observability | Production (orbit) |
| P22 | Day-2 operations: savepoints, upgrades, state evolution, State Processor API, disaster recovery | Production |
| P23 | Testing and performance engineering: harnesses, MiniCluster, flink-benchmarks, Nexmark, chaos | Quality (orbit) |
| P24 | Batch on the streaming runtime: adaptive batch scheduler, hybrid/blocking shuffle, speculative execution | Graphs & scheduling |
| P25 | Beyond: Flink 2.x disaggregated state and async state, materialized tables, AI/model inference, contributing (FLIPs, JIRA, PRs) | Beyond (orbit) |

## Depth bar per topic (the build warns below it)

- 3–4 method steps (~10 words, imperative)
- `read`: 3–12 keys from your topic's doc list
- `code`: 3–8 entries naming real files **and** functions, saying what to notice
- `ex`: 5–7 exercises (warm/deep/brutal, ≥1 brutal, ideally 2). Hands-on with real code: operator test harnesses (`KeyedOneInputStreamOperatorTestHarness`…), `MiniClusterExtension`, breakpoints in named methods, patching Flink and running named tests, kind/minikube clusters, load generators, chaos (kill TaskManagers, partition networks). Adapt real course labs, FLINK JIRA bugs, FLIPs and blog deep dives; credit them in `further`.
- `check`: 3 questions answerable only from the code
- `further`: 8–15 from ≥4 channels. Mine: FLIPs (cwiki, TYPE `SOURCE`), FLINK JIRA issues (`ISSUE`), Flink Forward / Current / QCon talks (`VIDEO`), engineering blogs (Ververica, Alibaba, Confluent, Decodable, Shopify, Netflix, Uber, Pinterest, LinkedIn, ByteDance, Lyft, Stripe…; `BLOG`), papers (Carbone et al. ABS 2015, "Apache Flink: Stream and Batch Processing in a Single Engine", "State Management in Apache Flink" VLDB 2017, Dataflow Model, MillWheel, Chandy-Lamport, Flink 2.0 disaggregated state; `PAPER`), HN threads (`HN`), Reddit r/apacheflink r/dataengineering (`REDDIT`), X posts (`X`), books (Stream Processing with Apache Flink, Streaming Systems; `BOOK`), university courses (`COURSE`), mailing lists (`FORUM`). Every URL must come from a search result or scrape in this run.
- Text: objective 1–2 sentences, exercise bodies 1–3 sentences. No days, hours, weeks or schedules anywhere.

## Output (exactly this)

Write `C:\Users\anude\peranu\flink\src\data\<your file>.mjs`:

```js
// Topics P..–P.. — researched 2026-12-12
export const phases = [ { num: '12', title: '…', objective: `…`, method: [...], read: [['docs/…/', '']], code: [['flink-…', '…']], ex: [['warm','…','…']], check: ['…'], further: [['BLOG','…','https://…','…']] }, … ];
export const searched = [ ['YouTube', 'what you searched', keptCount], ['Hacker News', '…', n], ['Reddit', '…', n], ['X', '…', n], ['GitHub', '…', n], ['FLIPs & JIRA', '…', n], ['University courses', '…', n], ['Blogs', '…', n], ['Papers', '…', n], ['Books', '…', n], ['Mailing lists', '…', n] ];
```

Inline HTML (`<code>`, `<em>`, `<b>`) is allowed in objective/method-free text fields, never in titles. Use backtick strings or escape quotes carefully. Before finishing, check it parses: `node -e "import('file:///C:/Users/anude/peranu/flink/src/data/<file>.mjs').then(m=>console.log(m.phases.length, m.phases.map(p=>p.num+':'+p.ex.length+'ex/'+p.further.length+'fr').join(' ')))"`.

Reply with only: the file path, per-topic counts, and the `searched` list.

## Lessons (the study sections)

- Each subsection of each topic has one lesson in `lessons/NN.md`, in seven parts. The format is at the top of `../lessons.mjs`. The build fails if a part is missing.
- A lesson must teach on the page. Reading source code is only part 5: one method, one question.
- A book is always cited with a chapter and its sections, and with what to get from them. Only books and chapters in `books.mjs` are accepted. Check section titles against the table of contents before you add them, and say so if you cannot.
- Every example has its real output below it. Run `node roadmap/src/check-lessons.mjs [topic]` after a change (`--fill` writes the output of an empty `out` block).
