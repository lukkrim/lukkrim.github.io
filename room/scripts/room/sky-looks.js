// sky-looks.js — how the room looks at each height of the sun: sky colors, light colors
// and strengths, and how much of the moon, stars, sun and city lights show.
// lookAt(elev, morning) blends between the keyframes below. Night matches the original room.
import * as THREE from 'three';

const NIGHT = {
  sky: ['#0a0b24', '#26215a', '#6a4a8a'], bg: '#151634',
  amb: '#6a6fb8', ambI: 1.1, key: '#a9b8ff', keyI: 1.6, fill: '#ffb3c7', fillI: 0.35,
  corner: '#a9b8ff', cornerI: 2.2, screenI: 0.9,
  stars: 1, moon: 1, sun: '#ffd27a', sunA: 0, city: '#17153a', cityLights: 1, fairy: 1, wall: 0,
  hz: 1, // where the horizon color sits in the sky gradient: 1 = the very bottom, lower = up into the window
};
const DUSK = {
  ...NIGHT,
  sky: ['#16194f', '#4b3a86', '#e98a9a'], bg: '#241f4c',
  amb: '#7f78c4', ambI: 1.25, key: '#c8a8ff', keyI: 1.5, fill: '#ff9fb2', fillI: 0.5,
  corner: '#c0b0ff', cornerI: 1.7, screenI: 0.8,
  stars: 0.45, moon: 0.7, city: '#211b48', cityLights: 0.85, fairy: 0.95, wall: 0.2, hz: 0.72,
};
const DAWN = { ...DUSK, sky: ['#1d2560', '#5b5a9e', '#f5a3a0'], key: '#c9b6ff', city: '#262556' };
const GOLDEN_EVENING = {
  ...NIGHT,
  sky: ['#3e5aa6', '#ef8566', '#ffae57'], bg: '#5b4b7c',
  amb: '#ffcdb6', ambI: 2.25, key: '#ffb468', keyI: 3.0, fill: '#ffae8c', fillI: 1.5,
  corner: '#ffc08a', cornerI: 1.2, screenI: 0.5,
  stars: 0, moon: 0, sun: '#ffe6a3', sunA: 1, city: '#4e3f6e', cityLights: 0.3, fairy: 0.75, wall: 0.8, hz: 0.66,
};
const GOLDEN_MORNING = {
  ...GOLDEN_EVENING,
  sky: ['#7a97dc', '#f2b0c8', '#ffd9b8'], bg: '#7a78a8',
  amb: '#ffcfe4', ambI: 2.3, key: '#ffc0b4', keyI: 2.6, fill: '#ffb6d4', fillI: 1.2,
  corner: '#ffd2dc', sun: '#fff6dc', city: '#6a6a9c',
};
const DAY_LOW = {
  ...NIGHT,
  sky: ['#4d8fe8', '#93c2ff', '#dcefff'], bg: '#8fa9df',
  amb: '#fff0dc', ambI: 1.9, key: '#fff0d0', keyI: 3.0, fill: '#cfe0ff', fillI: 0.6,
  corner: '#ffffff', cornerI: 0.8, screenI: 0.3,
  stars: 0, moon: 0, sun: '#fff3c4', sunA: 1, city: '#8899c4', cityLights: 0, fairy: 0.5, wall: 0.95, hz: 0.72,
};
const DAY = {
  ...DAY_LOW,
  sky: ['#3a7fe6', '#7db4ff', '#cde5ff'], bg: '#a6c0ee',
  amb: '#fff8ee', ambI: 2.2, key: '#fffaf0', keyI: 3.2, city: '#9aaed4', fairy: 0.4, wall: 1,
};

// [sun elevation in degrees, look]
const EVENING = [[-30, NIGHT], [-12, NIGHT], [-5, DUSK], [2, GOLDEN_EVENING], [12, DAY_LOW], [35, DAY]];
const MORNING = [[-30, NIGHT], [-12, NIGHT], [-5, DAWN], [2, GOLDEN_MORNING], [12, DAY_LOW], [35, DAY]];

const COLOR_KEYS = ['bg', 'amb', 'key', 'fill', 'corner', 'sun', 'city'];
const NUM_KEYS = ['ambI', 'keyI', 'fillI', 'cornerI', 'screenI', 'stars', 'moon', 'sunA', 'cityLights', 'fairy', 'wall', 'hz'];

// turn the hex strings into THREE.Colors once
const prep = (track) => track.map(([elev, l]) => {
  const c = { elev, skyC: l.sky.map((h) => new THREE.Color(h)) };
  COLOR_KEYS.forEach((k) => { c[k] = new THREE.Color(l[k]); });
  NUM_KEYS.forEach((k) => { c[k] = l[k]; });
  return c;
});
const TRACKS = [prep(EVENING), prep(MORNING)];

function blank() {
  const o = { sky: [new THREE.Color(), new THREE.Color(), new THREE.Color()] };
  COLOR_KEYS.forEach((k) => { o[k] = new THREE.Color(); });
  NUM_KEYS.forEach((k) => { o[k] = 0; });
  return o;
}
const tmpA = blank(), tmpB = blank(), out = blank();

function sample(track, elev, o) {
  let i = 0;
  while (i < track.length - 2 && elev > track[i + 1].elev) i++;
  const a = track[i], b = track[i + 1];
  const t = Math.min(1, Math.max(0, (elev - a.elev) / (b.elev - a.elev)));
  o.sky.forEach((c, j) => c.lerpColors(a.skyC[j], b.skyC[j], t));
  COLOR_KEYS.forEach((k) => o[k].lerpColors(a[k], b[k], t));
  NUM_KEYS.forEach((k) => { o[k] = a[k] + (b[k] - a[k]) * t; });
}

// morning: 0 = evening colors, 1 = morning colors (blended while the sky changes)
export function lookAt(elev, morning) {
  sample(TRACKS[0], elev, tmpA);
  sample(TRACKS[1], elev, tmpB);
  out.sky.forEach((c, j) => c.lerpColors(tmpA.sky[j], tmpB.sky[j], morning));
  COLOR_KEYS.forEach((k) => out[k].lerpColors(tmpA[k], tmpB[k], morning));
  NUM_KEYS.forEach((k) => { out[k] = tmpA[k] + (tmpB[k] - tmpA[k]) * morning; });
  out.elev = elev;
  return out;
}
