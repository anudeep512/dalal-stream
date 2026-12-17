(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const DATA = JSON.parse($('#atlas-data').textContent);
const SECT = DATA.sectors;
const SBY = Object.fromEntries(SECT.map(s => [s.id, s]));
const ORDER = DATA.order;
const PH = DATA.phases;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const KEY = DATA.storageKey; // one key per atlas, so several roadmaps never share ticks
let state = {};
try { state = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { state = {}; }
// ask the browser not to evict this site's storage under disk pressure
try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage full or blocked */ } };

/* ================= progress ================= */
const boxes = $$('input[data-k]');
const byPhase = {};
for (const n of ORDER) byPhase[n] = $$(`#d${n} input[data-k]`);
const pct = {}, spct = {};
let resumeN = ORDER[0];
const syncBoxes = () => boxes.forEach(b => { b.checked = !!state[b.dataset.k]; });
boxes.forEach(b => b.addEventListener('change', () => {
  if (b.checked) state[b.dataset.k] = 1; else delete state[b.dataset.k];
  save(); update();
}));
const pc = v => Math.floor(v * 100) + '%';

function update() {
  let D = 0, T = 0;
  for (const n of ORDER) {
    const bs = byPhase[n], d = bs.filter(b => b.checked).length;
    pct[n] = bs.length ? d / bs.length : 0; D += d; T += bs.length;
  }
  for (const s of SECT) {
    let d = 0, t = 0;
    for (const n of s.phases) { const bs = byPhase[n]; d += bs.filter(b => b.checked).length; t += bs.length; }
    spct[s.id] = t ? d / t : 0;
  }
  const g = T ? D / T : 0;
  $('#g-pct').textContent = (Math.floor(g * 1000) / 10).toFixed(1) + '%';
  $$('[data-pp]').forEach(e => { e.textContent = pc(pct[e.dataset.pp]); });
  $$('[data-pf]').forEach(e => e.style.setProperty('--p', pct[e.dataset.pf]));
  $$('[data-sp]').forEach(e => { e.textContent = pc(spct[e.dataset.sp]); });
  $$('[data-sf]').forEach(e => e.style.setProperty('--p', spct[e.dataset.sf]));
  $$('[data-done]').forEach(e => e.classList.toggle('done', pct[e.dataset.done] >= 1));
  resumeN = ORDER.find(n => pct[n] < 1) || ORDER[ORDER.length - 1];
  const rb = $('#resume-btn');
  $('.t', rb).textContent = `Resume · P${resumeN} ${PH[resumeN].t}`;
  rb.dataset.go = rb.href = `#/s/${PH[resumeN].s}/${resumeN}`;
  // capstones
  let cd = 0, ct = 0;
  $$('.cap').forEach(c => {
    const bs = $$('input[data-k]', c), d = bs.filter(b => b.checked).length;
    cd += d; ct += bs.length; $('.cp-count', c).textContent = pc(bs.length ? d / bs.length : 0);
  });
  if ($('#cap-pct')) $('#cap-pct').textContent = pc(ct ? cd / ct : 0);
  dirty = true; kick();
}

/* ================= views & routing ================= */
const scene = $('#scene'), sector = $('#sector'), panel = $('#panel');
const bbEngine = $('#bb-engine'), bbSector = $('#bb-sector');
let view = 'engine', curSec = null, curN = null, baseHash = '#/', lastPoi = null;

function parse(h) {
  h = h || '#/';
  let m = h.match(/^#p(\d\d)$/);
  if (m && PH[m[1]]) return { v: 'sector', s: PH[m[1]].s, n: m[1] };
  m = h.match(/^#\/s\/([a-z]+)(?:\/(\d\d))?$/);
  if (m && SBY[m[1]]) return { v: 'sector', s: m[1], n: m[2] && PH[m[2]] && PH[m[2]].s === m[1] ? m[2] : null };
  m = h.match(/^#\/(route|outposts|sources)$/);
  if (m) return { v: 'sheet', sheet: m[1] };
  return { v: 'engine' };
}
const go = h => { if (location.hash === h) render(); else location.hash = h; };
function render() {
  const r = parse(location.hash);
  if (r.v === 'sheet') { applyBase(parse(baseHash)); openSheet(r.sheet); return; }
  closeSheets();
  baseHash = location.hash || '#/';
  applyBase(r);
}
function applyBase(r) {
  if (r.v === 'engine') showEngine();
  else { showSector(r.s); setDossier(r.n); }
}
addEventListener('hashchange', render);
document.addEventListener('click', e => {
  const a = e.target.closest('[data-go]');
  if (!a) return;
  e.preventDefault();
  closeDD();
  const h = a.dataset.go, r = parse(h);
  if (view === 'engine' && r.v === 'sector' && a.closest('#scene, .tray')) dive(r.s, () => go(h));
  else go(h);
});

/* ---------- engine view ---------- */
function showEngine() {
  closeDD();
  setDossier(null);
  sector.hidden = true; sector.classList.remove('enter');
  scene.hidden = false;
  bbEngine.hidden = false; bbSector.hidden = true;
  document.title = DATA.title;
  if (view !== 'engine') {
    view = 'engine';
    requestAnimationFrame(() => { scene.classList.remove('dive'); resize(); });
  }
  view = 'engine';
  hud.mode = 'engine';
  kick();
}
function dive(id, done) {
  const t = bandScreen.find(b => b.id === id) || satScreen.find(s => s.id === id);
  const ox = t ? t.cx : W / 2, oy = t ? t.cy : H / 2;
  sector.style.setProperty('--ox', ox + 'px'); sector.style.setProperty('--oy', oy + 'px');
  if (reduce) { done(); return; }
  $('.stage', scene).style.transformOrigin = `${ox}px ${oy}px`;
  scene.classList.add('dive');
  wantReveal = true;
  setTimeout(done, 320);
}
let wantReveal = false;

/* ---------- sector view ---------- */
function showSector(id) {
  const s = SBY[id];
  const fresh = curSec !== id || sector.hidden;
  view = 'sector'; hud.mode = 'sector';
  scene.hidden = true; scene.classList.add('dive');
  bbEngine.hidden = true; bbSector.hidden = false; closeTray();
  if (curSec !== id) { curSec = id; buildSector(s); }
  if (sector.hidden) {
    sector.hidden = false;
    fitBoard();
    if (wantReveal && !reduce) { sector.classList.remove('enter'); void sector.offsetWidth; sector.classList.add('enter'); }
    wantReveal = false;
  }
  $('#bb-map .t').textContent = `Map / ${s.name}`;
  document.title = `${s.name} — ${DATA.title}`;
  if (fresh && !curN) requestAnimationFrame(() => $('#sec-h').focus({ preventScroll: true }));
  update();
}
sector.addEventListener('animationend', () => sector.classList.remove('enter'));

function setDossier(n) {
  if (n === curN && (!n || panel.classList.contains('open'))) return;
  const prev = curN; curN = n || null;
  $$('.poi').forEach(p => p.classList.toggle('on', p.dataset.n === curN));
  if (!n) {
    if (panel.classList.contains('open')) {
      panel.classList.remove('open');
      if (view === 'sector') {
        const back = lastPoi && document.body.contains(lastPoi) ? lastPoi : $(`.poi[data-n="${prev}"]`);
        if (back) back.focus({ preventScroll: true });
      }
    }
    return;
  }
  $$('.dossier').forEach(d => { d.hidden = d.id !== 'd' + n; });
  panel.classList.add('open');
  const d = $('#d' + n);
  $('.ds-scroll', d).scrollTop = 0;
  document.title = `P${n} ${PH[n].t} — ${DATA.title}`;
  requestAnimationFrame(() => $('h2', d).focus({ preventScroll: true }));
}
document.addEventListener('click', e => {
  if (e.target.closest('[data-close]')) { e.preventDefault(); go(`#/s/${curSec}`); }
});

/* ---------- sector map (procedural) ---------- */
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const hashStr = str => { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const f1 = v => v.toFixed(1);
const terrainCache = {};
function terrain(id) {
  if (terrainCache[id]) return terrainCache[id];
  const R = rng(hashStr('map:' + id));
  let blob = '', bld = '', chain = '', road = '', dots = '';
  const nb = 6 + Math.floor(R() * 3);
  for (let b = 0; b < nb; b++) {
    const cx = 80 + R() * 1440, cy = 70 + R() * 860, base = 70 + R() * 170, rings = 5 + Math.floor(R() * 6);
    const ph = [R() * 6.28, R() * 6.28, R() * 6.28], k = [2 + Math.floor(R() * 3), 3 + Math.floor(R() * 4), 6 + Math.floor(R() * 5)];
    const sq = 0.65 + R() * 0.5;
    for (let j = 0; j < rings; j++) {
      const rr = base * (1 - j / (rings + 0.6));
      for (let t = 0; t <= 48; t++) {
        const a = t / 48 * Math.PI * 2;
        const r = rr * (1 + 0.2 * Math.sin(k[0] * a + ph[0] + j * 0.35) + 0.1 * Math.sin(k[1] * a + ph[1] - j * 0.2) + 0.05 * Math.sin(k[2] * a + ph[2]));
        blob += (t ? 'L' : 'M') + f1(cx + r * Math.cos(a)) + ' ' + f1(cy + r * Math.sin(a) * sq);
      }
      blob += 'Z';
    }
  }
  const nc = 7 + Math.floor(R() * 4);
  for (let c = 0; c < nc; c++) {
    const ox = 60 + R() * 1480, oy = 60 + R() * 880, ang = (R() - 0.5) * 0.9, rows = 2 + Math.floor(R() * 5), cols = 3 + Math.floor(R() * 6), cw = 14 + R() * 16, ch = 12 + R() * 14, gap = 5 + R() * 6;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const P = (x, y) => f1(ox + x * ca - y * sa) + ' ' + f1(oy + x * sa + y * ca);
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      if (R() < 0.15) continue;
      const x = j * (cw + gap), y = i * (ch + gap), w = cw * (R() < 0.2 ? 2 : 1);
      bld += 'M' + P(x, y) + 'L' + P(x + w, y) + 'L' + P(x + w, y + ch) + 'L' + P(x, y + ch) + 'Z';
    }
    bld += 'M' + P(-8, -8) + 'L' + P(cols * (cw + gap) + 4, -8) + 'L' + P(cols * (cw + gap) + 4, rows * (ch + gap) + 4) + 'L' + P(-8, rows * (ch + gap) + 4) + 'Z';
  }
  for (let c = 0; c < 2; c++) {
    const p0 = [R() * 400 - 100, 100 + R() * 800], p3 = [1300 + R() * 400, 100 + R() * 800];
    const p1 = [400 + R() * 300, R() * 1000], p2 = [900 + R() * 300, R() * 1000];
    const pts = [];
    for (let t = 0; t <= 1.0001; t += 1 / 64) {
      const u = 1 - t;
      pts.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]);
    }
    for (const off of [-13, 13]) {
      chain += pts.map((p, i) => {
        const q = pts[Math.min(i + 1, pts.length - 1)], r0 = pts[Math.max(i - 1, 0)];
        const dx = q[0] - r0[0], dy = q[1] - r0[1], l = Math.hypot(dx, dy) || 1;
        return (i ? 'L' : 'M') + f1(p[0] - dy / l * off) + ' ' + f1(p[1] + dx / l * off);
      }).join('');
    }
    for (let i = 0; i < pts.length; i += 1) {
      const [x, y] = pts[i], r = 8;
      chain += `M${f1(x - r)} ${f1(y - r)}h${2 * r}v${2 * r}h${-2 * r}Z`;
    }
  }
  for (let c = 0; c < 4; c++) {
    let x = R() * 1600, y = R() * 1000, a = R() * 6.28;
    road += 'M' + f1(x) + ' ' + f1(y);
    for (let s = 0; s < 18; s++) { a += (R() - 0.5) * 0.8; x += Math.cos(a) * 60; y += Math.sin(a) * 60; road += 'L' + f1(x) + ' ' + f1(y); }
  }
  for (let x = 70; x < 1600; x += 140) for (let y = 70; y < 1000; y += 140) dots += `M${x} ${y}h4v4h-4Z`;
  const svg = `<svg class="terrain" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><path class="tr-dots" d="${dots}"/><path class="tr-road" d="${road}"/><path class="tr-blob" d="${blob}"/><path class="tr-bld" d="${bld}"/><path class="tr-chain" d="${chain}"/></svg>`;
  return (terrainCache[id] = svg);
}

const board = { s: 1, tx: 0, ty: 0 };
const boardEl = $('#board'), wrap = $('#board-wrap');
function baseScale() { return Math.max(innerWidth / 1600, innerHeight / 1000); }
function fitBoard() {
  board.s = baseScale();
  board.tx = (innerWidth - 1600 * board.s) / 2; board.ty = (innerHeight - 1000 * board.s) / 2;
  applyBoard();
}
function clampBoard() {
  const s = board.s;
  board.tx = Math.min(0, Math.max(innerWidth - 1600 * s, board.tx));
  board.ty = Math.min(0, Math.max(innerHeight - 1000 * s, board.ty));
}
function applyBoard() {
  clampBoard();
  boardEl.style.transform = `translate(${board.tx}px,${board.ty}px) scale(${board.s})`;
  boardEl.style.setProperty('--inv', 1 / board.s);
  hud.zoom = board.s / baseScale(); hud.x = -(board.tx + (1600 * board.s - innerWidth) / 2) / board.s; hud.y = -(board.ty + (1000 * board.s - innerHeight) / 2) / board.s;
  hud.r = ((SECT.indexOf(SBY[curSec] || SECT[0]) * 30 + hud.x * 0.08) % 360 + 360) % 360;
  drawHud();
}
function buildSector(s) {
  const R = rng(hashStr('poi:' + s.id));
  const sc = baseScale(), tx = (innerWidth - 1600 * sc) / 2, ty = (innerHeight - 1000 * sc) / 2;
  const vx0 = -tx / sc, vx1 = (innerWidth - tx) / sc, vy0 = -ty / sc, vy1 = (innerHeight - ty) / sc;
  const narrow = innerWidth < 700;
  // keep markers clear of the info block (top left) and of the dossier panel (right)
  const panelW = Math.min(720, innerWidth - 16) + 24;
  const x0 = vx0 + (narrow ? 40 : 60) / sc, x1 = Math.max(x0 + 10, vx1 - (narrow ? 290 : panelW + 330) / sc);
  const y0 = vy0 + (narrow ? 250 : 300) / sc, y1 = vy1 - 120 / sc;
  // place by label rectangle (screen px converted to board px) so tags never overlap
  const rects = [];
  const hitsAny = (r, pad) => rects.some(q => r[0] < q[2] + pad && r[2] + pad > q[0] && r[1] < q[3] + pad && r[3] + pad > q[1]);
  const place = (xa, xb, ya, yb, wpx, hpx) => {
    const w = wpx / sc, h = hpx / sc;
    let best = null;
    for (let t = 0; t < 600; t++) {
      const x = xa + R() * Math.max(1, xb - xa), y = ya + R() * Math.max(1, yb - ya);
      const r = [x - 16 / sc, y - h / 2, x + w, y + h / 2];
      if (!hitsAny(r, (t < 400 ? 26 : 6) / sc)) { rects.push(r); return [x, y]; }
      if (!best) best = [x, y, r];
    }
    rects.push(best[2]); return [best[0], best[1]];
  };
  const pois = s.phases.map(n => [n, place(x0, x1, y0, y1, 110 + PH[n].t.length * 8.6, 34)]);
  const fy0 = Math.max(60, vy0 + 130 / sc), fy1 = Math.min(940, vy1 - 80 / sc);
  const files = s.files.map(f => [f, place(40, 1480, fy0, fy1, 30 + f[0].length * 7.4, 22)]);
  const poiHtml = pois.map(([n, [x, y]]) => `<button type="button" class="poi" data-n="${n}" data-go="#/s/${s.id}/${n}" style="left:${f1(x)}px;top:${f1(y)}px" data-done="${n}"><svg class="mk" viewBox="0 0 26 26" aria-hidden="true" focusable="false"><circle cx="13" cy="13" r="11" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M7.5 9.5h11L13 18.5z" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="miter"/><path class="mk-done" d="M8 13.5 11.5 17 18.5 9" fill="none" stroke="currentColor" stroke-width="2.25"/></svg><span class="tag"><b>P${n}</b><span>${esc(PH[n].t)}</span><i data-pp="${n}">0%</i></span></button>`).join('');
  const fileHtml = files.map(([[label, url], [x, y]]) => `<a class="fm" href="${esc(url)}" target="_blank" rel="noopener" style="left:${f1(x)}px;top:${f1(y)}px"><svg viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="M6 1 11 6 6 11 1 6z" fill="none" stroke="currentColor" stroke-width="1.5"/></svg><span>${esc(label)}</span><span class="vh"> source file (opens in a new tab)</span></a>`).join('');
  boardEl.innerHTML = terrain(s.id) + `<div class="layer-files">${fileHtml}</div><div class="layer-pois">${poiHtml}</div>`;
  $('#sec-h').textContent = s.name;
  $('#sec-role').textContent = s.role;
  $('#sec-p').dataset.sp = s.id;
  $('#sec-n').textContent = `${s.phases.length} topic${s.phases.length === 1 ? '' : 's'}`;
  // dropdowns
  $('#dd-topics').innerHTML = `<ul>${s.phases.map(n => `<li><a href="#/s/${s.id}/${n}" data-go="#/s/${s.id}/${n}" data-done="${n}"><b>P${n}</b><span>${esc(PH[n].t)}</span><i data-pp="${n}">0%</i></a></li>`).join('')}</ul>`;
  $('#dd-map').innerHTML = `<ul>${SECT.map(x => `<li><a href="#/s/${x.id}" data-go="#/s/${x.id}"${x.id === s.id ? ' aria-current="page"' : ''}><b>${x.kind === 'core' ? 'Core' : 'Orbit'}</b><span>${esc(x.name)}</span><i data-sp="${x.id}">0%</i></a></li>`).join('')}</ul>`;
  $$('.poi', boardEl).forEach(p => p.addEventListener('click', () => { lastPoi = p; }));
}
function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

// pan / zoom the map
let pan = null;
wrap.addEventListener('pointerdown', e => {
  if (e.target.closest('a,button')) return;
  pan = { id: e.pointerId, x: e.clientX, y: e.clientY, tx: board.tx, ty: board.ty };
  wrap.setPointerCapture(e.pointerId); wrap.classList.add('drag');
});
wrap.addEventListener('pointermove', e => {
  if (!pan || e.pointerId !== pan.id) return;
  board.tx = pan.tx + e.clientX - pan.x; board.ty = pan.ty + e.clientY - pan.y; applyBoard();
});
const endPan = () => { pan = null; wrap.classList.remove('drag'); };
wrap.addEventListener('pointerup', endPan); wrap.addEventListener('pointercancel', endPan);
wrap.addEventListener('wheel', e => {
  e.preventDefault();
  const b = baseScale(), ns = Math.min(b * 2.4, Math.max(b, board.s * Math.exp(-e.deltaY * 0.0015)));
  const k = ns / board.s;
  board.tx = e.clientX - (e.clientX - board.tx) * k; board.ty = e.clientY - (e.clientY - board.ty) * k; board.s = ns;
  applyBoard();
}, { passive: false });

/* ---------- bottom dropdowns, tray ---------- */
function closeDD() { $$('.dd').forEach(d => { d.hidden = true; }); $$('[aria-controls^="dd-"]').forEach(b => b.setAttribute('aria-expanded', 'false')); }
$$('[aria-controls^="dd-"]').forEach(b => b.addEventListener('click', () => {
  const dd = $('#' + b.getAttribute('aria-controls')), open = dd.hidden;
  closeDD(); dd.hidden = !open; b.setAttribute('aria-expanded', String(open));
  if (open) { const f = $('a', dd); if (f) f.focus(); }
}));
document.addEventListener('click', e => { if (!e.target.closest('.dd, [aria-controls^="dd-"]')) closeDD(); });
const tray = $('#tray'), trayBtn = $('#tray-btn');
function closeTray() { tray.hidden = true; trayBtn.setAttribute('aria-expanded', 'false'); }
trayBtn.addEventListener('click', () => {
  const open = tray.hidden;
  if (open) $$('.tc-thumb', tray).forEach(t => { if (!t.firstChild) t.innerHTML = terrain(t.dataset.s); });
  tray.hidden = !open; trayBtn.setAttribute('aria-expanded', String(open));
});

/* ---------- sheets ---------- */
let sheetReturn = null;
function openSheet(name) {
  closeDD(); closeTray();
  $$('.sheet').forEach(s => { s.hidden = s.id !== 'sh-' + name; });
  $$('.tb-btn[data-go]').forEach(b => b.toggleAttribute('aria-current', b.dataset.go === '#/' + name));
  if (!sheetReturn) sheetReturn = document.activeElement;
  requestAnimationFrame(() => $(`#sh-${name} h2`).focus({ preventScroll: true }));
}
function closeSheets() {
  const was = $$('.sheet').some(s => !s.hidden);
  $$('.sheet').forEach(s => { s.hidden = true; });
  $$('.tb-btn[data-go]').forEach(b => b.removeAttribute('aria-current'));
  if (was && sheetReturn && document.body.contains(sheetReturn)) sheetReturn.focus({ preventScroll: true });
  sheetReturn = null;
}
document.addEventListener('click', e => { if (e.target.closest('[data-close-sheet]')) { e.preventDefault(); go(baseHash); } });
$$('.tb-btn[data-go]').forEach(b => b.addEventListener('click', e => {
  if (parse(location.hash).v === 'sheet' && location.hash === b.dataset.go) { e.stopPropagation(); e.preventDefault(); go(baseHash); }
}, true));

addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if ($$('.dd').some(d => !d.hidden)) { closeDD(); return; }
    if (!$('#save-panel').hidden) { toggleSave(false); return; }
    if (parse(location.hash).v === 'sheet') { go(baseHash); return; }
    if (curN && view === 'sector') { go(`#/s/${curSec}`); return; }
    if (view === 'sector') { go('#/'); return; }
    if (!tray.hidden) closeTray();
    return;
  }
  if (view === 'engine' && !e.target.closest('input,textarea,select') && parse(location.hash).v === 'engine') {
    const k = e.key;
    if (k === 'ArrowLeft') cam.yaw -= 0.12; else if (k === 'ArrowRight') cam.yaw += 0.12;
    else if (k === 'ArrowUp') cam.pitch = Math.min(0.95, cam.pitch + 0.08); else if (k === 'ArrowDown') cam.pitch = Math.max(-0.2, cam.pitch - 0.08);
    else if (k === '+' || k === '=') cam.zoom = Math.min(2.2, cam.zoom * 1.12); else if (k === '-') cam.zoom = Math.max(0.6, cam.zoom / 1.12);
    else return;
    if (!e.target.closest('button,a')) e.preventDefault();
    userHold = 4000; dirty = true; kick();
  }
});

/* ================= HUD ================= */
const hud = { mode: 'engine', zoom: 1, x: 0, y: 0, r: 0 };
const strip = $('#rl-strip');
(() => {
  let h = '';
  for (let d = -360; d <= 720; d += 5) {
    const x = (d + 360) * 3;
    const main = d % 15 === 0;
    h += `<span class="rl-t${main ? ' mid' : ''}" style="left:${x}px"></span>`;
    if (main && d % 15 === 0) { const v = ((d % 360) + 360) % 360; h += `<span class="rl-n" style="left:${x}px">${v === 0 ? 'N' : v}</span>`; }
  }
  strip.innerHTML = h;
})();
const hz = $('#h-zoom'), hx = $('#h-x'), hy = $('#h-y'), hr = $('#h-r'), ruler = $('#ruler');
let lastHud = '';
function drawHud() {
  let z, x, y, r;
  if (hud.mode === 'engine') {
    z = Math.round(cam.zoom * 50); x = Math.round(cam.panX / 10); y = Math.round(cam.pitch * 57.3);
    r = ((Math.round(-cam.yaw * 57.2958) % 360) + 360) % 360;
  } else { z = Math.round(hud.zoom * 50); x = Math.round(hud.x / 10); y = Math.round(hud.y / 10); r = Math.round(hud.r); }
  const key = z + '|' + x + '|' + y + '|' + r;
  if (key === lastHud) return; lastHud = key;
  hz.textContent = z + '%'; hx.textContent = (x === 0 ? '-0' : x); hy.textContent = y; hr.textContent = String(r).padStart(3, '0') + '°';
  const rw = ruler.clientWidth;
  strip.style.transform = `translateX(${rw / 2 - (r + 360) * 3}px)`;
}

/* ================= 3D engine ================= */
const cv = $('#gl'), ctx = cv.getContext('2d');
let W = 0, H = 0, DPR = 1, dirty = true, raf = 0, lastT = 0, userHold = 0;
const cam = { yaw: reduce ? -0.5 : -1.6, pitch: 0.36, zoom: 1, panX: 0, panY: 0 };
let explode = reduce ? 1 : 0, intro = reduce ? 1 : 0;
const CORE = SECT.filter(s => s.kind === 'core'), SATS = SECT.filter(s => s.kind === 'orbit');
const NB = CORE.length, Y0 = 0.94, Y1 = -0.94, BH = (Y0 - Y1) / NB, M = 28, GAP = 0.1;
const ysq = () => 1 - (NB - 1) * GAP * explode / (Y0 - Y1); // keep the exploded stack a circle
const rad = y => Math.sqrt(Math.max(0, 1 - y * y));
const TAU = Math.PI * 2;
function circle(y, r, n = 64) { const p = []; for (let i = 0; i <= n; i++) { const a = i / n * TAU; p.push([r * Math.cos(a), y, r * Math.sin(a)]); } return p; }
function motif(type, y, r, R) {
  const L = [], cx = z => Math.sqrt(Math.max(0, r * r - z * z));
  if (type === 'spokes') {
    for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; L.push([[0.32 * r * Math.cos(a), y, 0.32 * r * Math.sin(a)], [0.9 * r * Math.cos(a), y, 0.9 * r * Math.sin(a)]]); }
    L.push(circle(y, 0.32 * r, 32)); L.push(circle(y, 0.62 * r, 48));
  } else if (type === 'tokens') {
    const st = r / 5;
    for (let z = -r + st * 0.6; z < r; z += st) {
      const w = cx(z) * 0.9; let x = -w;
      while (x < w) { const len = Math.min(w - x, st * (0.5 + R() * 1.9)); if (len > st * 0.3) L.push([[x, y, z], [x + len, y, z]]); x += len + st * 0.35; }
    }
  } else if (type === 'traces') {
    for (let k = 0; k < 16; k++) {
      let x = (R() * 2 - 1) * r * 0.6, z = (R() * 2 - 1) * r * 0.6; const pts = [[x, y, z]];
      for (let s = 0; s < 4; s++) {
        if (s % 2) x += (R() * 2 - 1) * r * 0.45; else z += (R() * 2 - 1) * r * 0.45;
        const d = Math.hypot(x, z); if (d > r * 0.88) { x *= r * 0.88 / d; z *= r * 0.88 / d; }
        pts.push([x, y, z]);
      }
      L.push(pts);
      const e = pts[pts.length - 1], s0 = r * 0.035; L.push([[e[0] - s0, y, e[2] - s0], [e[0] + s0, y, e[2] - s0], [e[0] + s0, y, e[2] + s0], [e[0] - s0, y, e[2] + s0], [e[0] - s0, y, e[2] - s0]]);
    }
  } else if (type === 'grid') {
    const st = r / 4.5;
    for (let v = -r + st; v < r - 1e-6; v += st) { const w = cx(v); L.push([[-w, y, v], [w, y, v]]); L.push([[v, y, -w], [v, y, w]]); }
  } else if (type === 'tree') {
    const box = (x, z, s) => [[x - s, y, z - s], [x + s, y, z - s], [x + s, y, z + s], [x - s, y, z + s], [x - s, y, z - s]];
    const lv = [[0], [-1, 0, 1], [-1.35, -1, -0.65, -0.35, 0, 0.35, 0.65, 1, 1.35]], zs = [-0.55 * r, 0, 0.55 * r], sp = r * 0.55;
    lv.forEach((xs, li) => xs.forEach(xn => L.push(box(xn * sp, zs[li], r * (li === 2 ? 0.055 : 0.085)))));
    for (const c of lv[1]) L.push([[0, y, zs[0] + r * 0.085], [c * sp, y, zs[1] - r * 0.085]]);
    lv[2].forEach((xn, i) => { const p = lv[1][Math.floor(i / 3)]; L.push([[p * sp, y, zs[1] + r * 0.085], [xn * sp, y, zs[2] - r * 0.055]]); });
  } else if (type === 'pages') {
    const s = r / 5;
    for (let i = -5; i < 5; i++) for (let j = -5; j < 5; j++) {
      const x = i * s + s * 0.15, z = j * s + s * 0.15, w = s * 0.7;
      if (Math.hypot(x + w / 2, z + w / 2) > r * 0.88 || R() < 0.22) continue;
      L.push([[x, y, z], [x + w, y, z], [x + w, y, z + w], [x, y, z + w], [x, y, z]]);
    }
  } else if (type === 'rings') {
    for (let k = 1; k <= 5; k++) L.push(circle(y, r * k / 5.5, 48));
    L.push([[-r * 0.95, y, 0], [r * 0.95, y, 0]]); L.push([[0, y, -r * 0.95], [0, y, r * 0.95]]);
  }
  return L;
}
const bands = CORE.map((s, i) => {
  const R = rng(hashStr('band:' + s.id));
  const yt = Y0 - i * BH, yb = yt - BH, mer = [];
  for (let m = 0; m < M; m++) {
    const a = m / M * TAU + i * 0.05, pts = [];
    for (let k = 0; k <= 3; k++) { const y = yt - (yt - yb) * k / 3, r = rad(y); pts.push([r * Math.cos(a), y, r * Math.sin(a)]); }
    mer.push(pts);
  }
  return { id: s.id, i, yt, yb, ym: (yt + yb) / 2, rings: [circle(yt, rad(yt)), circle(yb, rad(yb))], mer, cap: motif(s.motif, yt, rad(yt) * 0.97, R) };
});
const RO = 1.9, TILT = 0.24;
const orbit = (() => { const p = []; for (let i = 0; i <= 120; i++) { const a = i / 120 * TAU; p.push([RO * Math.cos(a), -RO * Math.sin(a) * Math.sin(TILT), RO * Math.sin(a) * Math.cos(TILT)]); } return p; })();
const sats = SATS.map((s, k) => {
  const a = k / SATS.length * TAU + 0.5, c = [RO * Math.cos(a), -RO * Math.sin(a) * Math.sin(TILT), RO * Math.sin(a) * Math.cos(TILT)], z = 0.12;
  const v = [[c[0] + z, c[1], c[2]], [c[0] - z, c[1], c[2]], [c[0], c[1] + z * 1.4, c[2]], [c[0], c[1] - z * 1.4, c[2]], [c[0], c[1], c[2] + z], [c[0], c[1], c[2] - z]];
  const E = [[0, 2], [0, 3], [1, 2], [1, 3], [4, 2], [4, 3], [5, 2], [5, 3], [0, 4], [4, 1], [1, 5], [5, 0]];
  return { id: s.id, c, edges: E.map(([a1, b1]) => [v[a1], v[b1]]), ring: (() => { const p = []; for (let i = 0; i <= 32; i++) { const t = i / 32 * TAU; p.push([c[0] + Math.cos(t) * z * 1.9, c[1], c[2] + Math.sin(t) * z * 1.9]); } return p; })() };
});
const stars = (() => { const R = rng(7); const a = []; for (let i = 0; i < 200; i++) a.push({ u: R(), v: R(), d: 0.2 + R() * 0.8, l: R() < 0.11 ? String(Math.floor(R() * 90000) + 10000) : '' }); return a; })();

let cyw = 1, syw = 0, cpt = 1, spt = 0, F = 1, CX = 0, CY = 0;
const DIST = 4.4;
let narrow = false;
function setup() {
  cyw = Math.cos(cam.yaw); syw = Math.sin(cam.yaw); cpt = Math.cos(cam.pitch); spt = Math.sin(cam.pitch);
  narrow = W < 680;
  const unit = narrow ? Math.min(W / 2.7, (H - 210) / 3.1) : Math.min(W / 4.7, (H - 190) / 3.0);
  F = Math.max(40, unit) * cam.zoom * DIST;
  CX = W / 2 + cam.panX; CY = H * 0.5 + (narrow ? 20 : 36) + cam.panY;
}
function P(x, y, z) {
  const x1 = x * cyw + z * syw, z1 = -x * syw + z * cyw;
  const y1 = y * cpt - z1 * spt, z2 = y * spt + z1 * cpt;
  const k = F / (DIST - z2);
  return [CX + x1 * k, CY - y1 * k, z2, k];
}
const BUCK = new Map();
function seg(col, a, x1, y1, x2, y2) { const key = col + '|' + a; let arr = BUCK.get(key); if (!arr) BUCK.set(key, arr = []); arr.push(x1, y1, x2, y2); }
const alphaOf = z => z > 0.45 ? 1 : z > 0 ? 0.72 : z > -0.45 ? 0.42 : 0.22;
function poly(pts, col, off, sq = 1) {
  let prev = null;
  for (const p of pts) {
    const q = P(p[0], p[1] * sq + off, p[2]);
    if (prev) seg(col, alphaOf((prev[2] + q[2]) / 2), prev[0], prev[1], q[0], q[1]);
    prev = q;
  }
}
function flush(lw) {
  ctx.lineWidth = lw;
  for (const [key, arr] of BUCK) {
    const i = key.indexOf('|'); ctx.strokeStyle = key.slice(0, i); ctx.globalAlpha = +key.slice(i + 1);
    ctx.beginPath(); for (let j = 0; j < arr.length; j += 4) { ctx.moveTo(arr[j], arr[j + 1]); ctx.lineTo(arr[j + 2], arr[j + 3]); } ctx.stroke();
  }
  BUCK.clear(); ctx.globalAlpha = 1;
}
const VIO = '#6A3DFF', VIO_HI = '#A68CFF', LIME = '#C4FF0E', ORANGE = '#FF5A2E';
let hover = null;
let bandScreen = [], satScreen = [];
const labelEls = Object.fromEntries($$('.node').map(n => [n.dataset.s, n]));
const labelW = {};
const xh = $('#xhair'), decal = $('#decal');
const xhPos = { x: -100, y: -100 };
const offOf = i => ((NB - 1) / 2 - i) * GAP * explode;

function resize() {
  DPR = Math.min(2, devicePixelRatio || 1);
  W = cv.clientWidth; H = cv.clientHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  for (const id in labelEls) labelW[id] = labelEls[id].offsetWidth;
  dirty = true; kick();
}
addEventListener('resize', () => { resize(); if (view === 'sector') fitBoard(); });

function draw(t) {
  setup();
  ctx.clearRect(0, 0, W, H);
  // stars
  const W2 = W + 260;
  ctx.font = '500 11px "Martian Mono", ui-monospace, monospace';
  ctx.textBaseline = 'middle';
  for (const s of stars) {
    let x = (s.u * W2 - cam.yaw * 140 * s.d) % W2; if (x < 0) x += W2; x -= 130;
    const y = 50 + s.v * (H - 50) + cam.pitch * 50 * s.d;
    ctx.globalAlpha = 0.3 + s.d * 0.55; ctx.fillStyle = '#ECEFE4';
    ctx.fillRect(x, y, s.d > 0.8 ? 2 : 1.2, s.d > 0.8 ? 2 : 1.2);
    if (s.l && y > 120 && y < H - 70) { ctx.globalAlpha = 0.4; ctx.fillText(s.l, x + 6, y); }
  }
  ctx.globalAlpha = 1;
  // orbit + satellites
  poly(orbit, VIO, 0);
  satScreen = sats.map(s => {
    const hot = hover === s.id, col = hot ? LIME : VIO_HI;
    for (const [a, b] of s.edges) poly([a, b], col, 0);
    poly(s.ring, spct[s.id] >= 1 ? LIME : col, 0);
    const p = P(s.c[0], s.c[1], s.c[2]);
    return { id: s.id, cx: p[0], cy: p[1], x: p[0], y: p[1], z: p[2] };
  });
  // bands
  bandScreen = bands.map(b => {
    const sq = ysq(), off = offOf(b.i), hot = hover === b.id, base = hot ? VIO_HI : VIO;
    const lit = Math.round((spct[b.id] || 0) * M);
    for (const r of b.rings) poly(r, base, off, sq);
    b.mer.forEach((m, k) => poly(m, k < lit ? LIME : base, off, sq));
    for (const c of b.cap) poly(c, hot ? VIO_HI : base, off, sq);
    const ct = P(0, b.yt * sq + off, 0), cb = P(0, b.yb * sq + off, 0), cm = P(0, b.ym * sq + off, 0);
    const rr = rad(b.ym) * cm[3];
    return { id: b.id, cx: cm[0], cy: cm[1], rr, y0: ct[1] - rad(b.yt) * ct[3] * Math.abs(spt) - 2, y1: cb[1] + rad(b.yb) * cb[3] * Math.abs(spt) + 2 };
  });
  flush(1);
  // axis (statement path)
  const top = P(0, Y0 * ysq() + offOf(0) + 0.34, 0), bot = P(0, Y1 * ysq() + offOf(NB - 1) - 0.34, 0);
  ctx.strokeStyle = LIME; ctx.globalAlpha = 0.7; ctx.lineWidth = 1; ctx.setLineDash([3, 5]);
  ctx.beginPath(); ctx.moveTo(top[0], top[1]); ctx.lineTo(bot[0], bot[1]); ctx.stroke(); ctx.setLineDash([]);
  if (!reduce) {
    const u = (t * 0.00018) % 1, px = top[0] + (bot[0] - top[0]) * u, py = top[1] + (bot[1] - top[1]) * u;
    ctx.globalAlpha = 1; ctx.fillStyle = LIME; ctx.fillRect(px - 3, py - 3, 6, 6);
  }
  ctx.globalAlpha = 1; ctx.fillStyle = LIME; ctx.textAlign = 'center';
  if (DATA.axis[0] && top[1] - 12 > 116) ctx.fillText(DATA.axis[0], top[0], top[1] - 12);
  if (DATA.axis[1] && bot[1] + 14 < H - 64) ctx.fillText(DATA.axis[1], bot[0], bot[1] + 14);
  ctx.textAlign = 'left';
  // labels + leaders
  ctx.strokeStyle = LIME; ctx.lineWidth = 1; ctx.globalAlpha = 0.85;
  ctx.beginPath();
  for (const b of bandScreen) {
    const el = labelEls[b.id], w = labelW[b.id] || 150;
    el.classList.toggle('hot', hover === b.id);
    if (narrow) { // labels sit on their layer
      el.style.transform = `translate(${Math.round(b.cx - w / 2)}px,${Math.round(b.cy)}px) translateY(-50%)`;
      continue;
    }
    const side = bands.find(x => x.id === b.id).i % 2 ? -1 : 1;
    let ax = b.cx + side * (b.rr + 40);
    if (side > 0 && ax + w > W - 12) ax = W - 12 - w;
    if (side < 0 && ax - w < 12) ax = 12 + w;
    const sx = b.cx + side * b.rr;
    ctx.moveTo(sx, b.cy); ctx.lineTo(ax - side * 2, b.cy);
    ctx.rect(sx - 2, b.cy - 2, 4, 4);
    el.style.transform = side < 0
      ? `translate(${Math.round(ax - w)}px,${Math.round(b.cy)}px) translateY(-50%)`
      : `translate(${Math.round(ax)}px,${Math.round(b.cy)}px) translateY(-50%)`;
  }
  ctx.stroke(); ctx.globalAlpha = 1;
  for (const s of satScreen) {
    const el = labelEls[s.id], w = labelW[s.id] || 150;
    let lx = s.x + 16;
    if (lx + w > W - 8) lx = s.x - 16 - w;
    lx = Math.max(8, lx);
    el.style.transform = `translate(${Math.round(lx)}px,${Math.round(s.y)}px) translateY(-50%)`;
    el.classList.toggle('back', s.z < -0.35);
    el.classList.toggle('hot', hover === s.id);
  }
  // crosshair & decal
  const resumeSec = PH[resumeN].s;
  const tgt = (hover && (bandScreen.find(b => b.id === hover) || satScreen.find(s => s.id === hover))) || bandScreen.find(b => b.id === resumeSec) || satScreen.find(s => s.id === resumeSec);
  if (tgt) {
    const k = reduce ? 1 : 0.2;
    xhPos.x += (tgt.cx - xhPos.x) * k; xhPos.y += (tgt.cy - xhPos.y) * k;
    if (Math.abs(tgt.cx - xhPos.x) > 0.5 || Math.abs(tgt.cy - xhPos.y) > 0.5) dirty = true;
    xh.style.transform = `translate(${xhPos.x}px,${xhPos.y}px)`;
  }
  const rb = bands.find(b => b.id === resumeSec);
  let dp, vis = 1;
  if (rb) {
    const a = 2.2, off = offOf(rb.i), r = rad(rb.ym);
    dp = P(r * Math.cos(a), rb.ym * ysq() + off, r * Math.sin(a));
    vis = dp[2] > 0.05 ? 1 : 0;
  } else { const s = satScreen.find(x => x.id === resumeSec); dp = s ? [s.x, s.y, s.z] : [W / 2, H / 2, 1]; vis = s && s.z > -0.35 ? 1 : 0; }
  decal.style.transform = `translate(${Math.round(dp[0])}px,${Math.round(dp[1])}px) translate(-62%,-50%)`;
  decal.style.opacity = vis * Math.min(1, explode * 1.4);
  drawHud();
}

function frame(t) {
  raf = 0;
  const dt = Math.min(64, t - (lastT || t)); lastT = t;
  let anim = false;
  if (intro < 1) {
    intro = Math.min(1, intro + dt / 1700);
    const e = 1 - Math.pow(2, -10 * intro);
    explode = e; cam.yaw = -1.6 + 1.1 * e; anim = true;
  }
  if (userHold > 0) userHold -= dt;
  const spin = !reduce && !drag && !hover && userHold <= 0 && intro >= 1 && !document.hidden;
  if (spin) { cam.yaw += dt * 0.00007; anim = true; }
  if (dirty || anim || !reduce) { dirty = false; draw(t); }
  if (view === 'engine' && !scene.hidden && (anim || dirty || !reduce)) raf = requestAnimationFrame(frame);
}
function kick() { if (!raf && view === 'engine' && !scene.hidden) raf = requestAnimationFrame(frame); }
document.addEventListener('visibilitychange', () => { lastT = 0; kick(); });

// pointer on canvas
let drag = null; const ptrs = new Map();
function hit(px, py) {
  let best = null, bd = 30;
  for (const s of satScreen) { const d = Math.hypot(px - s.x, py - s.y); if (d < bd) { bd = d; best = s.id; } }
  if (best) return best;
  for (const b of bandScreen) if (py >= b.y0 && py <= b.y1 && Math.abs(px - b.cx) <= b.rr) return b.id;
  return null;
}
cv.addEventListener('pointerdown', e => {
  ptrs.set(e.pointerId, [e.clientX, e.clientY]);
  cv.setPointerCapture(e.pointerId);
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; drag = { pinch: Math.hypot(a[0] - b[0], a[1] - b[1]), zoom: cam.zoom, moved: 99 }; return; }
  drag = { x: e.clientX, y: e.clientY, yaw: cam.yaw, pitch: cam.pitch, moved: 0 };
  cv.classList.add('drag');
});
cv.addEventListener('pointermove', e => {
  const r = cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
  if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, [e.clientX, e.clientY]);
  if (drag && drag.pinch && ptrs.size === 2) {
    const [a, b] = [...ptrs.values()];
    cam.zoom = Math.min(2.2, Math.max(0.6, drag.zoom * Math.hypot(a[0] - b[0], a[1] - b[1]) / drag.pinch)); dirty = true; kick(); return;
  }
  if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.moved = Math.max(drag.moved, Math.hypot(dx, dy));
    cam.yaw = drag.yaw + dx * 0.008; cam.pitch = Math.min(0.95, Math.max(-0.2, drag.pitch + dy * 0.005));
    dirty = true; kick(); return;
  }
  const h = hit(px, py);
  if (h !== hover) { hover = h; cv.style.cursor = h ? 'pointer' : ''; dirty = true; kick(); }
});
const endDrag = e => {
  ptrs.delete(e.pointerId);
  if (!drag) return;
  const r = cv.getBoundingClientRect();
  if (drag.moved < 5 && !drag.pinch) {
    const h = hit(e.clientX - r.left, e.clientY - r.top);
    if (h) { dive(h, () => go('#/s/' + h)); }
  }
  if (ptrs.size === 0) { drag = null; cv.classList.remove('drag'); userHold = 2500; }
};
cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);
cv.addEventListener('pointerleave', () => { if (!drag && hover) { hover = null; dirty = true; kick(); } });
cv.addEventListener('wheel', e => { e.preventDefault(); cam.zoom = Math.min(2.2, Math.max(0.6, cam.zoom * Math.exp(-e.deltaY * 0.0012))); userHold = 2500; dirty = true; kick(); }, { passive: false });
$$('.node').forEach(n => {
  n.addEventListener('pointerenter', () => { hover = n.dataset.s; dirty = true; kick(); });
  n.addEventListener('pointerleave', () => { hover = null; dirty = true; kick(); });
  n.addEventListener('focus', () => { hover = n.dataset.s; dirty = true; kick(); });
  n.addEventListener('blur', () => { hover = null; dirty = true; kick(); });
});

/* ================= extras ================= */
// hex plate
const plate = $('.hexplate');
if (plate) {
  const FIELDS = JSON.parse($('#hx-fields').textContent), ro = $('#hx-readout');
  const p3 = n => String(n).padStart(3, '0');
  let pinned = Object.keys(FIELDS)[0];
  const show = f => {
    const d = FIELDS[f]; if (!d) return;
    plate.dataset.f = f;
    $$('.hx-legend button', plate).forEach(b => b.classList.toggle('on', b.dataset.f === f));
    $('.ro-off', ro).textContent = d[0] === d[1] ? p3(d[0]) : p3(d[0]) + '–' + p3(d[1]);
    $('.ro-name', ro).textContent = d[2]; $('.ro-val', ro).textContent = d[3];
  };
  $$('.hx-legend button', plate).forEach(b => {
    b.addEventListener('mouseenter', () => show(b.dataset.f));
    b.addEventListener('focus', () => show(b.dataset.f));
    b.addEventListener('click', () => { pinned = b.dataset.f; show(pinned); });
  });
  $('.hx-legend', plate).addEventListener('mouseleave', () => show(pinned));
  $$('.hx-grid .b', plate).forEach(b => b.addEventListener('mouseenter', () => show(b.dataset.f)));
  show(pinned);
}
// copy buttons
$$('button.copy').forEach(btn => btn.addEventListener('click', async () => {
  const pre = document.getElementById(btn.dataset.target), lbl = $('.lbl', btn);
  try { await navigator.clipboard.writeText(pre.dataset.copy || pre.textContent); lbl.textContent = 'Copied'; }
  catch (e) { lbl.textContent = 'Select and copy'; }
  setTimeout(() => { lbl.textContent = 'Copy'; }, 1600);
}));
// capstone filter
$$('[data-filter]').forEach(b => b.addEventListener('click', () => {
  $$('[data-filter]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  $$('.cap').forEach(c => { c.hidden = b.dataset.filter !== 'all' && c.dataset.src !== b.dataset.filter; });
}));
// save menu
const saveBtn = $('#save-btn'), savePanel = $('#save-panel'), status = $('#pm-status');
function toggleSave(open) { savePanel.hidden = !open; saveBtn.setAttribute('aria-expanded', String(open)); if (open) $('button', savePanel).focus(); }
saveBtn.addEventListener('click', () => toggleSave(savePanel.hidden));
document.addEventListener('click', e => { if (!savePanel.hidden && !e.target.closest('#save-panel, #save-btn')) toggleSave(false); });
$('#pm-export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify({ app: DATA.slug, version: 1, saved: new Date().toISOString(), state }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${DATA.slug}-progress.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  status.textContent = `Exported ${Object.keys(state).length} ticks.`;
});
$('#pm-import').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const j = JSON.parse(await f.text()); const s = j.state || j;
    if (typeof s !== 'object' || Array.isArray(s)) throw new Error('shape');
    state = Object.fromEntries(Object.entries(s).filter(([k, v]) => /^[rcxqm]:/.test(k) && v));
    save(); syncBoxes(); update(); status.textContent = `Imported ${Object.keys(state).length} ticks.`;
  } catch (err) { status.textContent = 'That file is not a progress export. Nothing was changed.'; }
  e.target.value = '';
});
$('#pm-reset').addEventListener('click', () => {
  if (!confirm('Clear every tick on this device? Export first if you might want them back.')) return;
  state = {}; save(); syncBoxes(); update(); status.textContent = 'All progress cleared.';
});

/* ================= boot ================= */
syncBoxes();
resize();
update();
render();
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { resize(); });
})();
