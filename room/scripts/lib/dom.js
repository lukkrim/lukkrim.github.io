// dom.js — tiny shared helpers used across the page scripts.
export const $ = (s) => document.querySelector(s);
export const $$ = (s) => [...document.querySelectorAll(s)];
export const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const finePointer = matchMedia('(pointer: fine)').matches;
export const clamp01 = (v) => Math.min(1, Math.max(0, v));
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// localStorage that never throws (private windows, blocked storage)
export const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
};
