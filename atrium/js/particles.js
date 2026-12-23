// The glowing object: one Points cloud that morphs between shapes.
// Each particle keeps a "from" and a "to" position; uMix runs the morph
// (break apart, drift, gather) and uSwirl scales how far pieces fly
// (0 under reduced motion: a plain blend). uBurst throws the shape apart
// for a moment when it's clicked; uFocus lights up tagged parts of a shape
// (a window of the stack, a side of the net).
import * as THREE from 'three';

const vert = /* glsl */ `
  attribute vec3 aTo;
  attribute vec4 aRand;        // x: delay, y: size, z: phase, w: brightness
  attribute float aGroup;      // which part of the shown shape (-1: none)
  uniform float uTime, uMix, uSwirl, uSize, uIntro, uPush, uBurst, uFocusDim;
  uniform vec2 uLit;           // how much darker the far side is, brightness
  uniform vec3 uRayO, uRayD, uFocusPush;
  uniform vec4 uFocus;
  varying float vBright;

  vec3 hash3(float n) { return fract(sin(vec3(n, n + 1.7, n + 3.1)) * 43758.5453) * 2.0 - 1.0; }

  // Where a particle flies when its shape breaks apart. Neighbours share a
  // cell, so the shape comes apart in chunks rather than as dust.
  vec3 shard(vec3 q, float seed) {
    vec3 h = hash3(dot(floor(q * 1.7), vec3(12.9898, 78.233, 37.719)));
    vec3 d = normalize(normalize(q + 1e-3) * 0.7 + h + 1e-4);
    return d * (1.3 + 0.9 * abs(h.y)) + hash3(seed) * 0.15;
  }

  void main() {
    // Morph in three beats: the old shape blows apart into chunks, the
    // pieces drift, then they gather into the new shape. Each particle
    // starts a little later than the last so the break-up spreads.
    float p = clamp(uMix * 1.3 - aRand.x * 0.3, 0.0, 1.0);
    float s = uSwirl;
    float eOut = smoothstep(0.0, 0.42, p) * s;
    float eIn = (1.0 - smoothstep(0.58, 1.0, p)) * s;
    float w = smoothstep(mix(0.0, 0.3, s), mix(1.0, 0.7, s), p);
    vec3 pOut = position + shard(position, aRand.x * 91.7) * eOut;
    vec3 pIn = aTo + shard(aTo, aRand.z * 57.3) * eIn;
    vec3 q = mix(pOut, pIn, w);
    float scatter = mix(eOut, eIn, w);
    float ph = aRand.z * 6.2831;
    // while scattered the pieces keep drifting on their own, so the cloud
    // stays alive between scroll steps
    float ang = scatter * (0.8 + 0.5 * aRand.y + 0.35 * sin(uTime * 0.25 + ph));
    q.xz = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * q.xz;
    q.y += scatter * (0.25 + 0.12 * sin(uTime * 0.6 + ph * 1.7));
    q += scatter * 0.1 * vec3(sin(uTime * 0.5 + ph), sin(uTime * 0.43 + ph * 2.1), cos(uTime * 0.47 + ph));

    q += 0.022 * vec3(sin(uTime * 0.7 + ph), cos(uTime * 0.9 + ph * 1.3), sin(uTime * 0.6 + ph * 0.7));

    // a lit part steps toward the viewer; the rest of the shape dims
    float fw = aGroup < -0.5 ? 0.0 : dot(uFocus, vec4(equal(vec4(aGroup), vec4(0.0, 1.0, 2.0, 3.0))));
    q += uFocusPush * fw;

    // clicked: the same chunks fly out a little and spring back
    // (blown outward from the centre in chunks, with a little spin)
    vec3 dirOut = normalize(q + 1e-3);
    q += (shard(q, aRand.x * 91.7) * (0.7 + 0.45 * aRand.y) + dirOut * (0.55 + 0.85 * aRand.y)) * uBurst;
    float spin = uBurst * (0.35 + 0.35 * aRand.z);
    q.xz = mat2(cos(spin), -sin(spin), sin(spin), cos(spin)) * q.xz;

    // intro: particles start as a loose cloud and gather
    vec3 dir = normalize(hash3(aRand.x * 91.7 + aRand.z * 13.1) + 1e-4);
    q = mix(dir * (4.0 + 3.0 * aRand.y) + vec3(0.0, 2.0, 0.0), q, uIntro);

    vec4 world = modelMatrix * vec4(q, 1.0);

    // the cursor is a small light: particles near it brighten and lean
    // away only slightly
    vec3 rel = world.xyz - uRayO;
    vec3 closest = uRayO + uRayD * dot(rel, uRayD);
    vec3 away = world.xyz - closest;
    float d = length(away);
    float f = smoothstep(0.6, 0.0, d) * uPush;
    world.xyz += (away / max(d, 1e-3)) * f * 0.06;

    vec4 mv = viewMatrix * world;
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * (0.45 + aRand.y * 0.95) / -mv.z;
    vBright = (0.45 + 0.55 * aRand.w) * (1.0 + f * 2.2 + scatter * 0.35 + uBurst * 0.5) * (0.35 + 0.65 * uIntro);
    // depth: the near side of a formed shape is brighter than its far side
    float near = smoothstep(-1.4, 1.3, mv.z - (viewMatrix * modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).z);
    vBright *= mix(1.0, 0.16 + near * near, uLit.x * (1.0 - clamp(scatter + uBurst, 0.0, 1.0))) * uLit.y;
    vBright *= (1.0 + fw * 1.4) * (1.0 - uFocusDim * 0.6 * (1.0 - fw));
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

// How each shape is lit: how much darker its far side gets (0: not at all,
// 1: nearly gone), and its overall brightness. The far side matters too in the
// stack (its oldest windows) and the globe (its rim), and the globe's points
// crowd onto the coastlines, so it is turned down a little; so are the net's
// corners and the stack's front window, which otherwise glow plain white.
const LIT = { stack: [0.35, 0.8], globe: [0.35, 0.75], net: [0.8, 0.85] };
const litOf = (name) => LIT[name] ?? [0.8, 1];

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
  const groups = new Float32Array(count).fill(-1);
  const groupAttr = new THREE.BufferAttribute(groups, 1);
  geo.setAttribute('aGroup', groupAttr);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 8);

  const uniforms = {
    uTime: { value: 0 },
    uMix: { value: 1 },
    uSwirl: { value: 0 },
    uSize: { value: 60 },
    uIntro: { value: reduced ? 1 : 0 },
    uPush: { value: 0 },
    uBurst: { value: 0 },
    uFocus: { value: new THREE.Vector4() },
    uFocusDim: { value: 0 },
    uLit: { value: new THREE.Vector2(...litOf('moon')) },
    uFocusPush: { value: new THREE.Vector3() },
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
  const targetLit = uniforms.uLit.value.clone(), litB = new THREE.Vector2();
  // calm: the morph is a plain blend with no flying pieces (reduced motion,
  // or the "Less motion" switch)
  let calm = reduced;
  const duration = () => (calm ? 0.9 : 2.6);

  function smooth(t) { return t * t * (3 - 2 * t); }
  // how far particle i has swapped from `from` to `to` at morph m (matches the shader's w)
  function swapAt(m, i) {
    const p = Math.min(1, Math.max(0, m * 1.3 - delays[i] * 0.3));
    const lo = calm ? 0 : 0.3, hi = calm ? 1 : 0.7;
    return smooth(Math.min(1, Math.max(0, (p - lo) / (hi - lo))));
  }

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
    uniforms.uSwirl.value = calm ? 0 : 1;
    tintA.setRGB(ta[0], ta[1], ta[2]);
    tintB.setRGB(tb[0], tb[1], tb[2]);
    targetColor.copy(tintA).lerp(tintB, m);
    targetLit.set(...litOf(a)).lerp(litB.set(...litOf(b)), m);
  }

  // scrolled to somewhere between two shapes
  const partial = () => mode === 'scrub' && uniforms.uMix.value > 0.001 && uniforms.uMix.value < 0.999;

  // Leave scrub mode where the particles are right now.
  function enterFree() {
    if (mode === 'free') return;
    const m = uniforms.uMix.value;
    for (let i = 0; i < count; i++) {
      const t = swapAt(m, i);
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
    const broken = partial(); // half way to a shape isn't there yet, even if it's the nearer one
    enterFree();
    if (tint) targetColor.setRGB(tint[0], tint[1], tint[2]);
    if (!shapes[name] || (name === current && !broken)) return;
    targetLit.set(...litOf(name));
    // freeze where every particle is now, then head for the new shape
    if (mix < 1) {
      for (let i = 0; i < count; i++) {
        const t = swapAt(mix, i);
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
      if (mix < 1) mix = Math.min(1, mix + dt / duration());
      uniforms.uMix.value = mix;
      uniforms.uSwirl.value = calm ? 0 : 1;
    }
    updateFocus(dt);
    const k = Math.min(1, dt * (mode === 'scrub' ? 8 : 2.5));
    uniforms.uColor.value.lerp(targetColor, k);
    uniforms.uLit.value.lerp(targetLit, k);
  }

  /* lit parts ------------------------------------------------------------ */
  // The page asks for parts of one shape to light up; they only show while
  // that shape is on screen and fully formed.
  let focusShape = null, groupsOf = null;
  const focusWant = new THREE.Vector4(), focusNow = new THREE.Vector4(), pushWant = new THREE.Vector3();
  function setFocus(shape, weights = [0, 0, 0, 0], push = [0, 0, 0]) {
    focusShape = shape;
    focusWant.fromArray(weights);
    pushWant.fromArray(push);
  }
  function updateFocus(dt) {
    // which shape the particles are showing decides which parts they belong to
    if (groupsOf !== current) {
      groupsOf = current;
      const g = shapes[current]?.groups;
      if (g) groups.set(g); else groups.fill(-1);
      groupAttr.needsUpdate = true;
    }
    const m = uniforms.uMix.value;
    const formed = mode === 'scrub' ? Math.max(0, 1 - Math.min(m, 1 - m) * 6) : (mix >= 1 ? 1 : 0);
    const on = current === focusShape && shapes[current]?.groups ? formed : 0;
    const k = Math.min(1, dt * 5);
    focusNow.x += (focusWant.x * on - focusNow.x) * k;
    focusNow.y += (focusWant.y * on - focusNow.y) * k;
    focusNow.z += (focusWant.z * on - focusNow.z) * k;
    focusNow.w += (focusWant.w * on - focusNow.w) * k;
    uniforms.uFocus.value.copy(focusNow);
    const lit = Math.max(focusNow.x, focusNow.y, focusNow.z, focusNow.w);
    const even = Math.min(focusNow.x, focusNow.y, focusNow.z, focusNow.w);
    uniforms.uFocusDim.value = lit - even; // lighting everything dims nothing
    uniforms.uFocusPush.value.copy(pushWant).multiplyScalar(calm ? 0 : 1);
  }

  return {
    points, uniforms, setShape, scrub, update, setFocus,
    setCalm(v) { calm = v; },
    get shape() { return current; },
    get mode() { return mode; },
    get whole() { return !partial(); }, // false: the scroll stopped between two shapes
    get settled() { return mode === 'free' && mix >= 1; },
  };
}
