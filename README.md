# Dalal Stream

A streaming platform for Indian stock market data, built with Apache Flink. Every category of data that NSE and BSE publish flows from broker APIs, exchange endpoints and archives into Kafka. Flink jobs process it, and the results land in SQLite.

Dalal Stream is also a learning testbed: the Flink roadmap in [`roadmap/`](roadmap/) is built around it, so every Flink concept you learn is applied to some part of this platform.

## Pipeline

```
broker WebSockets (Dhan, Kite, Fyers, Upstox, Angel)   ─┐
NSE/BSE JSON endpoints and RSS                          ├─▶ Kafka ─▶ Flink jobs ─▶ SQLite (market.db)
NSE archives (bhavcopy, participant OI, ban list, SPAN) ─┘      │
                                                       recorder ─▶ testdata/ ─▶ replayer (24×7 testbed)
```

## Data covered

Ticks and quotes, 5-, 20- and 200-level market depth, tick-by-tick (TBT) order data, option chains and Greeks, indices and India VIX, the pre-open auction, IPO subscription, corporate announcements and filings, corporate actions, insider and SAST disclosures, bhavcopy and other end-of-day statistics, F&O participant open interest (OI), FII/DII flows, surveillance lists (ASM, GSM, ESM and the F&O ban list) and exchange circulars.

## Layout

| Path | What goes there |
| --- | --- |
| `ingest/` | Feed clients and pollers: broker WebSockets, NSE/BSE endpoints and RSS, the archive downloader |
| `replay/` | Recorder and replayer for recorded trading days |
| `jobs/` | Flink jobs (Java, Gradle) |
| `sql/` | Flink SQL scripts |
| `sqlite/schema.sql` | The `market.db` schema |
| `testdata/` | Recorded trading days |
| `roadmap/` | The Flink learning roadmap that drives the build |

Canonical Kafka topic names and SQLite tables are in [`roadmap/src/data/market/BRIEF.md`](roadmap/src/data/market/BRIEF.md).

## The roadmap

An interactive Flink tech tree with 34 topics, from the JVM to production. Every topic ends in a Dalal Stream build step, and topics M26–M33 are the platform's own: market data sources, SQLite, the replay testbed, market SQL, order books, custom connectors, operations and corporate events.

```
node roadmap/src/build-tree.mjs     # rebuild roadmap/index.html from roadmap/src/data
node roadmap/server.mjs 4317        # serve it at http://localhost:4317/
node roadmap/src/check-lessons.mjs  # run the examples in the lessons and compare their output
```

Every study section is a lesson with the same seven parts: the question, why it matters, the idea with a diagram and a runnable example, what to build, one method to compare with, three check questions, and exact chapters to read. The text is in [`roadmap/src/data/lessons/`](roadmap/src/data/lessons/), and the format is described in [`roadmap/src/lessons.mjs`](roadmap/src/lessons.mjs). The Flink examples need `FLINK_LIB=<lib folder of a Flink 2.4 download>`; without it they are skipped.

Progress ticks are saved in the browser. Use Save → Export to back them up.
