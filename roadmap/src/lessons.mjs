// Lessons: the seven-part text of every study section. Source: src/data/lessons/<topic>.md. One "## <index> <title>" block per section, then:
//   Q: the question            W: why it matters        I: the idea (Markdown; ```diagram, ```java|flink|sql|python + ```out)
//   B: what to build           in: / out: / hint:       problem: <slug> links a full problem statement
//   C: <code index> <method> | <one question>           K: <question> | <answer>  (exactly three)
//   D: <book id> <chapter> | <sections> | <what to get> or D: <url> | <title and part> | <what to get>
// check-lessons.mjs runs every example and compares it with its ```out block.
import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { markdown, inline } from './problems.mjs';
import { books } from './data/books.mjs';

const RUN = {
  java: 'Save as Demo.java, then: java Demo.java',
  flink: 'Save as jobs/src/main/java/Demo.java and run it from your IDE',
  sql: "Paste into sql-client.sh after: SET 'sql-client.execution.result-mode' = 'tableau';",
  python: 'Save as demo.py, then: python demo.py',
};
const LABEL = { java: 'Java', flink: 'Flink', sql: 'Flink SQL', python: 'Python', out: 'Output', diagram: 'Diagram', text: 'Example' };
const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

export function parse(src) {
  const out = [];
  for (const part of src.replace(/\r/g, '').split(/^## /m).slice(1)) {
    const lines = part.split('\n'), head = lines.shift().match(/^(\d+) (.+)$/), L = { i: +head[1], t: head[2], hint: [], K: [], D: [] };
    let cur = null, fence = false;
    for (const l of lines) {
      const m = !fence && l.match(/^(Q|W|I|B|in|out|hint|problem|C|K|D): ?(.*)$/);
      if (/^```/.test(l)) fence = !fence;
      if (m) { cur = m[1]; if (Array.isArray(L[cur])) L[cur].push(m[2]); else L[cur] = m[2]; }
      else if (cur) { if (Array.isArray(L[cur])) L[cur][L[cur].length - 1] += '\n' + l; else L[cur] += '\n' + l; }
    }
    for (const k in L) L[k] = typeof L[k] === 'string' ? L[k].trim() : Array.isArray(L[k]) ? L[k].map(s => s.trim()) : L[k];
    out.push(L);
  }
  return out;
}
export const fences = md => [...md.matchAll(/^```(\w+)\n([\s\S]*?)^```$/gm)].map(m => ({ lang: m[1], code: m[2].replace(/\n$/, '') }));

function idea(md) {
  const keep = [];
  const src = md.replace(/^```(\w+)\n([\s\S]*?)^```$/gm, (_, lang, code) => {
    code = code.replace(/\n$/, '');
    const run = RUN[lang] ? `<p class="run">${esc(RUN[lang])}</p>` : '';
    keep.push(lang === 'diagram' ? `<pre class="dia" role="img" aria-label="Diagram"><code>${esc(code)}</code></pre>`
      : `<div class="cmd ${lang}"><header><span>${LABEL[lang] || lang}</span>${lang === 'out' ? '' : '<button type="button" data-copy>Copy</button>'}</header><pre><code>${esc(code)}</code></pre></div>${run}`);
    return `\nLESSONBLOCK${keep.length - 1}X\n`;
  });
  return markdown(src).replace(/<p>LESSONBLOCK(\d+)X<\/p>/g, (_, i) => keep[+i]);
}

export async function loadLessons(dir, phases, slugs) {
  const errs = [];
  for (const p of phases) {
    const f = join(dir, p.num + '.md');
    if (!existsSync(f)) { errs.push(`lessons: ${p.num}.md is missing`); continue; }
    const got = new Map(parse(await readFile(f, 'utf8')).map(L => [L.i, L]));
    p.sub.forEach((s, i) => {
      const L = got.get(i), at = `lesson ${p.num}:${i} (${s.t})`, bad = m => errs.push(`${at}: ${m}`);
      if (!L) return bad('missing');
      if (L.t !== s.t) bad(`title is "${L.t}"`);
      for (const k of ['Q', 'W', 'I', 'B', 'in', 'out', 'C']) if (!L[k]) bad(`no ${k}:`);
      if (!L.hint.length) bad('no hint:');
      if (L.K.length !== 3) bad(`${L.K.length} check questions, needs 3`);
      const fs = fences(L.I || ''), langs = fs.map(x => x.lang);
      if (!langs.includes('diagram')) bad('no diagram');
      if (!langs.some(l => RUN[l])) bad('no runnable example'); else if (!langs.includes('out')) bad('no expected output');
      if (L.problem && !slugs.has(L.problem)) bad(`unknown problem ${L.problem}`);
      const c = (L.C || '').match(/^(\d+) (\S+) \| ([\s\S]+)$/);
      if (!c || !p.code[+c[1]]) bad('bad C: line');
      const deep = L.D.map(d => {
        const [a, sec, get] = d.split(' | '), b = a.match(/^(\w+) (\d+)$/);
        if (!sec || !get) { bad(`bad D: ${d}`); return null; }
        if (/^https?:/.test(a)) return { href: a, title: inline(sec), sec: '', get: inline(get) };
        const bk = b && books[b[1]];
        if (!bk || !bk.ch[b[2]]) { bad(`unknown book or chapter: ${a}`); return null; }
        return { href: bk.url(String(b[2]).padStart(2, '0')), title: esc(`${bk.title}, chapter ${b[2]}: ${bk.ch[b[2]]}`), sec: inline(sec), get: inline(get), note: bk.note || '', by: bk.by, book: true };
      }).filter(Boolean);
      if (errs.length) return;
      s.lesson = {
        q: inline(L.Q), why: inline(L.W), idea: idea(L.I),
        build: { do: inline(L.B), in: inline(L.in), out: inline(L.out), hints: L.hint.map(inline), slug: L.problem || '' },
        cmp: { c: +c[1], m: c[2], q: inline(c[3]) },
        check: L.K.map(k => k.split(' | ').map(inline)), deep,
      };
      if (s.lesson.check.some(k => k.length !== 2)) bad('K: needs "question | answer"');
    });
  }
  return errs;
}
