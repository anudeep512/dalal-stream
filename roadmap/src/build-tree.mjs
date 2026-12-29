// Builds index.html for the Flink roadmap as a tech tree. Run: node src/build-tree.mjs
// Same data as the atlas (src/data/index.mjs) plus the layout in src/data/tree.mjs; tick keys are unchanged.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { loadProblems, writeProblems } from './problems.mjs';
import { loadLessons } from './lessons.mjs';

const SRC = dirname(fileURLToPath(import.meta.url));
const ROOT = join(SRC, '..');
const load = f => import(pathToFileURL(join(SRC, 'data', f)).href);
const { meta, sectors, phases, docs, projects, finance = { groups: [], path: [] } } = (await load('index.mjs')).default;
const { tiers, prereqs } = await load('tree.mjs');

const errs = [];
const nums = new Set(phases.map(p => p.num));
// topics whose module is not written yet are left out of the layout instead of failing the build
for (const t of tiers) t.phases = t.phases.filter(n => nums.has(n));
for (const n of Object.keys(prereqs)) if (!nums.has(n)) delete prereqs[n];
const placed = tiers.flatMap(t => t.phases);
for (const n of nums) { if (!placed.includes(n)) errs.push(`P${n} is in no tier`); if (!prereqs[n]) errs.push(`P${n} has no prereqs entry`); }
for (const n of placed) if (!nums.has(n)) errs.push(`tier lists unknown P${n}`);
if (new Set(placed).size !== placed.length) errs.push('a topic sits in two tiers');
const tierIdx = new Map(); tiers.forEach((t, i) => t.phases.forEach(n => tierIdx.set(n, i)));
for (const [n, ps] of Object.entries(prereqs)) for (const q of ps) {
  if (!nums.has(q)) errs.push(`P${n} builds on unknown P${q}`);
  else if (tierIdx.get(q) > tierIdx.get(n)) errs.push(`P${n} builds on P${q}, which sits in a later tier`);
}
// finance is read inside the topics: put every glossary term (and reading-path stage) into its subtopic
if (finance.groups.length) {
  const { place, stages } = await load('finance/placement.mjs');
  const known = new Set(finance.groups.flatMap(g => g.terms.map(t => t.id))), placed = new Set();
  const subAt = k => { const [n, i] = k.split(':'); const s = phases.find(p => p.num === n)?.sub?.[+i]; if (!s) errs.push(`finance placement: no subtopic ${k}`); return s || {}; };
  for (const [k, ids] of Object.entries(place)) {
    const list = ids.split(/\s+/).filter(Boolean);
    for (const id of list) { if (!known.has(id)) errs.push(`finance placement: unknown term ${id}`); if (placed.has(id)) errs.push(`finance placement: ${id} placed twice`); placed.add(id); }
    subAt(k).fin = list;
  }
  for (const id of known) if (!placed.has(id)) errs.push(`finance term ${id} is not placed in any subtopic`);
  const seen = new Set();
  for (const [k, list] of Object.entries(stages)) { subAt(k).stages = list; list.forEach(i => seen.add(i)); }
  finance.path.forEach((_, i) => { if (!seen.has(i)) errs.push(`finance reading stage ${i} is not placed`); });
}
const problems = await loadProblems(join(SRC, 'data', 'problems'), { phases, projects });
errs.push(...problems.errs);
errs.push(...await loadLessons(join(SRC, 'data', 'lessons'), phases, new Set(problems.list.map(p => p.slug))));
if (process.argv.includes('--partial')) { for (const e of errs.splice(0)) if (!/is missing$/.test(e)) errs.push(e); for (const p of phases) if (!p.sub.every(s => s.lesson)) p.sub = null; }
if (errs.length) { errs.forEach(e => console.error('error:', e)); process.exit(1); }

const css = (await readFile(join(SRC, 'tree.css'), 'utf8'));
const js = await readFile(join(SRC, 'tree.js'), 'utf8');
const data = { meta: { ...meta, storageKey: meta.storageKey || `${meta.slug}:v1` }, sectors, phases, docs, projects, tiers, prereqs, finance, problems: problems.byKey };
const json = JSON.stringify(data).replace(/</g, '\\u003c');
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${meta.short} tech tree</title>
<meta name="description" content="A hands-on Apache Flink roadmap from the JVM to production at 1B+ events, laid out as a tech tree.">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 30 30'%3E%3Crect width='30' height='30' rx='7' fill='%230D2629'/%3E%3Ccircle cx='15' cy='8' r='4' fill='%23E6B53C'/%3E%3Ccircle cx='8' cy='22' r='4' fill='%23F5F0E3'/%3E%3Ccircle cx='22' cy='22' r='4' fill='%23F5F0E3'/%3E%3C/svg%3E">
<style>${css}</style>
</head>
<body>
<div id="app"></div>
<script>window.DATA=${json};</script>
<script>${js}</script>
</body>
</html>
`;
await writeFile(join(ROOT, 'index.html'), html);
await writeProblems(join(ROOT, 'problems'), problems.list, { phases, projects, tiers, storageKey: data.meta.storageKey, css: await readFile(join(SRC, 'problem.css'), 'utf8') });
const count = f => phases.reduce((n, p) => n + p[f].length, 0);
console.log(`index.html written (tech tree): ${Math.round(html.length / 1024)} KB · topics ${phases.length} · tiers ${tiers.length} · links ${Object.values(prereqs).flat().length} · docs ${docs.length} · exercises ${count('ex')} · further reading ${count('further')} · capstones ${projects.length} · finance terms ${finance.groups.reduce((n, g) => n + g.terms.length, 0)} in ${finance.groups.length} groups · problem statements ${problems.list.length} (${Object.keys(problems.byKey).length} links)`);
