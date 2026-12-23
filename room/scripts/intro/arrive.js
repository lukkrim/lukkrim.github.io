// arrive.js — where the page opens: at the top, so the camera intro plays from the beginning;
// on the section named in the address (/room/#research); or, if this code came so late that the
// page had already been uncovered without it, wherever the visitor had got to.
import { $ } from '../lib/dom.js';

const root = document.documentElement;
const content = $('#content');
const toTop = () => scrollTo({ top: 0, behavior: 'instant' });

function sectionIn(hash) {
  let el = null;
  try { el = document.getElementById(decodeURIComponent(hash.slice(1))); } catch {}
  return el && content.contains(el) ? el : null;
}

// Run a change that makes the hero taller or shorter without moving what someone is reading.
// Returns false if they hadn't reached the content yet (then the page goes back to the top).
export function keepPlace(change) {
  const before = content.getBoundingClientRect().top;
  const reading = before < innerHeight / 2;
  change();
  // the content only fades in once its top reaches the top of the window, so land at least there
  if (reading) scrollBy({ top: content.getBoundingClientRect().top - Math.min(before, 0), behavior: 'instant' });
  else toTop();
  return reading;
}

// Go to a section and stay on it while fonts and images settle, until the visitor moves
function landOn(section) {
  let moved = false;
  ['wheel', 'touchstart', 'pointerdown', 'keydown', 'hashchange'].forEach((type) =>
    addEventListener(type, () => { moved = true; }, { once: true, passive: true }));
  const land = () => { if (!moved) section.scrollIntoView({ behavior: 'instant' }); };
  land();
  document.fonts.addEventListener('loadingdone', land);
  addEventListener('load', land);
}

// Returns true when the boot screen should be skipped
export function arrive() {
  const remember = (mode) => { if ('scrollRestoration' in history) history.scrollRestoration = mode; };
  remember('manual');
  // Back and Forward return to where you were, but a reload starts over
  addEventListener('load', () => setTimeout(remember, 0, 'auto'));
  addEventListener('pagehide', () => remember('manual'));
  addEventListener('pageshow', (e) => { if (e.persisted) remember('auto'); });

  const section = sectionIn(location.hash);
  const late = root.classList.contains('late');
  const reading = late && keepPlace(() => root.classList.remove('late'));
  if (section && !reading) landOn(section);
  else if (!late) toTop();
  return late || !!section;
}
