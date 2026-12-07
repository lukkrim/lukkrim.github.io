// starfield.js — twinkling stars + the occasional shooting star behind the page content.
// The background shifts a little with the time of day in San Diego; stars fade by day.
import { $, reduceMotion } from '../lib/dom.js';
import { heroProgress } from '../hero/hero.js';
import { skyNow } from '../../../shared/daylight.js';

// [top, bottom, star brightness] per time of day; night is the original look
const BACKDROP = {
  night: ['#0e0f2b', '#1b1846', 1],
  dusk: ['#121133', '#2a1f55', 0.75],
  golden: ['#1a1840', '#3a2457', 0.45],
  day: ['#14204a', '#243672', 0.3],
};

export function initStarfield() {
  const sky = $('#sky');
  const sctx = sky.getContext('2d');
  let stars = [];
  let shooting = null;

  function sizeSky() {
    const dpr = Math.min(devicePixelRatio, 2);
    sky.width = innerWidth * dpr;
    sky.height = innerHeight * dpr;
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.round((innerWidth * innerHeight) / 5200);
    stars = Array.from({ length: count }, () => ({
      x: Math.random() * innerWidth,
      y: Math.random() * innerHeight * 1.6,
      s: Math.random() < 0.12 ? 2 : 1,
      d: 0.1 + Math.random() * 0.5,
      t: Math.random() * Math.PI * 2,
      c: Math.random() < 0.15 ? '#ffd27a' : Math.random() < 0.15 ? '#b9aeff' : '#ffffff',
    }));
  }
  sizeSky();
  addEventListener('resize', sizeSky);

  function drawSky(now) {
    requestAnimationFrame(drawSky);
    if (heroProgress() < 0.85) return; // hidden behind the 3D room
    const t = now / 1000;
    const [top, bottom, glow] = BACKDROP[skyNow().phase];
    const g = sctx.createLinearGradient(0, 0, 0, innerHeight);
    g.addColorStop(0, top);
    g.addColorStop(1, bottom);
    sctx.fillStyle = g;
    sctx.fillRect(0, 0, innerWidth, innerHeight);
    const sy = scrollY;
    for (const s of stars) {
      const y = (((s.y - sy * s.d * 0.15) % (innerHeight * 1.6)) + innerHeight * 1.6) % (innerHeight * 1.6);
      if (y > innerHeight) continue;
      const a = reduceMotion ? 0.8 : 0.45 + 0.55 * Math.abs(Math.sin(t * (0.6 + s.d) + s.t));
      sctx.globalAlpha = a * glow;
      sctx.fillStyle = s.c;
      sctx.fillRect(s.x, y, s.s, s.s);
      if (s.s === 2 && a > 0.92) {
        sctx.globalAlpha = (a - 0.92) * 6 * glow;
        sctx.fillRect(s.x - 3, y + 0.5, 8, 1);
        sctx.fillRect(s.x + 0.5, y - 3, 1, 8);
      }
    }
    sctx.globalAlpha = 1;
    if (!reduceMotion) {
      if (!shooting && Math.random() < 0.003) {
        shooting = { x: Math.random() * innerWidth * 0.8 + innerWidth * 0.2, y: Math.random() * innerHeight * 0.4, life: 1 };
      }
      if (shooting) {
        const s = shooting;
        s.x -= 9; s.y += 4; s.life -= 0.02;
        const grad = sctx.createLinearGradient(s.x, s.y, s.x + 90, s.y - 40);
        grad.addColorStop(0, `rgba(255,240,200,${s.life})`);
        grad.addColorStop(1, 'rgba(255,240,200,0)');
        sctx.strokeStyle = grad;
        sctx.lineWidth = 2;
        sctx.beginPath();
        sctx.moveTo(s.x, s.y);
        sctx.lineTo(s.x + 90, s.y - 40);
        sctx.stroke();
        if (s.life <= 0) shooting = null;
      }
    }
  }
  requestAnimationFrame(drawSky);
}
