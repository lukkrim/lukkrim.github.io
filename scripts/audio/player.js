// player.js — the lofi radio player in the corner: buttons, volume, minimize to a pill,
// the "M" shortcut, the live chord/key readout, and the little visualizer.
import { $ } from '../lib/dom.js';
import { isBooted } from '../intro/boot.js';

export function initPlayer(radio) {
  const player = $('#player');
  const pill = $('#player-pill');
  const playBtn = $('#p-play');
  const chordEl = $('#p-chord');
  const metaEl = $('#p-meta');
  const radioStatus = $('#st-radio'); // "systems status" line in the sidebar

  playBtn.addEventListener('click', () => radio.toggle());
  $('#p-skip').addEventListener('click', () => { if (!radio.playing) radio.play(); else radio.skip(); });
  $('#p-rain').addEventListener('click', (e) => {
    radio.setRain(!radio.rainOn);
    e.currentTarget.classList.toggle('on', radio.rainOn);
  });
  $('#p-vol').addEventListener('input', (e) => radio.setVolume(+e.target.value));
  $('#p-min').addEventListener('click', () => { player.classList.add('min'); pill.classList.add('show'); });
  pill.addEventListener('click', () => { player.classList.remove('min'); pill.classList.remove('show'); });
  window.addEventListener('keydown', (e) => {
    if (!isBooted() || e.target.matches('input, textarea')) return;
    if (e.key === 'm' || e.key === 'M') radio.toggle();
  });

  radio.on('state', (on) => {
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
