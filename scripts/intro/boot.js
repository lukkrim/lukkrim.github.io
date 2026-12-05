// boot.js — the BIOS-style boot screen. Types out a few lines, then waits for
// "tune in" (Enter, with music) or "enter quietly" (Esc).
import { $, reduceMotion, wait } from '../lib/dom.js';

const bootLines = [
  ['samson.dev bios v2.7 ', 'hl', '☾'],
  ['[ OK ] ', 'ok', 'mounting ~/china → ~/brooklyn → ~/san-diego'],
  ['[ OK ] ', 'ok', 'loading math-cs.ko, data-science.ko'],
  ['[ OK ] ', 'ok', 'steeping tea (3 min, no more)'],
  ['[ OK ] ', 'ok', 'waking babylm (≤100M words)… still sleepy'],
  ['[ OK ] ', 'ok', 'cat located: windowsill'],
  ['[ ·· ] ', 'hl', 'tuning lofi radio — waiting for you'],
];

let booted = false;
export const isBooted = () => booted;

export function initBoot({ onEnter }) {
  const bootLog = $('#boot-log');

  async function typeBoot() {
    const quick = reduceMotion || sessionStorage.getItem('booted');
    for (const [tag, cls, text] of bootLines) {
      if (booted) return; // the visitor skipped ahead; the boot screen is going away
      const line = document.createElement('div');
      const t = document.createElement('span');
      t.className = cls;
      t.textContent = tag;
      line.append(t);
      const rest = document.createElement('span');
      line.append(rest);
      bootLog.append(line);
      if (quick) { rest.textContent = text; continue; }
      for (let i = 0; i < text.length; i++) {
        if (booted) return;
        rest.textContent = text.slice(0, i + 1);
        await wait(9 + Math.random() * 14);
      }
      await wait(90);
    }
    if (booted) return;
    const cur = document.createElement('span');
    cur.className = 'cur';
    bootLog.lastChild.append(' ', cur);
    $('#boot-actions').classList.add('show');
    $('#enter-music').focus({ preventScroll: true });
  }

  function enter(withMusic) {
    if (booted) return;
    booted = true;
    try { sessionStorage.setItem('booted', '1'); } catch {}
    $('#boot').classList.add('gone');
    document.body.classList.remove('is-booting');
    onEnter(withMusic);
    setTimeout(() => $('#boot').remove(), 900);
  }

  $('#enter-music').addEventListener('click', () => enter(true));
  $('#enter-quiet').addEventListener('click', () => enter(false));
  window.addEventListener('keydown', (e) => {
    if (booted) return;
    if (e.key === 'Enter') { e.preventDefault(); enter(true); }
    if (e.key === 'Escape') enter(false);
  });
  typeBoot();
}
