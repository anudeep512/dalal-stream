// Runs every example in src/data/lessons and compares it with the ```out block that follows it.
// Run: node src/check-lessons.mjs [topic ...]      plain Java and Python need only a JDK 21+ and Python 3
// Flink and Flink SQL examples also need FLINK_LIB=<folder of Flink jars> (the lib folder of a Flink 2.4 download); without it they are skipped.
import { readFile, readdir, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { tmpdir, cpus } from 'node:os';
import { join, dirname, delimiter } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, fences } from './lessons.mjs';

const dir = join(dirname(fileURLToPath(import.meta.url)), 'data', 'lessons'), LIB = process.env.FLINK_LIB, args = process.argv.slice(2), fill = args.includes('--fill'), only = args.filter(a => a !== '--fill'); // --fill writes the real output into empty ```out blocks
const env = { ...process.env }; delete env.JAVA_TOOL_OPTIONS; delete env._JAVA_OPTIONS;
const sh = (cmd, args, cwd) => new Promise(r => execFile(cmd, args, { cwd, env, timeout: 120000, maxBuffer: 1e8 }, (e, so, se) => r({ out: so, err: se, code: e ? e.code ?? 1 : 0 })));
const norm = s => s.replace(/\r/g, '').split('\n').map(l => l.trimEnd()).filter(l => !/^(\d+ rows? in set|OK|Job has been submitted.*|Job ID.*)$/.test(l)).join('\n').trim();
const SQL = `import org.apache.flink.table.api.*; import java.nio.file.*;
public class Sql { public static void main(String[] a) throws Exception {
  String s = Files.readString(Path.of(a[0])); boolean batch = s.contains("'execution.runtime-mode' = 'batch'");
  var t = TableEnvironment.create(batch ? EnvironmentSettings.inBatchMode() : EnvironmentSettings.inStreamingMode()); t.getConfig().set("parallelism.default", "1");
  for (String q : s.replaceAll("(?m)^--.*$", "").split(";\\\\s*(\\\\n|$)")) { q = q.strip(); if (q.isEmpty()) continue;
    var m = java.util.regex.Pattern.compile("(?is)SET '(.+?)' = '(.*?)'").matcher(q); if (m.matches()) { t.getConfig().set(m.group(1), m.group(2)); continue; }
    var r = t.executeSql(q); String k = q.split("\\\\s+")[0].toUpperCase(); if (k.equals("SELECT") || k.equals("WITH") || k.equals("DESCRIBE") || k.equals("SHOW")) r.print(); else if (k.equals("EXPLAIN")) System.out.println(r.collect().next().getField(0)); else if (k.equals("INSERT")) r.await(); } System.exit(0); } }`;
const cp = d => [join(LIB || '', '*'), d].join(delimiter);
async function run(lang, code) {
  const d = await mkdtemp(join(tmpdir(), 'lesson-'));
  try {
    if (lang === 'java') { await writeFile(join(d, 'Demo.java'), code); return await sh('java', ['Demo.java'], d); }
    if (lang === 'python') { await writeFile(join(d, 'demo.py'), code); return await sh('python3', ['demo.py'], d); }
    const main = lang === 'sql' ? 'Sql' : 'Demo';
    await writeFile(join(d, main + '.java'), lang === 'sql' ? SQL : code); await writeFile(join(d, 'q.sql'), code);
    const c = await sh('javac', ['-nowarn', '-cp', cp(d), main + '.java'], d); if (c.code) return c;
    return await sh('java', ['--add-opens=java.base/java.util=ALL-UNNAMED', '--add-opens=java.base/java.lang=ALL-UNNAMED', '--add-opens=java.base/java.time=ALL-UNNAMED', '-cp', cp(d), main, 'q.sql'], d);
  } finally { await rm(d, { recursive: true, force: true }); }
}
const jobs = []; let skipped = 0;
for (const f of (await readdir(dir)).filter(f => f.endsWith('.md')).sort()) {
  const n = f.slice(0, 2); if (only.length && !only.some(o => o === n || o.startsWith(n + ':'))) continue;
  for (const L of parse(await readFile(join(dir, f), 'utf8'))) {
    if (only.length && !only.includes(n) && !only.includes(`${n}:${L.i}`)) continue;
    const fs = fences(L.I);
    fs.forEach((x, k) => { if (!['java', 'flink', 'sql', 'python'].includes(x.lang)) return;
      if ((x.lang === 'flink' || x.lang === 'sql') && !LIB) { skipped++; return; }
      const o = fs[k + 1]; jobs.push({ f, at: `${n}:${L.i} ${L.t}`, ...x, want: o && o.lang === 'out' ? norm(o.code) : null }); });
  }
}
// a line with only "..." in the expected output stands for any number of lines
const same = (got, want) => want !== null && (got === want || (/^\.\.\.$/m.test(want) && new RegExp('^' + want.split('\n').map(l => l === '...' ? '(?:.*\\n?)*?' : l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\n?').join('') + '$').test(got)));
let bad = 0, ok = 0; const fills = {};
await Promise.all(Array.from({ length: Math.min(4, cpus().length) }, async () => {
  for (let j; (j = jobs.shift());) {
    const r = await run(j.lang, j.code), got = norm(r.out);
    if (r.code === 0 && same(got, j.want)) { ok++; continue; }
    if (fill && r.code === 0 && j.want === '') { (fills[j.f] ||= []).push([j.code, got]); console.log(`\nFILLED ${j.at}\n${got}`); continue; }
    bad++; console.log(`\nFAIL ${j.at} [${j.lang}] exit ${r.code}\n--- got\n${got}\n--- want\n${j.want}${r.code ? '\n--- stderr\n' + r.err.slice(0, 1200) : ''}`);
  }
}));
for (const f in fills) { let t = await readFile(join(dir, f), 'utf8'); for (const [c, g] of fills[f]) t = t.replace(c + '\n```\n```out\n```', () => c + '\n```\n```out\n' + g + '\n```'); await writeFile(join(dir, f), t); }
console.log(`\n${ok} examples match, ${bad} do not, ${skipped} skipped`);
process.exit(bad ? 1 : 0);
