// daylight.js — what time of day it is in San Diego, worked out from the real sun.
// Both versions follow it: the room's light and the atrium's skylight. Visitors can also skip ahead to other
// moments (clicking the window in the room), and ?time=sunrise|midday|sunset|dusk|night
// in the URL starts on one, which is handy for checking each look.

const LAT = 32.7157, LON = -117.1611, R = Math.PI / 180;

// Sun elevation in degrees above the horizon (good to about a degree, plenty here),
// and whether it is still morning (sun east of the meridian).
export function sunAt(date = new Date()) {
  const d = date.getTime() / 86400000 - 10957.5; // days since 2000-01-01 12:00 UTC
  const g = (357.529 + 0.98560028 * d) * R; // mean anomaly
  const q = 280.459 + 0.98564736 * d; // mean longitude
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * R; // ecliptic longitude
  const e = (23.439 - 0.00000036 * d) * R; // tilt of the earth's axis
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = 18.697374558 + 24.06570982441908 * d; // sidereal time, hours
  let ha = ((gmst * 15 + LON) * R - ra) % (2 * Math.PI); // hour angle
  if (ha > Math.PI) ha -= 2 * Math.PI;
  if (ha < -Math.PI) ha += 2 * Math.PI;
  const el = Math.asin(Math.sin(LAT * R) * Math.sin(dec) + Math.cos(LAT * R) * Math.cos(dec) * Math.cos(ha));
  return { elev: el / R, morning: ha < 0 };
}

export function phaseOf(elev) {
  if (elev < -12) return 'night';
  if (elev < -1) return 'dusk';
  if (elev < 10) return 'golden';
  return 'day';
}

// moments a visitor can skip to, in the order they come around
// (clock = the hour the wall clock shows for that moment)
const MOMENTS = [
  { id: 'sunrise', label: 'sunrise ☀', elev: 3, morning: true, clock: 6.75 },
  { id: 'midday', label: 'midday ☀', elev: 40, morning: false, clock: 12.25 },
  { id: 'sunset', label: 'golden hour ✦', elev: 3, morning: false, clock: 16.5 },
  { id: 'dusk', label: 'blue hour', elev: -6, morning: false, clock: 17.25 },
  { id: 'night', label: 'night ☾', elev: -30, morning: false, clock: 23.5 },
];

let preview = null; // index into MOMENTS, or null to follow the real sun
let skipped = 0; // how many moments a visitor has stepped through
const listeners = new Set();

export function skyNow() {
  const m = preview === null ? null : MOMENTS[preview];
  const sun = m || sunAt();
  return { elev: sun.elev, morning: sun.morning, phase: phaseOf(sun.elev), preview: !!m, clock: m ? m.clock : null };
}

function emit() {
  const s = skyNow();
  document.documentElement.dataset.sky = s.phase;
  listeners.forEach((fn) => fn(s));
}

export function onSky(fn) {
  listeners.add(fn);
  fn(skyNow());
  return () => listeners.delete(fn);
}

// which moment the sky is closest to right now
function currentMoment() {
  if (preview !== null) return preview;
  const { elev, morning } = sunAt();
  const phase = phaseOf(elev);
  if (phase === 'day') return 1;
  if (phase === 'golden') return morning ? 0 : 2;
  if (phase === 'dusk') return morning ? 4 : 3; // before sunrise counts as the end of the night
  return 4;
}

// Step to the next moment. After a full loop it goes back to the real time.
// Returns the words for the speech bubble.
export function skipAhead() {
  skipped += 1;
  if (skipped >= MOMENTS.length) {
    skipped = 0;
    preview = null;
    emit();
    const t = new Date().toLocaleTimeString('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', minute: '2-digit' });
    return `back to now: ${t.toLowerCase()} in san diego`;
  }
  preview = (currentMoment() + 1) % MOMENTS.length;
  emit();
  return `skipping to ${MOMENTS[preview].label}`;
}

export function initDaylight() {
  const asked = new URLSearchParams(location.search).get('time');
  const i = MOMENTS.findIndex((m) => m.id === asked);
  if (i >= 0) preview = i;
  emit();
  // the real sun moves slowly; once a minute is plenty
  setInterval(() => { if (preview === null) emit(); }, 60000);
}
