// player.js — the lofi radio player in the corner. It starts as a small pill, opens when the
// music starts, and tucks itself away again once you scroll down to read: buttons, volume,
// the "M" shortcut, the live chord/key readout, and the little visualizer.
import { $ } from '../lib/dom.js';
import { isBooted } from '../intro/boot.js';
import { heroProgress } from '../hero/hero.js';
import { onSky } from '../../../shared/daylight.js';
import { onWeather } from '../../../shared/weather.js';

export function initPlayer(radio) {
  const player = $('#player');
  const pill = $('#player-pill');
  const playBtn = $('#p-play');
  const chordEl = $('#p-chord');
  const metaEl = $('#p-meta');
  const radioStatus = $('#st-radio'); // "systems status" line in the sidebar

  playBtn.addEventListener('click', () => radio.toggle());
  $('#p-skip').addEventListener('click', () => { if (!radio.playing) radio.play(); else radio.skip(); });
  // The rain button starts out matching the window: cozy rain after dark, and by day only when
  // it is really raining in San Diego. Once someone presses it, it stays how they left it.
  const rainBtn = $('#p-rain');
  let sunUp = false, wet = false, rainByHand = false;
  const followSky = () => {
    const rain = !sunUp || wet;
    if (!rainByHand && rain !== radio.rainOn) radio.setRain(rain);
  };
  radio.on('rain', (on) => rainBtn.classList.toggle('on', on));
  rainBtn.addEventListener('click', () => { rainByHand = true; radio.setRain(!radio.rainOn); });
  onSky(({ phase }) => { sunUp = phase === 'day' || phase === 'golden'; followSky(); });
  onWeather(({ rain }) => { wet = rain > 0; followSky(); });
  $('#p-vol').addEventListener('input', (e) => radio.setVolume(+e.target.value));
  function setOpen(open) {
    player.classList.toggle('min', !open);
    player.inert = !open; // the hidden one can't be tabbed into
    pill.classList.toggle('show', !open);
  }
  setOpen(false);
  $('#p-min').addEventListener('click', () => { setOpen(false); pill.focus(); });
  pill.addEventListener('click', () => { setOpen(true); playBtn.focus(); });
  // it covers text down in the page, so it closes on the way there (opening it there keeps it open)
  let reading = false, lastY = scrollY;
  window.addEventListener('scroll', () => {
    const now = heroProgress() > 0.95;
    if (now && !reading) setOpen(false);
    reading = now;
    // on phones even the pill is in the way: it tucks away while scrolling down and comes back
    // on the way up (player.css leaves it alone while music plays or it has the keyboard)
    const dy = scrollY - lastY;
    if (Math.abs(dy) > 4 || !now) {
      pill.classList.toggle('tucked', now && dy > 0);
      lastY = scrollY;
    }
  }, { passive: true });
  window.addEventListener('keydown', (e) => {
    if (!isBooted() || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return; // Cmd+M is "minimize"
    if (e.target.matches('input, textarea')) return;
    if (e.key === 'm' || e.key === 'M') radio.toggle();
  });

  radio.on('state', (on) => {
    if (on && !reading) setOpen(true);
    playBtn.textContent = on ? '❚❚' : '▶';
    playBtn.setAttribute('aria-label', on ? 'Pause' : 'Play');
    player.classList.toggle('playing', on);
    pill.classList.toggle('playing', on);
    if (!on) chordEl.textContent = 'paused ☾';
    radioStatus.innerHTML = on
      ? '<i class="ok">[ ♪♪ ]</i> lofi radio'
      : '<i class="wait">[ ·· ]</i> lofi radio';
  });
  radio.on('chord', ({ name, next }) => {
    if (!radio.playing) return;
    chordEl.textContent = `♪ ${name}`;
    chordEl.title = `next: ${next}`;
  });
  radio.on('section', ({ key, bpm }) => { metaEl.textContent = `key of ${key} · ${bpm} bpm · never repeats`; });

  // visualizer
  const viz = $('#viz');
  const vctx = viz.getContext('2d');
  const bins = new Uint8Array(64);
  function drawViz() {
    requestAnimationFrame(drawViz);
    if (player.classList.contains('min')) return;
    const w = viz.width, h = viz.height;
    vctx.clearRect(0, 0, w, h);
    const data = radio.playing ? radio.levels(bins) : null;
    const n = 24;
    for (let i = 0; i < n; i++) {
      const v = data ? data[Math.floor(i * 1.6) + 1] / 255 : 0.04;
      const bh = Math.max(2, v * h);
      vctx.fillStyle = i % 3 === 0 ? '#ff7a8a' : i % 3 === 1 ? '#6a5acd' : '#5fcfac';
      vctx.fillRect(i * (w / n) + 1, h - bh, w / n - 2, bh);
    }
  }
  drawViz();
}
