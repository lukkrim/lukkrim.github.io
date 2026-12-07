// sparkles.js — a trail of little stars behind the mouse once you're on the page content.
import { finePointer, reduceMotion } from '../lib/dom.js';
import { heroProgress } from '../hero/hero.js';

export function initSparkles() {
  if (!finePointer || reduceMotion) return;
  let lastSpark = 0;
  const glyphs = ['✦', '✧', '⋆', '☆'];
  addEventListener('pointermove', (e) => {
    const now = performance.now();
    if (now - lastSpark < 45 || heroProgress() < 0.95) return;
    lastSpark = now;
    const s = document.createElement('span');
    s.className = 'spark';
    s.textContent = glyphs[Math.floor(Math.random() * glyphs.length)];
    s.style.left = e.clientX + 'px';
    s.style.top = e.clientY + 'px';
    s.style.setProperty('--dx', (Math.random() * 30 - 15) + 'px');
    s.style.color = ['#ffc94a', '#ff9fb2', '#7fe0c3', '#b9aeff'][Math.floor(Math.random() * 4)];
    document.body.append(s);
    setTimeout(() => s.remove(), 900);
  });
}
