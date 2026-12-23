// The atrium follows San Diego right now: the skylight and the light coming
// through it take the real sky's colour (from the sun's height, worked out in
// shared/daylight.js), and rain falls through it when it's actually raining
// there (Open-Meteo, free, no key).
//
// Preview any look with ?time=sunrise|midday|sunset|dusk|night and
// ?weather=clear|cloudy|rain in the URL.
import * as THREE from 'three';
import { initDaylight, onSky } from '../../shared/daylight.js';

// Looks anchored at sun elevations (degrees); in between, they blend.
// horizon, zenith and land colour the view out of the windows; bake brightens
// the sky's share of the baked light, so midday reads as day; mist is how much
// lies on the pool.
const LOOKS = [
  { elev: -18, sky: [0.88, 1.04, 1.36], shaft: [0.55, 0.68, 0.95], shaftK: 0.42, hemiSky: 0x4a5a80, hemiGround: 0x120f0a, hemiK: 1.1, sun: 0xb9c8ff, sunK: 1400, fill: 0x8fa4d6, fillK: 0.35, lamps: 1, bg: 0x0a0e16, fog: 0x141b28, exposure: 1.18, bake: 1, mist: 0.34, horizon: [0.05, 0.075, 0.135], zenith: [0.006, 0.01, 0.022], land: [0.003, 0.004, 0.007] },
  { elev: -6, sky: [0.63, 0.68, 1.53], shaft: [0.5, 0.52, 1.0], shaftK: 0.45, hemiSky: 0x4b4f8f, hemiGround: 0x140f14, hemiK: 1.3, sun: 0x9a94ff, sunK: 1300, fill: 0x8f8fe0, fillK: 0.4, lamps: 1, bg: 0x0e1022, fog: 0x1a1d34, exposure: 1.08, bake: 1, mist: 0.3, horizon: [0.12, 0.1, 0.24], zenith: [0.012, 0.014, 0.05], land: [0.004, 0.004, 0.01] },
  { elev: 3, sky: [2.2, 1.36, 0.84], shaft: [1.0, 0.72, 0.45], shaftK: 0.55, hemiSky: 0x8a6a5a, hemiGround: 0x1c120c, hemiK: 1.6, sun: 0xffb37a, sunK: 2200, fill: 0xffb38a, fillK: 0.42, lamps: 0.7, bg: 0x1e1612, fog: 0x30241c, exposure: 1.1, bake: 1.1, mist: 0.12, horizon: [0.62, 0.26, 0.09], zenith: [0.08, 0.075, 0.12], land: [0.016, 0.009, 0.007] },
  { elev: 20, sky: [2.4, 2.6, 2.8], shaft: [0.92, 0.96, 1.0], shaftK: 0.5, hemiSky: 0x9fb0c8, hemiGround: 0x2a241c, hemiK: 2.6, sun: 0xfff4e6, sunK: 3200, fill: 0xdfe8ff, fillK: 0.45, lamps: 0.35, bg: 0x2a2f38, fog: 0x3b424e, exposure: 1.15, bake: 1.6, mist: 0, horizon: [0.42, 0.52, 0.62], zenith: [0.1, 0.2, 0.38], land: [0.035, 0.045, 0.03] },
];

const COLOR_KEYS = ['shaft', 'hemiSky', 'hemiGround', 'sun', 'fill', 'bg', 'fog', 'sky', 'horizon', 'zenith', 'land'];
const NUM_KEYS = ['shaftK', 'hemiK', 'sunK', 'fillK', 'lamps', 'exposure', 'bake', 'mist'];

function toState(look) {
  const s = {};
  for (const k of COLOR_KEYS) s[k] = Array.isArray(look[k]) ? new THREE.Color(...look[k]) : new THREE.Color(look[k]);
  for (const k of NUM_KEYS) s[k] = look[k];
  return s;
}
const STATES = LOOKS.map(toState);

function lookAt(elev) {
  let i = 0;
  while (i < LOOKS.length - 2 && elev > LOOKS[i + 1].elev) i++;
  const a = LOOKS[i], b = LOOKS[i + 1];
  const t = Math.min(1, Math.max(0, (elev - a.elev) / (b.elev - a.elev)));
  const A = STATES[i], B = STATES[i + 1];
  const out = {};
  for (const k of COLOR_KEYS) out[k] = A[k].clone().lerp(B[k], t);
  for (const k of NUM_KEYS) out[k] = A[k] + (B[k] - A[k]) * t;
  return out;
}

/* ------------------------------------------------------------- weather -- */

// WMO weather codes that mean drizzle, rain, showers or thunderstorms
const WET = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99]);

async function fetchWeather() {
  const asked = new URLSearchParams(location.search).get('weather');
  if (asked === 'rain') return { rain: 0.8, cloud: 0.9 };
  if (asked === 'cloudy') return { rain: 0, cloud: 0.85 };
  if (asked === 'clear') return { rain: 0, cloud: 0 };
  try {
    const url = 'https://api.open-meteo.com/v1/forecast?latitude=32.88&longitude=-117.23&current=weather_code,precipitation,cloud_cover';
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error(res.status);
    const { current } = await res.json();
    const wet = WET.has(current.weather_code) || current.precipitation > 0;
    return {
      rain: wet ? Math.min(1, 0.45 + current.precipitation / 4) : 0,
      cloud: Math.min(1, (current.cloud_cover ?? 0) / 100),
    };
  } catch {
    return { rain: 0, cloud: 0 }; // offline or blocked: a clear sky
  }
}

function words(sky, weather) {
  const time = { night: 'night', dusk: 'blue hour', golden: sky.morning ? 'sunrise' : 'golden hour', day: 'daytime' }[sky.phase];
  const wx = weather.rain > 0 ? 'raining' : weather.cloud > 0.7 ? 'cloudy' : 'clear';
  return `${time}, ${wx}`;
}

/* --------------------------------------------------------------- sky -- */

export function createSky(atrium, scene, renderer, { onLabel } = {}) {
  const L = atrium.lights;
  let sky = { phase: 'night', elev: -30, morning: false };
  let weather = { rain: 0, cloud: 0 };
  let target = lookAt(-30);
  const now = lookAt(-30);
  let first = true;
  const overcast = new THREE.Color(), mistColor = new THREE.Color();

  function retarget() {
    target = lookAt(sky.elev);
    const c = weather.cloud;
    target.sky.multiplyScalar(1 - 0.5 * c);
    target.shaftK *= 1 - 0.4 * c;
    // Cloud takes the colour out of the light as well as some of its
    // strength: a wet sunset is grey, not orange.
    for (const key of ['sky', 'shaft', 'hemiSky', 'sun', 'fill', 'bg', 'fog', 'horizon', 'zenith']) {
      const col = target[key];
      const grey = col.r * 0.3 + col.g * 0.5 + col.b * 0.2;
      col.lerp(overcast.setRGB(grey * 0.92, grey * 1.0, grey * 1.12), 0.65 * c);
    }
    target.fillK *= 1 - 0.3 * c;
    target.sunK *= 1 - 0.35 * c;
    target.mist += (0.6 - target.mist) * weather.rain; // rain on the pool raises mist at any hour
    atrium.setRain(weather.rain);
    if (onLabel) onLabel(words(sky, weather));
    if (first) { Object.assign(now, lookAt(sky.elev)); first = false; }
  }

  initDaylight();
  onSky((s) => { sky = s; retarget(); });
  const refresh = async () => { weather = await fetchWeather(); retarget(); };
  refresh();
  setInterval(refresh, 15 * 60 * 1000);

  // ease toward the target so changes (a ?time preview, new weather) fade in
  function update(dt, intro) {
    const k = Math.min(1, dt * 1.5);
    for (const key of COLOR_KEYS) now[key].lerp(target[key], k);
    for (const key of NUM_KEYS) now[key] += (target[key] - now[key]) * k;

    L.hemi.color.copy(now.hemiSky);
    L.hemi.groundColor.copy(now.hemiGround);
    L.hemi.intensity = now.hemiK * (L.ambientGain ?? 1);
    L.moon.color.copy(now.sun);
    const glass = atrium.hatch ? atrium.hatch.dim : 1; // closed glass softens the skylight
    L.moon.intensity = now.sunK * glass;
    L.fill.color.copy(now.fill);
    L.fill.intensity = now.fillK * (L.keyGain ?? 1);
    if (atrium.haze) {
      atrium.haze.uColor.value.copy(now.fill);
      atrium.haze.uStrength.value = 0.11 * (now.fillK / 0.35) * intro * (1 - 0.5 * weather.cloud);
    }
    for (const u of L.uplights) u.intensity = 140 * now.lamps;
    for (const w of L.washes) w.material.opacity = 0.32 * now.lamps;
    L.stepLight.intensity = 22 * now.lamps;
    if (atrium.baked) {
      // baked layers, tinted live: the sky layer by the moon/sun and the
      // skylight colour (dimmer behind the closed glass), the lamps warm
      const g = atrium.bakedGain;
      atrium.baked.uSky.value.copy(now.fill).lerp(now.shaft, 0.4)
        .multiplyScalar(g.sky * now.bake * (now.fillK / 0.35) * (0.7 + 0.3 * glass) * intro * (1 - 0.35 * weather.cloud));
      atrium.baked.uLamps.value.setRGB(1.0, 0.6, 0.3).multiplyScalar(g.lamps * now.lamps);
    }
    L.rain.color.copy(now.shaft).lerp(new THREE.Color(0.7, 0.78, 0.95), 0.5);
    atrium.sky.material.color.copy(now.sky);
    if (atrium.landscape) atrium.landscape.update(now.horizon, now.zenith, now.land, now.lamps, atrium.animTime ?? 0);
    atrium.shaft.uColor.value.copy(now.shaft);
    atrium.shaft.uStrength.value = now.shaftK * intro * glass;
    if (atrium.setMist) atrium.setMist(mistColor.copy(now.fog).lerp(now.shaft, 0.3), now.mist * intro);
    if (atrium.glassPane) atrium.glassPane.emissive.copy(now.sky).multiplyScalar(0.14);
    if (atrium.water) atrium.water.uRainColor.value.copy(now.shaft);
    scene.background.copy(now.bg);
    scene.fog.color.copy(now.fog);
    renderer.toneMappingExposure = now.exposure;
  }

  // has the light finished easing to its target?
  const settled = () => Math.abs(target.exposure - now.exposure) + Math.abs(target.fillK - now.fillK) + Math.abs(target.sky.r - now.sky.r) < 0.004;

  return { update, settled };
}
