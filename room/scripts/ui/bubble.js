// bubble.js — the little speech bubble that pops up over things clicked in the room.
import { $ } from '../lib/dom.js';

let bubbleTimer;
export function showBubble(text, x, y) {
  const bubble = $('#bubble');
  bubble.textContent = text;
  bubble.style.left = x + 'px';
  bubble.style.top = y + 'px';
  bubble.classList.add('on');
  clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(() => bubble.classList.remove('on'), 1600);
}
