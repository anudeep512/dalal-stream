// Problem statements: one HTML page per thing the roadmap asks you to build.
// Source: src/data/problems/*.md. Each statement starts with a header line, then Markdown:
//   @@ slug | Title | keys
// keys (space separated) say where the link appears: x:<topic>:<exercise index>, h:<topic>:<subtopic>:<step index>, or a capstone id (C01).
import { readFile, writeFile, readdir, mkdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function inline(s) {
  const keep = [];
  const hold = h => `\u0000${keep.push(h) - 1}\u0000`;
  s = s.replace(/`([^`]+)`/g, (_, c) => hold(`<code>${esc(c)}</code>`));
  s = esc(s)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => hold(`<a href="${u}"${/^https?:/.test(u) ? ' target="_blank" rel="noopener"' : ''}>`) + t + hold('</a>'))
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)/g, '$1<em>$2</em>');
  while (/\u0000\d+\u0000/.test(s)) s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => keep[+i]);
  return s;
}
// split a table row on | but not inside `code`
const cells = r => { const out = ['']; let code = false; for (const ch of r.trim().replace(/^\|/, '').replace(/\|$/, '')) { if (ch === '`') code = !code; if (ch === '|' && !code) out.push(''); else out[out.length - 1] += ch; } return out.map(c => c.trim()); };

export function markdown(src) {
  const L = src.replace(/\r/g, '').split('\n'), out = [];
  let i = 0;
  const special = l => /^(#{1,4} |```|\||[-*] |\d+\. |---$)/.test(l);
  while (i < L.length) {
    const l = L[i];
    if (!l.trim()) { i++; continue; }
    let m;
    if ((m = l.match(/^```(\w*)/))) { const buf = []; i++; while (i < L.length && !L[i].startsWith('```')) buf.push(L[i++]); if (i >= L.length) throw new Error('unclosed code block'); i++; out.push(`<pre><code>${esc(buf.join('\n'))}</code></pre>`); continue; }
    if ((m = l.match(/^(#{1,4}) (.+)/))) { const n = Math.min(4, Math.max(2, m[1].length)); out.push(`<h${n}>${inline(m[2])}</h${n}>`); i++; continue; }
    if (l === '---') { i++; continue; }
    if (l.startsWith('|')) {
      const rows = []; while (i < L.length && L[i].startsWith('|')) rows.push(cells(L[i++]));
      const [head, sep, ...body] = rows;
      if (!sep || !sep.every(c => /^:?-+:?$/.test(c))) throw new Error('table without a header row: ' + l);
      for (const r of body) if (r.length !== head.length) throw new Error(`table row has ${r.length} cells, header has ${head.length}: ${r.join(' | ')}`);
      out.push(`<div class="tw"><table><thead><tr>${head.map(c => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${body.map(r => `<tr>${r.map(c => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }
    if ((m = l.match(/^([-*]|\d+\.) /))) {
      const ol = /\d/.test(m[1]), items = [];
      while (i < L.length && (m = L[i].match(/^([-*]|\d+\.) (.*)/)) && /\d/.test(m[1]) === ol) { let t = m[2]; i++; while (i < L.length && /^\s{2,}\S/.test(L[i])) t += ' ' + L[i++].trim(); items.push(`<li>${inline(t)}</li>`); }
      out.push(ol ? `<ol>${items.join('')}</ol>` : `<ul>${items.join('')}</ul>`); continue;
    }
    if (l.startsWith('> ')) { const buf = []; while (i < L.length && L[i].startsWith('> ')) buf.push(L[i++].slice(2)); out.push(`<blockquote>${inline(buf.join(' '))}</blockquote>`); continue; }
    const buf = []; while (i < L.length && L[i].trim() && (!buf.length || !special(L[i]))) buf.push(L[i++]);
    out.push(`<p>${inline(buf.join(' '))}</p>`);
  }
  return out.join('\n');
}

export async function loadProblems(dir, { phases, projects }) {
  const errs = [], list = [], byKey = {}, slugs = new Set();
  if (!existsSync(dir)) return { list, byKey, errs };
  const topics = new Map(phases.map(p => [p.num, p])), caps = new Map(projects.map(c => [c.id, c]));
  for (const f of (await readdir(dir)).filter(f => f.endsWith('.md')).sort()) {
    const parts = (await readFile(join(dir, f), 'utf8')).split(/^@@ /m).slice(1);
    for (const part of parts) {
      const nl = part.indexOf('\n'), [slug, title, ks = ''] = part.slice(0, nl).split(' | ').map(s => s.trim());
      const keys = ks.split(/\s+/).filter(Boolean), at = `${f}: ${slug}`;
      if (!/^[a-z0-9-]+$/.test(slug) || !title || !keys.length) { errs.push(`${at}: bad header`); continue; }
      if (slugs.has(slug)) errs.push(`${at}: slug used twice`); slugs.add(slug);
      for (const k of keys) {
        const [t, n, a, b] = k.split(':');
        const ok = t === 'x' ? topics.get(n)?.ex[+a] : t === 'h' ? topics.get(n)?.sub?.[+a]?.how?.[+b] : caps.get(k);
        if (!ok) errs.push(`${at}: ${k} is not on the roadmap`);
        if (byKey[k]) errs.push(`${at}: ${k} already links to ${byKey[k]}`);
        byKey[k] = slug;
      }
      let body = '';
      try { body = markdown(part.slice(nl + 1)); } catch (e) { errs.push(`${at}: ${e.message}`); }
      list.push({ slug, title, keys, body });
    }
  }
  for (const p of list) for (const m of p.body.matchAll(/href="([a-z0-9-]+)\.html"/g)) if (!slugs.has(m[1])) errs.push(`${p.slug}: links to unknown problem ${m[1]}`);
  return { list, byKey, errs };
}

export async function writeProblems(out, list, { phases, projects, tiers, storageKey, css }) {
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  const topics = new Map(phases.map(p => [p.num, p])), caps = new Map(projects.map(c => [c.id, c]));
  const tierOf = n => tiers.find(t => t.phases.includes(n));
  const tid = n => (topics.get(n)?.mk ? 'M' : 'P') + n;
  const box = (k, html) => `<li><input class="ck" type="checkbox" autocomplete="off" data-k="${k}" aria-label="Done"><div>${html}</div></li>`;
  for (const p of list) {
    const nums = [...new Set(p.keys.filter(k => k[1] === ':').map(k => k.split(':')[1]))], cap = p.keys.map(k => caps.get(k)).find(Boolean);
    const t = tierOf(nums[0] || cap?.phases?.[0]) || tiers[0];
    const tasks = p.keys.filter(k => k.startsWith('x:')).map(k => { const [, n, i] = k.split(':'), e = topics.get(n).ex[+i]; return box(k, `<b>${esc(e[1])}</b> <small>${tid(n)}</small><p>${e[2]}</p>`); });
    const crumbs = cap ? `<a href="../index.html#/capstones">Capstones</a><span>${cap.id}</span>` : nums.map(n => `<a href="../index.html#/t/${n}">${tid(n)} · ${esc(topics.get(n).title)}</a>`).join('');
    const top = cap ? `<p class="lead">${cap.pitch}</p>` : '';
    const end = cap
      ? `<h2>Milestones</h2><p>Finish them in order. Each one must keep the earlier ones passing.</p><ol class="tasks">${cap.milestones.map((m, i) => box(`m:${cap.id}:${i}`, `<p>${m}</p>`)).join('')}</ol>${cap.hard ? `<h2>What makes it hard</h2><p>${cap.hard}</p>` : ''}${(cap.refs || []).length ? `<h2>References</h2><ul>${cap.refs.map(r => `<li><a href="${esc(r[1])}" target="_blank" rel="noopener">${esc(r[0])}</a></li>`).join('')}</ul>` : ''}`
      : tasks.length ? `<section class="origin"><h2>Tick it off on the roadmap</h2><p>${tasks.length > 1 ? 'These roadmap tasks are' : 'This roadmap task is'} covered by this problem. A tick here also shows on the roadmap.</p><ul class="tasks">${tasks.join('')}</ul></section>` : '';
    await writeFile(join(out, p.slug + '.html'), `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(p.title)} · problem statement</title>
<style>${css}</style>
</head>
<body style="--accent:${t.color};--accent-ink:${t.ink}">
<header><a class="back" href="../index.html${cap ? '#/capstones' : '#/t/' + nums[0]}">← Back to the roadmap</a></header>
<main>
<nav class="crumbs" aria-label="Topics">${crumbs}</nav>
<h1>${esc(p.title)}</h1>
${top}
${p.body}
${end}
</main>
<script>
(() => { // same storage and keys as the roadmap page, so ticks stay in step
  const K = ${JSON.stringify(storageKey)}, read = () => { try { return JSON.parse(localStorage.getItem(K) || '{}') || {}; } catch { return {}; } };
  const boxes = [...document.querySelectorAll('.ck')], paint = () => { const s = read(); boxes.forEach(b => { b.checked = !!s[b.dataset.k]; }); };
  boxes.forEach(b => b.addEventListener('change', () => { const s = read(); if (b.checked) s[b.dataset.k] = 1; else delete s[b.dataset.k]; try { localStorage.setItem(K, JSON.stringify(s)); } catch {} }));
  addEventListener('storage', paint); addEventListener('pageshow', paint); paint();
})();
</script>
</body>
</html>
`);
  }
}
