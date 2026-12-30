(() => {
'use strict';
const RANK = { drill: 0, warm: 1, deep: 2, brutal: 3, build: 4 };
const isBuild = e => String(e[0]).toLowerCase() === 'build';
const D = window.DATA, KEY = D.meta.storageKey;
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const P = D.phases, byNum = new Map(P.map(p => [p.num, p]));
const tierOf = new Map(); D.tiers.forEach((t, i) => { t.i = i; t.phases.forEach(n => tierOf.set(n, t)); });
const secOf = new Map(); D.sectors.forEach(s => s.phases.forEach(n => secOf.set(n, s)));
const docTitle = new Map(D.docs.map(d => [d[0], d[1]]));
const docUrl = k => /^https?:/.test(k) ? k : D.meta.docsBase + k;
const order = D.tiers.flatMap(t => t.phases);

// ---------- progress: same keys as the earlier atlas, so existing ticks carry over
let S = {};
try { S = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { S = {}; }
try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const keysOf = p => [...p.read.map(r => `r:${p.num}:${r[0]}`), ...p.code.map((_, i) => `c:${p.num}:${i}`), ...p.ex.map((_, i) => `x:${p.num}:${i}`), ...p.check.map((_, i) => `q:${p.num}:${i}`), ...finIds(p).map(id => `f:${id}`)];
const tid = n => (byNum.get(n)?.mk ? 'M' : 'P') + n; // market topics are M**, Flink topics P**
const finIds = p => (p.sub || []).flatMap(s => s.fin || []);
// link to the problem statement page of an exercise (x:), a how-to step (h:) or a capstone id
const plink = k => D.problems && D.problems[k] ? ` <a class="plink" href="problems/${D.problems[k]}.html">Problem statement</a>` : '';
const ratio = ks => ks.length ? ks.filter(k => S[k]).length / ks.length : 0;
const pctOf = p => ratio(keysOf(p));
// finance terms are read inside the topics; each has one home subtopic and a "got it" tick keyed by its stable id
const FG = (D.finance && D.finance.groups) || [], FPATH = (D.finance && D.finance.path) || [];
const termById = new Map(FG.flatMap(g => g.terms.map(t => [t.id, t])));
const homeOf = new Map(P.flatMap(p => finIds(p).map(id => [id, p.num])));
const termHref = id => `#/t/${homeOf.get(id)}/${id}`;
const allKeys = () => [...P.flatMap(keysOf), ...D.projects.flatMap(c => (c.milestones || []).map((_, i) => `m:${c.id}:${i}`))];
// the Market build: every 'build' step in the classic topics plus everything in the market topics
const buildKeys = () => P.flatMap(p => p.mk ? keysOf(p).filter(k => !k.startsWith('f:')) : p.ex.map((e, i) => isBuild(e) ? `x:${p.num}:${i}` : null).filter(Boolean));
const fmt = r => (r * 100).toFixed(r > 0 && r < .1 ? 1 : 0) + '%';
// a topic is ready once everything it builds on is at least half done
const stateOf = p => { const r = pctOf(p); if (r >= 1) return 'done'; if (r > 0) return 'progress'; return (D.prereqs[p.num] || []).every(n => pctOf(byNum.get(n)) >= .5) ? 'ready' : 'locked'; };
const LABEL = { done: 'Mastered', progress: 'In progress', ready: 'Ready', locked: 'Locked' };
const nextTopic = () => order.map(n => byNum.get(n)).find(p => pctOf(p) < 1 && stateOf(p) !== 'locked') || P.find(p => pctOf(p) < 1);
const ring = (r, c) => { const R = 11, L = 2 * Math.PI * R; return `<svg class="ring" width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><circle cx="15" cy="15" r="${R}" fill="none" stroke="rgba(0,0,0,.1)" stroke-width="4"/><circle cx="15" cy="15" r="${R}" fill="none" stroke="${c}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${(L * r).toFixed(1)} ${L.toFixed(1)}" transform="rotate(-90 15 15)"/></svg>`; };

// ---------- shell
$('#app').innerHTML = `
<header class="top">
  <a class="brand" href="#/"><svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><circle cx="15" cy="6" r="4" fill="#E6B53C"/><circle cx="6" cy="24" r="4" fill="#F5F0E3"/><circle cx="24" cy="24" r="4" fill="#F5F0E3"/><path d="M15 10v5M15 15L7 21M15 15l8 6" stroke="#E6B53C" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg><b>${esc(D.meta.short)} tech tree</b><span>Learn it by building Dalal Stream, an NSE/BSE market platform</span></a>
  <nav aria-label="Sections">
    <a href="#/" data-v="tree">Tree</a>
    <a href="#/build" data-v="build">Build</a>
    <a href="#/capstones" data-v="capstones">Capstones</a>
    <a href="#/sources" data-v="sources" class="hide-s">Sources</a>
    <div class="menu"><button type="button" id="savebtn" aria-expanded="false" aria-haspopup="true">Save</button>
      <ul id="savemenu" hidden>
        <li><button type="button" data-act="export">Export progress (.json)</button></li>
        <li><button type="button" data-act="import">Import progress…</button></li>
        <li><button type="button" data-act="reset">Clear all ticks…</button></li>
      </ul></div>
    <div class="pct" title="Everything ticked, across topics and capstones"><b id="pct">0%</b><span>mastered</span></div>
  </nav>
</header>
<main id="view"></main>
<div class="scrim" id="scrim"></div>
<aside class="drawer" id="drawer" aria-label="Topic" aria-hidden="true"></aside>
<input type="file" id="importfile" accept="application/json,.json" hidden>`;

// ---------- the tree
function nodeHtml(p, nx) {
  const t = tierOf.get(p.num), s = secOf.get(p.num), st = stateOf(p), r = pctOf(p);
  return `<a class="node ${st}${nx === p ? ' next' : ''}${p.mk ? ' mk' : ''}" href="#/t/${p.num}" id="n${p.num}" data-n="${p.num}" style="--accent:${t.color};--accent-ink:${t.ink}">
    <span class="hd"><span class="num">${tid(p.num)}</span><span class="sec">${esc(s ? s.name : '')}</span>${ring(r, t.color)}</span>
    <span class="t">${esc(p.title)}</span>
    <span class="st">${LABEL[st]}${r > 0 && r < 1 ? ' · ' + fmt(r) : ''}</span>${finIds(p).length ? `<span class="fc">₹ ${finIds(p).length} finance terms</span>` : ''}</a>`;
}
function treeView() {
  const nx = nextTopic();
  return `<section class="intro"><div><h1>Apache Flink, <em>unlocked</em> topic by topic</h1>
    <p>One project drives the tree, Dalal Stream: NSE/BSE data into Kafka, Flink jobs, results in SQLite. Every topic ends in a Market build step; striped cards are the platform's own topics. The finance you need is taught inside each topic, where it first matters.</p></div>
    <div class="keys"><span class="key"><i class="done"></i>Mastered</span><span class="key"><i class="prog"></i>In progress</span><span class="key"><i class="ready"></i>Ready</span><span class="key"><i class="lock"></i>Locked</span><a class="key bk" href="#/build"><i class="mkk"></i>Market build · ${fmt(ratio(buildKeys()))}</a></div></section>
  ${nx ? `<a class="next-cta" href="#/t/${nx.num}"><span><small>Next up · ${tid(nx.num)} · ${fmt(pctOf(nx))}</small><b>${esc(nx.title)}</b></span><span class="arrow">→</span></a>` : ''}
  <div class="scroller"><div class="board" id="board"><svg id="edges" aria-hidden="true"></svg>
    ${D.tiers.map(t => `<div class="tier"><h2>${esc(t.name)} <small>${fmt(ratio(t.phases.flatMap(n => keysOf(byNum.get(n)))))}</small></h2>${t.phases.map(n => nodeHtml(byNum.get(n), nx)).join('')}</div>`).join('')}
  </div></div>`;
}
function drawEdges() {
  const board = $('#board'), svg = $('#edges'); if (!board || !svg || getComputedStyle(svg).display === 'none') return;
  const b = board.getBoundingClientRect(), box = n => { const r = $('#n' + n).getBoundingClientRect(); return { l: r.left - b.left, r: r.right - b.left, t: r.top - b.top, y: r.top - b.top + r.height / 2, b: r.bottom - b.top }; };
  let g = '';
  for (const p of P) for (const q of D.prereqs[p.num] || []) {
    const a = box(q), z = box(p.num), same = tierOf.get(q) === tierOf.get(p.num);
    const lit = pctOf(byNum.get(q)) >= .5, col = lit ? '#E6B53C' : '#3A6A6E', w = lit ? 2.6 : 2;
    let d;
    if (same) { const x = a.l - 2, bend = 22 + Math.min(40, Math.abs(z.y - a.y) / 6); d = `M${x} ${a.y}C${x - bend} ${a.y} ${x - bend} ${z.y} ${x} ${z.y}`; }
    else { const x1 = a.r + 2, x2 = z.l - 2, dx = Math.max(40, (x2 - x1) / 2); d = `M${x1} ${a.y}C${x1 + dx} ${a.y} ${x2 - dx} ${z.y} ${x2} ${z.y}`; }
    g += `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" ${lit ? '' : 'stroke-dasharray="1 6"'} opacity="${lit ? .95 : .8}"/>`;
    g += `<circle cx="${same ? a.l - 2 : z.l - 2}" cy="${z.y}" r="3.4" fill="${col}"/>`;
  }
  svg.setAttribute('viewBox', `0 0 ${board.scrollWidth} ${board.scrollHeight}`);
  svg.innerHTML = g;
}

// ---------- topic drawer
const tick = (k, inner) => `<li><input class="ck" type="checkbox" autocomplete="off" data-k="${esc(k)}" ${S[k] ? 'checked' : ''} aria-label="Done"><span class="it">${inner}</span></li>`;
const shortPath = p => { const s = p.replace(/\/$/, '').split('/'); return s.length > 4 ? `${s[0]}/…/${s.slice(-2).join('/')}${p.endsWith('/') ? '/' : ''}` : p; };
function codeItem(path) {
  if (/^https?:\/\//.test(path)) { const m = path.match(/^https?:\/\/github\.com\/[^/]+\/([^/]+)\/(?:blob|tree)\/[^/]+\/(.+)$/); return `<a href="${esc(path)}" target="_blank" rel="noopener"><code>${esc(m ? `${m[1]}: ${shortPath(m[2])}` : path.replace(/^https?:\/\//, ''))}</code></a>`; }
  const [file, ...rest] = path.split(/\s—\s/), fns = rest.join(' — ');
  const isFile = (D.meta.sourceRoots || []).some(r => file.startsWith(r + '/') || file === r);
  const href = isFile ? (file.endsWith('/') ? D.meta.sourceBase.replace('/blob/', '/tree/') : D.meta.sourceBase) + file : '';
  return (href ? `<a href="${esc(href)}" target="_blank" rel="noopener" title="${esc(file)}"><code>${esc(shortPath(file))}</code></a>` : `<code>${esc(file)}</code>`) + (fns ? `<span class="fn">${esc(fns)}</span>` : '');
}

// ---------- topic body: outline of subtopics, then each subtopic with its reading, source, steps and optional links
const shortUrl = u => { const m = u.match(/^https?:\/\/(?:www\.)?([^/#?]+)([^#?]*)(#.*)?/); if (!m) return u; const last = m[2].replace(/\/$/, '').split('/').pop().replace(/\.(html?|md|php)$/, ''); return (last ? last + ' · ' : '') + m[1]; };
const readTick = (p, [k, note]) => tick(`r:${p.num}:${k}`, `<a href="${esc(docUrl(k))}" target="_blank" rel="noopener">${esc(docTitle.get(k) || shortUrl(k))}</a>${note ? `<span class="n">${note}</span>` : ''}`);
const codeTick = (p, [path, note], j) => tick(`c:${p.num}:${j}`, codeItem(path) + (note ? `<span class="n">${note}</span>` : ''));
const frItem = f => `<div class="fr"><span class="ty">${esc(f[0])}</span><div><a href="${esc(f[2])}" target="_blank" rel="noopener">${esc(f[1])}</a>${f[3] ? `<p>${esc(f[3])}</p>` : ''}</div></div>`;
const TYPE_LABEL = { DOCS: 'Docs', BLOG: 'Article', COURSE: 'Course', VIDEO: 'Video', BOOK: 'Book', PAPER: 'Paper', POST: 'Post', FORUM: 'Forum', TOOL: 'Tool' };
const linkItem = l => `<a href="${esc(l[2])}" target="_blank" rel="noopener"><span class="ty">${esc(TYPE_LABEL[l[0]] || l[0])}</span>${esc(l[1])}</a>`;
function termCard(t) {
  return `<article class="term" id="term-${esc(t.id)}">
    <div class="th"><input class="ck" type="checkbox" autocomplete="off" data-k="f:${esc(t.id)}" ${S['f:' + t.id] ? 'checked' : ''} aria-label="Got it: ${esc(t.term)}"><h5>${esc(t.term)}</h5>${(t.aka || []).length ? `<span class="aka">${esc(t.aka.join(' · '))}</span>` : ''}</div>
    <p class="def">${esc(t.def)}</p>
    ${t.formula ? `<pre class="fx"><code>${esc(t.formula)}</code></pre>` : ''}
    ${t.why ? `<p class="why"><b>In Dalal Stream</b>${esc(t.why)}</p>` : ''}
    <div class="tlinks">${(t.links || []).map(linkItem).join('')}</div>
    ${(t.see || []).length ? `<div class="chips">${t.see.filter(id => homeOf.has(id)).map(id => `<a class="see" href="${termHref(id)}">${esc(termById.get(id).term)}</a>`).join('')}</div>` : ''}</article>`;
}
function finBlock(s, id) {
  const stages = (s.stages || []).map(i => FPATH[i]).map(st => `<div class="stage"><b>${esc(st.t)}</b>${st.note ? `<p>${esc(st.note)}</p>` : ''}<div class="tlinks">${st.links.map(linkItem).join('')}</div></div>`).join('');
  const terms = (s.fin || []).map(id => termById.get(id));
  if (!stages && !terms.length) return '';
  return `<div class="fin" id="${id}">` + (stages ? `<h4>₹ Finance reading</h4>${stages}` : '') + (terms.length ? `<h4>₹ Finance <small>${terms.length} terms</small></h4><div class="terms">${terms.map(termCard).join('')}</div>` : '') + '</div>';
}
function topicBody(p) {
  if (!p.sub) return `<section><h3>How to learn it</h3><ol class="steps">${p.method.map(m => `<li>${m}</li>`).join('')}</ol></section>
  <section><h3>Read <small>${p.read.length}</small></h3><ul class="ticks">${p.read.map(x => readTick(p, x)).join('')}</ul></section>
  <section><h3>Source <small>${p.code.length}</small></h3><ul class="ticks">${p.code.map((x, j) => codeTick(p, x, j)).join('')}</ul></section>
  <details><summary>Further reading <small>${p.further.length} · optional</small></summary><div class="body">${p.further.map(frItem).join('')}</div></details>`;
  const outline = `<section class="outline"><h3>In this topic <small>${p.sub.length} subtopics</small></h3><ol>${p.sub.map((s, i) => `<li><button type="button" data-sub="sub-${p.num}-${i}"><b>${esc(s.t)}</b><span>${s.pts.join(' · ')}${(s.fin || []).length ? ` · <em>Finance: ${s.fin.map(id => esc(termById.get(id).term)).join(', ')}</em>` : ''}</span></button></li>`).join('')}</ol></section>`;
  const part = (n, title, body, cls = '') => `<div class="pt ${cls}"><h4><i>${n}</i>${title}</h4>${body}</div>`;
  const blocks = p.sub.map((s, i) => {
    const L = s.lesson, src = p.code[L.cmp.c], rest = (s.c || []).filter(j => j !== L.cmp.c), fr = (s.f || []).map(j => p.further[j]).filter(f => f[0] !== 'BOOK');
    const books = L.deep.length ? `<ul class="deep">${L.deep.map(d => `<li><a href="${esc(d.href)}" target="_blank" rel="noopener">${d.title}</a>${d.by ? `<small>${esc(d.by)}</small>` : ''}${d.sec ? `<b>Read: ${d.sec}</b>` : ''}<span><em>What you get:</em> ${d.get}.${d.note ? ` ${esc(d.note)}` : ''}</span></li>`).join('')}</ul>` : '<p class="nobook">No book I could check covers this well. Use the docs and links below.</p>';
    const fin = finBlock(s, `fin-${p.num}-${i}`), nt = (s.fin || []).length;
    return `<section class="subt${s.mk ? ' mk' : ''}" id="sub-${p.num}-${i}"><h3><span class="sn">${i + 1}</span>${esc(s.t)}</h3>
    ${part(1, 'The question', `<p class="ask">${L.q}</p>`)}
    ${part(2, 'Why it matters', `<p>${L.why}</p>`)}
    ${part(3, 'The idea', `<div class="idea">${L.idea}</div>${fin ? `<details class="findet"><summary>₹ Finance words used here <small>${nt ? nt + ' terms' : 'reading'}</small></summary><div class="body">${fin}</div></details>` : ''}`)}
    ${part(4, 'Build it', `<p>${L.build.do}</p><dl class="io"><dt>Input</dt><dd>${L.build.in}</dd><dt>Expected output</dt><dd>${L.build.out}</dd></dl><details class="hints"><summary>Hints <small>${L.build.hints.length}</small></summary><div class="body"><ul>${L.build.hints.map(h => `<li>${h}</li>`).join('')}</ul></div></details>${L.build.slug ? `<a class="plink" href="problems/${L.build.slug}.html">Full problem statement</a>` : ''}`)}
    ${part(5, 'Compare with the real code', `<ul class="ticks">${tick(`c:${p.num}:${L.cmp.c}`, `${codeItem(src[0].split(/\s—\s|; (?=flink)/)[0])}<span class="look">Look at <code>${esc(L.cmp.m)}</code> only.</span><span class="n"><b>Answer this:</b> ${L.cmp.q}</span>`)}</ul>`)}
    ${part(6, 'Check yourself', `<ol class="self">${L.check.map(([q, a]) => `<li><details><summary><span>${q}</span></summary><div class="body">${a}</div></details></li>`).join('')}</ol>`)}
    ${part(7, 'Go deeper', books + ((s.r || []).length ? `<h5>Official docs</h5><ul class="ticks">${s.r.map(j => readTick(p, p.read[j])).join('')}</ul>` : '') + (fr.length ? `<h5>Articles, talks and papers <small>optional</small></h5><div class="body sf">${fr.map(frItem).join('')}</div>` : '')
      + (rest.length ? `<details class="more"><summary>More source files <small>${rest.length} · optional</small></summary><div class="body"><ul class="ticks">${rest.map(j => codeTick(p, p.code[j], j)).join('')}</ul></div></details>` : ''))}
  </section>`; }).join('');
  const n = finIds(p).length;
  const jump = n ? `<section class="finjump"><h3>₹ Finance in this topic <small>${n} terms</small></h3><div>${p.sub.map((s, i) => (s.fin || []).length ? `<button type="button" data-sub="fin-${p.num}-${i}">${i + 1}. ${esc(s.t)} <b>${s.fin.length}</b></button>` : '').join('')}</div></section>` : '';
  return jump + outline + blocks;
}
document.addEventListener('click', e => { const b = e.target.closest('[data-sub]'); if (!b) return; const t = document.getElementById(b.dataset.sub); if (t) { t.closest('details')?.setAttribute('open', ''); t.scrollIntoView({ block: 'start' }); } });
function drawer(p) {
  const t = tierOf.get(p.num), s = secOf.get(p.num), i = order.indexOf(p.num), prev = byNum.get(order[i - 1]), next = byNum.get(order[i + 1]);
  const r = pctOf(p), readSet = new Set(p.read.map(x => x[0]));
  const more = D.docs.filter(d => d[2] === p.num && !readSet.has(d[0]));
  const spec = [].concat(p.specimen || []).filter(x => x && x.type === 'commands');
  const pre = D.prereqs[p.num] || [], unlocks = P.filter(q => (D.prereqs[q.num] || []).includes(p.num));
  return `<div class="cap" style="--accent-ink:${t.ink}"><span class="num">${tid(p.num)}</span><span class="sec">${esc(t.name)} · ${esc(s ? s.name : '')}</span><button type="button" data-act="close">Close</button></div>
  <div class="in" style="--accent:${t.color};--accent-ink:${t.ink}">
  <h2>${esc(p.title)}</h2>
  <p class="obj">${p.objective}</p>
  <div class="meter"><span class="bar"><i id="dbar" style="width:${r * 100}%"></i></span><span id="dpct">${fmt(r)}</span></div>
  ${pre.length || unlocks.length ? `<div class="prereq">${pre.length ? 'Builds on ' + pre.map(n => `<a href="#/t/${n}">${tid(n)}</a>`).join('') : ''}${unlocks.length ? '&nbsp; Unlocks ' + unlocks.map(q => `<a href="#/t/${q.num}">${tid(q.num)}</a>`).join('') : ''}</div>` : ''}
  ${topicBody(p)}
  ${spec.map(x => `<section><h3>${esc(x.title)}</h3>${x.items.map(([tt, c]) => `<div class="cmd"><header><span>${esc(tt)}</span><button type="button" data-copy>Copy</button></header><pre><code>${esc(c)}</code></pre></div>`).join('')}</section>`).join('')}
  ${p.ex.some(isBuild) ? `<section class="mkb"><h3>Market build <small>${p.ex.filter(isBuild).length} steps · apply this topic to the platform</small></h3><ol class="ticks">${p.ex.map((e, j) => [e, j]).filter(([e]) => isBuild(e)).map(([[, title, body], j]) => tick(`x:${p.num}:${j}`, `<span class="quest"><b>${esc(title)}</b><p>${body}</p>${plink(`x:${p.num}:${j}`)}</span>`)).join('')}</ol></section>` : ''}
  <section><h3>Exercises <small>${p.ex.filter(e => !isBuild(e)).length}</small></h3><ul class="ticks">${p.ex.map((e, j) => [e, j]).filter(([e]) => !isBuild(e)).sort((a, b) => (RANK[String(a[0][0]).toLowerCase()] ?? 9) - (RANK[String(b[0][0]).toLowerCase()] ?? 9) || a[1] - b[1]).map(([[tier, title, body], j]) => { const k = String(tier).toLowerCase(); return tick(`x:${p.num}:${j}`, `<span class="quest"><span class="tier-b ${k}"><i></i>${k}</span><b>${esc(title)}</b><p>${body}</p>${plink(`x:${p.num}:${j}`)}</span>`); }).join('')}</ul></section>
  <section><h3>Checkpoints <small>${p.check.length}</small></h3><ul class="ticks">${p.check.map((q, j) => tick(`q:${p.num}:${j}`, q)).join('')}</ul></section>
  ${more.length ? `<details><summary>More docs for this topic <small>${more.length}</small></summary><div class="body">${more.map(d => `<div class="fr"><span class="ty">DOCS</span><div><a href="${esc(docUrl(d[0]))}" target="_blank" rel="noopener">${esc(d[1])}</a></div></div>`).join('')}</div></details>` : ''}
  <div class="pager">${prev ? `<a href="#/t/${prev.num}"><small>← ${tid(prev.num)}</small>${esc(prev.title)}</a>` : ''}${next ? `<a href="#/t/${next.num}"><small>${tid(next.num)} →</small>${esc(next.title)}</a>` : ''}</div>
  </div>`;
}

// ---------- capstones and sources
function capstones() {
  return `<div class="page"><h1>Capstones</h1><p>${D.projects.length} cross-layer builds with no tutorial to copy. Each names the internals it forces and ends in a measured or fault-tested milestone.</p>
  <div class="quests">${D.projects.map(c => `<article class="qc" id="${esc(c.id)}"><div class="hd"><span class="id">${esc(c.id)}</span>${c.src === 'yours' ? '<span class="yours">Your goal</span>' : ''}<span class="stars" title="Difficulty ${c.difficulty} of 5">${[1, 2, 3, 4, 5].map(n => `<i class="${n <= c.difficulty ? 'on' : ''}"></i>`).join('')}</span></div>
    <div class="bd"><h3>${esc(c.name)}</h3><p>${c.pitch}</p>${c.hard ? `<p class="hard"><b>Forces:</b> ${c.hard}</p>` : ''}${plink(c.id)}
    <div class="chips">${(c.phases || []).filter(n => byNum.has(n)).map(n => `<a href="#/t/${n}">${tid(n)}</a>`).join('')}</div>
    <ul class="ticks">${(c.milestones || []).map((m, i) => tick(`m:${c.id}:${i}`, m)).join('')}</ul>
    <div class="refs">${(c.refs || []).map(r => `<a href="${esc(r[1])}" target="_blank" rel="noopener">${esc(r[0])}</a>`).join('')}</div></div></article>`).join('')}</div></div>`;
}
// ---------- the project, in learning order: every build step and market topic on one page
function buildView() {
  const rows = order.map(n => byNum.get(n)).map(p => {
    const t = tierOf.get(p.num);
    if (p.mk) return `<article class="bstep mk" style="--accent:${t.color};--accent-ink:${t.ink}"><a class="bh" href="#/t/${p.num}"><span class="num">${tid(p.num)}</span><b>${esc(p.title)}</b><span class="bp">${fmt(pctOf(p))}</span></a>
      <p class="bo">${p.objective}</p><div class="chips">${(p.sub || []).map((s, i) => `<a href="#/t/${p.num}">${esc(s.t)}</a>`).join('')}</div></article>`;
    const steps = p.ex.map((e, j) => [e, j]).filter(([e]) => isBuild(e)); if (!steps.length) return '';
    const ks = steps.map(([, j]) => `x:${p.num}:${j}`), ms = (p.sub || []).find(s => s.mk);
    return `<article class="bstep" style="--accent:${t.color};--accent-ink:${t.ink}"><a class="bh" href="#/t/${p.num}"><span class="num">${tid(p.num)}</span><b>${esc(ms ? ms.t.replace(/^Market build\s*·\s*/, '') : p.title)}</b><span class="bp">${fmt(ratio(ks))}</span></a>
      <small class="bt">Uses ${esc(p.title)}</small><ol class="ticks">${steps.map(([[, title, body], j]) => tick(`x:${p.num}:${j}`, `<span class="quest"><b>${esc(title)}</b><p>${body}</p>${plink(`x:${p.num}:${j}`)}</span>`)).join('')}</ol></article>`;
  }).join('');
  const mine = D.projects.filter(c => c.src === 'yours' && (c.phases || []).some(n => byNum.get(n)?.mk));
  return `<div class="page build"><h1>Dalal Stream <small>${fmt(ratio(buildKeys()))}</small></h1>
  <p>NSE/BSE feeds and exchange data → Kafka → Flink → SQLite. The steps run in tree order; each one uses the topic it sits in.</p>
  ${mine.map(c => `<a class="goal" href="#/capstones"><span class="id">${esc(c.id)}</span><b>${esc(c.name)}</b></a>`).join('')}
  <div class="bsteps">${rows}</div></div>`;
}
function sources() {
  const seen = new Set(), groups = {};
  for (const p of P) for (const f of p.further) { if (seen.has(f[2])) continue; seen.add(f[2]); (groups[f[0]] ||= []).push([f, p.num]); }
  const rows = D.meta.searched.map(([c, w]) => { const m = String(w).match(/^(.*?)\s·\s(\d+) kept$/); return [c, m ? m[1] : w, m ? m[2] : '']; });
  return `<div class="page"><h1>Sources</h1><p>Every channel searched on ${esc(D.meta.researched)}, with what each produced.</p>
  <table class="srcs"><thead><tr><th>Channel</th><th>Searched for</th><th>Kept</th></tr></thead><tbody>${rows.map(([c, w, n]) => `<tr><td><b>${esc(c)}</b></td><td>${esc(w)}</td><td>${esc(n)}</td></tr>`).join('')}</tbody></table>
  ${Object.keys(groups).sort().map(t => `<div class="grp"><h3>${esc(t)} · ${groups[t].length}</h3>${groups[t].map(([f, n]) => `<div class="fr"><a class="ty" href="#/t/${n}">${tid(n)}</a><div><a href="${esc(f[2])}" target="_blank" rel="noopener">${esc(f[1])}</a>${f[3] ? `<p>${esc(f[3])}</p>` : ''}</div></div>`).join('')}</div>`).join('')}</div>`;
}

// ---------- routing
let cur = '';
function route() {
  const h = location.hash || '#/';
  let m0;
  if ((m0 = h.match(/^#\/finance\/([\w-]+)$/)) && homeOf.has(m0[1])) { location.replace(termHref(m0[1])); return; } // old glossary links
  let m, v = 'tree', open = null, term = '';
  if ((m = h.match(/^#\/t\/(\d\d)(?:\/([\w-]+))?$/)) && byNum.has(m[1])) { open = m[1]; term = m[2] || ''; }
  else if (h === '#/capstones') v = 'capstones';
  else if (h === '#/sources') v = 'sources';
  else if (h === '#/build') v = 'build';
  document.querySelectorAll('.top nav a[data-v]').forEach(a => a.dataset.v === v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  if (v !== cur) {
    $('#view').innerHTML = v === 'tree' ? treeView() : v === 'capstones' ? capstones() : v === 'build' ? buildView() : sources();
    if (v === 'tree') requestAnimationFrame(drawEdges); else window.scrollTo(0, 0);
    cur = v;
  }
  const dr = $('#drawer'), sc = $('#scrim');
  if (open) {
    dr.innerHTML = drawer(byNum.get(open)); dr.scrollTop = 0;
    const el = term && document.getElementById('term-' + term);
    if (el) el.closest('details')?.setAttribute('open', '');
    if (el) requestAnimationFrame(() => { el.scrollIntoView({ block: 'center' }); el.classList.add('flash'); }); dr.classList.add('on'); dr.setAttribute('aria-hidden', 'false'); sc.classList.add('on');
    document.querySelectorAll('.node').forEach(n => n.dataset.n === open ? n.setAttribute('aria-current', 'true') : n.removeAttribute('aria-current'));
    const node = $('#n' + open); node && node.scrollIntoView({ block: 'nearest', inline: 'center' });
    document.title = `${tid(open)} ${byNum.get(open).title} · ${D.meta.short} tech tree`;
  } else {
    dr.classList.remove('on'); dr.setAttribute('aria-hidden', 'true'); sc.classList.remove('on');
    document.querySelectorAll('.node[aria-current]').forEach(n => n.removeAttribute('aria-current'));
    document.title = `${v === 'tree' ? 'Tech tree' : v === 'capstones' ? 'Capstones' : v === 'build' ? 'Market build' : 'Sources'} · Apache Flink`;
  }
  refresh();
}
function refresh() {
  $('#pct').textContent = fmt(ratio(allKeys()));
  const open = (location.hash.match(/^#\/t\/(\d\d)/) || [])[1];
  if (open && $('#dpct')) { const r = pctOf(byNum.get(open)); $('#dpct').textContent = fmt(r); $('#dbar').style.width = r * 100 + '%'; }
}
function redrawTree() { // after a tick: node states, tier totals, edges
  if (cur === 'build') { const bp = document.querySelector('.page.build h1 small'); if (bp) bp.textContent = fmt(ratio(buildKeys())); return; }
  if (cur !== 'tree') return;
  const open = (location.hash.match(/^#\/t\/(\d\d)/) || [])[1], y = window.scrollY, sx = $('.scroller') && $('.scroller').scrollLeft;
  $('#view').innerHTML = treeView(); drawEdges();
  if (open) { const n = $('#n' + open); n && n.setAttribute('aria-current', 'true'); }
  window.scrollTo(0, y); if ($('.scroller')) $('.scroller').scrollLeft = sx;
}

// ---------- events
document.addEventListener('change', e => {
  const k = e.target.dataset && e.target.dataset.k; if (!k) return;
  if (e.target.checked) S[k] = 1; else delete S[k];
  save(); refresh(); redrawTree();
});
document.addEventListener('click', e => {
  const c = e.target.closest('[data-copy]');
  if (c) { const t = c.closest('.cmd').querySelector('pre').innerText; navigator.clipboard?.writeText(t).then(() => { c.textContent = 'Copied'; setTimeout(() => c.textContent = 'Copy', 1200); }); return; }
  if (e.target.closest('[data-act="close"]') || e.target.id === 'scrim') { location.hash = cur === 'tree' ? '#/' : '#/' + cur; return; }
  const sb = e.target.closest('#savebtn'), menu = $('#savemenu');
  if (sb) { menu.hidden = !menu.hidden; sb.setAttribute('aria-expanded', String(!menu.hidden)); return; }
  const act = e.target.closest('[data-act]');
  if (act && menu.contains(act)) {
    menu.hidden = true; $('#savebtn').setAttribute('aria-expanded', 'false');
    const a = act.dataset.act;
    if (a === 'export') { const b = new Blob([JSON.stringify({ key: KEY, saved: new Date().toISOString(), ticks: S }, null, 1)], { type: 'application/json' }); const u = URL.createObjectURL(b); const l = document.createElement('a'); l.href = u; l.download = `${D.meta.slug}-progress.json`; l.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); }
    if (a === 'import') $('#importfile').click();
    if (a === 'reset' && confirm('Clear every tick? This cannot be undone (export first if unsure).')) { S = {}; save(); cur = ''; route(); }
    return;
  }
  if (!e.target.closest('.menu')) { menu.hidden = true; $('#savebtn').setAttribute('aria-expanded', 'false'); }
});
$('#importfile').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return;
  try { const j = JSON.parse(await f.text()); const t = j.ticks || j; if (typeof t !== 'object') throw 0; S = { ...S, ...t }; save(); cur = ''; route(); }
  catch { alert('That file is not a progress export from this roadmap.'); }
  e.target.value = '';
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && /^#\/t\//.test(location.hash)) location.hash = cur === 'tree' ? '#/' : '#/' + cur; });
let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(drawEdges, 80); });
window.addEventListener('hashchange', route);
// back from a problem page: the browser may restore this page from memory, with old ticks
window.addEventListener('pageshow', e => { if (e.persisted) { try { S = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch {} cur = ''; route(); } });
window.addEventListener('storage', e => { if (e.key === KEY) { try { S = JSON.parse(e.newValue || '{}'); } catch {} cur = ''; route(); } });
document.fonts && document.fonts.ready.then(drawEdges);
route();
})();
