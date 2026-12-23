// hero.js — the scroll-driven intro. Loads the 3D room (if WebGL2 works), feeds it the
// scroll progress, shows/hides the big intro words and hints, and cross-fades from the
// laptop screen into the page content.
import { $, $$, reduceMotion, finePointer, clamp01, goTo } from '../lib/dom.js';
import { isBooted } from '../intro/boot.js';
import { keepPlace } from '../intro/arrive.js';
import { showBubble } from '../ui/bubble.js';
import { onSky } from '../../../shared/daylight.js';

const hero = $('#hero');

// 0 at the top of the page, 1 once the camera has reached the laptop screen
export function heroProgress() {
  const r = hero.getBoundingClientRect();
  const total = r.height - innerHeight;
  return total > 0 ? Math.min(1, Math.max(0, -r.top / total)) : 1;
}

export function initHero({ radio }) {
  let room = null;
  const words = $$('.word');
  const heroSticky = $('.hero-sticky');
  const contentEl = $('#content');
  const scrollHint = $('.scroll-hint');
  const clickHint = $('.click-hint');
  const hoverLabel = $('#hover-label');
  const swipeHint = $('#swipe-hint');
  swipeHint.textContent = finePointer ? '← drag to look around →' : '← swipe to look, tap things →';

  // "hi, i'm samson ☾" gets a sun while the sun is up in San Diego
  const greetIcon = $('.w1 em');
  // (︎ asks for the plain text sun, not the emoji; it is drawn a little smaller because
  // it is wider than ☾ and would otherwise wrap onto its own line on phones)
  onSky(({ phase }) => {
    const sunUp = phase === 'day' || phase === 'golden';
    greetIcon.textContent = sunUp ? '☀︎' : '☾';
    greetIcon.style.fontSize = sunUp ? '.78em' : '';
  });

  // arrow keys look around too
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return; // Alt+← is the browser's Back
    if (!isBooted() || !room || heroProgress() > 0.7 || e.target.matches('input, textarea, button')) return;
    if (e.key === 'ArrowLeft') room.nudge(-0.25);
    if (e.key === 'ArrowRight') room.nudge(0.25);
  });
  let mouse = { x: 0, y: 0 };
  window.addEventListener('pointermove', (e) => {
    mouse = { x: e.clientX, y: e.clientY };
    if (hoverLabel.classList.contains('on')) hoverLabel.style.transform = `translate(${mouse.x + 16}px, ${mouse.y + 16}px)`;
  });

  function webglOK() {
    try {
      const c = document.createElement('canvas');
      return !!(window.WebGL2RenderingContext && c.getContext('webgl2'));
    } catch { return false; }
  }

  // No 3D room: a plain title instead, and the content underneath fully visible. onScroll may
  // already have faded it out, so that is undone here too.
  function showPlainPage() {
    keepPlace(() => document.body.classList.add('no-webgl'));
    for (const el of [heroSticky, contentEl]) el.style.opacity = el.style.pointerEvents = '';
  }

  if (webglOK()) {
    import('../room/room.js')
      .then(({ createRoom }) => {
        room = createRoom({
          canvas: $('#room'),
          rain: radio.rainOn,
          isBooted,
          onHover(label) {
            hoverLabel.textContent = label || '';
            hoverLabel.classList.toggle('on', !!label);
            hoverLabel.style.transform = `translate(${mouse.x + 16}px, ${mouse.y + 16}px)`;
          },
          onPan() { swipeHint.classList.add('done'); },
          onMusic() { radio.toggle(); }, // the record player on the desk
          onBubble(text, obj) {
            const p = room.project(obj);
            showBubble(text, p.x, p.y);
          },
        });
        room.setMusic(radio.playing);
        // the same things as buttons, for the keyboard and screen readers
        const things = $('#things');
        things.hidden = false;
        things.addEventListener('click', (e) => {
          const act = e.target.closest('button')?.dataset.act;
          if (act) room.act(act);
        });
        onScroll();
      })
      .catch((err) => {
        console.error(err);
        showPlainPage();
      });
  } else {
    showPlainPage();
  }
  // the player's rain button also turns the rain outside the window on/off
  radio.on('rain', (on) => room?.setRain(on));
  // ...and the record on the desk spins whenever the music is playing
  radio.on('state', (on) => room?.setMusic(on));

  function onScroll() {
    const p = heroProgress();
    const r = hero.getBoundingClientRect();
    if (room) {
      room.setProgress(p);
      room.setRunning(r.bottom > 0 && p < 0.99);
    }
    words.forEach((w) => w.classList.toggle('on', p >= +w.dataset.in && p < +w.dataset.out));
    // Hand-off from the laptop screen to the page: the content overlaps the last screen of the
    // hero (margin-top: -100vh), so as the camera fills the laptop screen the room fades away to
    // the same starry sky the content sits on, and the name tag fades in right where the screen's was.
    // No empty screen in between.
    if (!document.body.classList.contains('no-webgl')) {
      heroSticky.style.opacity = (1 - clamp01((p - 0.87) / 0.06)).toFixed(3);
      const cin = clamp01((p - 0.915) / 0.06);
      contentEl.style.opacity = cin.toFixed(3);
      contentEl.style.pointerEvents = cin > 0.5 ? '' : 'none';
    }
    document.body.classList.toggle('reading', p > 0.9);
    scrollHint.style.opacity = p > 0.03 ? 0 : 1;
    clickHint.style.opacity = p > 0.5 ? 0 : 1;
    swipeHint.style.opacity = p > 0.6 ? 0 : '';
  }
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  onScroll();

  // sidebar "back to the room" link
  $('#back-room').addEventListener('click', (e) => {
    e.preventDefault();
    scrollTo({ top: 0, behavior: reduceMotion ? 'instant' : 'smooth' });
  });
}
