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

/* ------------------------------------------------------- reflecting pool -- */

const waterShader = {
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    uTime: { value: 0 },
    uRain: { value: 0 },
    uRainColor: { value: null },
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
    uniform float uTime, uRain;
    uniform vec3 uRainColor;
    varying vec4 vUv;
    varying vec3 vW;
    #include <logdepthbuf_pars_fragment>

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
      vec2 ripple = vec2(
        sin(w.x * 3.1 + uTime * 0.9) + sin(w.y * 4.3 - uTime * 0.7 + w.x),
        cos(w.y * 3.7 + uTime * 0.8) + sin(w.x * 2.3 + uTime * 0.6)
      ) * 0.006;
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
      gl_FragColor = vec4(color + base.rgb * 0.55 + uRainColor * rings * 0.4, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
};

/* ----------------------------------------------------------------- build -- */

export function buildAtrium(scene, { lite = false } = {}) {
  const tex = concreteTexture();
  const glow = glowTexture();
  const mats = new Map();
  const concrete = (rx, ry, tint = 0x8a8782, rough = 0.92) => {
    const key = `${rx}|${ry}|${tint}|${rough}`;
    if (!mats.has(key)) {
      const t = tex.clone();
      t.needsUpdate = true;
      t.repeat.set(rx, ry);
      mats.set(key, new THREE.MeshStandardMaterial({ map: t, color: tint, roughness: rough, metalness: 0 }));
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
    });
    water.rotation.x = -Math.PI / 2;
    scene.add(water);
    const u = water.material.uniforms;
    u.uRainColor.value = new THREE.Color(0.6, 0.7, 0.95);
    group.water = u;
    const prev = group.update;
    group.update = (t) => { prev(t); u.uTime.value = t; };
  }
  // pool floor under the water so the edges read
  box(poolW, 0.4, poolD, 0, -0.45, 0, concrete(3, 1, 0x3a3936));
  // decks around the pool
  const deckMat = concrete(6, 6, 0x6e6b66, 0.85);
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

  /* plants: instanced leaves clustered in planters and on the mezzanine */
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.bezierCurveTo(0.12, 0.12, 0.1, 0.42, 0, 0.55);
  leafShape.bezierCurveTo(-0.1, 0.42, -0.12, 0.12, 0, 0);
  const leafGeo = new THREE.ShapeGeometry(leafShape, 3);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, side: THREE.DoubleSide, emissive: 0x0c1a0b });
  const clusters = [
    // [x, y, z, spread, count]
    [-7.4, 0.2, -6.6, 1.5, 420], [7.4, 0.2, -6.6, 1.5, 420], [-7.2, 0.2, 4.8, 1.3, 300], [7.4, 0.2, 4.2, 1.4, 300],
    [-6.4, 4.9, -8.6, 2.2, 360], [6.4, 4.9, -8.6, 2.2, 360], [-2.8, 0.2, -6.2, 1.1, 220], [3.0, 0.2, -6.2, 0.9, 180],
  ];
  const total = clusters.reduce((s, c) => s + (lite ? Math.round(c[4] * 0.5) : c[4]), 0);
  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, total);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), pos = new THREE.Vector3();
  const lr = mulberry32(17);
  let k = 0;
  for (const [x, y, z, spread, n0] of clusters) {
    const n = lite ? Math.round(n0 * 0.5) : n0;
    // planter box
    if (y < 1) box(spread * 2.1, 0.6, spread * 1.2, x, y + 0.3, z, concrete(1, 1, 0x7a7771));
    for (let i = 0; i < n; i++) {
      const a = lr() * Math.PI * 2, rr = Math.sqrt(lr()) * spread;
      const hgt = Math.pow(lr(), 1.6) * (y > 1 ? 1.0 : 1.9);
      pos.set(x + Math.cos(a) * rr, y + 0.55 + hgt, z + Math.sin(a) * rr * 0.6);
      e.set(-0.4 - lr() * 1.1, a + Math.PI / 2, (lr() - 0.5) * 1.2);
      q.setFromEuler(e);
      const s = 0.4 + lr() * 0.6;
      sc.set(s, s, s);
      m.compose(pos, q, sc);
      leaves.setMatrixAt(k, m);
      leaves.setColorAt(k, new THREE.Color().setHSL(0.27 + lr() * 0.06, 0.35 + lr() * 0.2, 0.18 + lr() * 0.14));
      k++;
    }
  }
  scene.add(leaves);

  /* a plinth in the water under the object */
  box(1.6, 0.5, 1.6, 0, -0.05, 0, concrete(1, 1, 0x4d4b47, 0.6));
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.0, 64), new THREE.MeshBasicMaterial({ color: 0x9fb8ff, transparent: true, opacity: 0.35 }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.21;
  scene.add(ring);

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

  const baseUpdate = group.update;
  group.update = (t) => {
    baseUpdate(t);
    const dt = Math.min(0.05, Math.max(0, t - lastT));
    lastT = t;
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

  // handles the sky code (sky.js) adjusts for time of day and weather
  group.lights = { hemi, fill, moon, stepLight, uplights: uplightList, washes, rain: rainMat };
  return group;
}
