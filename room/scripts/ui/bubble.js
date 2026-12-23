// bubble.js — the little speech bubble that pops up over things clicked in the room.
import { $ } from '../lib/dom.js';

const EDGE = 12; // keep this far from every edge of the window
const within = (v, max) => Math.max(EDGE, Math.min(max - EDGE, v));

let bubbleTimer;
export function showBubble(text, x, y) {
  const bubble = $('#bubble');
  bubble.textContent = text;
  // centered above the thing that was clicked, moved in if that would run off the screen
  const w = bubble.offsetWidth, h = bubble.offsetHeight;
  bubble.style.left = within(x - w / 2, document.documentElement.clientWidth - w) + 'px';
  bubble.style.top = within(y - h * 1.4, innerHeight - h) + 'px';
  bubble.classList.add('on');
  clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(() => bubble.classList.remove('on'), 1600);
}
