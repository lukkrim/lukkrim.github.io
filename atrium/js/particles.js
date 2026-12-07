// The glowing object: one Points cloud that morphs between shapes.
// Each particle keeps a "from" and a "to" position; uMix blends them with a
// per-particle delay, and uSwirl throws them outward while they travel.
import * as THREE from 'three';

const vert = /* glsl */ `
  attribute vec3 aTo;
  attribute vec4 aRand;        // x: delay, y: size, z: phase, w: brightness
  uniform float uTime, uMix, uSwirl, uSize, uIntro, uPush;
  uniform vec3 uRayO, uRayD;
  varying float vBright;

  vec3 hash3(float n) { return fract(sin(vec3(n, n + 1.7, n + 3.1)) * 43758.5453) * 2.0 - 1.0; }

  void main() {
    float t = clamp(uMix * 1.4 - aRand.x * 0.4, 0.0, 1.0);
    t = t * t * (3.0 - 2.0 * t);
    vec3 p = mix(position, aTo, t);

    vec3 dir = normalize(hash3(aRand.x * 91.7 + aRand.z * 13.1) + 1e-4);
    float lift = sin(t * 3.14159) * uSwirl;
    // swing around the vertical axis while flying out a little
    float ang = lift * (1.2 + aRand.y);
    p.xz = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * p.xz;
    p += dir * lift * (0.5 + 0.9 * aRand.y);

    float ph = aRand.z * 6.2831;
    p += 0.022 * vec3(sin(uTime * 0.7 + ph), cos(uTime * 0.9 + ph * 1.3), sin(uTime * 0.6 + ph * 0.7));

    // intro: particles start as a loose cloud and gather
    p = mix(dir * (4.0 + 3.0 * aRand.y) + vec3(0.0, 2.0, 0.0), p, uIntro);

    vec4 world = modelMatrix * vec4(p, 1.0);

    // part around the pointer ray
    vec3 rel = world.xyz - uRayO;
    vec3 closest = uRayO + uRayD * dot(rel, uRayD);
    vec3 away = world.xyz - closest;
    float d = length(away);
    float f = smoothstep(0.85, 0.0, d) * uPush;
    world.xyz += (away / max(d, 1e-3)) * f * 0.42;

    vec4 mv = viewMatrix * world;
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * (0.45 + aRand.y * 0.95) / -mv.z;
    vBright = (0.45 + 0.55 * aRand.w) * (1.0 + f * 1.6 + lift * 0.5) * (0.35 + 0.65 * uIntro);
  }
`;

const frag = /* glsl */ `
  uniform vec3 uColor;
  uniform float uGain;
  varying float vBright;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d);
    a *= a;
    gl_FragColor = vec4(uColor * vBright * a * uGain, 1.0);
  }
`;

export function createParticles(count, shapes, { reduced = false } = {}) {
  const geo = new THREE.BufferGeometry();
  const from = new Float32Array(shapes.moon);
  const to = new Float32Array(shapes.moon);
  const rand = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    rand[i * 4] = Math.random();
    rand[i * 4 + 1] = Math.pow(Math.random(), 2.2);
    rand[i * 4 + 2] = Math.random();
    rand[i * 4 + 3] = Math.random();
  }
  const fromAttr = new THREE.BufferAttribute(from, 3);
  const toAttr = new THREE.BufferAttribute(to, 3);
  geo.setAttribute('position', fromAttr);
  geo.setAttribute('aTo', toAttr);
  geo.setAttribute('aRand', new THREE.BufferAttribute(rand, 4));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 8);

  const uniforms = {
    uTime: { value: 0 },
    uMix: { value: 1 },
    uSwirl: { value: 0 },
    uSize: { value: 60 },
    uIntro: { value: reduced ? 1 : 0 },
    uPush: { value: 0 },
    uGain: { value: 0.6 },
    uRayO: { value: new THREE.Vector3(0, 0, 100) },
    uRayD: { value: new THREE.Vector3(0, 0, -1) },
    uColor: { value: new THREE.Color(0.82, 0.9, 1.0) },
  };
  const mat = new THREE.ShaderMaterial({
    vertexShader: vert,
    fragmentShader: frag,
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;

  const delays = new Float32Array(count);
  for (let i = 0; i < count; i++) delays[i] = rand[i * 4];

  let current = 'moon';
  let mix = 1;
  const targetColor = new THREE.Color().copy(uniforms.uColor.value);
  const duration = reduced ? 0.9 : 1.9;

  function smooth(t) { return t * t * (3 - 2 * t); }

  // Two ways to drive the morph:
  //  - scrub: the page's scroll position picks two shapes and how far along
  //    the morph is (used while scrolling the page);
  //  - free: a timed morph to one shape (used in the project detail view,
  //    where "Next project" changes the shape without scrolling).
  let mode = 'scrub';
  let pairA = 'moon', pairB = 'moon';
  const tintA = new THREE.Color(), tintB = new THREE.Color();

  function scrub(a, b, m, ta, tb) {
    if (!shapes[a] || !shapes[b]) return;
    if (mode !== 'scrub' || a !== pairA || b !== pairB) {
      from.set(shapes[a]);
      to.set(shapes[b]);
      fromAttr.needsUpdate = true;
      toAttr.needsUpdate = true;
      pairA = a; pairB = b;
      mode = 'scrub';
    }
    current = m < 0.5 ? a : b;
    uniforms.uMix.value = m;
    uniforms.uSwirl.value = reduced ? 0 : 1;
    tintA.setRGB(ta[0], ta[1], ta[2]);
    tintB.setRGB(tb[0], tb[1], tb[2]);
    targetColor.copy(tintA).lerp(tintB, m);
  }

  // Leave scrub mode where the particles are right now.
  function enterFree() {
    if (mode === 'free') return;
    const m = uniforms.uMix.value;
    for (let i = 0; i < count; i++) {
      const t = smooth(Math.min(1, Math.max(0, m * 1.4 - delays[i] * 0.4)));
      const k = i * 3;
      to[k] = from[k] + (to[k] - from[k]) * t;
      to[k + 1] = from[k + 1] + (to[k + 1] - from[k + 1]) * t;
      to[k + 2] = from[k + 2] + (to[k + 2] - from[k + 2]) * t;
    }
    toAttr.needsUpdate = true;
    mix = 1;
    mode = 'free';
  }

  function setShape(name, tint) {
    enterFree();
    if (tint) targetColor.setRGB(tint[0], tint[1], tint[2]);
    if (name === current || !shapes[name]) return;
    // freeze where every particle is now, then head for the new shape
    if (mix < 1) {
      for (let i = 0; i < count; i++) {
        const t = smooth(Math.min(1, Math.max(0, mix * 1.4 - delays[i] * 0.4)));
        const k = i * 3;
        from[k] += (to[k] - from[k]) * t;
        from[k + 1] += (to[k + 1] - from[k + 1]) * t;
        from[k + 2] += (to[k + 2] - from[k + 2]) * t;
      }
    } else {
      from.set(to);
    }
    to.set(shapes[name]);
    fromAttr.needsUpdate = true;
    toAttr.needsUpdate = true;
    current = name;
    mix = 0;
  }

  function update(dt, time) {
    uniforms.uTime.value = time;
    if (mode === 'free') {
      if (mix < 1) mix = Math.min(1, mix + dt / duration);
      uniforms.uMix.value = mix;
      const swirlTarget = !reduced && mix < 0.55 ? 1 : 0;
      uniforms.uSwirl.value += (swirlTarget - uniforms.uSwirl.value) * Math.min(1, dt * 3.2);
    }
    uniforms.uColor.value.lerp(targetColor, Math.min(1, dt * (mode === 'scrub' ? 8 : 2.5)));
  }

  return {
    points, uniforms, setShape, scrub, update,
    get shape() { return current; },
    get mode() { return mode; },
    get settled() { return mode === 'free' && mix >= 1; },
  };
}
