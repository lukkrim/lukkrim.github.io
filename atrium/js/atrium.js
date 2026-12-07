// The setting: a dark concrete atrium with a reflecting pool, a skylight
// letting a shaft of moonlight in, warm uplights and planted ledges.
// Everything is built in code; no models or image files.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mulberry32 } from './shapes.js';

/* --------------------------------------------------------- concrete map -- */

function concreteTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  const r = mulberry32(5);
  g.fillStyle = '#7a7873';
  g.fillRect(0, 0, 512, 512);
  // soft blotches
  for (let i = 0; i < 900; i++) {
    const x = r() * 512, y = r() * 512, s = 6 + r() * 60;
    const v = 100 + r() * 50;
    g.fillStyle = `rgba(${v},${v - 2},${v - 6},${0.04 + r() * 0.05})`;
    g.beginPath(); g.arc(x, y, s, 0, Math.PI * 2); g.fill();
  }
  // fine grain
  const img = g.getImageData(0, 0, 512, 512);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (r() - 0.5) * 26;
    img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
  // formwork seams and tie holes
  g.strokeStyle = 'rgba(30,30,28,0.35)';
  g.lineWidth = 1.5;
  for (let y = 0; y <= 512; y += 128) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
  for (let x = 0; x <= 512; x += 256) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); }
  g.fillStyle = 'rgba(25,25,24,0.55)';
  for (let y = 64; y < 512; y += 128) for (let x = 64; x < 512; x += 128) { g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill(); }
  // drip streaks
  for (let i = 0; i < 60; i++) {
    const x = r() * 512, y = r() * 512, h = 40 + r() * 160;
    const grd = g.createLinearGradient(0, y, 0, y + h);
    grd.addColorStop(0, 'rgba(40,40,38,0.12)');
    grd.addColorStop(1, 'rgba(40,40,38,0)');
    g.fillStyle = grd;
    g.fillRect(x, y, 2 + r() * 4, h);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.35)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

// Leaf surface: a pale midrib, paired side veins and a slightly darker
// edge. Greyscale, so each leaf's own colour tints it.
function leafTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 64, 0);
  grd.addColorStop(0, '#9a9a9a');
  grd.addColorStop(0.5, '#d8d8d8');
  grd.addColorStop(1, '#9a9a9a');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 128);
  g.strokeStyle = 'rgba(255,255,255,0.35)';
  g.lineWidth = 1;
  for (let y = 10; y < 124; y += 9) {
    g.beginPath(); g.moveTo(32, y); g.quadraticCurveTo(46, y - 6, 62, y - 16); g.stroke();
    g.beginPath(); g.moveTo(32, y); g.quadraticCurveTo(18, y - 6, 2, y - 16); g.stroke();
  }
  g.fillStyle = 'rgba(255,255,255,0.8)';
  g.fillRect(31, 0, 2, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Leaf blade: a strip folded along the midrib, widest a third of the way
// up, tapering to a point and curling back at the tip. Local +Y runs from
// the stalk to the tip; uv.y does the same, so the shader knows how far
// along the blade a vertex is.
function leafGeometry() {
  const geo = new THREE.PlaneGeometry(1, 1, 2, 8);
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i) - 0.5, v = uv.getY(i);
    const w = 0.16 * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.75)), 0.85);
    const x = u * 2 * w;
    const y = v * 0.62;
    const z = Math.abs(u) * 2 * w * 0.45 - v * v * 0.16;
    p.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

// The plinth's lens: a frosted square, brightest in the middle, with a fine
// grid like the cells of an LED panel.
function lensTexture() {
  const n = 128;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d');
  const img = g.createImageData(n, n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = Math.abs(x / (n - 1) * 2 - 1), dy = Math.abs(y / (n - 1) * 2 - 1);
      const d = Math.max(dx, dy);
      const r = Math.hypot(dx, dy) / 1.414;
      let v = (d > 0.94 ? 0 : 1) * (0.25 + 0.75 * Math.pow(1 - r, 1.5));
      if (x % 8 === 0 || y % 8 === 0) v *= 0.6;
      const i = (y * n + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.round(v * 255);
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ------------------------------------------------------------ light shaft -- */

const shaftVert = /* glsl */ `
  varying vec3 vN; varying vec3 vView; varying vec2 vUv; varying vec3 vW;
  void main() {
    vUv = uv;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    vView = normalize(cameraPosition - w.xyz);
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
const shaftFrag = /* glsl */ `
  uniform float uTime, uStrength;
  uniform vec3 uColor;
  varying vec3 vN; varying vec3 vView; varying vec2 vUv; varying vec3 vW;
  float h(float n) { return fract(sin(n) * 43758.5453); }
  void main() {
    float face = pow(abs(dot(normalize(vN), normalize(vView))), 2.2);
    float fall = smoothstep(0.0, 0.85, vUv.y) * (0.35 + 0.65 * vUv.y);
    float a = atan(vW.z, vW.x);
    float streak = 0.75 + 0.25 * sin(a * 9.0 + vW.y * 0.4 + uTime * 0.15) * sin(a * 23.0 - uTime * 0.08);
    float alpha = face * fall * streak * uStrength;
    gl_FragColor = vec4(uColor * alpha, 1.0);
  }
`;

// Projector beam rising from the plinth: brightest at the lens, gone by the
// time it reaches the object, soft at the edges of each face.
const beamFrag = /* glsl */ `
  uniform float uTime, uStrength;
  uniform vec3 uColor;
  varying vec3 vN; varying vec3 vView; varying vec2 vUv; varying vec3 vW;
  void main() {
    float f = fract(vUv.x * 4.0);
    // faces seen edge-on would pile up into bright lines at the corners
    float face = pow(abs(dot(normalize(vN), normalize(vView))), 1.5);
    float across = pow(sin(3.14159 * f), 1.6) * face;
    float rise = pow(1.0 - vUv.y, 1.8);
    float flicker = 0.85 + 0.15 * sin(f * 31.0 + uTime * 0.7) * sin(f * 13.0 - uTime * 0.4 + vUv.y * 6.0);
    gl_FragColor = vec4(uColor * across * rise * flicker * uStrength, 1.0);
  }
`;

/* ------------------------------------------------------- reflecting pool -- */

// Click ripples on the pool: up to this many at once (each click adds one)
const MAX_RIPPLES = 6;
const rippleVals = Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector2());
const rippleAge = new Array(MAX_RIPPLES).fill(-1);
// distance between the rings of one ripple: they spread apart as it travels
const RIPPLE_GAP = 'float rippleGap(float r) { return 0.2 + 0.07 * r; }';

const waterShader = {
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    uTime: { value: 0 },
    uRain: { value: 0 },
    uRainColor: { value: null },
    uWave: { value: 1 },
    uGlint: { value: null },
    uRings: { value: null }, // click ripples: x radius, y strength (up to MAX_RIPPLES at once)
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying vec3 vW;
    #include <common>
    #include <logdepthbuf_pars_vertex>
    void main() {
      vUv = textureMatrix * vec4(position, 1.0);
      vW = (modelMatrix * vec4(position, 1.0)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      #include <logdepthbuf_vertex>
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform float uTime, uRain, uWave;
    uniform vec3 uRainColor, uGlint;
    uniform vec2 uRings[${MAX_RIPPLES}];
    varying vec4 vUv;
    varying vec3 vW;
    #include <logdepthbuf_pars_fragment>
    ${RIPPLE_GAP}

    // Rings spreading from raindrops: one drop per grid cell, each on its
    // own clock. Returns ring brightness at p.
    float rainRings(vec2 p, float t) {
      float sum = 0.0;
      vec2 cell = floor(p * 1.8);
      for (int i = -1; i <= 1; i++) {
        for (int j = -1; j <= 1; j++) {
          vec2 c = cell + vec2(float(i), float(j));
          float h = fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453);
          vec2 center = (c + vec2(fract(h * 13.7), fract(h * 71.3))) / 1.8;
          float ph = fract(t * (0.7 + 0.5 * h) + h * 7.0);
          float d = length(p - center);
          sum += (1.0 - ph) * smoothstep(0.03, 0.0, abs(d - ph * 0.5));
        }
      }
      return sum;
    }

    void main() {
      #include <logdepthbuf_fragment>
      vec2 w = vW.xz;
      // slow swell: four travelling waves, summed as surface slopes
      vec2 slope = vec2(0.0);
      float t = uTime * uWave;
      vec2 d; float ph;
      d = vec2(0.80, 0.60); ph = dot(w, d) * 1.1 - t * 0.55; slope += d * cos(ph) * 0.040;
      d = vec2(-0.45, 0.89); ph = dot(w, d) * 1.7 - t * 0.70; slope += d * cos(ph) * 0.028;
      d = vec2(0.97, -0.24); ph = dot(w, d) * 3.3 - t * 1.05; slope += d * cos(ph) * 0.016;
      d = vec2(-0.71, -0.71); ph = dot(w, d) * 5.9 - t * 1.40; slope += d * cos(ph) * 0.009;
      // click ripples, like stones dropped by the plinth: each is a short
      // wave train whose rings spread apart as it travels; overlapping
      // ripples simply add up
      float rr = length(w);
      vec2 radial = w / max(rr, 1e-3);
      for (int i = 0; i < ${MAX_RIPPLES}; i++) {
        vec2 rg = uRings[i];
        if (rg.y < 0.001) continue;
        float dd = rr - rg.x, gap = rippleGap(rg.x);
        float prof = exp(-dd * dd / (gap * gap * 1.6)) * sin(dd * 6.2832 / gap);
        slope += radial * prof * 0.16 * rg.y;
      }
      vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
      vec2 ripple = n.xz * 0.16;
      // rain only falls through the skylight, so ripples stay under it
      float rings = 0.0;
      if (uRain > 0.001) {
        float under = smoothstep(2.6, 1.3, length(w));
        rings = rainRings(w, uTime) * under * uRain;
        ripple += vec2(dFdx(rings), dFdy(rings)) * 0.6;
      }
      vec4 uv = vUv;
      uv.xy += ripple * uv.w;
      vec4 base = texture2DProj(tDiffuse, uv);
      // more mirror-like the flatter you look across it
      vec3 V = normalize(cameraPosition - vW);
      float fres = 0.5 + 0.45 * pow(1.0 - max(dot(n, V), 0.0), 3.0);
      // glints where wave faces catch the skylight
      vec3 R = reflect(-V, n);
      float glint = pow(max(dot(R, normalize(vec3(0.0, 11.5, 0.0) - vW)), 0.0), 220.0);
      gl_FragColor = vec4(color + base.rgb * fres + uGlint * glint + uRainColor * rings * 0.4, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
};

/* ----------------------------------------------------------------- build -- */

export function buildAtrium(scene, { lite = false, reduced = false } = {}) {
  const tex = concreteTexture();
  const glow = glowTexture();
  const mats = new Map();
  // Lambert, not Standard: the concrete is rough enough that the two look
  // the same, and with ten lights Lambert is about a third cheaper per frame.
  const concrete = (rx, ry, tint = 0x8a8782) => {
    const key = `${rx}|${ry}|${tint}`;
    if (!mats.has(key)) {
      const t = tex.clone();
      t.needsUpdate = true;
      t.repeat.set(rx, ry);
      mats.set(key, new THREE.MeshLambertMaterial({ map: t, color: tint }));
    }
    return mats.get(key);
  };
  const box = (w, h, d, x, y, z, mat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat ?? concrete(Math.max(1, w / 4), Math.max(1, h / 4)));
    m.position.set(x, y, z);
    scene.add(m);
    return m;
  };

  const group = { update() {}, shaft: null };

  /* pool: water surface at y = 0, deck rim at y = 0.18 */
  const poolW = 10, poolD = 8;
  if (lite) {
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(poolW, poolD),
      new THREE.MeshStandardMaterial({ color: 0x05080c, roughness: 0.08, metalness: 0.9 }),
    );
    water.rotation.x = -Math.PI / 2;
    scene.add(water);
  } else {
    const water = new Reflector(new THREE.PlaneGeometry(poolW, poolD), {
      textureWidth: Math.round(window.innerWidth * 0.5),
      textureHeight: Math.round(window.innerHeight * 0.5),
      color: 0x020306,
      shader: waterShader,
      multisample: 0, // the waves blur the edges anyway; MSAA here cost ~1ms
    });
    water.rotation.x = -Math.PI / 2;
    scene.add(water);
    // On a slow machine the stage can ask for the reflection only every
    // other frame; the waves hide the difference.
    let reflectEvery = 1, reflectFrame = 0;
    const renderReflection = water.onBeforeRender;
    water.onBeforeRender = function (...args) {
      if (reflectFrame++ % reflectEvery === 0) renderReflection.apply(this, args);
    };
    group.setReflectEvery = (n) => { reflectEvery = n; };
    window.addEventListener('resize', () => {
      water.getRenderTarget().setSize(Math.round(window.innerWidth * 0.5), Math.round(window.innerHeight * 0.5));
    });
    const u = water.material.uniforms;
    u.uRainColor.value = new THREE.Color(0.6, 0.7, 0.95);
    u.uGlint.value = new THREE.Color();
    u.uRings.value = rippleVals;
    u.uWave.value = reduced ? 0 : 1;
    group.water = u;
    const prev = group.update;
    group.update = (t) => { prev(t); u.uTime.value = t; };
  }
  // pool floor under the water so the edges read
  box(poolW, 0.4, poolD, 0, -0.45, 0, concrete(3, 1, 0x3a3936));
  // decks around the pool
  const deckMat = concrete(6, 6, 0x6e6b66);
  box(7, 0.36, 30, -(poolW / 2 + 3.5), 0, 2, deckMat); // left
  box(7, 0.36, 30, poolW / 2 + 3.5, 0, 2, deckMat); // right
  box(poolW, 0.36, 6, 0, 0, -(poolD / 2 + 3), deckMat); // back
  box(poolW, 0.36, 10, 0, 0, poolD / 2 + 5, deckMat); // front, where we stand
  // steps down into the water, front left
  for (let i = 0; i < 3; i++) box(2.4, 0.12, 0.55, -3.2, 0.12 - i * 0.12, poolD / 2 - 0.3 - i * 0.55, concrete(1, 1, 0x77746e));

  /* walls */
  box(26, 16, 1, 0, 7.8, -10.5, concrete(6, 4, 0x8a8782)); // back
  box(1, 16, 30, -11.5, 7.8, 0, concrete(7, 4)); // left
  box(1, 16, 30, 11.5, 7.8, 0, concrete(7, 4)); // right
  // deep pillars along the back and sides
  const pillarXs = [-8.2, -4.6, 4.6, 8.2];
  for (const x of pillarXs) box(1.3, 16, 1.6, x, 7.8, -9.4, concrete(1, 4, 0x96928c));
  for (const z of [-5.5, -1, 3.5]) {
    box(1.4, 16, 1.2, -10.4, 7.8, z, concrete(1, 4, 0x8f8b85));
    box(1.4, 16, 1.2, 10.4, 7.8, z, concrete(1, 4, 0x8f8b85));
  }
  // a mezzanine slab across the back, with planters on it
  box(26, 0.6, 3.2, 0, 4.6, -8.6, concrete(6, 1, 0x7d7a74));

  /* roof with a square skylight over the object */
  const hole = 3.4, roofY = 11, roofT = 0.9;
  const half = 13;
  box(half * 2, roofT, half - hole / 2, 0, roofY, -(hole / 2 + (half - hole / 2) / 2), concrete(6, 2, 0x5e5b57));
  box(half * 2, roofT, half - hole / 2, 0, roofY, hole / 2 + (half - hole / 2) / 2, concrete(6, 2, 0x5e5b57));
  box(half - hole / 2, roofT, hole, -(hole / 2 + (half - hole / 2) / 2), roofY, 0, concrete(3, 1, 0x5e5b57));
  box(half - hole / 2, roofT, hole, hole / 2 + (half - hole / 2) / 2, roofY, 0, concrete(3, 1, 0x5e5b57));
  // coffered beams under the roof
  for (let z = -8; z <= 8; z += 2.6) if (Math.abs(z) > 2.2) box(22, 0.5, 0.35, 0, roofY - 0.6, z, concrete(4, 1, 0x56534f));
  // the sky through the opening
  const sky = group.sky = new THREE.Mesh(new THREE.PlaneGeometry(hole, hole), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.65, 0.85).multiplyScalar(1.6), fog: false }));
  sky.rotation.x = Math.PI / 2;
  sky.position.set(0, roofY + 0.6, 0);
  scene.add(sky);

  /* the light shaft */
  const shaftGeo = new THREE.CylinderGeometry(hole * 0.5, hole * 0.78, roofY, 24, 1, true);
  const shaftMat = new THREE.ShaderMaterial({
    vertexShader: shaftVert,
    fragmentShader: shaftFrag,
    uniforms: { uTime: { value: 0 }, uStrength: { value: 0 }, uColor: { value: new THREE.Color(0.55, 0.68, 0.95) } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const shaft = new THREE.Mesh(shaftGeo, shaftMat);
  shaft.position.set(0, roofY / 2, 0);
  scene.add(shaft);
  group.shaft = shaftMat.uniforms;

  /* dust in the shaft */
  const motes = 700;
  const mp = new Float32Array(motes * 3);
  const mr = mulberry32(9);
  for (let i = 0; i < motes; i++) {
    const a = mr() * Math.PI * 2, rad = Math.sqrt(mr()) * hole * 0.6;
    mp[i * 3] = Math.cos(a) * rad; mp[i * 3 + 1] = mr() * roofY; mp[i * 3 + 2] = Math.sin(a) * rad;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(mp, 3));
  const moteMat = new THREE.PointsMaterial({ color: 0x9fb4d8, size: 0.035, map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 });
  const moteCloud = new THREE.Points(moteGeo, moteMat);
  scene.add(moteCloud);

  /* lights */
  const hemi = new THREE.HemisphereLight(0x4a5a80, 0x120f0a, 1.1);
  scene.add(hemi);
  const fill = new THREE.DirectionalLight(0x8fa4d6, 0.35);
  fill.position.set(2, 10, 8);
  scene.add(fill);
  const moon = new THREE.SpotLight(0xb9c8ff, 1400, 30, 0.5, 0.7, 1.6);
  moon.position.set(0, roofY + 2, 0);
  moon.target.position.set(0, 0, 0);
  scene.add(moon, moon.target);

  const warm = 0xffa75e;
  const uplightList = [], washes = [];
  const uplights = lite ? [[-4.6, -9.4], [4.6, -9.4]] : [[-8.2, -9.4], [-4.6, -9.4], [4.6, -9.4], [8.2, -9.4], [-10.4, -1], [10.4, -1]];
  for (const [x, z] of uplights) {
    const s = new THREE.SpotLight(warm, 140, 14, 0.5, 0.8, 1.7);
    uplightList.push(s);
    const inward = z < -9 ? 0.95 : 0;
    const side = x < -10 ? 0.75 : x > 10 ? -0.75 : 0;
    s.position.set(x + side, 0.4, z + inward);
    s.target.position.set(x + side * 0.6, 8, z + inward * 0.4);
    scene.add(s, s.target);
    // fixture + glow on the wall
    const fix = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.08, 0.2), new THREE.MeshBasicMaterial({ color: 0xffc58a }));
    fix.position.set(x + side, 0.22, z + inward);
    scene.add(fix);
    const wash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xff9a4a, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending }));
    wash.scale.set(1.8, 5.5, 1);
    wash.position.set(x + side * 1.05, 2.6, z + inward * 1.05);
    scene.add(wash);
    washes.push(wash);
  }
  // a low warm light on the left steps
  const stepLight = new THREE.PointLight(warm, 8, 6, 2);
  stepLight.position.set(-3.2, 0.6, 3.6);
  scene.add(stepLight);

  /* plants: clumps of stalks, each ending in a folded leaf, in the planters
     and along the mezzanine. Stalks and leaves sway together in the vertex
     shader (no per-frame JS); leaf tips flutter a little on top of that. */
  const plantTime = { value: 0 };
  const swayAmt = { value: reduced ? 0 : 1 };
  const addSway = (mat, flutter) => {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = plantTime;
      sh.uniforms.uSway = swayAmt;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
          uniform float uTime, uSway;
          attribute vec2 aPlant; // the plant's base height, its sway phase`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          ${flutter ? 'transformed.z += sin(uTime * 2.1 + aPlant.y * 5.0 + uv.y * 2.5) * 0.03 * uv.y * uv.y * uSway;' : ''}`)
        .replace('#include <project_vertex>', `
          vec4 wp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
          float hh = abs(wp.y - aPlant.x);
          float gust = 0.65 + 0.35 * sin(uTime * 0.21 + wp.x * 0.12);
          float bend = hh * hh * gust * uSway;
          wp.x += sin(uTime * 0.85 + aPlant.y) * 0.02 * bend;
          wp.z += sin(uTime * 0.63 + aPlant.y * 1.3) * 0.014 * bend;
          vec4 mvPosition = viewMatrix * wp;
          gl_Position = projectionMatrix * mvPosition;`);
    };
  };
  const leafMat = new THREE.MeshStandardMaterial({ map: leafTexture(), roughness: 0.55, side: THREE.DoubleSide, emissive: 0x0b170a });
  const stalkMat = new THREE.MeshLambertMaterial({ emissive: 0x060d05 });
  addSway(leafMat, true);
  addSway(stalkMat, false);

  const clusters = [
    // [x, y, z, spread, plants]
    [-7.4, 0.2, -6.6, 1.5, 6], [7.4, 0.2, -6.6, 1.5, 6], [-7.2, 0.2, 4.8, 1.3, 5], [7.4, 0.2, 4.2, 1.4, 5],
    [-6.4, 4.9, -8.6, 2.2, 7], [6.4, 4.9, -8.6, 2.2, 7], [-2.8, 0.2, -6.2, 1.1, 4], [3.0, 0.2, -6.2, 0.9, 3],
  ];
  const lr = mulberry32(17);
  const plants = [];
  for (const [x, y, z, spread, n] of clusters) {
    const high = y > 1;
    if (!high) box(spread * 2.1, 0.6, spread * 1.2, x, y + 0.3, z, concrete(1, 1, 0x7a7771));
    for (let i = 0; i < n; i++) {
      const a = lr() * Math.PI * 2, rr = Math.sqrt(lr()) * spread * 0.8;
      plants.push({
        x: x + Math.cos(a) * rr, y: high ? y : y + 0.58, z: z + Math.sin(a) * rr * 0.55,
        h: high ? 0.45 + lr() * 0.5 : 0.9 + lr() * 1.2,
        leaves: Math.round((12 + lr() * 12) * (lite ? 0.55 : 1)),
        high, phase: lr() * 6.28, yaw: lr() * 6.28,
      });
    }
  }
  const total = plants.reduce((s, pl) => s + pl.leaves, 0);
  const leaves = new THREE.InstancedMesh(leafGeometry(), leafMat, total);
  const stalkGeo = new THREE.CylinderGeometry(0.007, 0.013, 1, 4, 1, true);
  stalkGeo.translate(0, 0.5, 0);
  const stalks = new THREE.InstancedMesh(stalkGeo, stalkMat, total);
  const plantAttr = new Float32Array(total * 2);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
  const base = new THREE.Vector3(), dir = new THREE.Vector3(), tip = new THREE.Vector3();
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  const toward = (tilt, yaw, out) => out.set(Math.sin(tilt) * Math.cos(yaw), Math.cos(tilt), Math.sin(tilt) * Math.sin(yaw));
  let k = 0;
  for (const pl of plants) {
    base.set(pl.x, pl.y, pl.z);
    for (let j = 0; j < pl.leaves; j++) {
      const age = lr(); // 0: young and upright, 1: old and spreading
      const yaw = pl.yaw + j * 2.39996 + (lr() - 0.5) * 0.5;
      const tilt = pl.high ? 0.5 + age * 1.6 : 0.15 + age * 1.05;
      const len = pl.h * (1 - age * 0.45) * (0.75 + lr() * 0.25);
      // stalk
      toward(tilt, yaw, dir);
      q.setFromUnitVectors(UP, dir);
      sc.set(1, len, 1);
      m.compose(base, q, sc);
      stalks.setMatrixAt(k, m);
      tip.copy(base).addScaledVector(dir, len);
      // leaf: carries on past the stalk, drooping a little more, face up
      toward(Math.min(2.6, tilt + 0.35 + lr() * 0.4), yaw, Y);
      Z.copy(UP).addScaledVector(Y, -UP.dot(Y));
      if (Z.lengthSq() < 1e-4) Z.set(Math.cos(yaw), 0, Math.sin(yaw));
      Z.normalize().applyAxisAngle(Y, (lr() - 0.5) * 0.7);
      X.crossVectors(Y, Z).normalize();
      const s = (0.9 + lr() * 0.8) * (pl.high ? 0.75 : 1);
      m.makeBasis(X.multiplyScalar(s), Y.multiplyScalar(s), Z.multiplyScalar(s)).setPosition(tip);
      leaves.setMatrixAt(k, m);
      col.setHSL(0.25 + lr() * 0.07, 0.36 + lr() * 0.2, 0.15 + lr() * 0.1 + (1 - age) * 0.05);
      leaves.setColorAt(k, col);
      stalks.setColorAt(k, col.offsetHSL(0, -0.05, -0.03));
      plantAttr[k * 2] = pl.y;
      plantAttr[k * 2 + 1] = pl.phase;
      k++;
    }
  }
  const plantInfo = new THREE.InstancedBufferAttribute(plantAttr, 2);
  leaves.geometry.setAttribute('aPlant', plantInfo);
  stalks.geometry.setAttribute('aPlant', plantInfo);
  leaves.frustumCulled = stalks.frustumCulled = false;
  scene.add(leaves, stalks);

  /* the plinth under the object, with a projector lens set into its top.
     A faint beam rises from the lens into the shape and brightens while a
     shape is breaking apart and gathering, as if the plinth projects it. */
  box(1.6, 0.5, 1.6, 0, -0.05, 0, concrete(1, 1, 0x4d4b47));
  box(1.72, 0.06, 1.72, 0, 0.23, 0, concrete(1, 1, 0x5c5a55));
  const lensMat = new THREE.MeshBasicMaterial({ map: lensTexture(), color: 0xffffff });
  const lens = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), lensMat);
  lens.rotation.x = -Math.PI / 2;
  lens.position.y = 0.262;
  scene.add(lens);
  const beamH = 2.4;
  const beamGeo = new THREE.CylinderGeometry(1.05, 0.78, beamH, 4, 1, true);
  beamGeo.rotateY(Math.PI / 4);
  const beamMat = new THREE.ShaderMaterial({
    vertexShader: shaftVert,
    fragmentShader: beamFrag,
    uniforms: { uTime: plantTime, uStrength: { value: 0 }, uColor: { value: new THREE.Color(0.62, 0.72, 1.0) } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.y = 0.27 + beamH / 2;
  scene.add(beam);
  // a few specks drifting up the beam
  const specks = 90;
  const sp = new Float32Array(specks * 3);
  const sr = mulberry32(31);
  for (let i = 0; i < specks; i++) sp.set([(sr() - 0.5) * 1.0, 0.27 + sr() * beamH, (sr() - 0.5) * 1.0], i * 3);
  const speckGeo = new THREE.BufferGeometry();
  speckGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const speckMat = new THREE.PointsMaterial({ color: 0xb8c8ff, size: 0.03, map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
  scene.add(new THREE.Points(speckGeo, speckMat));
  let projTarget = 0, projNow = 0;
  group.setProjector = (v) => { projTarget = v; };

  const prevUpdate = group.update;
  group.update = (t) => {
    prevUpdate(t);
    shaftMat.uniforms.uTime.value = t;
    const arr = moteGeo.attributes.position.array;
    for (let i = 0; i < motes; i++) {
      arr[i * 3 + 1] -= 0.0025 + (i % 7) * 0.0004;
      arr[i * 3] += Math.sin(t * 0.3 + i) * 0.0008;
      if (arr[i * 3 + 1] < 0) arr[i * 3 + 1] = roofY;
    }
    moteGeo.attributes.position.needsUpdate = true;
  };
  /* rain falling through the skylight (only when it rains in San Diego) */
  const dropCount = lite ? 260 : 650;
  const dropPos = new Float32Array(dropCount * 6);
  const dropSpeed = new Float32Array(dropCount);
  const dr = mulberry32(23);
  const placeDrop = (i, y) => {
    const a = dr() * Math.PI * 2, rad = Math.sqrt(dr()) * hole * 0.62;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad, len = 0.25 + dr() * 0.25;
    dropPos.set([x, y, z, x + 0.03, y + len, z], i * 6);
    dropSpeed[i] = 7 + dr() * 4;
  };
  for (let i = 0; i < dropCount; i++) placeDrop(i, dr() * roofY);
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(dropPos, 3));
  const rainMat = new THREE.LineBasicMaterial({ color: 0x9fb4e0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const rain = new THREE.LineSegments(rainGeo, rainMat);
  rain.frustumCulled = false;
  rain.visible = false;
  scene.add(rain);
  let rainTarget = 0, rainNow = 0, lastT = 0;
  group.setRain = (v) => { rainTarget = v; };
  // "Less motion": the plants and the pool hold still
  group.setCalm = (on) => {
    swayAmt.value = on || reduced ? 0 : 1;
    if (group.water) group.water.uWave.value = on || reduced ? 0 : 1;
  };

  const baseUpdate = group.update;
  group.update = (t) => {
    baseUpdate(t);
    const dt = Math.min(0.05, Math.max(0, t - lastT));
    lastT = t;
    plantTime.value = t;
    // projector: dim at rest, brighter while a shape is being rebuilt
    projNow += (projTarget - projNow) * Math.min(1, dt * 4);
    const pk = 0.07 + projNow * 0.38;
    beamMat.uniforms.uStrength.value = pk;
    lensMat.color.setScalar(0.7 + projNow * 0.8);
    speckMat.opacity = 0.25 + projNow * 0.6;
    for (let i = 0; i < specks; i++) {
      sp[i * 3 + 1] += dt * (0.12 + (i % 5) * 0.03) * (1 + projNow * 2);
      if (sp[i * 3 + 1] > 0.27 + beamH) sp[i * 3 + 1] = 0.27;
    }
    speckGeo.attributes.position.needsUpdate = true;
    if (group.water) {
      // skylight glints on the waves follow the shaft's colour and strength
      group.water.uGlint.value.copy(shaftMat.uniforms.uColor.value).multiplyScalar(shaftMat.uniforms.uStrength.value * 1.4);
    }
    rainNow += (rainTarget - rainNow) * Math.min(1, dt * 1.2);
    rainMat.opacity = rainNow * 0.32;
    rain.visible = rainNow > 0.01;
    moteMat.opacity = 0.55 * (1 - 0.8 * rainNow);
    if (group.water) group.water.uRain.value = rainNow;
    if (!rain.visible) return;
    for (let i = 0; i < dropCount; i++) {
      const fall = dropSpeed[i] * dt, k = i * 6;
      dropPos[k + 1] -= fall;
      dropPos[k + 4] -= fall;
      if (dropPos[k + 4] < 0.05) placeDrop(i, roofY + dr() * 2);
    }
    rainGeo.attributes.position.needsUpdate = true;
  };

  /* rings of light that run across the pool when the object is clicked;
     each click adds a ripple and the earlier ones keep spreading */
  const ringU = { uRings: { value: rippleVals }, uColor: { value: new THREE.Color(0.7, 0.8, 1.0) } };
  const ring = new THREE.Mesh(
    new THREE.PlaneGeometry(poolW, poolD),
    new THREE.ShaderMaterial({
      uniforms: ringU,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform vec2 uRings[${MAX_RIPPLES}]; uniform vec3 uColor; varying vec2 vP;
        ${RIPPLE_GAP}
        void main() {
          float r = length(vP), a = 0.0;
          for (int i = 0; i < ${MAX_RIPPLES}; i++) {
            vec2 rg = uRings[i];
            if (rg.y < 0.001) continue;
            float d = r - rg.x, g = rippleGap(rg.x), w = 0.004 + 0.002 * rg.x;
            // a bright leading ring with fainter ones behind it
            float b = exp(-d * d / w) + 0.5 * exp(-(d + g) * (d + g) / (w * 1.4)) + 0.22 * exp(-(d + 2.0 * g) * (d + 2.0 * g) / (w * 1.8));
            a += b * rg.y;
          }
          vec2 e = abs(vP) / vec2(${(poolW / 2).toFixed(1)}, ${(poolD / 2).toFixed(1)});
          a *= smoothstep(1.0, 0.8, max(e.x, e.y)) * 0.7;
          gl_FragColor = vec4(uColor * min(a, 1.4), 1.0);
        }`,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  ring.visible = false;
  ring.renderOrder = 2;
  scene.add(ring);
  let ringLast = 0;
  const RING_LIFE = 3.0;
  group.ripple = (color) => {
    if (color) ringU.uColor.value.copy(color);
    // a free slot, or else the oldest ripple makes way
    let slot = rippleAge.findIndex((a) => a < 0);
    if (slot < 0) slot = rippleAge.indexOf(Math.max(...rippleAge));
    rippleAge[slot] = 0;
  };
  const ringPrev = group.update;
  group.update = (t) => {
    ringPrev(t);
    const dt = Math.min(0.05, Math.max(0, t - ringLast));
    ringLast = t;
    let any = false;
    for (let i = 0; i < MAX_RIPPLES; i++) {
      if (rippleAge[i] < 0) continue;
      rippleAge[i] += dt;
      const k = rippleAge[i] / RING_LIFE;
      if (k >= 1) { rippleAge[i] = -1; rippleVals[i].set(0, 0); continue; }
      // near-steady speed that eases off a little; fades as it spreads
      const r = 0.9 + 4.0 * (1 - Math.pow(1 - k, 1.5));
      rippleVals[i].set(r, Math.pow(1 - k, 1.5) * Math.min(1, rippleAge[i] / 0.08));
      any = true;
    }
    ring.visible = any;
  };

  // handles the sky code (sky.js) adjusts for time of day and weather
  group.lights = { hemi, fill, moon, stepLight, uplights: uplightList, washes, rain: rainMat };
  return group;
}
