// weather.js — the weather over San Diego right now, from Open-Meteo (free, no key).
// Both versions can use it. ?weather=rain|clear|cloudy in the URL overrides it for testing.

// WMO weather codes that mean drizzle, rain, showers or thunderstorms
const WET = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99]);
const URL_NOW = 'https://api.open-meteo.com/v1/forecast?latitude=32.88&longitude=-117.23&current=weather_code,precipitation,cloud_cover';
const PREVIEW = {
  rain: { rain: 0.8, cloud: 0.9 },
  cloudy: { rain: 0, cloud: 0.85 },
  clear: { rain: 0, cloud: 0 },
};
const TIMEOUT = 8000, REFRESH = 15 * 60 * 1000;

const asked = PREVIEW[new URLSearchParams(location.search).get('weather')];
let last = { rain: 0, cloud: 0 }; // a clear sky until we hear otherwise

// Resolves to { rain, cloud }, both 0..1. Never rejects: offline, blocked or too slow
// gives the last answer we had (a clear sky if there was none).
export async function fetchWeather() {
  if (asked) return { ...asked };
  const gaveUp = new AbortController();
  const timer = setTimeout(() => gaveUp.abort(), TIMEOUT);
  try {
    const res = await fetch(URL_NOW, { cache: 'no-store', signal: gaveUp.signal });
    if (!res.ok) throw new Error(res.status);
    const { current } = await res.json();
    const wet = WET.has(current.weather_code) || current.precipitation > 0;
    last = {
      rain: wet ? Math.min(1, 0.45 + (current.precipitation || 0) / 4) : 0,
      cloud: Math.min(1, (current.cloud_cover ?? 0) / 100),
    };
  } catch { /* keep the last answer */ } finally { clearTimeout(timer); }
  return { ...last };
}

// Calls fn with the weather now and again every 15 minutes. Returns a function that stops it.
// Everyone who asks shares one request.
const listeners = new Set();
let timer = null, latest = null;
async function refresh() {
  latest = await fetchWeather();
  listeners.forEach((fn) => fn(latest));
}
export function onWeather(fn) {
  listeners.add(fn);
  if (timer === null) {
    timer = setInterval(refresh, REFRESH);
    refresh();
  } else if (latest) fn(latest); // otherwise the first answer is still on its way
  return () => {
    listeners.delete(fn);
    if (!listeners.size) { clearInterval(timer); timer = null; }
  };
}
