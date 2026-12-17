// Builds ../index.html (a 3D roadmap atlas) from ./data/index.mjs.
// Run: node src/build.mjs        Data contract: references/data-contract.md in the roadmap skill.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const atlas = (await import(pathToFileURL(join(HERE, 'data', 'index.mjs')).href)).default;
const { meta, sectors: rawSectors, docs = [], projects = [] } = atlas;
const phases = atlas.phases.map(p => ({ method: [], read: [], code: [], ex: [], check: [], further: [], ...p }));

// ---------- validation: fail loudly, before anything is written ----------
const errors = [];
const need = (cond, msg) => { if (!cond) errors.push(msg); };
for (const k of ['title', 'short', 'slug']) need(meta && meta[k], `meta.${k} is required`);
need(Array.isArray(meta.axis) && meta.axis.length === 2, 'meta.axis must be [topLabel, bottomLabel]');
const nums = new Set();
for (const p of phases) {
  need(/^\d\d$/.test(p.num), `phase num "${p.num}" must be two digits`);
  need(!nums.has(p.num), `duplicate phase num ${p.num}`); nums.add(p.num);
  need(p.title && p.objective, `phase ${p.num} needs title and objective`);
  for (const e of p.ex) need(['warm', 'deep', 'brutal'].includes(e[0]), `phase ${p.num}: exercise tier "${e[0]}" must be warm|deep|brutal`);
  for (const f of p.further) need(f.length >= 3 && /^https?:\/\//.test(f[2]), `phase ${p.num}: further-reading entry needs [TYPE, title, url, note?]: ${JSON.stringify(f).slice(0, 80)}`);
}
const MOTIFS = ['spokes', 'tokens', 'traces', 'grid', 'tree', 'pages', 'rings'];
const sids = new Set();
for (const s of rawSectors) {
  need(/^[a-z]+$/.test(s.id), `sector id "${s.id}" must be lowercase letters only`);
  need(!sids.has(s.id), `duplicate sector id ${s.id}`); sids.add(s.id);
  need(['core', 'orbit'].includes(s.kind), `sector ${s.id}: kind must be core|orbit`);
  if (s.kind === 'core') need(MOTIFS.includes(s.motif), `sector ${s.id}: motif must be one of ${MOTIFS.join(', ')}`);
  for (const n of s.phases) need(nums.has(n), `sector ${s.id} lists unknown phase ${n}`);
}
const coreN = rawSectors.filter(s => s.kind === 'core').length;
need(coreN >= 3 && coreN <= 9, `use 3–9 core sectors (got ${coreN})`);
need(rawSectors.filter(s => s.kind === 'orbit').length <= 7, 'use at most 7 orbit sectors');
const secOf = {};
for (const s of rawSectors) for (const n of s.phases) { need(!secOf[n], `phase ${n} is in two sectors`); secOf[n] = s; }
for (const p of phases) need(secOf[p.num], `phase ${p.num} is in no sector`);
for (const d of docs) need(nums.has(d[2]), `doc ${d[0]} points at unknown phase ${d[2]}`);
for (const c of projects) need(c.id && c.name && c.pitch && c.hard && Array.isArray(c.milestones), `capstone ${c.id || '?'} needs id, name, pitch, hard, milestones`);
if (errors.length) { console.error('Atlas data has problems:\n  - ' + errors.join('\n  - ')); process.exit(1); }

// ---------- helpers ----------
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const strip = s => String(s).replace(/<[^>]+>/g, '');
const docUrl = key => /^https?:/.test(key) ? key : (meta.docsBase || '') + key;
const docMap = new Map(docs.map(([key, title, ph]) => [key, { key, title, ph }]));
const pad3 = n => String(n).padStart(3, '0');
const shortTitle = t => t.replace(/ — .*/, '');

function firstSentence(html) {
  const re = /[.!?](?=\s+[A-Z<])/g;
  let m;
  while ((m = re.exec(html))) {
    const before = html.slice(0, m.index + 1);
    if (/\b(e\.g|i\.e|vs|etc|Dr)\.$/.test(before)) continue;
    if ((before.match(/</g) || []).length !== (before.match(/>/g) || []).length) continue;
    if (strip(before).length < 90) continue; // too terse alone: keep the next sentence too
    return before;
  }
  return html;
}

// every doc appears somewhere: docs not in a phase's read list become "skim" in their primary phase
const listed = new Set(phases.flatMap(p => p.read.map(r => r[0])));
for (const p of phases) p.skim = [];
for (const d of docs) if (!listed.has(d[0])) phases.find(x => x.num === d[2]).skim.push(d[0]);

// further reading, deduped by URL
const normUrl = u => u.replace(/[#?].*$/, '').replace(/\/+$/, '').replace(/^https?:\/\/(www\.)?/, '').toLowerCase();
for (const p of phases) {
  const seen = new Set();
  p.further = p.further.filter(b => { const k = normUrl(b[2]); if (seen.has(k)) return false; seen.add(k); return true; });
}

function barcode(str, h = 22) {
  let x = 0; const bars = [];
  const bits = [...str].flatMap(ch => { const c = ch.charCodeAt(0); return [c & 3, (c >> 2) & 3, (c >> 4) & 3, (c >> 6) & 1]; });
  for (let i = 0; i < bits.length; i++) { const w = 1 + bits[i] % 3; if (i % 2 === 0) bars.push(`<rect x="${x}" width="${w}" height="${h}"/>`); x += w + 1; }
  return `<svg class="barcode" viewBox="0 0 ${x} ${h}" width="${x}" height="${h}" aria-hidden="true" focusable="false" preserveAspectRatio="none">${bars.join('')}</svg>`;
}

const ICON = {
  target: `<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><circle cx="10" cy="10" r="7.25" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="10" cy="10" r="3.4" fill="currentColor"/><path d="M10 0v4M10 16v4M0 10h4M16 10h4" stroke="currentColor" stroke-width="1.5"/></svg>`,
  route: `<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M3 2.5v11M3 4h10M3 8h7M3 12h10" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="1.5" y="2.5" width="3" height="3" fill="currentColor"/><rect x="1.5" y="10.5" width="3" height="3" fill="currentColor"/></svg>`,
  sources: `<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M2 2.5h5v11H2zM9 2.5h5v11H9zM3.5 5h2M10.5 5h2M3.5 7h2M10.5 7h2" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>`,
  outpost: `<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M3.5 15V1.5M3.5 2h9l-2.5 3 2.5 3h-9" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>`,
  save: `<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 1.5v8M4.5 6.5 8 10l3.5-3.5M2 11v3h12v-3" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>`,
  close: `<svg viewBox="0 0 14 14" aria-hidden="true" focusable="false"><path d="M2 2l10 10M12 2 2 12" stroke="currentColor" stroke-width="2"/></svg>`,
  chev: `<svg class="chev" viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="M2 4.5 6 8.5 10 4.5" fill="none" stroke="currentColor" stroke-width="1.75"/></svg>`,
  up: `<svg class="chev" viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="M2 7.5 6 3.5 10 7.5" fill="none" stroke="currentColor" stroke-width="1.75"/></svg>`,
  arrow: `<svg viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="M1 6h9M6.5 2.5 10 6 6.5 9.5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>`,
  back: `<svg viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="M11 6H2M5.5 2.5 2 6l3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>`,
  copy: `<svg viewBox="0 0 14 14" aria-hidden="true" focusable="false"><path d="M4.5 4.5h7v7h-7zM2.5 9.5v-7h7" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>`,
  xhair: `<svg viewBox="0 0 34 34" aria-hidden="true" focusable="false"><circle cx="17" cy="17" r="10" fill="none" stroke="currentColor" stroke-width="1.75"/><circle cx="17" cy="17" r="2.4" fill="currentColor"/><path d="M17 1v8M17 25v8M1 17h8M25 17h8" stroke="currentColor" stroke-width="1.75"/></svg>`,
};
const ext = (href, label) => `<a class="xl" href="${esc(href)}" target="_blank" rel="noopener">${label}<span class="xm" aria-hidden="true"></span><span class="vh"> (opens in a new tab)</span></a>`;

// source paths: tokens under meta.sourceRoots link to meta.sourceBase (a GitHub blob URL ending in /)
const ROOTS = (meta.sourceRoots || ['src']).map(r => r.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
const FILE_RE = new RegExp(`^((?:${ROOTS})\\/[\\w.\\-\\/]*[\\w\\/])$`);
const FILE_SCAN = new RegExp(`(?:${ROOTS})\\/[\\w.\\-]+(?:\\/[\\w.\\-]+)*`, 'g');
const blob = f => (meta.sourceBase || '') + f;
const tree = f => (meta.sourceBase || '').replace('/blob/', '/tree/') + f;
// deep paths (Java packages) display as module/…/dir/File.java; the link keeps the full path
const shortPath = p => { const s = p.replace(/\/$/, '').split('/'); return s.length > 4 ? `${s[0]}/…/${s.slice(-2).join('/')}${p.endsWith('/') ? '/' : ''}` : p; };
function sourceLabel(path) {
  if (/^https?:\/\//.test(path)) {
    const m = path.match(/^https?:\/\/github\.com\/([^/]+\/[^/]+)\/(?:blob|tree)\/[^/]+\/(.+)$/);
    return ext(path, `<code>${esc(m ? `${m[1].split('/')[1]}: ${shortPath(m[2])}` : path.replace(/^https?:\/\//, ''))}</code>`);
  }
  return path.split(/(\s—\s|\s\+\s|\s\/\s|,\s*|\s+)/).map(tok => {
    if (meta.sourceBase && FILE_RE.test(tok) && !tok.includes('*')) return ext(tok.endsWith('/') ? tree(tok) : blob(tok), `<code title="${esc(tok)}">${esc(shortPath(tok))}</code>`);
    if (/^\s—\s$/.test(tok)) return ' · ';
    if (/[\/.]/.test(tok) && !/\s/.test(tok)) return `<code>${esc(tok)}</code>`;
    return esc(tok);
  }).join('');
}
const tick = (key, label) => `<label class="tk"><input type="checkbox" data-k="${esc(key)}"><span class="bx"></span><span class="vh">${label}</span></label>`;
const TIER = { warm: 'Warm', deep: 'Deep', brutal: 'Brutal' };

// ---------- sectors: the 3D model ----------
const SECTORS = rawSectors.map(s => ({ ...s, motif: s.motif || '' }));
for (const s of SECTORS) {
  const files = [], seen = new Set();
  for (const n of s.phases) for (const [path] of phases.find(p => p.num === n).code) {
    for (const m of String(path).matchAll(FILE_SCAN)) {
      const f = m[0]; if (seen.has(f) || f.includes('*')) continue; seen.add(f);
      files.push([f.split('/').pop(), meta.sourceBase ? blob(f) : '']);
    }
  }
  s.files = files.filter(f => f[1]).slice(0, 12);
}

// ---------- you-are-here splatter ----------
function rngB(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
function splat(seed) {
  const R = rngB(seed), w = 200, h = 110, cx = 132, cy = 56, r0 = 34;
  let d = '';
  for (let t = 0; t <= 90; t++) {
    const a = t / 90 * Math.PI * 2;
    const r = r0 * (1 + 0.08 * Math.sin(5 * a + 1) + 0.05 * Math.sin(13 * a) + (R() < 0.16 ? R() * 0.32 : 0) - (R() < 0.1 ? R() * 0.12 : 0));
    d += (t ? 'L' : 'M') + (cx + r * Math.cos(a)).toFixed(1) + ' ' + (cy + r * Math.sin(a) * 0.92).toFixed(1);
  }
  let s = '';
  for (let i = 0; i < 7; i++) {
    const y = cy - r0 * 0.55 + R() * r0 * 1.0, len = 40 + R() * 110, th = 0.8 + R() * 3.2;
    s += `<rect x="${(cx - len - r0 * 0.4).toFixed(1)}" y="${y.toFixed(1)}" width="${(len + r0 * 0.6).toFixed(1)}" height="${th.toFixed(1)}"/>`;
  }
  for (let i = 0; i < 26; i++) {
    const a = R() * Math.PI * 2, rr = r0 * (1.05 + R() * 0.7);
    s += `<circle cx="${(cx + Math.cos(a) * rr).toFixed(1)}" cy="${(cy + Math.sin(a) * rr * 0.9).toFixed(1)}" r="${(0.5 + R() * 2.2).toFixed(1)}"/>`;
  }
  let holes = '';
  for (let i = 0; i < 30; i++) {
    const a = R() * Math.PI * 2, rr = Math.sqrt(R()) * r0 * 0.82;
    holes += `<circle cx="${(cx + Math.cos(a) * rr).toFixed(1)}" cy="${(cy + Math.sin(a) * rr).toFixed(1)}" r="${(0.5 + R() * 1.6).toFixed(1)}"/>`;
  }
  return `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true" focusable="false"><g fill="#FF5A2E"><path d="${d}Z"/>${s}</g><g fill="#000">${holes}</g></svg>`;
}

// ---------- specimens ----------
// commands: copyable setup / debugging recipes.  hex: an annotated byte dump (at most one per atlas).  html: trusted raw HTML.
let HX_RULES = '';
function hexSpecimen(sp) {
  const bytes = sp.bytes, F = sp.fields; // fields: [id, start, end, name, meaning]
  if (HX_RULES) throw new Error('only one hex specimen per atlas');
  const fieldOf = i => F.find(f => i >= f[1] && i <= f[2]) || ['none', i, i, '', ''];
  const rows = per => {
    const out = [];
    for (let r = 0; r < Math.ceil(bytes.length / per); r++) {
      const b1 = [], a1 = [];
      for (let c = 0; c < per && r * per + c < bytes.length; c++) {
        const i = r * per + c, b = bytes[i], f = fieldOf(i), fi = F.indexOf(f);
        const cls = `b f-${f[0]}${fi % 2 ? ' alt' : ''}${b === 0 ? ' z' : ''}`;
        b1.push(`<span class="${cls}" data-f="${f[0]}">${b.toString(16).padStart(2, '0').toUpperCase()}</span>`);
        a1.push(`<span class="${cls}" data-f="${f[0]}">${b >= 32 && b < 127 ? esc(String.fromCharCode(b)) : '.'}</span>`);
      }
      out.push(`<div class="hx-row"><span class="hx-off">${(r * per).toString(16).padStart(4, '0').toUpperCase()}</span><span class="hx-bytes">${b1.join('')}</span><span class="hx-ascii">${a1.join('')}</span></div>`);
    }
    return out.join('');
  };
  const legend = F.map(f => `<li><button type="button" data-f="${f[0]}" aria-describedby="hx-readout"><span class="lo">${f[1] === f[2] ? pad3(f[1]) : `${pad3(f[1])}–${pad3(f[2])}`}</span><span class="ln">${esc(f[3])}</span></button></li>`).join('');
  HX_RULES = F.map(f => `.hexplate[data-f="${f[0]}"] .f-${f[0]}`).join(',') + '{background:var(--lime);color:var(--lime-ink)!important}';
  const f0 = F[0];
  return `<figure class="hexplate" aria-label="${esc(sp.title)}">
  <div class="hx-head">${(sp.head || []).map(h => `<span>${esc(h)}</span>`).join('')}${barcode(meta.slug.toUpperCase(), 14)}</div>
  <div class="hx-grid hx-16" aria-hidden="true">${rows(16)}</div>
  <div class="hx-grid hx-8" aria-hidden="true">${rows(8)}</div>
  <p class="hx-readout" id="hx-readout"><span class="ro-off">${pad3(f0[1])}–${pad3(f0[2])}</span><span class="ro-name">${esc(f0[3])}</span><span class="ro-val">${esc(f0[4])}</span></p>
  <ol class="hx-legend" aria-label="Byte fields: point at one to highlight its bytes">${legend}</ol>
  <script type="application/json" id="hx-fields">${JSON.stringify(Object.fromEntries(F.map(f => [f[0], [f[1], f[2], f[3], f[4]]]))).replace(/</g, '\\u003c')}</script>
</figure>`;
}
let cmdN = 0;
function commands(items) {
  return `<div class="cmds">${items.map(([title, code]) => {
    const id = 'cmd-' + (++cmdN);
    const html = esc(code).split('\n').map(l => l.startsWith('#') ? `<span class="c">${l}</span>` : l).join('\n');
    const copyText = code.split('\n').filter(l => !/^\(\w+\)|^\w+> /.test(l)).join('\n'); // drop debugger / REPL prompt lines
    return `<div class="cmd"><div class="cmd-h"><h4>${esc(title)}</h4><button type="button" class="copy" data-target="${id}" aria-label="Copy: ${esc(title)}">${ICON.copy}<span class="lbl">Copy</span></button></div><pre id="${id}" data-copy="${esc(copyText)}"><code>${html}</code></pre></div>`;
  }).join('')}</div>`;
}
function specimen(p) {
  const sp = p.specimen; if (!sp) return '';
  const body = sp.type === 'hex' ? hexSpecimen(sp) : sp.type === 'commands' ? commands(sp.items) : sp.html;
  return `<section class="ds-sec"><h3>${esc(sp.title)}</h3>${body}</section>`;
}

// ---------- dossiers ----------
const ORDER = phases.map(p => p.num);
function dossier(p, idx) {
  const n = p.num, s = secOf[n];
  const readLi = key => { const d = docMap.get(key); const t = d ? d.title : key; return `<li>${tick(`r:${n}:${key}`, `Read: ${esc(t)}`)}${ext(docUrl(key), esc(t))}</li>`; };
  const code = p.code.map(([path, what], i) => String(path).startsWith('(')
    ? `<li><span class="nb" aria-hidden="true"></span><div><p class="src">${esc(path)}</p><p class="what">${what}</p></div></li>`
    : `<li>${tick(`c:${n}:${i}`, `Studied: ${esc(strip(path))}`)}<div><p class="src">${sourceLabel(path)}</p><p class="what">${what}</p></div></li>`).join('');
  const nSrc = p.code.filter(c => !String(c[0]).startsWith('(')).length;
  const exs = p.ex.map(([tier, title, body], i) => `<li>${tick(`x:${n}:${i}`, `Done: exercise ${n}.${i + 1}`)}<details><summary><span class="tier ${tier}">${TIER[tier]}</span><span class="ex-t">${title}</span>${ICON.chev}</summary><p>${body}</p></details></li>`).join('');
  const checks = p.check.map((q, i) => `<li>${tick(`q:${n}:${i}`, `Answered: checkpoint ${n}.${i + 1}`)}<p>${q}</p></li>`).join('');
  const further = p.further.map(([type, t, u, note]) => `<li><span class="ty">${esc(type)}</span><div>${ext(u, esc(t))}${note ? `<p>${note}</p>` : ''}</div></li>`).join('');
  const prev = phases[idx - 1], next = phases[idx + 1];
  const sec = (title, count, inner) => inner ? `<section class="ds-sec"><h3>${title}${count != null ? ` <span class="n">${count}</span>` : ''}</h3>${inner}</section>` : '';
  return `<article class="dossier" id="d${n}" aria-labelledby="d${n}-h" hidden>
  <header class="ds-bar"><span>P${n}</span><span>${esc(s.name)}</span><span class="ds-pct" data-pp="${n}">0%</span><button type="button" class="ds-x" data-close aria-label="Close topic, back to the ${esc(s.name)} map">${ICON.close}</button></header>
  <div class="ds-scroll">
    <div class="ds-hero">
      <h2 id="d${n}-h" tabindex="-1">${esc(p.title)}</h2>
      <p class="ds-obj">${firstSentence(p.objective)}</p>
      <div class="ds-meter"><span class="ds-track" aria-hidden="true"><span class="ds-fill" data-pf="${n}"></span></span><output data-pp="${n}">0%</output><span class="vh"> complete</span></div>
    </div>
    ${sec('How to learn it', null, p.method.length ? `<ol class="steps">${p.method.map(m => `<li>${esc(m)}</li>`).join('')}</ol>` : '')}
    ${sec('Read', p.read.length, p.read.length || p.skim.length ? `<ul class="chips">${p.read.map(r => readLi(r[0])).join('')}</ul>${p.skim.length ? `<details class="skim"><summary>+ ${p.skim.length} more to skim ${ICON.chev}</summary><ul class="chips">${p.skim.map(readLi).join('')}</ul></details>` : ''}` : '')}
    ${sec('Source', nSrc, p.code.length ? `<ul class="rows">${code}</ul>` : '')}
    ${specimen(p)}
    ${sec('Exercises', p.ex.length, p.ex.length ? `<ol class="exs">${exs}</ol>` : '')}
    ${sec('Checkpoint', p.check.length, p.check.length ? `<ol class="rows checks">${checks}</ol>` : '')}
    ${p.further.length ? `<details class="further"><summary>Further reading <span class="n">${p.further.length}</span><span class="opt">optional, to go deeper</span>${ICON.chev}</summary><ul>${further}</ul></details>` : ''}
    <nav class="ds-nav" aria-label="Neighbouring topics">${prev ? `<a href="#/s/${secOf[prev.num].id}/${prev.num}"><span>Previous · P${prev.num}</span><b>${esc(shortTitle(prev.title))}</b></a>` : ''}${next ? `<a class="next" href="#/s/${secOf[next.num].id}/${next.num}"><span>Next · P${next.num}</span><b>${esc(shortTitle(next.title))}</b></a>` : ''}</nav>
  </div>
</article>`;
}

// ---------- sheets ----------
function routeSheet() {
  const body = `<ol class="route">${phases.map(p => { const s = secOf[p.num]; return `<li data-done="${p.num}"><a href="#/s/${s.id}/${p.num}"><span class="rt-n">P${p.num}</span><span class="rt-t">${esc(p.title)}</span><span class="rt-s">${esc(s.name)}</span><span class="rt-bar" aria-hidden="true"><span class="bar-fill" data-pf="${p.num}"></span></span><span class="rt-p" data-pp="${p.num}">0%</span></a></li>`; }).join('')}</ol>`;
  return `<section class="sheet" id="sh-route" aria-labelledby="sh-route-h" hidden>
  <header class="sh-bar"><h2 id="sh-route-h" tabindex="-1">Route</h2><span>${phases.length} topics</span><button type="button" class="ds-x" data-close-sheet aria-label="Close route">${ICON.close}</button></header>
  <div class="sh-body">
    <p class="sh-title">Top to bottom</p>
    ${body}
  </div>
</section>`;
}
function outpostSheet() {
  if (!projects.length) return '';
  const rows = projects.map(c => {
    const diff = c.difficulty || 3, ph = c.phases || [];
    const ticks = Array.from({ length: 5 }, (_, i) => `<i class="${i < diff ? 'on' : ''}"></i>`).join('');
    return `<li class="cap" data-src="${esc(c.src || 'new')}" id="${esc(c.id.toLowerCase())}"><details>
      <summary><span class="cp-id">${esc(c.id)}</span><h3 class="cp-name">${esc(c.name)}</h3>
        <span class="cp-diff"><span class="vh">Difficulty ${diff} of 5</span><span class="dt${diff === 5 ? ' max' : ''}" aria-hidden="true">${ticks}</span></span>
        <span class="cp-ph" aria-label="Builds on topics ${ph.join(', ')}">${ph.map(n => `<span>P${n}</span>`).join('')}</span>
        <output class="cp-count">0%</output>${ICON.chev}</summary>
      <div class="cp-body">
        <div><p class="cp-pitch">${c.pitch}</p><p class="cp-hard"><b>Hard part.</b> ${c.hard}</p></div>
        <div class="cp-side"><h4>Milestones</h4><ol class="rows">${c.milestones.map((m, i) => `<li>${tick(`m:${c.id}:${i}`, `Milestone ${i + 1} of ${c.id} done`)}<p>${m}</p></li>`).join('')}</ol>
        ${(c.refs || []).length ? `<h4>Prior art</h4><ul class="refs">${c.refs.map(([t, u]) => `<li>${ext(u, esc(t))}</li>`).join('')}</ul>` : ''}</div>
      </div></details></li>`;
  }).join('');
  return `<section class="sheet" id="sh-outposts" aria-labelledby="sh-outposts-h" hidden>
  <header class="sh-bar"><h2 id="sh-outposts-h" tabindex="-1">Outposts</h2><span>Milestones <output id="cap-pct">0%</output></span><button type="button" class="ds-x" data-close-sheet aria-label="Close outposts">${ICON.close}</button></header>
  <div class="sh-body">
    <p class="sh-title">Capstone builds</p>
    <ol class="caps">${rows}</ol>
  </div>
</section>`;
}
// Sources: every outside reference grouped by the channel it came from, so the research is visible at a glance.
const CHANNELS = [
  ['DOCS', 'Official docs'], ['SOURCE', 'Source & GitHub'], ['REPO', 'Repositories'], ['ISSUE', 'Issues & PRs'],
  ['COURSE', 'University courses'], ['VIDEO', 'YouTube & talks'], ['TALK', 'Conference talks'], ['HN', 'Hacker News'],
  ['REDDIT', 'Reddit'], ['X', 'X posts'], ['BLOG', 'Blogs'], ['POST', 'Blogs'], ['PAPER', 'Papers'], ['BOOK', 'Books'],
  ['FORUM', 'Forums & mailing lists'], ['TOOL', 'Tools'],
];
function sourcesSheet() {
  const groups = new Map();
  const add = (type, title, url, where) => {
    const label = (CHANNELS.find(c => c[0] === String(type).toUpperCase()) || [type, String(type)])[1];
    if (!groups.has(label)) groups.set(label, new Map());
    const g = groups.get(label), k = normUrl(url);
    if (!g.has(k)) g.set(k, [title, url, where]);
  };
  for (const p of phases) for (const [type, t, u] of p.further) add(type, t, u, `P${p.num}`);
  for (const c of projects) for (const [t, u] of c.refs || []) add(/github\.com/.test(u) ? 'REPO' : 'BLOG', t, u, c.id);
  const order = [...new Set(CHANNELS.map(c => c[1]))];
  const sorted = [...groups.entries()].sort((a, b) => (order.indexOf(a[0]) + 1 || 99) - (order.indexOf(b[0]) + 1 || 99));
  const total = sorted.reduce((s, [, g]) => s + g.size, 0);
  const searched = (meta.searched || []).map(([ch, what]) => `<li><b>${esc(ch)}</b><span>${esc(what)}</span></li>`).join('');
  const lists = sorted.map(([label, g]) => `<div class="lib-group"><h3>${esc(label)}<span>${g.size}</span></h3><ul>${[...g.values()].map(([t, u, where]) => `<li><span class="src-at">${esc(where)}</span><a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}<span class="vh"> (opens in a new tab)</span></a></li>`).join('')}</ul></div>`).join('');
  return `<section class="sheet" id="sh-sources" aria-labelledby="sh-sources-h" hidden>
  <header class="sh-bar"><h2 id="sh-sources-h" tabindex="-1">Sources</h2><span>${total} links · ${docs.length} docs</span><button type="button" class="ds-x" data-close-sheet aria-label="Close sources">${ICON.close}</button></header>
  <div class="sh-body">
    <p class="sh-title">Where it came from</p>
    ${searched ? `<ul class="searched">${searched}</ul>` : ''}
    <div class="lib" style="margin-top:28px">${lists}</div>
  </div>
</section>`;
}

// ---------- engine scene labels & tray ----------
const nodes = SECTORS.map(s => `<a class="node${s.kind === 'orbit' ? ' sat' : ''}" href="#/s/${s.id}" data-go="#/s/${s.id}" data-s="${s.id}"><span>${esc(s.name)}</span><span class="nd-p" data-sp="${s.id}">0%</span></a>`).join('');
const tray = SECTORS.map(s => `<a class="tcard" href="#/s/${s.id}" data-go="#/s/${s.id}"><span class="tc-h"><span>${esc(s.name)}</span><span class="tc-kind" data-sp="${s.id}">0%</span></span><span class="tc-thumb" data-s="${s.id}" aria-hidden="true"></span><span class="tc-go" aria-hidden="true">${ICON.arrow}</span></a>`).join('');

const DATA = {
  title: meta.title, slug: meta.slug, storageKey: meta.storageKey || `${meta.slug}:v1`, axis: meta.axis,
  docCount: docs.length, order: ORDER,
  phases: Object.fromEntries(phases.map(p => [p.num, { t: shortTitle(p.title), s: secOf[p.num].id }])),
  sectors: SECTORS.map(({ id, name, kind, motif, role, phases: ph, files }) => ({ id, name, kind, motif, role, phases: ph, files })),
};

// ---------- assemble ----------
const dossiers = phases.map(dossier).join('\n'); // before CSS: the hex specimen fills HX_RULES
const SOURCES_CSS = '.searched{display:grid;gap:6px;margin-top:22px;max-width:90ch}.searched li{display:grid;grid-template-columns:18ch minmax(0,1fr);gap:16px;font-size:14px;color:var(--ink-2)}.searched b{font:600 11px/1.6 var(--mono);text-transform:uppercase;letter-spacing:.06em;color:var(--lime)}.lib-group .src-at{flex:none;width:4.2ch;font:600 11px/1 var(--mono);color:var(--ink-3)}';
const css = readFileSync(join(HERE, 'atlas.css'), 'utf8')
  .replace('/*__FONTS__*/', readFileSync(join(HERE, 'fonts.css'), 'utf8'))
  .replace('/*__HXRULES__*/', HX_RULES + SOURCES_CSS);
const js = readFileSync(join(HERE, 'client.js'), 'utf8');
const exTotal = phases.reduce((s, p) => s + p.ex.length, 0);

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(meta.title)}</title>
<meta name="description" content="A 3D, hands-on atlas of ${esc(meta.short)}: ${SECTORS.length} components, ${phases.length} topics, ${docs.length} official documents, ${exTotal} exercises and ${projects.length} capstone builds.">
<meta name="theme-color" content="#000000">
<link rel="preload" href="fonts/Archivo-normal-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="fonts/MartianMono-normal-latin.woff2" as="font" type="font/woff2" crossorigin>
<style>${css}</style>
<noscript><style>.scene,.hud,.bbar,.sector{display:none!important}.panel{position:static;transform:none;visibility:visible;width:auto;margin:56px 8px 8px}.dossier[hidden],.sheet[hidden]{display:flex!important}.sheet{position:static;margin:8px}body{overflow:auto}</style></noscript>
</head>
<body>
<a class="skip" href="#/route">Skip to the topic list</a>
<header class="top">
  <a class="tb-home" href="#/" aria-label="Engine overview">${ICON.target}</a>
  <h1 class="tb-title"><span class="main">${esc(meta.short)}</span><span class="sub">${esc(meta.sub || 'Engine atlas')}</span></h1>
  <p class="tb-pct"><span class="lbl">Complete</span><output id="g-pct">0.0%</output></p>
  <nav class="tb-btns" aria-label="Sections">
    <a class="tb-btn" href="#/route" data-go="#/route">${ICON.route}<span class="lbl">Route</span></a>
    ${projects.length ? `<a class="tb-btn" href="#/outposts" data-go="#/outposts">${ICON.outpost}<span class="lbl">Outposts</span></a>` : ''}
    <a class="tb-btn" href="#/sources" data-go="#/sources">${ICON.sources}<span class="lbl">Sources</span></a>
    <div class="save-wrap">
      <button type="button" class="tb-btn" id="save-btn" aria-expanded="false" aria-controls="save-panel">${ICON.save}<span class="lbl">Save</span><span class="vh"> progress</span></button>
      <div class="save-panel" id="save-panel" hidden>
        <p>Ticks live in this browser only. Export a copy to back them up or move them.</p>
        <button type="button" id="pm-export">Export <span>.json</span></button>
        <label for="pm-import">Import <span>.json</span><input type="file" id="pm-import" accept="application/json,.json"></label>
        <button type="button" id="pm-reset" class="danger">Clear all ticks</button>
        <p class="status" id="pm-status" role="status"></p>
      </div>
    </div>
  </nav>
</header>

<div class="hud" aria-hidden="true">
  <div class="ruler" id="ruler"><div class="rl-strip" id="rl-strip"></div><span class="rl-c"></span></div>
  <div class="hud-chips"><span class="chip"><b>Zoom</b><output id="h-zoom">50%</output></span><span class="chip"><b>X</b><output id="h-x">-0</output></span><span class="chip"><b>Y</b><output id="h-y">0</output></span><span class="chip"><b>R</b><output id="h-r">000°</output></span></div>
</div>

<main id="main">
<section class="scene" id="scene" aria-label="${esc(meta.short)} as a 3D model. Each layer and orbiting module opens its map.">
  <div class="stage">
    <canvas id="gl" aria-hidden="true"></canvas>
    <div class="decal" id="decal" aria-hidden="true">${splat(1729)}</div>
    <div class="xhair" id="xhair" aria-hidden="true">${ICON.xhair}</div>
    <div class="labels" id="labels">${nodes}</div>
    <p class="scene-help">Drag to rotate · scroll to zoom · pick a layer</p>
  </div>
  <div class="tray" id="tray" hidden>${tray}</div>
  <div class="bbar" id="bb-engine">
    <a class="bb" id="resume-btn" href="#/" data-go="#/"><span class="t">Resume</span>${ICON.arrow}</a>
    <button type="button" class="bb" id="tray-btn" aria-expanded="false" aria-controls="tray"><span class="t">All components</span>${ICON.up}</button>
  </div>
</section>

<section class="sector" id="sector" aria-labelledby="sec-h" hidden>
  <div class="board-wrap" id="board-wrap"><div class="board" id="board"></div></div>
  <div class="sec-info"><h2 id="sec-h" tabindex="-1">Sector</h2><p class="role" id="sec-role"></p><p class="meta"><span id="sec-n">0 topics</span><span><output id="sec-p" data-sp="${SECTORS[0].id}">0%</output> complete</span></p></div>
  <p class="sec-help">Drag to pan · pick a marker<br>Diamonds open source files</p>
  <div class="dd" id="dd-topics" hidden></div>
  <div class="dd" id="dd-map" hidden></div>
  <div class="bbar bb-sector" id="bb-sector" hidden>
    <a class="bb ghost" href="#/" aria-label="Back to the engine">${ICON.back}<span class="t">Engine</span></a>
    <button type="button" class="bb" aria-expanded="false" aria-controls="dd-topics"><span class="t">Topics</span>${ICON.up}</button>
    <button type="button" class="bb" id="bb-map" aria-expanded="false" aria-controls="dd-map"><span class="t">Map</span>${ICON.up}</button>
  </div>
</section>

<aside class="panel" id="panel" aria-label="Topic dossier">
${dossiers}
</aside>

${routeSheet()}
${outpostSheet()}
${sourcesSheet()}
</main>
<script type="application/json" id="atlas-data">${JSON.stringify(DATA).replace(/</g, '\\u003c')}</script>
<script>${js}</script>
</body>
</html>
`;

writeFileSync(join(ROOT, 'index.html'), html);
const furtherTotal = phases.reduce((s, p) => s + p.further.length, 0);
const thin = phases.filter(p => p.ex.length < 4 || !p.ex.some(e => e[0] === 'brutal') || p.check.length < 3 || p.further.length < 5 || p.method.length < 3).map(p => p.num);
console.log(`index.html written: ${(html.length / 1024).toFixed(0)} KB · topics ${phases.length} · sectors ${SECTORS.length} · docs ${docs.length} · exercises ${exTotal} · further reading ${furtherTotal} · capstones ${projects.length}`);
if (thin.length) console.warn(`Below the depth bar (needs ≥3 method steps, ≥4 exercises incl. a brutal one, ≥3 checkpoint questions, ≥5 further reading): P${thin.join(', P')}`);
