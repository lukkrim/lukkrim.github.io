// Wires the page to the scene: which section is on screen decides the
// camera move and the particle shape; the HUD, callout and detail view
// live here too.
import { projects, sectionShapes, stacked } from './content.js';
import { moonPhase } from './shapes.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lite = matchMedia('(pointer: coarse)').matches || window.innerWidth < 760 || (navigator.hardwareConcurrency || 8) <= 4;
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};
// "Less motion": remembered per browser; starts on if the system asks for reduced motion
let calm = store.get('atrium:calm') === null ? reduced : store.get('atrium:calm') === '1';
const still = () => reduced || calm;

/* ------------------------------------------------------------ scramble -- */

const GLYPHS = '!<>-_\\/[]{}=+*^?#01';
function scramble(el, text) {
  if (still() || !el) { if (el) el.textContent = text; return; }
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
$('#moonLit').textContent = `${Math.round(phase.lit * 100)}% lit, tonight's real phase`;
$('#footMoon').textContent = `tonight: ${phase.name.toLowerCase()}, ${Math.round(phase.lit * 100)}% lit`;

/* --------------------------------------------------------------- clock -- */

const clockEl = $('#clock');
const fmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
const tickClock = () => { clockEl.textContent = fmt.format(new Date()); };
tickClock();
setInterval(tickClock, 1000);

/* ------------------------------------------------------------ project list -- */

const list = $('#projectList');
list.textContent = ''; // the plain list is for visitors without JavaScript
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
  if (instant || still()) window.scrollTo({ top: projectY(i), behavior: 'instant' });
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
  window.scrollTo({ top: y, behavior: still() ? 'instant' : 'smooth' });
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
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
    const top = el.getBoundingClientRect().top + window.scrollY;
    // a section taller than the screen keeps its shape until its end is in view
    list.push({ y: top, y2: top + Math.max(0, el.offsetHeight - window.innerHeight), shape: sectionShapes[id].shape, tint: sectionShapes[id].tint });
  }
  let prev = -Infinity;
  for (const s of list) {
    s.y = Math.max(prev + 1, Math.min(max, s.y));
    s.y2 = Math.max(s.y, Math.min(max, s.y2 ?? s.y));
    prev = s.y2;
  }
  stage.setStops(list);
}

/* -------------------------------------------------------------- stage -- */

let stage = null;
async function loadStage() {
  try {
    const { createStage } = await import('./stage.js');
    stage = createStage($('#gl'), { lite, reduced, onSkyLabel: (t) => { $('#skyWord').textContent = t; } });
    if (stage) stage.setCalm(calm);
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
let sayTimer = 0;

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
  $('#wOpen').setAttribute('aria-label', `View project: ${p.name}`);
  // screen readers hear the project once the scroll has settled on it
  clearTimeout(sayTimer);
  sayTimer = setTimeout(() => { if (current === 'work' && detailIndex < 0) $('#wLive').textContent = `${p.name}. ${p.line}`; }, 700);
  $('#wCount').textContent = `${String(i + 1).padStart(2, '0')} / ${String(projects.length).padStart(2, '0')}`;
}

function apply(name) {
  if (name !== current) {
    current = name;
    document.body.dataset.active = name;
    navLinks.forEach((a) => {
      a.classList.toggle('on', a.dataset.nav === name);
      if (a.dataset.nav === name) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
    if (stage && detailIndex < 0) stage.setPreset(name);
    showFocus(name);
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
  const full = Math.min(90, window.innerHeight * 0.1);
  const values = fadeTargets.map((el) => {
    // on phones the labels sit right under the top bar, and the first screen's
    // buttons and the project list right above the bottom one, so they only fade
    // in the last few pixels (with the usual zone they'd be half faded at rest)
    const zone = !stacked.matches ? full : el.matches('.callout, .intro > *, .index-list > *') ? 12 : full * 0.6;
    const r = el.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight) return 0;
    // Tall blocks (an open role, a long paragraph on a phone) fade line by line
    // where they meet a bar; the lines being read stay solid. (Not the labels: a
    // mask would cut off the soft shade that reaches out around them.)
    if (r.height > 110 && !el.matches('.callout')) {
      const cutTop = r.top < top + zone, cutBottom = r.bottom > bottom - zone;
      if (!cutTop && !cutBottom) return 1;
      const from = Math.round(top - r.top), to = Math.round(bottom - r.top);
      return `linear-gradient(180deg, ${cutTop ? `transparent ${from}px, #000 ${from + zone}px` : '#000 0'}, ${cutBottom ? `#000 ${to - zone}px, transparent ${to}px` : '#000 100%'})`;
    }
    const c = r.top + Math.min(r.height, 60) / 2; // judge by the first line or so
    const t = Math.min(1, Math.max(0, (c - top) / zone));
    const b = Math.min(1, Math.max(0, (bottom - c) / zone));
    return Math.min(t, b);
  });
  fadeTargets.forEach((el, i) => {
    const mask = typeof values[i] === 'string' ? values[i] : '';
    const o = mask ? 1 : values[i];
    if (el.style.maskImage !== mask) { el.style.maskImage = mask; el.style.webkitMaskImage = mask; }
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
// The window changed size, an experience row opened, or the fonts arrived and
// moved the text: work out again where everything is.
let layoutQueued = false;
function relayout() {
  if (layoutQueued) return;
  layoutQueued = true;
  requestAnimationFrame(() => { layoutQueued = false; computeStops(); if (detailIndex < 0) onScroll(); fadeEdges(); });
}
window.addEventListener('resize', relayout);
new ResizeObserver(relayout).observe($('main'));

/* ------------------------------------------------------------ callout line -- */

const svgLine = $('#calloutLine polyline');
const svgDot = $('#calloutLine circle');
const callouts = { index: $('#moonCallout'), work: $('#workCallout') };
function drawCallout() {
  const box = callouts[current];
  if (!stage || !box || detailIndex >= 0 || stacked.matches) { svgLine.setAttribute('points', ''); svgDot.setAttribute('r', 0); return; }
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
const siteTitle = document.title;
// everything an open project page covers: not clickable, focusable or read out
const behind = $$('main, .hud, .skip');
let lastFocus = null;
function fillDetail(i) {
  const p = projects[i];
  const tags = $('#dTags');
  tags.innerHTML = '';
  p.tags.forEach((t) => { const s = document.createElement('span'); s.textContent = t; tags.append(s); });
  $('#dHead').textContent = p.name;
  $('#dLead').textContent = p.headline;
  $('#dHowBox').hidden = !p.how.length;
  $('#dHow').replaceChildren(...p.how.map((t) => { const li = document.createElement('li'); li.textContent = t; return li; }));
  $('#dBody').textContent = p.body;
  const facts = $('#dFacts');
  facts.innerHTML = '';
  for (const [k, v] of [['Type', p.group === 'Coursework' ? 'UCSD coursework' : 'Side project'], ['Stack', p.stack.join(', ')], ['Status', p.status]]) {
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
  document.title = `${p.name} · ${siteTitle}`;
  const frame = $('.shot__frame');
  frame.style.animation = 'none'; void frame.offsetWidth; frame.style.animation = '';
}
// Opening a project from the page adds a history entry, so the browser's Back
// button closes it again. how: 'push' (from the page), 'replace' (next or
// previous project), 'none' (the address already says so).
function openDetail(i, how = 'push') {
  if (detailIndex < 0) lastFocus = document.activeElement;
  detailIndex = i;
  fillDetail(i);
  detail.hidden = false;
  detail.scrollTop = 0;
  document.body.classList.add('detail-open');
  const url = `#work/${projects[i].id}`;
  if (how === 'push') {
    // coming back, the page decides where to land (the project last open), not the browser
    history.scrollRestoration = 'manual';
    history.pushState({ project: true }, '', url);
  }
  else if (how === 'replace') history.replaceState(history.state, '', url);
  if (stage) { stage.setPreset('detail'); stage.setShape(projects[i].shape, projects[i].tint); stage.setCovered(true); }
  behind.forEach((el) => { el.inert = true; });
  $('#dBack').focus({ preventScroll: true });
}
function hideDetail() {
  if (detailIndex < 0) return;
  const i = detailIndex;
  detailIndex = -1;
  detail.hidden = true;
  document.body.classList.remove('detail-open');
  document.title = siteTitle;
  behind.forEach((el) => { el.inert = false; });
  if (stage) stage.setCovered(false);
  // opened from a link: there was nothing to go back to, so carry on from the project's button
  const back = lastFocus && lastFocus !== document.body ? lastFocus : $('#wOpen');
  // land on the project that was open, then let scrolling drive the shape again
  const land = () => {
    scrollToProject(i, true);
    if (stage) { stage.syncScroll(); stage.resumeScrub(); }
    const name = current;
    current = '';
    onScroll();
    if (current === '') apply(name);
    back.focus({ preventScroll: true });
  };
  land();
  // After Back the browser still goes to the top of #work (and drops the focus)
  // once this has run, so land once more behind it.
  setTimeout(() => { if (detailIndex < 0) land(); history.scrollRestoration = 'auto'; }, 60);
}
function closeDetail() {
  if (detailIndex < 0) return;
  if (history.state?.project) { history.back(); return; } // popstate hides it
  hideDetail();
  history.replaceState(null, '', '#work');
}
const projectInHash = () => {
  const m = location.hash.match(/^#work\/(\w+)/);
  return m ? projects.findIndex((p) => p.id === m[1]) : -1;
};
function showProject(i, how) {
  scrollToProject(i, true);
  onScroll();
  setWorkIndex(i);
  openDetail(i, how);
}
// Back, Forward, or a #work/<project> link while the page is open
function followHash() {
  if (!finished) return;
  const i = projectInHash();
  if (i >= 0) { if (i !== detailIndex) showProject(i, 'none'); } else hideDetail();
}
window.addEventListener('popstate', followHash);
window.addEventListener('hashchange', followHash);
$('#wOpen').addEventListener('click', () => openDetail(workIndex));
$('#dBack').addEventListener('click', closeDetail);
$('#dNext').addEventListener('click', () => {
  const n = (detailIndex + 1) % projects.length;
  workIndex = -1;
  setWorkIndex(n);
  openDetail(n, 'replace');
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !menu.open) closeDetail();
  if (detailIndex >= 0 && e.key === 'Tab') {
    const f = $$('a[href], button', detail).filter((el) => el.offsetParent);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  }
});

/* ------------------------------------------------- step through projects -- */

// ← → (or J / K) move between projects in Work, and between project pages
// when one is open. Up/down keep scrolling the page as usual.
let stepTarget = -1, stepAt = 0;
document.addEventListener('keydown', (e) => {
  if (menu.open || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
  const k = e.key.toLowerCase();
  const dir = k === 'arrowright' || k === 'j' ? 1 : k === 'arrowleft' || k === 'k' ? -1 : 0;
  if (!dir || !finished) return;
  const n = projects.length;
  if (detailIndex >= 0) {
    e.preventDefault();
    const i = (detailIndex + dir + n) % n;
    workIndex = -1;
    setWorkIndex(i);
    openDetail(i, 'replace');
    return;
  }
  if (current !== 'work') return;
  e.preventDefault();
  // presses in quick succession keep counting from the last target, not
  // from wherever the scroll has got to
  const from = stepTarget >= 0 && performance.now() - stepAt < 1500 ? stepTarget : workIndex;
  const i = Math.max(0, Math.min(n - 1, from + dir));
  stepTarget = i; stepAt = performance.now();
  if (i !== workIndex || from !== workIndex) scrollToProject(i);
});

/* -------------------------------------------------- click the object -- */

// Clicking (or tapping) the object throws it apart for a moment. Text,
// links and buttons on top of it keep their own clicks.
const ownClicks = 'a, button, input, summary, details, p, h1, h2, h3, li, dd, dt, .grid2, .hud, .callout, .detail';
document.addEventListener('click', (e) => {
  if (!stage || detailIndex >= 0 || !finished || e.target.closest(ownClicks)) return;
  if (stage.overObject(e.clientX, e.clientY)) stage.burst();
});
// Pressing on the object isn't pressing on the page: without this, a double
// click (or a drag) there selects the nearest words of the text around it.
document.addEventListener('mousedown', (e) => {
  if (!stage || detailIndex >= 0 || !finished || e.button !== 0 || e.target.closest(ownClicks)) return;
  if (stage.overObject(e.clientX, e.clientY)) e.preventDefault();
});
let hoverQueued = false, hoverEvt = null;
window.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  hoverEvt = e;
  if (hoverQueued) return;
  hoverQueued = true;
  requestAnimationFrame(() => {
    hoverQueued = false;
    const over = !!stage && finished && detailIndex < 0 && !hoverEvt.target.closest?.(ownClicks) && stage.overObject(hoverEvt.clientX, hoverEvt.clientY);
    document.body.classList.toggle('over-object', over);
  });
}, { passive: true });

/* ---------------------------------------------------------- lit parts -- */

// Research: each cell of the ablation grid lights the part of the net it
// changes. Experience: an open role brings its window of the stack forward
// (most recent role = front window).
const NET_PARTS = {
  base: [0.55, 0.55, 0.55, 0.55], // the plain model, evenly
  reweight: [1, 0, 0, 1], // reweighting acts on the incoming samples
  distill: [0, 0.35, 1, 0], // the EMA teacher shapes the outputs
  combined: [1, 0.35, 1, 1],
};
let netPart = null;
const cellButtons = $$('.grid2 .cell');
cellButtons.forEach((b) => b.addEventListener('click', () => {
  netPart = netPart === b.dataset.focus ? null : b.dataset.focus;
  cellButtons.forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.focus === netPart)));
  showFocus(current);
}));
const roleRows = $$('.roles details');
function showFocus(name) {
  if (!stage) return;
  if (name === 'research') {
    stage.setFocus('net', NET_PARTS[netPart] ?? [0, 0, 0, 0], [-0.04, 0.02, 0.18]);
  } else if (name === 'experience') {
    const w = [0, 0, 0, 0];
    roleRows.forEach((d, k) => { if (d.open && k < 4) w[3 - k] = 1; });
    stage.setFocus('stack', w, [0.26, -0.06, 0.7]);
  } else {
    stage.setFocus(null);
  }
}
roleRows.forEach((d) => d.addEventListener('toggle', () => showFocus(current)));

/* ------------------------------------------------------- less motion -- */

const calmBtn = $('#calmToggle');
function applyCalm(on, save = false) {
  calm = on;
  calmBtn.setAttribute('aria-pressed', String(on));
  document.documentElement.classList.toggle('calm', on);
  if (stage) stage.setCalm(on);
  if (save) store.set('atrium:calm', on ? '1' : '0');
}
calmBtn.addEventListener('click', () => applyCalm(!calm, true));
applyCalm(calm);

/* ---------------------------------------------------------- phone menu -- */

const menu = $('#menu');
$('#menuBtn').addEventListener('click', () => {
  $$('nav a', menu).forEach((a) => { if (a.getAttribute('href') === `#${current}`) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
  menu.showModal();
});
// a link closes the menu, then the page's own link handling makes the jump;
// so does a tap outside the sheet
menu.addEventListener('click', (e) => { if (e.target === menu || e.target.closest('a, #menuClose')) menu.close(); });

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
// Returning visitors get a plain, quick fade instead of the counting loader
const returning = store.get('atrium:seen') === '1';
if (returning) loader.classList.add('loader--quick');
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
  window.__started = true;
  target = 100;
  if (!stageReady) document.body.classList.add('no-gl'); // text first; the scene joins when it's ready
  computeStops();
  onScroll();
  fadeEdges();
  // #work alone means the first project, which sits a little way into the section
  // (checked against the scroll, so a reload further down stays where it was)
  if (location.hash === '#work' && Math.abs(window.scrollY - work.offsetTop) < 3) {
    scrollToProject(0, true);
    if (stage) stage.syncScroll();
  }
  const linked = projectInHash();
  if (linked >= 0) showProject(linked, 'none');
  setTimeout(() => {
    clearInterval(loadTick);
    count.textContent = '100';
    bar.style.width = '100%';
    loader.classList.add('done');
    document.body.classList.add('ready');
    if (stageReady) stage.startIntro(returning);
    scramble($('.intro h1'), 'Samson Wan');
    scramble($('#moonName'), phase.name);
    store.set('atrium:seen', '1');
  }, reduced || returning || !stageReady ? 0 : 300);
}
addEventListener('keydown', finish);
loader.addEventListener('pointerdown', finish);

/* ---------------------------------------------------------------- boot -- */

let stageReady = false;
async function bringUpStage() {
  await loadStage();
  if (!stage) return;
  stage.onFrame = drawCallout;
  stage.start();
  await stage.firstFrame;
  stageReady = true;
  if (!finished) return;
  // the visitor is already reading: fade the scene in behind the text
  document.body.classList.remove('no-gl');
  computeStops();
  stage.syncScroll();
  if (detailIndex >= 0) { stage.setPreset('detail'); stage.setShape(projects[detailIndex].shape, projects[detailIndex].tint); stage.setCovered(true); } else stage.setPreset(current);
  showFocus(current);
  stage.startIntro(true);
}

(async () => {
  target = 60;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const fonts = Promise.race([document.fonts.ready, wait(2500)]);
  // the 3D scene is worth a short wait, but never the page
  await Promise.race([bringUpStage(), wait(6000)]);
  target = 90;
  await fonts;
  await wait(reduced || returning || !stageReady ? 0 : 250);
  finish();
})();
