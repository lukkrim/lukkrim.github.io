// sidebar.js — the live bits of the sidebar: tonight's moon phase, San Diego time,
// the visitor counter, the "systems status" spinner, and the footer year.
import { $, store } from '../lib/dom.js';

function moonPhase(date = new Date()) {
  const synodic = 29.530588853;
  const ref = Date.UTC(2000, 0, 6, 18, 14); // a known new moon
  const days = (date.getTime() - ref) / 86400000;
  const age = ((days % synodic) + synodic) % synodic;
  const frac = age / synodic;
  const illum = (1 - Math.cos(frac * 2 * Math.PI)) / 2;
  const names = ['new moon', 'waxing crescent', 'first quarter', 'waxing gibbous', 'full moon', 'waning gibbous', 'last quarter', 'waning crescent'];
  const name = names[Math.round(frac * 8) % 8];
  return { frac, illum, name };
}

function drawMoon() {
  const c = $('#moon-phase');
  const ctx = c.getContext('2d');
  const { frac, illum, name } = moonPhase();
  const r = 50, cx = 60, cy = 60;
  ctx.clearRect(0, 0, 120, 120);
  ctx.fillStyle = '#2b2d5e';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  // lit part: right side while waxing, left side while waning
  const waxing = frac < 0.5;
  const k = Math.cos(frac * 2 * Math.PI); // 1 new → -1 full
  ctx.fillStyle = '#fff3d1';
  ctx.beginPath();
  ctx.arc(cx, cy, r, -Math.PI / 2, Math.PI / 2, !waxing);
  ctx.ellipse(cx, cy, Math.abs(k) * r, r, 0, Math.PI / 2, -Math.PI / 2, k > 0 ? waxing : !waxing);
  ctx.fill();
  ctx.strokeStyle = '#0b0b14';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  $('#moon-name').textContent = name;
  $('#moon-illum').textContent = `${Math.round(illum * 100)}% lit tonight`;
}

function sdTime() {
  const t = new Date().toLocaleTimeString('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', minute: '2-digit' });
  const h = +new Date().toLocaleString('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', hour12: false });
  const mood = h < 6 ? 'probably coding' : h < 12 ? 'morning tea' : h < 18 ? 'in class / lab' : h < 22 ? 'ping pong o\'clock' : 'lofi hours';
  $('#sd-time').textContent = `san diego · ${t} · ${mood}`;
}

export function initSidebar() {
  drawMoon();
  sdTime();
  setInterval(sdTime, 30000);

  // visitor counter (counts your own visits, stored in this browser)
  const visits = (+store.get('visits') || 0) + 1;
  store.set('visits', visits);
  $('#visits').textContent = String(visits).padStart(4, '0');
  $('#yr').textContent = new Date().getFullYear();

  // "babylm pretraining [ / ]" spinner
  const spin = $('.spin');
  const frames = ['|', '/', '—', '\\'];
  let sf = 0;
  setInterval(() => { spin.textContent = frames[sf++ % 4]; }, 180);
}
