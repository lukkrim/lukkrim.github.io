// Renderer, camera moves, post-processing and the frame loop.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildAtrium } from './atrium.js';
import { buildShapes } from './shapes.js';
import { createParticles } from './particles.js';
import { createSky } from './sky.js';
import { stacked } from './content.js';

// Film look: vignette, a little grain and a hint of colour fringing at the edges.
const FilmShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVignette: { value: 1 }, uGrain: { value: 1 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime, uVignette, uGrain; varying vec2 vUv;
    float rand(vec2 c){ return fract(sin(dot(c, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec2 c = vUv - 0.5;
      float r2 = dot(c, c);
      vec2 off = c * r2 * 0.012;
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + off).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - off).b;
      col *= mix(1.0, smoothstep(0.85, 0.15, r2 * 1.9), uVignette);
      col += (rand(vUv * 900.0 + fract(uTime * 7.0)) - 0.5) * 0.035 * uGrain;
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

// Where the camera sits for each part of the page. shift moves the object
// sideways on screen (fraction of the width) so text has room next to it.
// The camera sits low and looks slightly up, so the canopy, the tops of the
// walls and the far building are in view: that height is most of what makes
// the space read as a real courtyard.
export const PRESETS = {
  index: { pos: [0.4, 1.25, 10.8], look: [0, 3.35, 0], shift: 0.1, shiftY: 0.04 },
  work: { pos: [2.2, 1.6, 9.4], look: [0, 3.2, 0], shift: -0.05, shiftY: 0.04, mobileY: 0.06 },
  research: { pos: [-2.8, 2.2, 9.0], look: [0, 3.1, 0], shift: 0.2, shiftY: 0.04 },
  about: { pos: [1.5, 2.8, 10.4], look: [0, 3.2, 0], shift: -0.28, shiftY: 0.04 },
  experience: { pos: [3.4, 1.1, 9.4], look: [0, 3.3, 0], shift: 0.22, shiftY: 0.04 },
  contact: { pos: [0, 1.7, 15.6], look: [0, 2.55, 0], shift: 0, shiftY: 0.22 },
  detail: { pos: [1.2, 2.0, 7.8], look: [0, 3.1, 0], shift: 0.1, shiftY: 0.04 },
};

export function createStage(canvas, { lite, reduced, onSkyLabel }) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance',
      // no real graphics chip: the plain page is better than a slideshow
      failIfMajorPerformanceCaveat: true });
  } catch (err) {
    return null;
  }
  const maxDpr = lite ? 1.5 : 2;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, maxDpr));
  // The size of the canvas, not of the window: on phones the window shrinks and
  // grows with the browser's toolbar while the canvas (100vh) stays put.
  const view = { w: 1, h: 1 };
  function measure() {
    const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
    const changed = w !== view.w || h !== view.h;
    view.w = w; view.h = h;
    return changed;
  }
  measure();
  renderer.setSize(view.w, view.h, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  // shadows from the key light: the building never moves, so the shadow map
  // is drawn once (and again only if something asks for it)
  renderer.shadowMap.enabled = !lite;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05070b);
  scene.fog = new THREE.FogExp2(0x141b28, 0.03);

  const camera = new THREE.PerspectiveCamera(40, view.w / view.h, 0.1, 260); // far enough for the hills
  camera.layers.enable(1); // things the pool doesn't mirror (the mist)
  camera.position.set(0, 1.6, 14);

  const atrium = buildAtrium(scene, { lite, reduced });
  const sky = createSky(atrium, scene, renderer, { onLabel: onSkyLabel });

  const count = lite ? 11000 : 26000;
  const { shapes, phase } = buildShapes(count);
  const particles = createParticles(count, shapes, { reduced });
  particles.points.position.set(0, 2.6, 0);
  scene.add(particles.points);

  // post
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(view.w, view.h), 0.6, 0.5, 0.38);
  // The glow is about half the cost of a frame. It is soft anyway, so phones
  // draw it at half size, and a slow laptop steps down to that first.
  let bloomScale = lite ? 0.5 : 1;
  const setBloomSize = bloom.setSize.bind(bloom);
  bloom.setSize = (w, h) => setBloomSize(w * bloomScale, h * bloomScale);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const film = new ShaderPass(FilmShader);
  composer.addPass(film);

  // state
  const cam = { pos: new THREE.Vector3(0, 1.4, 16), look: new THREE.Vector3(0, 2.6, 0), shift: 0, shiftY: 0 };
  let preset = PRESETS.index;
  const pointer = new THREE.Vector2(0, 0);
  const pointerSmooth = new THREE.Vector2(0, 0); // slow: camera drift
  const pointerFast = new THREE.Vector2(0, 0); // quick: particles parting around the cursor
  let pointerActive = 0;
  let intro = reduced ? 1 : 0;
  // "Less motion" (on by default under reduced motion): no bloom or grain,
  // no drifting, swaying or camera parallax, and morphs become plain blends
  let calm = reduced;
  let particleTime = 0;
  // clicking the object throws it apart for a moment
  let burstT = -1, burstFrom = 0, gainPulse = 0;
  let introStart = -1;
  const ray = new THREE.Raycaster();
  const tmp = new THREE.Vector3();

  function setPreset(name) {
    // while jumping across the page the camera heads straight for the
    // destination; the sections passed on the way don't pull it around
    if (travelY !== null) { pendingPreset = name; return; }
    preset = PRESETS[name] ?? PRESETS.index;
  }

  function resize() {
    renderer.setSize(view.w, view.h, false);
    composer.setSize(view.w, view.h);
    camera.aspect = view.w / view.h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', () => { if (measure()) resize(); });

  window.addEventListener('pointermove', (e) => {
    pointer.set((e.clientX / view.w) * 2 - 1, -(e.clientY / view.h) * 2 + 1);
    pointerActive = e.pointerType === 'mouse' ? 1 : 0.6;
  });
  document.addEventListener('pointerleave', () => { pointerActive = 0; });

  let introLen = 2.6;
  function startIntro(quick = false) { if (introStart < 0) { introStart = performance.now(); introLen = quick ? 1.4 : 2.6; } }

  /* scroll-driven morphs ------------------------------------------------ */
  // The page sets `stops`: one shape per scroll position, in order. Between
  // two stops the morph follows the scroll, with a short hold at each end so
  // shapes rest fully formed.
  let stops = [];
  let smoothY = window.scrollY;
  let glideY = window.scrollY;
  let scrubWanted = true;
  // A jump from the nav: the page scrolls past several stops, but the object
  // morphs once, straight from where it is to the destination's shape.
  let travelY = null, travelStill = 0, travelLastY = 0, travelMoved = false, pendingPreset = null;

  function travelTo(y, section) {
    const st = scrubState(y);
    if (!st) return false;
    const at = st.m < 0.5 ? st.a : st.b;
    travelY = y;
    travelStill = 0;
    travelMoved = false;
    travelLastY = window.scrollY;
    pendingPreset = null;
    preset = PRESETS[section] ?? preset;
    scrubWanted = false;
    // (also when it's the nearer shape already, but still half broken apart)
    if (particles.shape !== at.shape || particles.whole === false) particles.setShape(at.shape, at.tint);
    return true;
  }
  function endTravel() {
    if (travelY === null) return;
    travelY = null;
    if (pendingPreset) preset = PRESETS[pendingPreset] ?? preset;
    pendingPreset = null;
    smoothY = glideY = window.scrollY; // don't glide back through the stops we skipped
    scrubWanted = true;
  }

  function scrubState(y) {
    if (!stops.length) return null;
    if (y <= stops[0].y) return { a: stops[0], b: stops[0], m: 0 };
    for (let i = 0; i < stops.length - 1; i++) {
      const A = stops[i], B = stops[i + 1];
      if (y <= B.y) {
        // a tall section holds its shape (A.y to A.y2) while it's read
        const a2 = Math.min(B.y, A.y2 ?? A.y);
        const span = B.y - a2;
        const p = y <= a2 ? 0 : span > 1 ? (y - a2) / span : 1;
        const e = Math.min(1, Math.max(0, (p - 0.1) / 0.8));
        return { a: A, b: B, m: e * e * (3 - 2 * e) };
      }
    }
    const last = stops[stops.length - 1];
    return { a: last, b: last, m: 0 };
  }

  function driveMorph(dt) {
    // Glide toward the scroll position in two stages: wheel notches arrive
    // as jumps, and a double ease turns them into one smooth motion with no
    // sudden starts or stops.
    const k = Math.min(1, dt * 5);
    glideY += (window.scrollY - glideY) * k;
    smoothY += (glideY - smoothY) * k;
    if (Math.abs(window.scrollY - smoothY) < 0.5 && Math.abs(window.scrollY - glideY) < 0.5) smoothY = glideY = window.scrollY;
    if (travelY !== null) {
      // done when the scroll arrives, or stops anywhere for a moment
      // (the visitor took over, or the target was past the end of the page)
      const moving = Math.abs(window.scrollY - travelLastY) >= 0.5;
      travelMoved = travelMoved || moving;
      travelStill = moving ? 0 : travelStill + dt;
      travelLastY = window.scrollY;
      // a smooth scroll can take a moment to start, so allow longer then
      if (Math.abs(window.scrollY - travelY) < 2 || travelStill > (travelMoved ? 0.25 : 4)) endTravel();
      else return;
    }
    if (!scrubWanted) return;
    const st = scrubState(smoothY);
    if (!st) return;
    if (particles.mode === 'scrub') {
      particles.scrub(st.a.shape, st.b.shape, st.m, st.a.tint, st.b.tint);
      return;
    }
    // back from the detail view: finish a timed morph to the shape this
    // scroll position shows, then hand over to scrolling
    const at = st.m < 0.5 ? st.a : st.b;
    if (particles.shape !== at.shape) particles.setShape(at.shape, at.tint);
    else if (particles.settled && (st.m < 0.001 || st.m > 0.999)) particles.scrub(st.a.shape, st.b.shape, st.m, st.a.tint, st.b.tint);
  }

  // Is a screen point over the object? (roughly: inside its outline circle)
  const hitC = new THREE.Vector3(), hitE = new THREE.Vector3();
  function overObject(x, y) {
    particles.points.getWorldPosition(hitC);
    const s = particles.points.scale.x * 1.55;
    hitE.copy(camera.up).applyQuaternion(camera.quaternion).multiplyScalar(s).add(hitC);
    hitC.project(camera); hitE.project(camera);
    const cx = (hitC.x * 0.5 + 0.5) * view.w, cy = (-hitC.y * 0.5 + 0.5) * view.h;
    const ey = (-hitE.y * 0.5 + 0.5) * view.h, ex = (hitE.x * 0.5 + 0.5) * view.w;
    const r = Math.hypot(ex - cx, ey - cy);
    return Math.hypot(x - cx, y - cy) < r;
  }
  function burstNow() {
    gainPulse = 1;
    if (calm || intro < 1) return;
    burstFrom = particles.uniforms.uBurst.value;
    burstT = 0;
    if (atrium.ripple) atrium.ripple(particles.uniforms.uColor.value);
  }
  function setCalm(on) {
    calm = on;
    particles.setCalm(on);
    if (atrium.setCalm) atrium.setCalm(on);
    bloom.enabled = !on;
    film.uniforms.uGrain.value = on ? 0 : 1;
  }

  // where on screen a point of the object is (for the callout line)
  const anchor = new THREE.Vector3();
  function project(local) {
    anchor.set(local[0], local[1], local[2]);
    particles.points.localToWorld(anchor);
    anchor.project(camera);
    return { x: (anchor.x * 0.5 + 0.5) * view.w, y: (-anchor.y * 0.5 + 0.5) * view.h };
  }

  const clock = new THREE.Clock();
  let running = true;
  let onFrame = null;
  const narrow = () => stacked.matches;

  let simTime = 0;
  let covered = false; // a project page is open
  let rafId = 0; // one loop only, however often the tab is hidden and shown
  function loop() { cancelAnimationFrame(rafId); rafId = requestAnimationFrame(frame); }
  function frame() {
    if (!running) return;
    const raw = clock.getDelta();
    adaptResolution(raw);
    step(Math.min(raw, 0.05));
    loop();
  }

  // If the machine can't keep up (average frame slower than ~45 FPS), first
  // draw the glow at half size, then refresh the pool's reflection every
  // other frame, then render fewer pixels. Only ever steps down, 0.25 at a time, never below 1x.
  // It takes two slow stretches in a row, and before the first step it draws nothing for ten
  // frames: if those are slow too, the browser is holding the page at 30 frames a second
  // (Low Power Mode) and a blurrier picture wouldn't help, so the quality stays.
  let perfTime = 0, perfFrames = 0, settled = 0, reflectHalved = false;
  let slowInRow = 0, probing = 0, paced = null; // paced: is it the browser setting the pace?
  const probe = [];
  function adaptResolution(raw) {
    if (paced || intro < 1 || raw > 0.25) return; // ignore loading and tab switches
    if (probing) {
      probe.push(raw);
      if (--probing) return;
      const rest = probe.slice(4).sort((a, b) => a - b); // the first few still wait for old frames
      paced = rest[rest.length >> 1] > 1 / 45;
      perfTime = 0; perfFrames = 0;
      return;
    }
    perfTime += raw; perfFrames++;
    if (perfTime < 1.5) return;
    const avg = perfTime / perfFrames;
    perfTime = 0; perfFrames = 0;
    slowInRow = avg > 1 / 45 ? slowInRow + 1 : 0;
    if (slowInRow < 2) return;
    if (paced === null) { probe.length = 0; probing = 10; return; }
    slowInRow = 1; // each further step waits for one more slow stretch
    if (avg > 1 / 45 && bloomScale === 1 && bloom.enabled) {
      bloomScale = 0.5;
      resize();
      return;
    }
    if (avg > 1 / 45 && !reflectHalved && atrium.setReflectEvery) {
      atrium.setReflectEvery(2);
      reflectHalved = true;
      return;
    }
    const dpr = renderer.getPixelRatio();
    if (avg > 1 / 45 && dpr > 1 && settled < 4) {
      const next = Math.max(1, dpr - 0.25);
      renderer.setPixelRatio(next);
      composer.setPixelRatio(next);
      resize();
      settled++;
    }
  }

  // In "less motion" nothing drifts, so once everything has come to rest there
  // is nothing new to draw: the last picture stays up and the GPU idles. (It
  // still redraws every two seconds, for models and textures that arrive late.)
  let stillFrames = 0, lastDraw = -10, lastLook = '';
  function worthDrawing(t) {
    const u = particles.uniforms;
    const look = calm ? [
      ...camera.matrixWorld.elements, camera.projectionMatrix.elements[8], camera.projectionMatrix.elements[9], camera.aspect,
      u.uMix.value, u.uGain.value, u.uFocusDim.value, u.uIntro.value, u.uColor.value.r, u.uColor.value.b,
      ...u.uFocus.value.toArray(), particles.points.rotation.y, particles.points.position.y,
    ].map((v) => v.toFixed(4)).join() + particles.shape : '';
    const resting = calm && look === lastLook && sky.settled() && !atrium.moving;
    stillFrames = resting ? stillFrames + 1 : 0;
    lastLook = look;
    if (stillFrames > 20 && t - lastDraw < 2) return false;
    lastDraw = t;
    return true;
  }

  function step(dt) {
    simTime += dt;
    const t = simTime;

    if (introStart >= 0 && intro < 1) intro = Math.min(1, intro + dt / introLen);
    const ie = 1 - Math.pow(1 - intro, 3);
    particles.uniforms.uIntro.value = reduced ? 1 : ie;
    sky.update(dt, ie);

    // camera eases toward the preset, with a little drift from the pointer
    pointerSmooth.lerp(pointer, Math.min(1, dt * 2.5));
    const k = Math.min(1, dt * (calm ? 6 : 1.6));
    const par = calm ? 0 : 1;
    tmp.set(preset.pos[0] + pointerSmooth.x * 0.55 * par, preset.pos[1] + pointerSmooth.y * 0.3 * par, preset.pos[2]);
    if (narrow()) tmp.z += 3.2;
    if (intro < 1) tmp.z += (1 - ie) * 5;
    cam.pos.lerp(tmp, k);
    tmp.set(preset.look[0], preset.look[1], preset.look[2]);
    cam.look.lerp(tmp, k);
    const shiftX = narrow() ? 0 : preset.shift;
    const shiftY = narrow() ? (preset.mobileY ?? 0.2) : preset.shiftY;
    particles.points.scale.setScalar(narrow() ? 0.82 : 1);
    cam.shift += (shiftX - cam.shift) * k;
    cam.shiftY += (shiftY - cam.shiftY) * k;
    camera.position.copy(cam.pos);
    camera.lookAt(cam.look);
    const { w, h } = view;
    camera.setViewOffset(w, h, -cam.shift * w, cam.shiftY * h, w, h);

    // pointer ray for parting the particles: follows the cursor closely
    pointerFast.lerp(pointer, Math.min(1, dt * 24));
    ray.setFromCamera(pointerFast, camera);
    particles.uniforms.uRayO.value.copy(ray.ray.origin);
    particles.uniforms.uRayD.value.copy(ray.ray.direction);
    particles.uniforms.uPush.value += ((calm ? 0 : pointerActive) - particles.uniforms.uPush.value) * Math.min(1, dt * 6);

    // slow sway so the object feels alive (settles still in calm mode)
    if (!calm) particleTime += dt;
    const sk = Math.min(1, dt * 3);
    const rotY = calm ? 0 : Math.sin(t * 0.18) * 0.22;
    const posY = 2.6 + (calm ? 0 : Math.sin(t * 0.6) * 0.06);
    particles.points.rotation.y += (rotY - particles.points.rotation.y) * sk;
    particles.points.position.y += (posY - particles.points.position.y) * sk;

    // click burst: out fast, then gather back with a small overshoot
    let burst = 0;
    if (burstT >= 0) {
      burstT += dt;
      const rise = 0.2;
      if (burstT < rise) { const e = burstT / rise; burst = burstFrom + (1 - burstFrom) * (1 - Math.pow(1 - e, 3)); }
      else {
        const u = burstT - rise;
        burst = Math.exp(-2.3 * u) * Math.cos(3.4 * u);
        if (burst < 0) burst *= 0.35;
        if (u > 3) { burst = 0; burstT = -1; }
      }
    }
    particles.uniforms.uBurst.value = burst;
    gainPulse = Math.max(0, gainPulse - dt * 1.4);
    particles.uniforms.uGain.value = ((calm ? 0.78 : 0.6) + gainPulse * 0.12) * (lite ? 1.9 : 1); // phones have fewer particles

    const dpr = renderer.getPixelRatio();
    particles.uniforms.uSize.value = (narrow() ? 36 : 44) * dpr;
    driveMorph(dt);
    particles.update(dt, particleTime);
    // the plinth's beam brightens while the shape is mid-morph (or thrown apart)
    const mix = Math.min(1, Math.max(0, particles.uniforms.uMix.value));
    atrium.setProjector(Math.max(Math.sin(Math.PI * mix) * Math.min(1, particles.uniforms.uSwirl.value + 0.5), Math.max(0, burst), gainPulse));
    atrium.setObject(particles.uniforms.uColor.value, burst); // the shape's own light on the room
    atrium.update(t);
    film.uniforms.uTime.value = t;

    // the building's shadows are drawn once, then kept; the atrium says when they need it
    if (atrium.shadowsStale) { renderer.shadowMap.needsUpdate = true; atrium.shadowsStale = false; }
    // on phones an open project page covers the scene, so it isn't drawn once the shape has settled
    const hiddenBehind = covered && narrow() && particles.settled;
    if (!probing && !hiddenBehind && worthDrawing(t)) composer.render();
    if (onFrame) onFrame(t);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { running = false; cancelAnimationFrame(rafId); }
    else if (!running) { running = true; clock.getDelta(); loop(); }
  });

  return {
    phase,
    start() { loop(); },
    setCovered(on) { covered = on; },
    startIntro,
    setPreset,
    // timed morph to one shape, ignoring scroll (project detail view)
    setShape(name, tint) { scrubWanted = false; particles.setShape(name, tint); },
    resumeScrub() { scrubWanted = true; },
    // nav jump: one direct morph to the shape at scroll position y
    travelTo,
    // the visitor scrolled by hand mid-jump: follow the scroll again
    cancelTravel: endTravel,
    setStops(list) { stops = list; },
    overObject,
    burst: burstNow,
    setCalm,
    // light up parts of a shape: weights for its tagged parts, and how far they step out
    setFocus(shape, weights, push) { particles.setFocus(shape, weights, push); },
    syncScroll() { smoothY = glideY = window.scrollY; },
    project,
    set onFrame(fn) { onFrame = fn; },
    // fast-forward for screenshots in a throttled tab (?debug only)
    debug: { scene, camera, particles, atrium, bloom, renderer, settle(n = 80) { for (let i = 0; i < n; i++) step(0.05); } },
    firstFrame: new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res))),
  };
}
