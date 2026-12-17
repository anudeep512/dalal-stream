// Apache Flink engine atlas — data assembly. Contract: roadmap skill, references/data-contract.md
// Topic modules were researched in parallel on 2026-12-12 (see BRIEF.md); docs come from the 2.3 + operator 1.16 sitemaps.
import { existsSync } from 'node:fs';
import { docs } from './docs.mjs';
import * as g1 from './phases-g1.mjs';
import * as g2 from './phases-g2.mjs';
import * as g3 from './phases-g3.mjs';
import * as g4 from './phases-g4.mjs';
import * as g5 from './phases-g5.mjs';
import * as g6 from './phases-g6.mjs';
import * as caps from './projects.mjs';

// Dalal Stream (added 2026-12-17): the NSE/BSE → Kafka → Flink → SQLite project that drives the roadmap.
// New topics M26+ live in market/topics-*.mjs; per-topic "Market build" threads in market/threads-*.mjs; capstones C37+ in market/projects.mjs.
const mk = async f => { const u = new URL('./market/' + f, import.meta.url); return existsSync(u) ? await import(u.href) : {}; };
const [mA, mB, tA, tB, mP] = await Promise.all(['topics-a.mjs', 'topics-b.mjs', 'threads-a.mjs', 'threads-b.mjs', 'projects.mjs'].map(mk));
const groups = [g1, g2, g3, g4, g5, g6, mA, mB].filter(g => g.phases);
const phases = groups.flatMap(g => g.phases).sort((a, b) => a.num.localeCompare(b.num));
const marketNums = [...(mA.phases || []), ...(mB.phases || [])].map(p => p.num);
// Finance track (added 2026-12-17): a glossary of every market term Dalal Stream touches, plus a reading path.
const fin = async f => { const u = new URL('./finance/' + f, import.meta.url); return existsSync(u) ? await import(u.href) : {}; };
const finMods = await Promise.all(['terms-a.mjs', 'terms-b.mjs', 'terms-c.mjs', 'terms-d.mjs', 'path.mjs'].map(fin));
const finGroups = finMods.flatMap(m => m.groups || []);
const finPath = finMods.flatMap(m => m.path || []);
{ // drop dangling references so the page never links to nothing; duplicate ids keep the first definition
  const seen = new Set();
  for (const g of finGroups) g.terms = (g.terms || []).filter(t => t && t.id && !seen.has(t.id) && seen.add(t.id));
  const nums = new Set(phases.map(p => p.num)), gids = new Set(finGroups.map(g => g.id));
  for (const g of finGroups) for (const t of g.terms) { t.see = (t.see || []).filter(id => seen.has(id) && id !== t.id); t.topics = (t.topics || []).filter(n => nums.has(n)); }
  for (const s of finPath) s.groups = (s.groups || []).filter(id => gids.has(id));
}
// Extra exercises live in their own modules and are appended, so existing tick keys (x:<num>:<index>) never move.
for (const f of ["ex-extra-1.mjs","ex-extra-2.mjs"]) {
  const u = new URL('./' + f, import.meta.url);
  if (!existsSync(u)) continue;
  const extra = (await import(u.href)).default;
  for (const p of phases) if (extra[p.num]) p.ex = [...p.ex, ...extra[p.num]];
}


// one "searched" line per channel across every research group, with what was kept
const canon = s => {
  const k = s.toLowerCase();
  const inner = k.match(/^(?:firecrawl )?web \((.+)\)$/); if (inner) return canon(inner[1]);
  if (/^(firecrawl web|web|news)$/.test(k)) return 'Blogs';
  // finance glossary channels
  if (/varsity|zerodha/.test(k)) return 'Zerodha Varsity & support';
  if (/sebi|nism|rbi|nsdl|amfi|regulator|pib/.test(k) && !/commentary/.test(k)) return 'Regulators (SEBI, RBI, NISM, AMFI)';
  if (/legal|commentary/.test(k)) return 'Legal & regulatory commentary';
  if (/learning|fintech|explainer|news|media/.test(k)) return 'Blogs';
  if (/databento|glossar|vendor|wikipedia|investopedia|cfa|other ref|global/.test(k)) return 'Reference glossaries';
  if (/nse|bse|broker|exchange/.test(k)) return 'Exchange & broker docs';
  if (/youtube|talk|video/.test(k)) return 'YouTube & talks';
  if (/hacker/.test(k)) return 'Hacker News';
  if (/reddit/.test(k)) return 'Reddit';
  if (k === 'x' || /twitter|^x\b/.test(k)) return 'X';
  if (/flip|jira|issue/.test(k)) return 'FLIPs & JIRA';
  if (/github|source|repo/.test(k)) return 'GitHub source';
  if (/course|universit/.test(k)) return 'University courses';
  if (/blog/.test(k)) return 'Blogs';
  if (/paper/.test(k)) return 'Papers';
  if (/book/.test(k)) return 'Books';
  if (/mail|forum|list/.test(k)) return 'Mailing lists';
  if (/doc/.test(k)) return 'Official docs';
  return s;
};
const acc = new Map();
for (const m of [...groups, caps, tA, tB, mP, ...finMods]) for (const [ch, what, n] of m.searched || []) {
  const c = canon(String(ch)); const e = acc.get(c) || { what: new Set(), n: 0 };
  String(what).split(/;\s*/).filter(Boolean).forEach(w => e.what.add(w.trim())); e.n += Number(n) || 0; acc.set(c, e);
}
const ORDER = ['Official docs', 'GitHub source', 'FLIPs & JIRA', 'University courses', 'YouTube & talks', 'Hacker News', 'Reddit', 'X', 'Blogs', 'Papers', 'Books', 'Mailing lists'];
acc.set('Official docs', { what: new Set(['Flink 2.3 and Kubernetes operator 1.16 sitemaps, every page placed in a topic']), n: docs.length });
const searched = [...acc.entries()]
  .sort((a, b) => (ORDER.indexOf(a[0]) + 1 || 99) - (ORDER.indexOf(b[0]) + 1 || 99))
  .map(([ch, e]) => [ch, `${[...e.what].slice(0, 3).join('; ')} · ${e.n} kept`]);

// subtopics: each topic's outline, with its reading, source, steps and further reading grouped per subtopic
{ const u = new URL('./sub.mjs', import.meta.url);
  if ((await import('node:fs')).existsSync(u)) { const sub = (await import(u.href)).default; for (const p of phases) if (sub[p.num]) p.sub = sub[p.num]; } }
// coverage gaps found by audits: new subtopics, extra concepts, exercises and checkpoints, appended so ticks never move
{ const u = new URL('./gaps.mjs', import.meta.url);
  if ((await import('node:fs')).existsSync(u)) {
    const gaps = (await import(u.href)).default;
    for (const p of phases) {
      const g = gaps[p.num]; if (!g) continue;
      p.sub ||= [];
      for (const [i, extra] of Object.entries(g.pts || {})) p.sub[+i].pts = [...p.sub[+i].pts, ...extra];
      for (const s of g.sub || []) {
        const nr = (s.read || []).length, r0 = p.read.length;
        if (nr) for (const x of p.sub) x.r = (x.r || []).map(j => j >= r0 ? j + nr : j); // keep indices past read (e.g. skim docs) pointing at the same item
        const r = (s.read || []).map((x, k) => (p.read.push(x), r0 + k));
        const c = (s.code || []).map(x => p.code.push(x) - 1);
        const f = (s.further || []).map(x => p.further.push(x) - 1);
        p.sub.push({ t: s.t, pts: s.pts, how: s.how || [], r, c, f });
      }
      p.ex = [...p.ex, ...(g.ex || [])];
      p.check = [...p.check, ...(g.check || [])];
    }
  }
}
// Market build threads: one subtopic per existing topic plus 'build' exercises and checkpoints, appended so ticks never move
for (const T of [tA.default, tB.default]) if (T) for (const p of phases) {
  const g = T[p.num]; if (!g) continue;
  p.sub ||= [];
  for (const s of [].concat(g.sub || [])) {
    const r = (s.read || []).map(x => p.read.push(x) - 1);
    const c = (s.code || []).map(x => p.code.push(x) - 1);
    const f = (s.further || []).map(x => p.further.push(x) - 1);
    p.sub.push({ t: s.t, pts: s.pts || [], how: s.how || [], r, c, f, mk: true });
  }
  p.ex = [...p.ex, ...(g.ex || [])];
  p.check = [...p.check, ...(g.check || [])];
}
for (const p of phases) if (marketNums.includes(p.num)) p.mk = true;
export default {
  meta: {
    title: 'Apache Flink Engine Atlas',
    short: 'Flink',
    sub: 'Engine atlas',
    slug: 'flink-atlas',
    axis: ['EVENTS IN · SourceReader.pollNext()', 'STATE OUT · snapshotState() → S3'],
    docsBase: 'https://nightlies.apache.org/flink/flink-docs-release-2.3/',
    sourceBase: 'https://github.com/apache/flink/blob/master/',
    sourceRoots: ['flink-annotations', 'flink-architecture-tests', 'flink-clients', 'flink-connectors', 'flink-core', 'flink-core-api', 'flink-datastream', 'flink-datastream-api', 'flink-dist', 'flink-dstl', 'flink-end-to-end-tests', 'flink-examples', 'flink-filesystems', 'flink-formats', 'flink-kubernetes', 'flink-libraries', 'flink-metrics', 'flink-python', 'flink-rpc', 'flink-runtime', 'flink-runtime-web', 'flink-state-backends', 'flink-streaming-java', 'flink-table', 'flink-test-utils-parent', 'flink-tests', 'flink-yarn', 'tools', 'docs'],
    searched,
    researched: '2026-12-12',
  },
  sectors: [
    { id: 'api', name: 'APIs & types', kind: 'core', motif: 'spokes', role: 'DataStream, Table and Python APIs, and the type system that serializes every record.', phases: ['07'] },
    { id: 'sql', name: 'SQL planner', kind: 'core', motif: 'tokens', role: 'SQL becomes Calcite plans, then optimized ExecNodes and generated code.', phases: ['08', '09'] },
    { id: 'gr', name: 'Graphs & scheduling', kind: 'core', motif: 'traces', role: 'Programs become StreamGraph, JobGraph and ExecutionGraph; the JobMaster schedules them on slots.', phases: ['10', '11', '24'] },
    { id: 'tk', name: 'Task runtime', kind: 'core', motif: 'grid', role: 'StreamTask runs operator chains on one mailbox thread: records, timers, watermarks.', phases: ['12'] },
    { id: 'net', name: 'Network', kind: 'core', motif: 'rings', role: 'Partitions and input gates move buffers between tasks under credit-based flow control.', phases: ['13'] },
    { id: 'st', name: 'State backends', kind: 'core', motif: 'tree', role: 'Keyed state in heap maps, RocksDB or ForSt, sharded by key groups.', phases: ['15'] },
    { id: 'ck', name: 'Checkpoints', kind: 'core', motif: 'pages', role: 'Barriers snapshot every operator; incremental files land in object storage.', phases: ['16'] },
    { id: 'fd', name: 'Foundations', kind: 'orbit', role: 'Java and the JVM, the APIs as a power user, time, state, theory and the workbench.', phases: ['00', '01', '02', '03', '04', '05', '06'] },
    { id: 'mem', name: 'Memory', kind: 'orbit', role: 'Process memory model, MemorySegments, managed and network memory.', phases: ['14'] },
    { id: 'con', name: 'Connectors', kind: 'orbit', role: 'FLIP-27 sources, Sink V2, two-phase commit and the connector ecosystem.', phases: ['17', '18'] },
    { id: 'dep', name: 'Deployment', kind: 'orbit', role: 'Standalone, YARN, native Kubernetes, HA and the Kubernetes operator.', phases: ['19', '20'] },
    { id: 'ops', name: 'Production', kind: 'orbit', role: 'Running 1B+ events: capacity, tuning, observability and day-2 operations.', phases: ['21', '22'] },
    { id: 'qa', name: 'Quality', kind: 'orbit', role: 'Test harnesses, MiniCluster, benchmarks, Nexmark and chaos.', phases: ['23'] },
    { id: 'by', name: 'Beyond', kind: 'orbit', role: 'Flink 2.x disaggregated state, materialized tables, AI in SQL and contributing upstream.', phases: ['25'] },
    { id: 'mk', name: 'Market build', kind: 'orbit', role: 'Dalal Stream, the NSE/BSE platform you build while learning: broker feeds and exchange data into Kafka, Flink jobs, results in SQLite.', phases: marketNums },
  ].filter(s => s.phases.length),
  phases,
  docs,
  projects: [...caps.projects, ...(mP.projects || [])],
  finance: { groups: finGroups, path: finPath },
};
