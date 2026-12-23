// Point-cloud shapes for the hovering object. Each builder returns a
// Float32Array(count * 3), centred on the origin and roughly 3.5 units tall.
// The first DUST_SHARE of every shape is the same loose dust, so the dust
// stays put while the shape itself re-forms.
import { isLand } from './land-mask.js';

const TAU = Math.PI * 2;
const DUST_SHARE = 0.06;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const gauss = (r) => {
  let u = 0;
  while (u === 0) u = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * r());
};

const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function inBall(r, rad) {
  // random point inside a ball of radius rad
  let x, y, z;
  do {
    x = r() * 2 - 1; y = r() * 2 - 1; z = r() * 2 - 1;
  } while (x * x + y * y + z * z > 1);
  return [x * rad, y * rad, z * rad];
}

function unit(r) {
  const z = r() * 2 - 1, a = r() * TAU, s = Math.sqrt(1 - z * z);
  return [s * Math.cos(a), z, s * Math.sin(a)];
}

function onSegment(r, a, b, thick = 0.01) {
  const p = lerp3(a, b, r());
  const j = inBall(r, thick);
  return [p[0] + j[0], p[1] + j[1], p[2] + j[2]];
}

function onTri(r, a, b, c) {
  let u = r(), v = r();
  if (u + v > 1) { u = 1 - u; v = 1 - v; }
  return [
    a[0] + (b[0] - a[0]) * u + (c[0] - a[0]) * v,
    a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v,
    a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * v,
  ];
}

const triArea = (a, b, c) => {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const x = u[1] * v[2] - u[2] * v[1], y = u[2] * v[0] - u[0] * v[2], z = u[0] * v[1] - u[1] * v[0];
  return Math.hypot(x, y, z) / 2;
};

function rotate(p, rx = 0, ry = 0, rz = 0) {
  let [x, y, z] = p;
  if (rx) { const c = Math.cos(rx), s = Math.sin(rx); [y, z] = [y * c - z * s, y * s + z * c]; }
  if (ry) { const c = Math.cos(ry), s = Math.sin(ry); [x, z] = [x * c + z * s, -x * s + z * c]; }
  if (rz) { const c = Math.cos(rz), s = Math.sin(rz); [x, y] = [x * c - y * s, x * s + y * c]; }
  return [x, y, z];
}

// Pick a part by weight and ask it for one point.
function weighted(parts) {
  const total = parts.reduce((s, p) => s + p[0], 0);
  let acc = 0;
  const cum = parts.map(([w, f]) => [(acc += w / total), f]);
  return (r) => {
    const x = r();
    for (const [c, f] of cum) if (x <= c) return f(r);
    return cum[cum.length - 1][1](r);
  };
}

let dustCache = null;
function dust(count) {
  if (dustCache && dustCache.length === count * 3) return dustCache;
  const r = mulberry32(7);
  const out = new Float32Array(count * 3);
  // Specks only show where light falls: a column under the skylight (the
  // object sits at y = 2.6, the shaft reaches from the floor to the canopy)
  for (let i = 0; i < count; i++) {
    const a = r() * TAU, rad = 0.6 + Math.sqrt(r()) * 1.5;
    out[i * 3] = Math.cos(a) * rad;
    out[i * 3 + 1] = -2.3 + Math.pow(r(), 0.8) * 6.8;
    out[i * 3 + 2] = Math.sin(a) * rad;
  }
  return (dustCache = out);
}

// Some shapes have parts the page can light up (a window of the stack, a
// side of the net). A sampler sets `tag` to the part it just drew from;
// build() keeps it per point in out.groups (-1: no part, dust included).
let tag = -1;
function build(count, seed, sample, post, tagged = false) {
  const out = new Float32Array(count * 3);
  const groups = tagged ? new Float32Array(count).fill(-1) : null;
  const nDust = Math.floor(count * DUST_SHARE);
  out.set(dust(nDust));
  const r = mulberry32(seed);
  for (let i = nDust; i < count; i++) {
    tag = -1;
    let p = sample(r);
    if (post) p = post(p);
    out[i * 3] = p[0]; out[i * 3 + 1] = p[1]; out[i * 3 + 2] = p[2];
    if (groups) groups[i] = tag;
  }
  if (groups) out.groups = groups;
  return out;
}

/* ---------------------------------------------------------------- moon -- */

// Age of the moon tonight: 0 = new, 0.5 = full.
export function moonPhase(date = new Date()) {
  const synodic = 29.530588853;
  const ref = Date.UTC(2000, 0, 6, 18, 14) / 86400000;
  const days = date.getTime() / 86400000 - ref;
  const p = (((days / synodic) % 1) + 1) % 1;
  const lit = (1 - Math.cos(TAU * p)) / 2;
  const names = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
  const name = names[Math.round(p * 8) % 8];
  return { p, lit, name, waxing: p < 0.5 };
}

function moon(count, phase) {
  // Light comes from the side the real moon is lit on tonight. Keep at least
  // a thin crescent so there is always something to look at.
  let ang = phase.p * TAU;
  const minAng = 0.75;
  if (ang < minAng) ang = minAng;
  if (ang > TAU - minAng) ang = TAU - minAng;
  const L = [Math.sin(ang), 0.12, -Math.cos(ang)];
  // The side of the moon we always see: the dark seas, as [x, y, radius] on
  // the disc, plus a scatter of small craters and bright, rayed Tycho.
  const seas = [
    [-0.28, 0.5, 0.3], [0.24, 0.46, 0.19], [0.4, 0.16, 0.24], [0.77, 0.3, 0.11], [-0.66, 0.2, 0.3], [-0.52, -0.1, 0.24],
    [-0.62, -0.4, 0.12], [-0.22, -0.32, 0.2], [0.72, -0.08, 0.15], [0.52, -0.26, 0.1], [0.02, 0.86, 0.12],
  ].map(([x, y, a]) => [[x, y, Math.sqrt(Math.max(0, 1 - x * x - y * y))], a]);
  const tycho = [-0.12, -0.68, 0.723];
  const craters = [];
  const cr = mulberry32(42);
  for (let i = 0; i < 26; i++) craters.push([unit(cr), 0.05 + cr() * cr() * 0.16]);
  const R = 1.35;
  const between = (n, c) => Math.acos(Math.min(1, n[0] * c[0] + n[1] * c[1] + n[2] * c[2]));
  const surface = (r) => {
    for (;;) {
      const n = unit(r);
      // only the side facing us: the cloud is see-through, so the far side
      // would fill in the crescent
      if (n[2] < -0.1) continue;
      const d = n[0] * L[0] + n[1] * L[1] + n[2] * L[2];
      let keep = d > 0 ? 0.35 + 0.65 * Math.min(1, d * 3) : 0.035;
      // a shell of points piles up at its edge; thin it there so the disc is even
      keep *= 0.3 + 0.5 * Math.max(0, n[2]);
      const wob = 0.05 * Math.sin(n[0] * 11 + n[1] * 7) + 0.04 * Math.sin(n[1] * 17 - n[0] * 5);
      let sea = 0;
      for (const [c, a] of seas) sea = Math.max(sea, 1 - Math.min(1, Math.max(0, (between(n, c) + wob - a * 0.8) / (a * 0.4))));
      keep *= 1 - 0.86 * sea;
      for (const [c, a] of craters) {
        const g = between(n, c);
        if (g < a) keep *= g > a * 0.72 ? 1.7 : 0.3; // bright rim, dark floor
      }
      const ty = between(n, tycho);
      if (ty < 0.07) keep *= 1.8;
      else if (ty < 0.75 && Math.sin(Math.atan2(n[1] - tycho[1], n[0] - tycho[0]) * 9) > 0.8) keep *= 1.35;
      if (r() < keep) {
        const rad = R * (1 + gauss(r) * 0.006);
        return [n[0] * rad, n[1] * rad, n[2] * rad];
      }
    }
  };
  return build(count, 11, surface);
}

/* ------------------------------------------------------ lakeside swing -- */

function lakeside(count) {
  const P0 = [-2.3, 1.95, -0.25], P1 = [-0.4, 2.25, 0], P2 = [1.7, 1.6, 0.15];
  const bez = (t) => {
    const u = 1 - t;
    return [0, 1, 2].map((k) => u * u * P0[k] + 2 * u * t * P1[k] + t * t * P2[k]);
  };
  const twigs = [];
  const tr = mulberry32(3);
  for (let i = 0; i < 6; i++) {
    const t = 0.15 + i * 0.15;
    const a = bez(t);
    const b = [a[0] + (tr() - 0.4) * 0.9, a[1] + 0.35 + tr() * 0.6, a[2] + (tr() - 0.5) * 0.6];
    twigs.push([a, b]);
  }
  const leafCentres = twigs.map(([, b]) => b).concat([P2, bez(0.8)]);
  const pivotY = 2.0;
  const swing = (p) => {
    // tilt ropes and seat around the branch, mid-swing towards the camera
    const y = p[1] - pivotY;
    const [yy, zz] = [y * Math.cos(0.28) - p[2] * Math.sin(0.28), y * Math.sin(0.28) + p[2] * Math.cos(0.28)];
    return [p[0], yy + pivotY, zz];
  };
  const seatY = -0.55;
  const parts = [
    [0.13, (r) => { const t = r(); const c = bez(t); const j = inBall(r, 0.13 * (1 - t) + 0.03); return [c[0] + j[0], c[1] + j[1], c[2] + j[2]]; }],
    [0.05, (r) => { const [a, b] = twigs[Math.floor(r() * twigs.length)]; return onSegment(r, a, b, 0.02); }],
    [0.22, (r) => { const c = leafCentres[Math.floor(r() * leafCentres.length)]; return [c[0] + gauss(r) * 0.24, c[1] + gauss(r) * 0.16, c[2] + gauss(r) * 0.22]; }],
    [0.1, (r) => { const x = r() < 0.5 ? -0.42 : 0.42; return swing(onSegment(r, [x, pivotY, 0], [x, seatY, 0], 0.008)); }],
    [0.07, (r) => swing([(r() - 0.5) * 1.05, seatY + (r() - 0.5) * 0.07, (r() - 0.5) * 0.32])],
    [0.33, (r) => {
      const k = 1 + Math.floor(Math.pow(r(), 1.4) * 7);
      const rad = k * 0.34 + gauss(r) * 0.018, a = r() * TAU;
      // tipped toward the viewer: from the pool's low camera flat rings would
      // collapse into one bright bar
      const z = Math.sin(a) * rad * 0.9;
      return [Math.cos(a) * rad * 1.25, -1.6 - z * 0.41 + gauss(r) * 0.01, z * 0.91 + 0.3];
    }],
  ];
  return build(count, 21, weighted(parts), (p) => [p[0] * 0.85, (p[1] - 0.1) * 0.85, p[2] * 0.85]);
}

/* -------------------------------------------------------------- airmail -- */

function airmail(count) {
  const N = [1.7, 0, 0], T = [-1.3, 0, 0];
  const WL = [-1.3, 0.2, -1.15], WR = [-1.3, 0.2, 1.15], K = [-1.3, -0.48, 0];
  const tris = [[N, T, WL], [N, T, WR], [N, T, K]];
  const areas = tris.map((t) => triArea(...t));
  const edges = [[N, WL], [N, WR], [WL, T], [WR, T], [N, K], [K, T], [N, T]];
  const faces = (r) => {
    let x = r() * (areas[0] + areas[1] + areas[2]);
    for (let i = 0; i < 3; i++) { if ((x -= areas[i]) <= 0) return onTri(r, ...tris[i]); }
    return onTri(r, ...tris[0]);
  };
  // turned so the wings face the viewer and it reads as a folded plane
  const pose = (p) => { const q = rotate([p[0] + 0.7, p[1], p[2]], -0.7, -0.5, 0.2); return [q[0] * 0.95 - 0.25, q[1] * 0.95 + 0.1, q[2] * 0.95]; };
  // air slipping off the wing tips and the tail, trailing level behind it
  const from = [WL, lerp3(WL, T, 0.55), K, lerp3(WR, T, 0.55), WR].map(pose);
  const wind = (r) => {
    const k = Math.floor(r() * from.length), [x0, y0, z0] = from[k];
    const t = Math.pow(r(), 1.5), len = k % 2 ? 1.5 : 2.4;
    const x = x0 - 0.12 - t * len;
    const j = 0.006 + t * 0.03;
    return [x, y0 - 0.1 * t + 0.09 * t * Math.sin(t * 7 + k * 1.4) + gauss(r) * j, z0 * (1 - 0.3 * t) + gauss(r) * j];
  };
  const plane = weighted([[0.68, faces], [0.32, (r) => { const e = edges[Math.floor(r() * edges.length)]; return onSegment(r, e[0], e[1], 0.012); }]]);
  return build(count, 31, weighted([[0.82, (r) => pose(plane(r))], [0.18, wind]]));
}

/* ---------------------------------------- genre: record + equalizer ring -- */

function genre(count) {
  const bars = 72;
  const h = (k) => {
    const a = (k / bars) * TAU;
    return 0.12 + 0.95 * Math.abs(Math.sin(a * 3) * 0.55 + Math.sin(a * 7 + 1.3) * 0.3 + Math.sin(a * 13 + 0.4) * 0.15);
  };
  const parts = [
    [0.36, (r) => { const g = Math.floor(r() * 30); const rad = 0.42 + (g / 30) * 0.95 + gauss(r) * 0.004; const a = r() * TAU; return [Math.cos(a) * rad, gauss(r) * 0.006, Math.sin(a) * rad]; }],
    [0.06, (r) => { const rad = Math.sqrt(r()) * 0.32, a = r() * TAU; return [Math.cos(a) * rad, 0.01, Math.sin(a) * rad]; }],
    [0.42, (r) => {
      const k = Math.floor(r() * bars), a = (k / bars) * TAU + (r() - 0.5) * 0.03;
      const rad = 1.62 + (r() - 0.5) * 0.05;
      return [Math.cos(a) * rad, r() * h(k), Math.sin(a) * rad];
    }],
    [0.16, (r) => { const x = (r() - 0.5) * 4.4; const env = Math.cos((x / 4.4) * Math.PI); return [x, 1.85 + 0.32 * env * Math.sin(x * 4.2) * Math.sin(x * 9 + 1), -0.2 + gauss(r) * 0.01]; }],
  ];
  return build(count, 41, weighted(parts), (p) => { const q = rotate(p, 0.5, 0.3, 0); return [q[0], q[1] - 0.55, q[2]]; });
}

/* ------------------------------------------------ fires: flame over a map -- */

function fires(count) {
  // separate tongues: [x, z, height, width, lean, sway phase, share]
  const tongues = [
    [0.05, 0, 3.1, 0.72, 0.42, 0.4, 0.46], [-0.72, 0.1, 1.9, 0.4, -0.3, 2.1, 0.17],
    [0.76, 0.05, 2.25, 0.42, 0.3, 4.0, 0.2], [0.05, 0.4, 1.35, 0.42, -0.16, 5.2, 0.17],
  ];
  const flame = (r) => {
    let x = r(), k = 0;
    while (k < tongues.length - 1 && (x -= tongues[k][6]) > 0) k++;
    const [bx, bz, H, W, lean, ph] = tongues[k];
    // a teardrop: widest a fifth of the way up, drawn out to a point. Heights
    // are picked by how much flame there is at that level, so the tip stays
    // faint and the body is full.
    for (;;) {
      const h = r();
      const w = Math.pow(h + 0.04, 0.32) * Math.pow(1 - h, 0.95) * 1.62;
      if (r() > Math.pow(w, 1.4)) continue;
      // mostly on the skin of the flame, so each tongue keeps an outline
      const th = r() * TAU, rad = W * w * (r() < 0.62 ? 0.93 + 0.07 * r() : Math.sqrt(r())) * (1 + 0.16 * Math.sin(3 * th + h * 6 + ph));
      const bend = lean * h * h + 0.13 * Math.sin(h * 5.5 + ph) * h;
      return [bx * (1 - 0.25 * h) + bend + Math.cos(th) * rad, -1.2 + h * H, bz + Math.sin(th) * rad];
    }
  };
  const embers = (r) => [gauss(r) * 0.55 + 0.2, 0.9 + r() * 2.4, gauss(r) * 0.45];
  const contours = (r) => {
    const k = 1 + Math.floor(r() * 7), a = r() * TAU;
    const rad = k * 0.3 * (1 + 0.18 * Math.sin(a * 3 + k) + 0.08 * Math.sin(a * 7 - k * 2));
    return [Math.cos(a) * rad * 1.2, -1.25 + gauss(r) * 0.008, Math.sin(a) * rad * 0.8];
  };
  return build(count, 51, weighted([[0.74, flame], [0.06, embers], [0.2, contours]]), (p) => rotate(p, 0.12, 0, 0));
}

/* ------------------------------------------------------- bike watching -- */

function bike(count) {
  const RH = [-1.05, -0.55, 0], FH = [1.05, -0.55, 0];
  const BB = [-0.05, -0.55, 0], S = [-0.38, 0.5, 0], H = [0.72, 0.45, 0], HB = [0.8, 0.12, 0];
  const SA = [-0.45, 0.72, 0], ST = [0.66, 0.72, 0];
  const tubes = [[RH, BB], [RH, S], [BB, SA], [S, H], [BB, HB], [HB, FH], [H, HB], [H, ST], [[0.66, 0.72, -0.38], [0.66, 0.72, 0.38]], [[-0.64, 0.75, 0], [-0.28, 0.75, 0]]];
  const wheel = (r) => {
    const c = r() < 0.5 ? RH : FH, a = r() * TAU, rad = r() < 0.5 ? 0.68 : 0.73;
    return [c[0] + Math.cos(a) * rad, c[1] + Math.sin(a) * rad, gauss(r) * 0.012];
  };
  const spokes = (r) => {
    const c = r() < 0.5 ? RH : FH, k = Math.floor(r() * 18), a = (k / 18) * TAU;
    const side = k % 2 ? 0.05 : -0.05;
    return onSegment(r, [c[0], c[1], side], [c[0] + Math.cos(a) * 0.68, c[1] + Math.sin(a) * 0.68, 0], 0.004);
  };
  const ring = (r) => { const a = r() * TAU; return [BB[0] + Math.cos(a) * 0.2, BB[1] + Math.sin(a) * 0.2, 0.06]; };
  const stations = (r) => {
    const gx = Math.floor(r() * 9) - 4, gz = Math.floor(r() * 5) - 2;
    return [gx * 0.5 + gauss(r) * 0.025, -1.45, gz * 0.5 + gauss(r) * 0.025];
  };
  return build(
    count, 61,
    weighted([[0.3, wheel], [0.16, spokes], [0.3, (r) => { const t = tubes[Math.floor(r() * tubes.length)]; return onSegment(r, t[0], t[1], 0.025); }], [0.04, ring], [0.2, stations]]),
    (p) => { const q = rotate(p, 0.2, 0.55, 0); return [q[0], q[1] + 0.25, q[2]]; },
  );
}

/* --------------------------------------------------- research: a small net -- */

function net(count) {
  const layers = [4, 6, 8, 6, 4];
  const nodes = layers.map((n, L) => {
    const x = -2 + L * 1.0, rad = 0.35 + n * 0.115;
    return Array.from({ length: n }, (_, j) => {
      const a = (j / n) * TAU + L * 0.3;
      return [x, Math.cos(a) * rad, Math.sin(a) * rad];
    });
  });
  const node = (r) => {
    const L = Math.floor(r() * layers.length), c = nodes[L][Math.floor(r() * layers[L])];
    tag = L <= 1 ? 0 : L === 2 ? 1 : 2;
    const d = unit(r), rad = 0.085 * (0.85 + r() * 0.3);
    return [c[0] + d[0] * rad, c[1] + d[1] * rad, c[2] + d[2] * rad];
  };
  const edge = (r) => {
    const L = Math.floor(r() * (layers.length - 1));
    // each node joins only the three nearest it in the next layer: with every
    // node joined to every other, the lines merged into a haze
    const i = Math.floor(r() * layers[L]), n = layers[L + 1];
    const j = (Math.floor((i / layers[L]) * n) + Math.floor(r() * 3)) % n;
    tag = L === 0 ? 0 : L === layers.length - 2 ? 2 : 1;
    return onSegment(r, nodes[L][i], nodes[L + 1][j], 0.004);
  };
  const pulse = (r) => {
    const p = edge(r);
    tag = 3;
    const j = inBall(r, 0.03);
    return [p[0] + j[0], p[1] + j[1], p[2] + j[2]];
  };
  return build(count, 71, weighted([[0.3, node], [0.6, edge], [0.1, pulse]]), (p) => rotate(p, 0.15, 0.62, 0), true);
}

/* ------------------------------------------------------ about: the globe -- */

function globe(count) {
  const R = 1.4;
  const ll = (lat, lon, rad = R) => {
    const la = (lat * Math.PI) / 180, lo = (lon * Math.PI) / 180;
    return [Math.cos(la) * Math.sin(lo) * rad, Math.sin(la) * rad, Math.cos(la) * Math.cos(lo) * rad];
  };
  const cities = [[39.9, 116.4], [40.7, -73.95], [32.88, -117.23]];
  const arc = (a, b) => (r) => {
    const t = r();
    const A = ll(...a, 1), B = ll(...b, 1);
    const dot = Math.min(1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2]);
    const om = Math.acos(dot), so = Math.sin(om);
    const k1 = Math.sin((1 - t) * om) / so, k2 = Math.sin(t * om) / so;
    const alt = R * (1 + 0.2 * Math.sin(Math.PI * t));
    return view([(A[0] * k1 + B[0] * k2) * alt, (A[1] * k1 + B[1] * k2) * alt, (A[2] * k1 + B[2] * k2) * alt].map((v) => v + gauss(r) * 0.004));
  };
  const marker = (r) => {
    const c = cities[Math.floor(r() * 3)];
    return view(ll(c[0] + gauss(r) * 1.3, c[1] + gauss(r) * 1.3, R * 1.01));
  };
  // turn the globe so the North Pacific faces the camera and all three cities show
  const view = (p) => rotate(rotate(p, 0, (148 * Math.PI) / 180, 0), (52 * Math.PI) / 180, 0, 0);
  const isCoast = (lat, lon) => !isLand(lat + 2, lon) || !isLand(lat - 2, lon) || !isLand(lat, lon + 2.6) || !isLand(lat, lon - 2.6);
  // bright coastlines, dimmer land and a trace of sea, on the side facing us
  const ground = (r) => {
    for (;;) {
      const lat = (Math.asin(r() * 2 - 1) * 180) / Math.PI, lon = r() * 360 - 180;
      if (r() > (!isLand(lat, lon) ? 0.056 : isCoast(lat, lon) ? 1 : 0.42)) continue;
      const p = view(ll(lat, lon)), facing = p[2] / R;
      // a shell of points piles up at its edge; thin it there (as for the moon)
      if (facing < -0.05 || r() > 0.35 + 0.65 * facing) continue;
      return p.map((v) => v + gauss(r) * 0.004);
    }
  };
  return build(count, 81, weighted([[0.85, ground], [0.05, marker], [0.05, arc(cities[0], cities[1])], [0.05, arc(cities[1], cities[2])]]));
}

/* -------------------------------------------- experience: stacked windows -- */

function stack(count) {
  const W = 2.5, H = 1.6;
  const wins = [0, 1, 2, 3].map((i) => [(i - 1.5) * 0.38, (1.5 - i) * 0.3, (i - 1.5) * 0.75]);
  const frame = (r) => {
    const w = Math.floor(r() * 4), o = wins[w], e = Math.floor(r() * 5), t = r();
    tag = w;
    const pts = [
      [-W / 2 + t * W, H / 2], [-W / 2 + t * W, -H / 2], [-W / 2, -H / 2 + t * H], [W / 2, -H / 2 + t * H], [-W / 2 + t * W, H / 2 - 0.22],
    ][e];
    return [o[0] + pts[0], o[1] + pts[1], o[2] + gauss(r) * 0.006];
  };
  const lines = (r) => {
    const i = Math.floor(r() * 4), o = wins[i];
    tag = i;
    const row = Math.floor(r() * 5), len = 0.5 + ((row * 7 + i * 3) % 5) * 0.32;
    const x = -W / 2 + 0.2 + r() * len;
    return [o[0] + x, o[1] + H / 2 - 0.45 - row * 0.22 + gauss(r) * 0.01, o[2]];
  };
  const dots = (r) => { const w = Math.floor(r() * 4), o = wins[w]; tag = w; const k = Math.floor(r() * 3); return [o[0] - W / 2 + 0.14 + k * 0.12 + gauss(r) * 0.012, o[1] + H / 2 - 0.11 + gauss(r) * 0.012, o[2]]; };
  return build(count, 91, weighted([[0.5, frame], [0.4, lines], [0.1, dots]]), (p) => rotate(p, 0.1, -0.5, 0), true);
}

/* ------------------------------------------------------ contact: envelope -- */

function envelope(count) {
  const W = 3.0, H = 1.9;
  const TL = [-W / 2, H / 2, 0], TR = [W / 2, H / 2, 0], BL = [-W / 2, -H / 2, 0], BR = [W / 2, -H / 2, 0];
  const C = [0, -0.15, 0.02], APEX = [0, H / 2 + 0.95, -0.55];
  const edges = [[TL, TR], [BL, BR], [TL, BL], [TR, BR], [BL, C], [BR, C], [TL, APEX], [TR, APEX]];
  const letter = (r) => {
    const w = 2.5, h = 1.3, y0 = 0.55;
    if (r() < 0.45) {
      const e = Math.floor(r() * 3), t = r();
      const p = [[-w / 2 + t * w, y0 + h / 2], [-w / 2, y0 - h / 2 + t * h], [w / 2, y0 - h / 2 + t * h]][e];
      return [p[0], p[1], -0.08];
    }
    const row = Math.floor(r() * 4);
    return [-w / 2 + 0.2 + r() * (1.6 - (row % 2) * 0.5), y0 + h / 2 - 0.3 - row * 0.2, -0.08];
  };
  const face = (r) => [(r() - 0.5) * W, (r() - 0.5) * H, 0.01 + gauss(r) * 0.01];
  return build(
    count, 101,
    weighted([[0.5, (r) => { const e = edges[Math.floor(r() * edges.length)]; return onSegment(r, e[0], e[1], 0.012); }], [0.28, letter], [0.22, face]]),
    (p) => rotate(p, -0.12, 0.38, 0),
  );
}

export function buildShapes(count) {
  const phase = moonPhase();
  return {
    phase,
    shapes: {
      moon: moon(count, phase),
      lakeside: lakeside(count),
      airmail: airmail(count),
      genre: genre(count),
      fires: fires(count),
      bike: bike(count),
      net: net(count),
      globe: globe(count),
      stack: stack(count),
      envelope: envelope(count),
    },
  };
}
