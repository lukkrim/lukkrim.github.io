// reveal.js — when a section (.reveal) scrolls into view, the numbers marked .count in it
// tick up and the BabyLM budget bar fills. The sections themselves don't move.
import { $$, reduceMotion } from '../lib/dom.js';

function countUp(el) {
  const to = parseFloat(el.dataset.to);
  const dec = +(el.dataset.dec || 0);
  const suffix = el.dataset.suffix || '';
  if (reduceMotion) { el.textContent = to.toFixed(dec) + suffix; return; }
  const start = performance.now();
  const dur = 1400;
  const step = (now) => {
    const k = Math.min(1, (now - start) / dur);
    const e = 1 - Math.pow(1 - k, 3);
    el.textContent = (to * e).toFixed(dec) + suffix;
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

export function initReveal() {
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      en.target.classList.add('in');
      en.target.querySelectorAll('.count').forEach(countUp);
      en.target.querySelectorAll('.budget').forEach((b) => b.classList.add('in'));
      io.unobserve(en.target);
    });
  }, { threshold: 0.12 });
  $$('.reveal').forEach((el) => io.observe(el));
}
