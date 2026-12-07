// Wires the page to the scene: which section is on screen decides the
// camera move and the particle shape; the HUD, callout and detail view
// live here too.
import { projects, sectionShapes } from './content.js';
import { moonPhase } from './shapes.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lite = matchMedia('(pointer: coarse)').matches || window.innerWidth < 760 || (navigator.hardwareConcurrency || 8) <= 4;

/* ------------------------------------------------------------ scramble -- */

const GLYPHS = '!<>-_\\/[]{}=+*^?#01';
function scramble(el, text) {
  if (reduced || !el) { if (el) el.textContent = text; return; }
  const from = el.textContent;
  const len = Math.max(from.length, text.length);
  const queue = Array.from({ length: len }, (_, i) => ({ to: text[i] || '', start: Math.floor(Math.random() * 12), end: 12 + Math.floor(Math.random() * 18) }));
  let frame = 0;
  cancelAnimationFrame(el._scr);
  const tick = () => {
    let out = '', done = 0;
    for (const q of queue) {
      if (frame >= q.end) { out += q.to; done++; } else if (frame >= q.start) out += q.to === ' ' ? ' ' : GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
      else out += '';
    }
    el.textContent = out;
    if (done < queue.length) { frame++; el._scr = requestAnimationFrame(tick); }
  };
  tick();
}

/* ---------------------------------------------------------------- moon -- */

const phase = moonPhase();
$('#moonName').textContent = phase.name;
$('#moonLit').textContent = `${Math.round(phase.lit * 100)}% lit · drawn from tonight's real phase`;
$('#footMoon').textContent = `tonight: ${phase.name.toLowerCase()}, ${Math.round(phase.lit * 100)}% lit`;

/* --------------------------------------------------------------- clock -- */

const clockEl = $('#clock');
const fmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
const tickClock = () => { clockEl.textContent = fmt.format(new Date()); };
tickClock();
setInterval(tickClock, 1000);

/* ------------------------------------------------------------ project list -- */

const list = $('#projectList');
let lastGroup = '';
projects.forEach((p, i) => {
  if (p.group !== lastGroup) {
    const g = document.createElement('li');
    g.className = 'grp';
    g.textContent = p.group;
    g.setAttribute('aria-hidden', 'true');
    list.append(g);
    lastGroup = p.group;
  }
  const li = document.createElement('li');
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = p.short || p.name;
  b.dataset.i = i;
  b.addEventListener('click', () => {
    if (current === 'work' && workIndex === i) openDetail(i);
    else scrollToProject(i);
  });
  li.append(b);
  list.append(li);
});
const listButtons = $$('#projectList button');

const work = $('#work');
function projectY(i) {
  return work.offsetTop + ((i + 0.5) / projects.length) * (work.offsetHeight - window.innerHeight);
}
function scrollToProject(i, instant = false) {
  if (instant || reduced) window.scrollTo({ top: projectY(i), behavior: 'instant' });
  else jumpTo(projectY(i), 'work');
}

/* ---------------------------------------------------------------- jumps -- */

// Clicking a section in the nav scrolls past every shape in between. The
// stage morphs once, straight to the destination's shape, instead of
// flicking through all of them on the way.
function jumpTo(y, section) {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  y = Math.max(0, Math.min(max, Math.round(y)));
  if (stage && detailIndex < 0) stage.travelTo(y, section);
  window.scrollTo({ top: y, behavior: reduced ? 'instant' : 'smooth' });
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a || a.classList.contains('skip') || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
  const id = a.getAttribute('href').slice(1);
  const el = document.getElementById(id);
  if (!el || !el.matches('[data-section]')) return;
  e.preventDefault();
  // Work's first project is a little way in; land on it fully formed
  const y = id === 'work' ? projectY(0) : el.getBoundingClientRect().top + window.scrollY;
  jumpTo(y, id);
  history.replaceState(null, '', `#${id}`);
  el.setAttribute('tabindex', '-1');
  el.focus({ preventScroll: true });
});
// scrolling by hand mid-jump hands the object back to the scroll
const scrollKeys = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']);
for (const type of ['wheel', 'touchstart', 'keydown']) {
  window.addEventListener(type, (e) => {
    if (type === 'keydown' && !scrollKeys.has(e.key)) return;
    if (stage) stage.cancelTravel();
  }, { passive: true });
}

/* ----------------------------------------------------------- shape stops -- */

// Where each particle shape is fully formed, as a scroll position. The scene
// morphs between neighbouring stops as the page scrolls.
function computeStops() {
  if (!stage) return;
  const max = document.documentElement.scrollHeight - window.innerHeight;
  const list = [{ y: 0, shape: sectionShapes.index.shape, tint: sectionShapes.index.tint }];
  projects.forEach((p, i) => list.push({ y: projectY(i), shape: p.shape, tint: p.tint }));
  for (const id of ['research', 'about', 'experience', 'contact']) {
    const el = document.getElementById(id);
    list.push({ y: el.getBoundingClientRect().top + window.scrollY, shape: sectionShapes[id].shape, tint: sectionShapes[id].tint });
  }
  let prev = -Infinity;
  for (const s of list) { s.y = Math.max(prev + 1, Math.min(max, s.y)); prev = s.y; }
  stage.setStops(list);
}

/* -------------------------------------------------------------- stage -- */

let stage = null;
async function loadStage() {
  try {
    const { createStage } = await import('./stage.js');
    stage = createStage($('#gl'), { lite, reduced, onSkyLabel: (t) => { $('#skyWord').textContent = t; } });
  } catch (err) {
    console.warn('3D scene unavailable', err);
    stage = null;
  }
  if (!stage) document.body.classList.add('no-gl');
  if (stage && location.search.includes('debug')) window.__stage = stage;
  return stage;
}

/* ------------------------------------------------------- active section -- */

const sections = $$('[data-section]');
const navLinks = $$('.nav a[data-nav]');
let current = '';
let workIndex = -1;
let detailIndex = -1;
const hudCount = $('#hudCount');

function setWorkIndex(i) {
  if (i === workIndex) return;
  workIndex = i;
  const p = projects[i];
  listButtons.forEach((b, k) => b.setAttribute('aria-current', String(k === i)));
  const tags = $('#wTags');
  tags.innerHTML = '';
  p.tags.forEach((t) => { const s = document.createElement('span'); s.textContent = t; tags.append(s); });
  $('#wTitle').textContent = p.short || p.name;
  $('#wLine').textContent = p.line;
  $('#wCount').textContent = `${String(i + 1).padStart(2, '0')} / ${String(projects.length).padStart(2, '0')}`;
}

function apply(name) {
  if (name !== current) {
    current = name;
    document.body.dataset.active = name;
    navLinks.forEach((a) => a.classList.toggle('on', a.dataset.nav === name));
    const idx = sections.findIndex((s) => s.dataset.section === name);
    hudCount.textContent = `${String(idx + 1).padStart(2, '0')} / ${String(sections.length).padStart(2, '0')}`;
    if (stage && detailIndex < 0) stage.setPreset(name);
  }
}

function onScroll() {
  const mid = window.innerHeight * 0.5;
  let active = sections[0];
  for (const s of sections) if (s.getBoundingClientRect().top <= mid) active = s;
  apply(active.dataset.section);
  const r = work.getBoundingClientRect();
  const p = Math.min(0.9999, Math.max(0, -r.top / (r.height - window.innerHeight)));
  const local = p * projects.length;
  const i = Math.floor(local);
  setWorkIndex(i);
  // The project text fades out as the object breaks apart and back in as
  // the next one gathers; it swaps while it's invisible.
  const frac = local - i;
  let edge = Math.min(frac, 1 - frac);
  if ((i === 0 && frac < 0.5) || (i === projects.length - 1 && frac > 0.5)) edge = 0.5;
  workTextOpacity = smoothstep(0.05, 0.22, edge);
  for (const el of workText) {
    el.style.opacity = workTextOpacity >= 0.999 ? '' : workTextOpacity.toFixed(3);
    el.style.pointerEvents = workTextOpacity < 0.3 ? 'none' : '';
  }
}
function smoothstep(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
let workTextOpacity = 1;
const workText = ['#wTags', '#wTitle', '#wLine', '#wOpen'].map((q) => $(q));
/* ------------------------------------------------------- edge fading -- */

// Text fades out as it reaches the top or bottom bar instead of sliding
// underneath them, so between sections only the object is on screen.
const fadeTargets = $$([
  '.intro > *', '.callout', '.index-list > *', '.work__count',
  '.panel > :not(.roles):not(.two-col)', '.roles > details', '.two-col > div > *', '.contact > *',
].join(','));
function fadeEdges() {
  const top = $('.hud--top').offsetHeight + 4;
  const bottom = window.innerHeight - $('.hud--bottom').offsetHeight - 4;
  const zone = Math.min(90, window.innerHeight * 0.1);
  const values = fadeTargets.map((el) => {
    const r = el.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight) return 0;
    const c = r.top + Math.min(r.height, 60) / 2; // judge by the first line or so
    const t = Math.min(1, Math.max(0, (c - top) / zone));
    const b = Math.min(1, Math.max(0, (bottom - c) / zone));
    return Math.min(t, b);
  });
  fadeTargets.forEach((el, i) => {
    const o = values[i];
    el.style.opacity = o >= 0.999 ? '' : o.toFixed(3);
    el.style.pointerEvents = o < 0.2 ? 'none' : ''; // stays focusable by keyboard
  });
}

let scrollQueued = false;
window.addEventListener('scroll', () => {
  if (scrollQueued) return;
  scrollQueued = true;
  requestAnimationFrame(() => { scrollQueued = false; onScroll(); fadeEdges(); });
}, { passive: true });
window.addEventListener('resize', () => { fadeEdges(); computeStops(); });
document.addEventListener('toggle', () => { fadeEdges(); computeStops(); }, true); // an experience row opened or closed

/* ------------------------------------------------------------ callout line -- */

const svgLine = $('#calloutLine polyline');
const svgDot = $('#calloutLine circle');
const callouts = { index: $('#moonCallout'), work: $('#workCallout') };
function drawCallout() {
  const box = callouts[current];
  if (!stage || !box || detailIndex >= 0 || window.innerWidth < 760) { svgLine.setAttribute('points', ''); svgDot.setAttribute('r', 0); return; }
  const anchor = current === 'work' ? projects[workIndex]?.anchor : sectionShapes.index.anchor;
  if (!anchor) return;
  const a = stage.project(anchor);
  const title = box.querySelector('.callout__title');
  const r = title.getBoundingClientRect();
  const ex = r.left - 14, ey = r.top + r.height * 0.5;
  const kx = ex - 36;
  svgLine.setAttribute('points', `${a.x.toFixed(1)},${a.y.toFixed(1)} ${kx.toFixed(1)},${ey.toFixed(1)} ${ex.toFixed(1)},${ey.toFixed(1)}`);
  svgDot.setAttribute('cx', a.x.toFixed(1));
  svgDot.setAttribute('cy', a.y.toFixed(1));
  svgDot.setAttribute('r', 2.5);
  const lineOpacity = current === 'work' ? String(workTextOpacity) : '';
  svgLine.style.opacity = lineOpacity;
  svgDot.style.opacity = lineOpacity;
}

/* --------------------------------------------------------------- detail -- */

const detail = $('#detail');
let lastFocus = null;
function fillDetail(i) {
  const p = projects[i];
  const tags = $('#dTags');
  tags.innerHTML = '';
  p.tags.forEach((t) => { const s = document.createElement('span'); s.textContent = t; tags.append(s); });
  $('#dHead').textContent = p.headline;
  $('#dBody').textContent = p.body;
  const facts = $('#dFacts');
  facts.innerHTML = '';
  for (const [k, v] of [['Project', p.name], ['Type', p.group === 'Coursework' ? 'UCSD coursework' : 'Side project'], ['Stack', p.stack.join(' · ')], ['Status', p.status]]) {
    const dt = document.createElement('dt'); dt.textContent = k;
    const dd = document.createElement('dd'); dd.textContent = v;
    facts.append(dt, dd);
  }
  $('#dLive').href = p.live;
  $('#dLive').firstChild.textContent = p.status === 'Live' ? 'Live site ↗' : 'Try the early build ↗';
  $('#dCode').href = p.code;
  const img = $('#dImg');
  img.src = p.img;
  img.alt = `Screenshot of ${p.name}`;
  $('#dCap').textContent = p.live.replace('https://', '');
  const next = projects[(i + 1) % projects.length];
  $('#dNextName').textContent = `${next.name} →`;
  const frame = $('.shot__frame');
  frame.style.animation = 'none'; void frame.offsetWidth; frame.style.animation = '';
}
function openDetail(i) {
  if (detailIndex < 0) lastFocus = document.activeElement;
  detailIndex = i;
  fillDetail(i);
  detail.hidden = false;
  document.body.classList.add('detail-open');
  history.replaceState(null, '', `#work/${projects[i].id}`);
  if (stage) { stage.setPreset('detail'); stage.setShape(projects[i].shape, projects[i].tint); }
  $('#dBack').focus({ preventScroll: true });
}
function closeDetail() {
  if (detailIndex < 0) return;
  const i = detailIndex;
  detailIndex = -1;
  detail.hidden = true;
  document.body.classList.remove('detail-open');
  history.replaceState(null, '', '#work');
  // land on the project that was open, then let scrolling drive the shape again
  scrollToProject(i, true);
  if (stage) { stage.syncScroll(); stage.resumeScrub(); }
  const name = current;
  current = '';
  onScroll();
  if (current === '') apply(name);
  if (lastFocus) lastFocus.focus({ preventScroll: true });
}
$('#wOpen').addEventListener('click', () => openDetail(workIndex));
$('#dBack').addEventListener('click', closeDetail);
$('#dNext').addEventListener('click', () => {
  const n = (detailIndex + 1) % projects.length;
  workIndex = -1;
  setWorkIndex(n);
  openDetail(n);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeDetail();
  if (detailIndex >= 0 && e.key === 'Tab') {
    const f = $$('a[href], button', detail).filter((el) => el.offsetParent);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  }
});

/* ---------------------------------------------------------------- copy -- */

const copyBtn = $('#copyEmail');
copyBtn.addEventListener('click', async () => {
  const email = copyBtn.dataset.email;
  const hint = copyBtn.querySelector('.copy-hint');
  try {
    await navigator.clipboard.writeText(email);
    hint.textContent = 'copied ✓';
  } catch {
    window.location.href = `mailto:${email}`;
  }
  setTimeout(() => { hint.textContent = 'copy'; }, 1800);
});

/* -------------------------------------------------------------- loader -- */

const loader = $('#loader');
const count = $('#loadCount');
const bar = $('#loadBar');
const msg = $('#loadMsg');
const msgs = ['pouring concrete', 'filling the pool', 'opening the skylight', 'checking tonight’s moon', 'gathering particles'];
let shown = 0;
let target = 8;
let finished = false;
const loadTick = setInterval(() => {
  shown += Math.max(1, Math.round((target - shown) * 0.18));
  shown = Math.min(shown, target);
  count.textContent = String(shown).padStart(3, '0');
  bar.style.width = `${shown}%`;
  msg.textContent = msgs[Math.min(msgs.length - 1, Math.floor(shown / 21))];
}, 50);

function finish() {
  if (finished) return;
  finished = true;
  target = 100;
  setTimeout(() => {
    clearInterval(loadTick);
    count.textContent = '100';
    bar.style.width = '100%';
    loader.classList.add('done');
    document.body.classList.add('ready');
    if (stage) stage.startIntro();
    scramble($('.intro h1'), 'Samson Wan');
    scramble($('#moonName'), phase.name);
  }, reduced ? 0 : 450);
}
addEventListener('keydown', () => { if (!finished && stage) finish(); }, { once: false });

/* ---------------------------------------------------------------- boot -- */

(async () => {
  target = 35;
  const fontWait = Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 2500))]);
  await loadStage();
  target = 80;
  if (stage) {
    stage.onFrame = drawCallout;
    stage.start();
    await stage.firstFrame;
  }
  await fontWait;
  await new Promise((r) => setTimeout(r, reduced ? 0 : 500));
  computeStops();
  onScroll();
  fadeEdges();
  const m = location.hash.match(/^#work\/(\w+)/);
  if (m) {
    const i = projects.findIndex((p) => p.id === m[1]);
    if (i >= 0) { scrollToProject(i, true); onScroll(); setWorkIndex(i); openDetail(i); }
  }
  finish();
})();
