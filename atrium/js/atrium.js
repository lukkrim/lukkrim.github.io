// The setting: a dark concrete atrium with a reflecting pool, a skylight
// letting a shaft of moonlight in, warm uplights and planted ledges.
// Everything is built in code; no models or image files.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mulberry32 } from './shapes.js';

const OBJECT_Y = '2.6'; // height of the glowing object (a string: it also goes into the shaders)

/* ------------------------------------------------------- baked concrete -- */
// On desktop the concrete is replaced by one mesh baked in Blender (see
// blender/): its lightmap holds three layers of light, one per channel
// (R sky, G warm lamps, B plinth), stored as sqrt(light / scale). Each layer
// is tinted and brightened live, so the time of day, the lamps and the
// plinth's projector still change the light, and the concrete keeps its
// shades (vertex colours) and texture.
const BAKED = {
  mesh: new URL('../assets/atrium-concrete.glb', import.meta.url).href,
  map: new URL('../assets/atrium-lightmap.webp', import.meta.url).href,
  info: new URL('../assets/atrium-lightmap.json', import.meta.url).href,
  tree: new URL('../assets/atrium-tree.glb', import.meta.url).href,
  leaves: new URL('../assets/atrium-tree-leaves.json', import.meta.url).href,
};
const wantBaked = !new URLSearchParams(location.search).has('nobake');
const downloads = {
  concrete: () => Promise.all([
    new GLTFLoader().loadAsync(BAKED.mesh),
    new THREE.TextureLoader().loadAsync(BAKED.map),
    fetch(BAKED.info).then((r) => r.json()),
  ]),
  tree: () => Promise.all([
    new GLTFLoader().loadAsync(BAKED.tree),
    fetch(BAKED.leaves).then((r) => r.json()),
  ]),
};
const started = {};
const download = (name) => (started[name] ??= downloads[name]());
// Desktops use both, so ask for them right away instead of after the scene is
// built. (The same test for a phone as in main.js; buildAtrium decides for good.)
if (!matchMedia('(pointer: coarse)').matches && window.innerWidth >= 760 && (navigator.hardwareConcurrency || 8) > 4) {
  for (const name of wantBaked ? ['concrete', 'tree'] : ['tree']) download(name).catch(() => {}); // handled where it's used
}

/* Sun or moonlight that came through leaves: a soft bright patch full of leaf
   shadows, thrown high on the back wall right of the middle. */
function leafLightTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  const r = mulberry32(7);
  g.fillStyle = '#000';
  g.fillRect(0, 0, 512, 512);
  g.fillStyle = '#fff';
  g.fillRect(66, 21, 380, 470);
  g.fillStyle = '#000';
  for (let b = 0; b < 26; b++) {
    const x = 60 + r() * 400, y = 20 + r() * 300;
    for (let i = 0; i < 46; i++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * 46;
      g.beginPath();
      g.ellipse(x + Math.cos(a) * d, y + Math.sin(a) * d, 3, 9, r() * 6.283, 0, 6.283);
      g.fill();
    }
  }
  // soften it: a smaller copy, averaged over its neighbours (Safari has no canvas blur)
  const s = document.createElement('canvas');
  s.width = s.height = 256;
  const h = s.getContext('2d');
  let n = 0;
  for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { h.globalAlpha = 1 / ++n; h.drawImage(c, x * 1.2, y * 1.2, 256, 256); }
  h.globalAlpha = 1;
  h.lineWidth = 6;
  h.strokeRect(0, 0, 256, 256); // the edge stays black: past it the texture repeats its last pixels
  const t = new THREE.CanvasTexture(s);
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  return t;
}
// the direction it comes from, and the two axes of the patch on the way there
const LEAF_DIR = new THREE.Vector3(-12, 14, 16).normalize();
const LEAF_X = new THREE.Vector3(0, 1, 0).cross(LEAF_DIR).normalize();
const LEAF_Y = LEAF_DIR.clone().cross(LEAF_X);
const LEAF_AT = new THREE.Vector3(3.6, 7.7, -10); // the middle of the patch
const leafAxis = (v) => new THREE.Vector4(v.x, v.y, v.z, 5 - v.dot(LEAF_AT)).multiplyScalar(0.1); // the patch's square is 10 units wide

function bakedMaterial(albedoMap, floorMap, lightmap, scale, objectLight) {
  const uniforms = {
    uObject: objectLight, // the glowing object's light (shared with setObject)
    uLeafLight: { value: new THREE.Color(0, 0, 0) },
    uLeafMask: { value: leafLightTexture() },
    uLeafDir: { value: LEAF_DIR },
    uLeafX: { value: leafAxis(LEAF_X) },
    uLeafY: { value: leafAxis(LEAF_Y) },
    uFloorMap: { value: floorMap },
    uLightmap: { value: lightmap },
    uScale: { value: new THREE.Vector3(scale.R, scale.G, scale.B) },
    uSky: { value: new THREE.Color(1, 1, 1) },
    uLamps: { value: new THREE.Color(1, 0.6, 0.3) },
    uPlinth: { value: new THREE.Color(0.6, 0.7, 1) },
    uAmbient: { value: new THREE.Color(0.004, 0.005, 0.008) },
  };
  const mat = new THREE.MeshBasicMaterial({ map: albedoMap, vertexColors: true });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aLm;\nvarying vec2 vLm;\nvarying vec3 vAt, vFace;')
      // (the mesh is baked in place: its own coordinates are the world's)
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvLm = aLm;\nvAt = position;\nvFace = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uLightmap, uFloorMap, uLeafMask;
        uniform vec3 uScale, uSky, uLamps, uPlinth, uAmbient, uObject, uLeafLight, uLeafDir;
        uniform vec4 uLeafX, uLeafY;
        varying vec2 vLm;
        varying vec3 vAt, vFace;`)
      .replace('#include <map_fragment>', `
        // ground-facing concrete has no tie holes
        diffuseColor *= vFace.y > 0.7 ? texture2D(uFloorMap, vMapUv) : texture2D(map, vMapUv);`)
      .replace('vec3 outgoingLight = reflectedLight.indirectDiffuse;', `
        vec3 lm = texture2D(uLightmap, vLm).rgb;
        lm = lm * lm * uScale;
        vec3 light = uSky * lm.r + uLamps * lm.g + uPlinth * lm.b + uAmbient;
        // the object itself: a soft lamp hanging where the shape is
        vec3 toObject = vec3(0.0, ${OBJECT_Y}, 0.0) - vAt;
        float d2 = dot(toObject, toObject);
        light += uObject * max(0.0, dot(vFace, toObject)) / (sqrt(d2) * (1.0 + 0.35 * d2));
        // light through leaves: high on the wall, fading out above the mezzanine (the
        // page's text sits over that part), and only where the sky's own light reaches
        if (vAt.y > 4.9 && uLeafLight.g > 0.001) {
          vec4 at = vec4(vAt, 1.0);
          light += uLeafLight * texture2D(uLeafMask, vec2(dot(at, uLeafX), dot(at, uLeafY))).r
            * max(0.0, dot(vFace, uLeafDir)) * smoothstep(0.02, 0.12, lm.r) * smoothstep(4.9, 7.4, vAt.y);
        }
        vec3 outgoingLight = diffuseColor.rgb * light;`);
  };
  mat.customProgramCacheKey = () => 'atrium-baked';
  return { mat, uniforms };
}

/* ------------------------------------------------------------ ground haze -- */
// three's fog is the same at every height. Real night air pools near the
// ground, so the fog here is thicker low down and thins out overhead, which
// makes the far courtyard fade into a bluish haze while the canopy and the
// tops of the walls stay crisp. Patched once, before any material compiles.
THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
  varying float vFogDepth;
  varying float vFogY;
#endif`;
THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  // world height, recovered from the view-space position (works for instancing too)
  vFogY = (transpose(mat3(viewMatrix)) * (mvPosition.xyz - viewMatrix[3].xyz)).y;
#endif`;
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  varying float vFogY;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
  #endif
  float lowAir = exp( - max( vFogY, 0.0 ) * 0.16 );
  fogFactor = clamp( fogFactor * ( 0.45 + 0.9 * lowAir ), 0.0, 1.0 );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`;

/* --------------------------------------------------------- concrete map -- */

// holes: the round tie holes left by the formwork. Walls have them; floors are
// poured flat, so the ground uses the same concrete without them.
function concreteTexture(holes = true) {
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
  if (holes) for (let y = 64; y < 512; y += 128) for (let x = 64; x < 512; x += 128) { g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill(); }
  // drip streaks: water runs down walls, not along floors
  if (holes) for (let i = 0; i < 60; i++) {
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
function leafGeometry(floating = false, segments = 8) {
  const geo = new THREE.PlaneGeometry(1, 1, 2, segments);
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i) - 0.5, v = uv.getY(i);
    const w = 0.16 * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.75)), 0.85);
    const x = u * 2 * w;
    const y = v * 0.62;
    // a floating leaf rests on the water: edges and tip curl up, not down
    const z = floating ? Math.abs(u) * 2 * w * 0.3 + v * v * 0.05 : Math.abs(u) * 2 * w * 0.45 - v * v * 0.16;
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

// The canopy's lights: a square ring of dots, 64 to a side.
function canopyDots() {
  const n = 64, cell = 16;
  const c = document.createElement('canvas');
  c.width = c.height = n * cell;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, c.width, c.height);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const m = Math.max(Math.abs((x + 0.5) / n * 2 - 1), Math.abs((y + 0.5) / n * 2 - 1));
      if (m < 0.6 || m > 0.95) continue;
      g.fillStyle = `rgba(255,255,255,${0.15 + 0.85 * Math.pow(1 - (m - 0.6) / 0.35, 1.2)})`;
      g.beginPath();
      g.arc((x + 0.5) * cell, (y + 0.5) * cell, cell * 0.17, 0, 6.283);
      g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8; // seen almost edge-on
  return t;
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
    // four faces: fade each toward its edges so the corners stay soft
    float soft = pow(sin(3.14159 * fract(vUv.x * 4.0)), 1.3);
    float alpha = face * fall * streak * soft * uStrength;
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

// Moonlight caught in the haze: soft slanted curtains of light, brightest
// where they come in high on the left, fading as they reach the floor.
const hazeFrag = /* glsl */ `
  uniform float uTime, uStrength;
  uniform vec3 uColor;
  varying vec3 vN; varying vec3 vView; varying vec2 vUv; varying vec3 vW;
  void main() {
    float face = pow(abs(dot(normalize(vN), normalize(vView))), 1.2);
    float across = pow(sin(3.14159 * vUv.x), 2.0);
    float along = smoothstep(0.0, 0.45, vUv.y) * (0.35 + 0.65 * vUv.y) * smoothstep(1.0, 0.85, vUv.y);
    float streak = 0.7 + 0.3 * sin(vUv.x * 17.0 + uTime * 0.05) * sin(vUv.x * 41.0 - uTime * 0.03 + vUv.y * 3.0);
    gl_FragColor = vec4(uColor * face * across * along * streak * uStrength, 1.0);
  }
`;

// Mist lying on the water: a few upright sheets, one behind the other, each a
// slice through the same slow drifting noise. Thick at the waterline, gone by
// knee height, thinned out toward the ends so no sheet shows an edge.
const mistVert = /* glsl */ `
  varying vec2 vUv; varying vec3 vW;
  void main() {
    vUv = uv;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
const mistFrag = /* glsl */ `
  uniform float uTime, uStrength;
  uniform vec3 uColor;
  varying vec2 vUv; varying vec3 vW;
  float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float n(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  void main() {
    vec2 p = vec2(vW.x * 0.8 + uTime * 0.07 + vW.z * 1.7, vW.y * 1.9 - uTime * 0.03 + vW.z * 0.9);
    float wisp = n(p) * 0.6 + n(p * 2.3 + 7.0) * 0.28 + n(p * 4.9 - 3.0) * 0.12;
    // the top of the bank rolls: higher where the noise is thick
    float top = 0.4 + 0.6 * n(vec2(vW.x * 0.6 - uTime * 0.05, vW.z * 2.0));
    float rise = smoothstep(0.0, 0.42, vUv.y) * pow(max(0.0, 1.0 - vUv.y / top), 1.2) * 2.2; // soft at the water too, or each sheet draws a line
    float ends = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
    gl_FragColor = vec4(uColor, smoothstep(0.25, 0.85, wisp) * rise * ends * uStrength);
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
      vec2 ripple = n.xz * 0.08; // gentle: strong shifts tore thin edges (steps) into jagged bands
      // rain only falls through the skylight, so ripples stay under it
      float rings = 0.0;
      if (uRain > 0.001) {
        float under = smoothstep(2.6, 1.3, length(w));
        rings = rainRings(w, uTime) * under * uRain;
        ripple += vec2(dFdx(rings), dFdy(rings)) * 0.6;
      }
      vec4 uv = vUv;
      uv.xy += ripple * uv.w;
      // A glossy reflection, like real pool water with fine ripples: smeared
      // mostly vertically (toward the viewer) over about 2% of the screen.
      // A sharp mirror turned edges near the far waterline (the deck lip,
      // planter boxes in front of the lit pillars) into hard dark lines.
      float sx = 0.0016 * uv.w, sy = 0.0055 * uv.w;
      vec4 base = vec4(0.0);
      float wsum = 0.0;
      for (int k = -4; k <= 4; k++) {
        float fk = float(k);
        float wk = exp(-fk * fk / 8.0);
        vec4 o = vec4(sx * (mod(fk, 2.0) - 0.5), sy * fk, 0.0, 0.0);
        base += wk * texture2DProj(tDiffuse, uv + o);
        wsum += wk;
      }
      base /= wsum;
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

/* -------------------------------------------------------- the view out -- */
// What you see through the openings in the back wall: San Diego hills in
// layers. Each layer is a flat silhouette (drawn once on a canvas) at its
// own distance; the colours are worked out from the live sky every frame, so
// the far ridge fades into the haze and turns orange at sunset.

function silhouetteTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}

// a smooth or jagged skyline: y (0 = bottom, 1 = top of the canvas) for x in 0..1
function skyline(seed, base, amp, rough) {
  const r = mulberry32(seed);
  const waves = Array.from({ length: 6 }, (_, i) => [r() * 6.28, (i + 1) * (1.3 + r()), amp / (i + 1) ** (rough ? 0.7 : 1.4)]);
  return (x) => base + waves.reduce((a, [ph, f, A]) => a + A * Math.sin(x * f * 6.28 + ph), 0) + (rough ? (r() - 0.5) * amp * 0.08 : 0);
}

function buildLandscape(scene, lite) {
  const layers = [];
  const add = (tex, w, h, x, yBottom, z, haze, sway = false) => {
    const mat = new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: tex, alphaTest: 0.5, fog: false });
    if (sway) {
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.uTime = swayTime;
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float uTime;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.x += sin(uTime * 0.55 + position.x * 0.35) * 0.12 * uv.y * uv.y;');
      };
    }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h, sway ? 96 : 1, 1), mat);
    m.position.set(x, yBottom + h / 2, z);
    scene.add(m);
    layers.push({ mat, haze });
    return m;
  };
  const swayTime = { value: 0 };

  // far: a mountain ridge (like the Cuyamaca range east of San Diego)
  const ridge = skyline(203, 0.42, 0.16, true);
  add(silhouetteTexture(2048, 256, (g, w, h) => {
    g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w; x += 2) g.lineTo(x, h * (1 - ridge(x / w)));
    g.lineTo(w, h); g.fill();
  }), 420, 130, -50, -12, -135, 0.62);

  // middle: rolling hills, with a few warm lights of homes on their slopes
  const hills = skyline(117, 0.36, 0.12, false);
  const HILL_H = 54;
  add(silhouetteTexture(2048, 256, (g, w, h) => {
    g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w; x += 2) g.lineTo(x, h * (1 - hills(x / w)));
    g.lineTo(w, h); g.fill();
  }), 220, HILL_H, -6, -6, -72, 0.4);
  const homes = lite ? 24 : 46;
  const hp = new Float32Array(homes * 3);
  const hr = mulberry32(331);
  for (let i = 0; i < homes; i++) {
    const u = hr();
    const top = hills(u) * HILL_H - 6; // world height of the hilltop there
    hp.set([-6 + (u - 0.5) * 220, -6 + 2 + hr() * Math.max(0.5, top + 6 - 4), -71.6], i * 3);
  }
  const homeGeo = new THREE.BufferGeometry();
  homeGeo.setAttribute('position', new THREE.BufferAttribute(hp, 3));
  const homeMat = new THREE.PointsMaterial({ color: 0xffc27a, size: 0.55, map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: 0 });
  scene.add(new THREE.Points(homeGeo, homeMat));

  // Trees along the slope below the terrace: Torrey pines (wide, flat-topped,
  // windswept crowns) and eucalyptus (tall, loose and ragged). Each crown is
  // dozens of small leaf clusters on branches, so the edges read as foliage.
  const treeline = (seed, density, scale) => silhouetteTexture(2048, 320, (g, w, h) => {
    const r = mulberry32(seed);
    const ground = (x) => h * (0.9 - 0.05 * Math.sin(x / w * 9.1 + seed) - 0.025 * Math.sin(x / w * 23));
    g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w; x += 4) g.lineTo(x, ground(x));
    g.lineTo(w, h); g.fill();
    g.lineCap = 'round';
    for (let x = 4; x < w; x += (10 + r() * 26) / density) {
      const gy = ground(x), euc = r() < 0.45;
      const tall = h * scale * (euc ? 0.55 + r() * 0.35 : 0.35 + r() * 0.25);
      const lean = (r() - 0.5) * (euc ? 0.12 : 0.3);
      const topX = x + lean * tall, topY = gy - tall;
      g.strokeStyle = '#fff';
      g.lineWidth = euc ? 2 : 3;
      g.beginPath(); g.moveTo(x, gy); g.quadraticCurveTo(x + lean * tall * 0.2, gy - tall * 0.5, topX, topY + tall * (euc ? 0.25 : 0.15)); g.stroke();
      // crown: branch tips, each carrying a cluster of small blobs
      const spread = euc ? tall * 0.28 : tall * 0.65, depth = euc ? tall * 0.55 : tall * 0.32;
      const tips = euc ? 7 + Math.floor(r() * 5) : 9 + Math.floor(r() * 6);
      for (let k = 0; k < tips; k++) {
        const tx = topX + (r() - 0.5) * 2 * spread, ty = topY + r() * depth * (euc ? 1 : 0.6) + Math.abs(tx - topX) * (euc ? 0.1 : 0.18);
        g.lineWidth = 1.2;
        g.beginPath(); g.moveTo(topX + (tx - topX) * 0.15, topY + tall * 0.18); g.lineTo(tx, ty); g.stroke();
        const n = 10 + Math.floor(r() * 10), rad = euc ? 3.5 + r() * 4 : 4 + r() * 5;
        for (let q = 0; q < n; q++) {
          const a = r() * 6.283, d = Math.sqrt(r()) * rad * 2.2;
          g.beginPath();
          g.arc(tx + Math.cos(a) * d * 1.3, ty + Math.sin(a) * d * (euc ? 0.9 : 0.55), 1 + r() * (euc ? 2.2 : 2.8), 0, 6.283);
          g.fill();
        }
      }
    }
  });
  add(treeline(91, 0.8, 0.7), 160, 22, -6, -5, -58, 0.3); // a hazier row further back
  add(treeline(55, 1.0, 0.85), 110, 16, -4, -3, -36, 0.1, true);

  // the sky behind it all: darker overhead, glowing at the horizon
  const skyU = { uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() } };
  const skyMesh = new THREE.Mesh(new THREE.PlaneGeometry(700, 260), new THREE.ShaderMaterial({
    uniforms: skyU,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uTop, uHorizon; varying vec2 vUv; void main(){ float t = pow(clamp((vUv.y - 0.12) / 0.6, 0.0, 1.0), 0.55); gl_FragColor = vec4(mix(uHorizon, uTop, t), 1.0); }',
    depthWrite: false,
  }));
  skyMesh.position.set(-10, 95, -175);
  skyMesh.renderOrder = -1;
  scene.add(skyMesh);

  const dark = new THREE.Color(), hor = new THREE.Color();
  return {
    // horizon and top: the sky's colours out there; land: the nearest trees.
    // Hills fade from the land's colour toward the horizon with distance, but
    // stop short of it, so every ridge stays a little darker than the sky.
    update(horizon, top, land, lamps, t) {
      swayTime.value = t;
      hor.copy(horizon).multiplyScalar(0.72);
      dark.copy(land);
      skyU.uHorizon.value.copy(horizon);
      skyU.uTop.value.copy(top);
      for (const { mat, haze } of layers) mat.color.copy(dark).lerp(hor, haze);
      homeMat.opacity = 0.9 * Math.max(0, lamps - 0.4) / 0.6;
    },
  };
}

/* ----------------------------------------------------------------- build -- */

export function buildAtrium(scene, { lite = false, reduced = false } = {}) {
  const tex = concreteTexture();
  const floorTex = concreteTexture(false);
  const glow = glowTexture();
  const mats = new Map();
  // Lambert, not Standard: the concrete is rough enough that the two look
  // the same, and with ten lights Lambert is about a third cheaper per frame.
  const concrete = (rx, ry, tint = 0x8a8782, floor = false) => {
    const key = `${rx}|${ry}|${tint}|${floor}`;
    if (!mats.has(key)) {
      const t = (floor ? floorTex : tex).clone();
      t.needsUpdate = true;
      t.repeat.set(rx, ry);
      mats.set(key, new THREE.MeshLambertMaterial({ map: t, color: tint }));
    }
    return mats.get(key);
  };
  const concreteBoxes = []; // swapped for the baked mesh once it loads
  const box = (w, h, d, x, y, z, mat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat ?? concrete(Math.max(1, w / 4), Math.max(1, h / 4)));
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = !lite;
    scene.add(m);
    concreteBoxes.push(m);
    return m;
  };

  const group = { update() {}, shaft: null };

  /* the glowing object lights the room: the concrete in its own shader (see
     bakedMaterial), leaves and steel through one small lamp. sky.js sets how
     strong each is for the time of day. Phones do without: an extra lamp would
     cost them on every surface. */
  const objectLight = { value: new THREE.Color(0, 0, 0) };
  const objectLamp = lite ? null : new THREE.PointLight(0xffffff, 0, 9, 1.6);
  if (objectLamp) { objectLamp.position.set(0, Number(OBJECT_Y), 0); scene.add(objectLamp); }
  group.objectGain = { concrete: 0, leaves: 0, panel: 0 };
  // color: the particles' colour now; burst: how far a click has thrown them apart
  group.setObject = (color, burst = 0) => {
    // deep colours (the fire) are dark by nature: lift them part of the way
    const flare = (1 + 0.6 * Math.max(0, burst)) / (0.25 + 0.75 * (color.r * 0.3 + color.g * 0.59 + color.b * 0.11));
    objectLight.value.copy(color).multiplyScalar(group.objectGain.concrete * flare);
    if (!objectLamp) return;
    objectLamp.color.copy(color);
    objectLamp.intensity = group.objectGain.leaves * flare;
    panelMat.color.copy(color).multiplyScalar(group.objectGain.panel * (0.4 + 0.9 * Math.max(0, burst)));
  };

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
      if (reflectFrame++ % reflectEvery !== 0) return;
      // The stage shifts the picture sideways to leave room for text. The
      // mirrored camera sees the scene flipped left to right, so its shift
      // has to flip too, or part of the pool falls outside the reflection.
      const e = args[2].projectionMatrix.elements;
      e[8] *= -1;
      renderReflection.apply(this, args);
      e[8] *= -1;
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
  const deckMat = concrete(6, 6, 0x6e6b66, true);
  box(7, 0.36, 30, -(poolW / 2 + 3.5), 0, 2, deckMat); // left
  box(7, 0.36, 30, poolW / 2 + 3.5, 0, 2, deckMat); // right
  box(poolW, 0.36, 6, 0, 0, -(poolD / 2 + 3), deckMat); // back
  box(poolW, 0.36, 10, 0, 0, poolD / 2 + 5, deckMat); // front, where we stand
  // Coping: a slightly lighter stone lip around the pool that overhangs the
  // water a little. Its top catches the light and the shadow tucks under it,
  // so the waterline reads as an edge. (Without it, the unlit side of the deck
  // showed as a hard dark line between the deck and its reflection.)
  {
    const cope = concrete(4, 1, 0x9a968f), t = 0.07, w = 0.34, over = 0.06, y = 0.185;
    box(poolW + 2 * (w - over), t, w, 0, y, -(poolD / 2 + w / 2 - over), cope);
    box(poolW + 2 * (w - over), t, w, 0, y, poolD / 2 + w / 2 - over, cope);
    box(w, t, poolD, -(poolW / 2 + w / 2 - over), y, 0, cope);
    box(w, t, poolD, poolW / 2 + w / 2 - over, y, 0, cope);
  }
  // a plain concrete bench on the far deck: something everyone knows the size of
  {
    const x = 4.85, z = -5.0, leg = concrete(1, 1, 0x8a867f, true);
    box(0.14, 0.36, 0.4, x - 0.75, 0.36, z, leg);
    box(0.14, 0.36, 0.4, x + 0.75, 0.36, z, leg);
    box(2.1, 0.1, 0.48, x, 0.59, z, concrete(1, 1, 0x97938b, true));
  }
  // steps down into the water, front left
  for (let i = 0; i < 3; i++) box(2.4, 0.12, 0.55, -3.2, 0.12 - i * 0.12, poolD / 2 - 0.3 - i * 0.55, concrete(1, 1, 0x77746e));

  /* Foreground terraces: broad steps climbing from the deck toward the side
     walls, planted on top, with small warm lights set into the risers. They
     rise into the bottom corners of the frame, so the eye has a near layer
     and a familiar size (a step) to measure the courtyard by. */
  const stepMat = concrete(2, 1, 0x7a7771, true);
  const riserLights = [];
  const terrace = (side, steps, x0, z0, z1) => {
    const wallX = side * 10.9;
    for (let i = 0; i < steps; i++) {
      const edge = side * (x0 + 0.62 * i); // this step's front edge
      const top = 0.18 + 0.3 * (i + 1);
      const w = Math.abs(wallX - edge);
      box(w, top, z1 - z0, (edge + wallX) / 2, top / 2, (z0 + z1) / 2, stepMat);
      // two recessed lamps in this step's riser
      for (const z of [z0 + (z1 - z0) * 0.3, z0 + (z1 - z0) * 0.72]) riserLights.push([edge - side * 0.006, top - 0.17, z]); // just proud of the riser
    }
  };
  // they start right at the pool's side edges and climb toward the walls
  terrace(-1, 4, 5.3, -2.6, 4.4);
  terrace(1, 3, 5.3, -2.6, 4.4);
  {
    const lampGeo = new THREE.PlaneGeometry(0.2, 0.05);
    const lamps = new THREE.InstancedMesh(lampGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.15, 0.76, 0.42), side: THREE.DoubleSide }), riserLights.length);
    const lm = new THREE.Matrix4(), rot = new THREE.Matrix4().makeRotationY(Math.PI / 2);
    riserLights.forEach(([x, y, z], i) => { lm.makeTranslation(x, y, z).multiply(rot); lamps.setMatrixAt(i, lm); });
    scene.add(lamps);
  }

  /* walls. The back wall has a tall opening in the left bay and a high
     window in the right bay, so the far courtyard shows through: layers of
     depth instead of one flat wall. */
  const backMat = concrete(6, 4, 0x8a8782);
  const bw = (x0, x1, y0, y1) => box(x1 - x0, y1 - y0, 1, (x0 + x1) / 2, (y0 + y1) / 2, -10.5, backMat);
  const OPEN = [-7.55, -5.25], WIN = [5.25, 7.55];
  bw(-13, OPEN[0], -0.2, 15.8);
  bw(OPEN[0], OPEN[1], 10.2, 15.8); // lintel over the tall opening
  bw(OPEN[1], WIN[0], -0.2, 15.8);
  bw(WIN[0], WIN[1], -0.2, 5.4); // under the high window
  bw(WIN[0], WIN[1], 9.4, 15.8); // over it
  bw(WIN[1], 13, -0.2, 15.8);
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

  /* beyond the back wall: a terrace with a low parapet, a tall slab and a
     side wall framing the view, then the San Diego hills (buildLandscape) */
  box(30, 0.36, 18, 0, 0, -20, concrete(6, 4, 0x5f5c57));
  box(3.2, 13, 0.9, -11.2, 6.5, -15.8, concrete(1, 3, 0x7d7a74)); // overlaps the left edge of the view through the opening
  box(0.9, 9, 4, -12.4, 4.5, -17.5, concrete(1, 2, 0x77746e));
  box(30, 1.0, 0.4, 0, 0.5, -28.8, concrete(6, 1, 0x6e6b66)); // parapet at the terrace's far edge
  group.landscape = buildLandscape(scene, lite);

  /* roof with a square skylight over the object */
  const hole = 3.4, roofY = 11, roofT = 0.9;
  const half = 13;
  // The roof is never in frame; letting the moonlight past it (no shadow)
  // lets the key light rake down the walls as if the courtyard were open.
  const roofBox = (...a) => { box(...a).castShadow = false; };
  roofBox(half * 2, roofT, half - hole / 2, 0, roofY, -(hole / 2 + (half - hole / 2) / 2), concrete(6, 2, 0x5e5b57));
  roofBox(half * 2, roofT, half - hole / 2, 0, roofY, hole / 2 + (half - hole / 2) / 2, concrete(6, 2, 0x5e5b57));
  roofBox(half - hole / 2, roofT, hole, -(hole / 2 + (half - hole / 2) / 2), roofY, 0, concrete(3, 1, 0x5e5b57));
  roofBox(half - hole / 2, roofT, hole, hole / 2 + (half - hole / 2) / 2, roofY, 0, concrete(3, 1, 0x5e5b57));
  // coffered beams under the roof
  for (let z = -8; z <= 8; z += 2.6) if (Math.abs(z) > 2.2) roofBox(22, 0.5, 0.35, 0, roofY - 0.6, z, concrete(4, 1, 0x56534f));
  // the sky through the opening
  const sky = group.sky = new THREE.Mesh(new THREE.PlaneGeometry(hole, hole), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.65, 0.85).multiplyScalar(1.6), fog: false }));
  sky.rotation.x = Math.PI / 2;
  sky.position.set(0, roofY + 0.6, 0);
  scene.add(sky);

  /* a heavy canopy hung from the roof over the object, open in the middle:
     a square light well lined with a steel collar, so the sky (and rain)
     come straight through */
  const canY = 6.4, canT = 0.9, canOut = 5.6, canIn = 3.0;
  const canMat = concrete(2, 1, 0x67645f);
  const rim = (canOut - canIn) / 2;
  box(canOut, canT, rim, 0, canY + canT / 2, -(canIn / 2 + rim / 2), canMat);
  box(canOut, canT, rim, 0, canY + canT / 2, canIn / 2 + rim / 2, canMat);
  box(rim, canT, canIn, -(canIn / 2 + rim / 2), canY + canT / 2, 0, canMat);
  box(rim, canT, canIn, canIn / 2 + rim / 2, canY + canT / 2, 0, canMat);

  /* A ring of small lights in the canopy's underside, brightest by the opening
     and fading outward. They take the shape's colour. */
  const panelMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  if (!lite) {
    panelMat.map = canopyDots();
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 5.5), panelMat);
    panel.rotation.x = Math.PI / 2;
    panel.position.y = canY - 0.015;
    scene.add(panel);
  }

  // Steel: slightly blue-grey, a little metallic, with rounded edges so the
  // corners catch the light the way real rolled sections do.
  // dark blackened steel: the faces turned toward the moon pick up a cool
  // grey sheen; anything paler blew out to white under the key light
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x1c1e22, metalness: 0.5, roughness: 0.5 });
  const steelPart = (w, h, d, x, y, z) => {
    const r = Math.min(0.012, Math.min(w, h, d) * 0.4);
    const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, r), steelMat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = !lite;
    scene.add(m);
    return m;
  };
  // The collar: on each side a channel section (a plate lining the opening
  // plus a flange top and bottom), mitred into a plain square frame.
  const web = 0.035, fl = 0.17, ft = 0.04;
  const hw = canIn / 2;
  for (const k of [-1, 1]) {
    // plates lining the concrete
    steelPart(canIn + 2 * web, canT + 2 * ft, web, 0, canY + canT / 2, k * (hw - web / 2));
    steelPart(web, canT + 2 * ft, canIn, k * (hw - web / 2), canY + canT / 2, 0);
    // flanges below and above, reaching a little into the opening
    for (const y of [canY - ft / 2, canY + canT + ft / 2]) {
      steelPart(canIn + 2 * web, ft, fl, 0, y, k * (hw - fl / 2 + 0.02));
      steelPart(fl, ft, canIn - 2 * fl + 0.04, k * (hw - fl / 2 + 0.02), y, 0);
    }
  }
  // bolt heads along the underside of the bottom flange
  {
    const pts = [];
    const step = 0.34, inset = hw - fl / 2 + 0.02;
    for (let t = -hw + 0.12; t <= hw - 0.12 + 1e-6; t += step) pts.push([t, inset], [t, -inset], [inset, t], [-inset, t]);
    const bolts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.019, 0.019, 0.018, 8), steelMat, pts.length);
    const bm = new THREE.Matrix4();
    pts.forEach(([x, z], i) => { bm.makeTranslation(x, canY - ft - 0.009, z); bolts.setMatrixAt(i, bm); });
    scene.add(bolts);
  }
  /* The glass hatch: two tinted panes in steel frames, hinged on the
     opening's left and right edges. Closed, they soften the skylight. When it
     rains in San Diego they swing open like gull wings and let the rain fall
     through onto the pool. */
  const hingeY = canY + canT + ft + 0.03;
  const glassPaneMat = new THREE.MeshStandardMaterial({
    color: 0x9fb0c4, emissive: 0x000000, roughness: 0.08, metalness: 0,
    transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide,
  });
  const panes = [];
  for (const k of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(k * hw, hingeY, 0);
    scene.add(pivot);
    const w = hw - 0.02, d = canIn - 0.04;
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, d), glassPaneMat);
    pane.rotation.x = -Math.PI / 2;
    pane.position.set(-k * (w / 2 + 0.01), 0, 0);
    pivot.add(pane);
    // the pane's own steel frame
    const edge = (fw, fd, x, z) => {
      const m = new THREE.Mesh(new RoundedBoxGeometry(fw, 0.05, fd, 2, 0.01), steelMat);
      m.position.set(x, 0, z);
      m.castShadow = !lite;
      pivot.add(m);
    };
    edge(w, 0.06, -k * (w / 2 + 0.01), d / 2);
    edge(w, 0.06, -k * (w / 2 + 0.01), -d / 2);
    edge(0.06, d, -k * 0.03, 0);
    edge(0.06, d, -k * (w + 0.01), 0);
    panes.push({ pivot, k });
  }
  let hatchOpen = 0, hatchTarget = 0, hatchSnap = reduced;
  group.glassPane = glassPaneMat;
  // how much of the skylight gets through: the tinted glass takes about a third
  group.hatch = { get dim() { return 1 - 0.32 * (1 - hatchOpen); } };

  // hangers: steel rods to the roof, each on a plate at the canopy
  for (const [x, z] of [[-2.4, -2.4], [2.4, -2.4], [-2.4, 2.4], [2.4, 2.4]]) {
    const len = roofY - canY - canT;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, len, 10), steelMat);
    rod.position.set(x, canY + canT + len / 2, z);
    rod.castShadow = !lite;
    scene.add(rod);
    steelPart(0.18, 0.025, 0.18, x, canY + canT + 0.012, z);
  }

  /* the light shaft */
  // the shaft starts at the canopy's opening (anything wider would glow
  // through the concrete) and spreads a little on its way to the floor
  // Square, to match the opening: a four-sided cone turned 45° so its faces
  // line up with the steel frame (a round one showed as a circle inside it)
  const shaftGeo = new THREE.CylinderGeometry(canIn * 0.48 * Math.SQRT2, canIn * 0.7 * Math.SQRT2, canY, 4, 1, true);
  shaftGeo.rotateY(Math.PI / 4);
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
  shaft.position.set(0, canY / 2, 0);
  scene.add(shaft);
  group.shaft = shaftMat.uniforms;
  group.shaftGain = lite ? 0.6 : 1; // on a phone the shaft fills the picture and washes out the shape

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
  // the key light: cool moonlight from high on the left, raking across the
  // walls and the far courtyard. Its shadows are worked out once (the
  // building doesn't move), so they cost almost nothing per frame.
  // (placed well outside the building: with its shadow camera inside the
  // walls, the far wall ended up shadowing everything)
  const fill = new THREE.DirectionalLight(0x8fa4d6, 0.35);
  fill.position.set(-12, 40, 12); // high and to the left: the left wall shades only the near side
  fill.target.position.set(2, 0, -6);
  // The baked concrete carries its shadows with it, so live ones are only drawn
  // when it isn't coming. (Drawing them until it arrived meant building every
  // lit material twice, in the middle of the intro.)
  // stage.js redraws the shadow map when shadowsStale is set, and clears it.
  const liveShadows = () => { fill.castShadow = true; group.shadowsStale = true; };
  if (!lite) {
    if (!wantBaked) liveShadows();
    fill.shadow.mapSize.set(2048, 2048);
    const sc = fill.shadow.camera;
    sc.left = -24; sc.right = 24; sc.top = 24; sc.bottom = -24; sc.near = 1; sc.far = 110;
    fill.shadow.bias = -0.0004;
    fill.shadow.normalBias = 0.03;
  }
  scene.add(fill, fill.target);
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
    const lift = Math.abs(x) > 10 && z > -2.6 && z < 4.4 ? (x < 0 ? 1.38 : 1.08) : 0; // on a terrace
    s.position.set(x + side, 0.4 + lift, z + inward);
    s.target.position.set(x + side * 0.6, 8, z + inward * 0.4);
    scene.add(s, s.target);
    // fixture + glow on the wall
    const fix = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.08, 0.2), new THREE.MeshBasicMaterial({ color: 0xffc58a }));
    fix.position.set(x + side, 0.22 + lift, z + inward);
    scene.add(fix);
    const wash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xff9a4a, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending }));
    wash.scale.set(1.8, 5.5, 1);
    wash.position.set(x + side * 1.05, 2.6 + lift, z + inward * 1.05);
    scene.add(wash);
    washes.push(wash);
  }
  // a low warm light on the left steps
  const stepLight = new THREE.PointLight(warm, 22, 7, 2);
  stepLight.position.set(-5.9, 0.9, 2.2); // the warm pool of light by the left terrace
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
  const leafMat = new THREE.MeshStandardMaterial({ map: leafTexture(), roughness: 0.78, side: THREE.DoubleSide, emissive: 0x0b170a });
  const stalkMat = new THREE.MeshLambertMaterial({ emissive: 0x060d05 });
  addSway(leafMat, true);
  addSway(stalkMat, false);

  const clusters = [
    // [x, y, z, spread, plants]
    [-7.4, 0.2, -6.6, 1.5, 4], [7.4, 0.2, -6.6, 1.5, 6],
    // beds on top of the front terraces (a sixth entry: a planter, not a ledge)
    [-8.9, 1.38, 1.0, 1.6, 7, true], [8.9, 1.08, 1.0, 1.4, 5, true],
    [-6.4, 4.9, -8.6, 2.2, 7], [6.4, 4.9, -8.6, 2.2, 7], [-2.8, 0.2, -6.2, 1.1, 4], [3.0, 0.2, -6.2, 0.9, 3],
  ];
  const lr = mulberry32(17);
  const plants = [];
  for (const [x, y, z, spread, n, bed] of clusters) {
    const high = y > 1 && !bed;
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
      // ledge plants sit on the mezzanine slab: they spread out flat but never
      // droop below level, or their leaves poke through the ceiling under it
      const tilt = pl.high ? 0.5 + age * 0.85 : 0.15 + age * 1.05;
      const len = pl.h * (1 - age * 0.45) * (0.75 + lr() * 0.25);
      // stalk
      toward(tilt, yaw, dir);
      q.setFromUnitVectors(UP, dir);
      sc.set(1, len, 1);
      m.compose(base, q, sc);
      stalks.setMatrixAt(k, m);
      tip.copy(base).addScaledVector(dir, len);
      // leaf: carries on past the stalk, drooping a little more, face up
      toward(Math.min(pl.high ? 1.42 : 2.6, tilt + 0.35 + lr() * 0.4), yaw, Y);
      Z.copy(UP).addScaledVector(Y, -UP.dot(Y));
      if (Z.lengthSq() < 1e-4) Z.set(Math.cos(yaw), 0, Math.sin(yaw));
      Z.normalize().applyAxisAngle(Y, (lr() - 0.5) * 0.7);
      X.crossVectors(Y, Z).normalize();
      const s = (0.9 + lr() * 0.8) * (pl.high ? 0.75 : 1);
      m.makeBasis(X.multiplyScalar(s), Y.multiplyScalar(s), Z.multiplyScalar(s)).setPosition(tip);
      leaves.setMatrixAt(k, m);
      col.setHSL(0.25 + lr() * 0.07, 0.36 + lr() * 0.2, 0.15 + lr() * 0.1 + (1 - age) * 0.05);
      // phones keep the live lamps, which shine up through the ledge: cool the
      // leaves up there so that light doesn't turn them yellow
      if (lite && pl.high) { col.r *= 0.4; col.g *= 0.7; }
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
  // leaves sit in the building's shade and throw a little of their own
  leaves.receiveShadow = leaves.castShadow = !lite;
  scene.add(leaves, stalks);

  /* Trailing vines: strands from the ledge planters that run to the
     mezzanine's front edge, curl over it and hang down. They sway from the
     edge like a pendulum, so the lowest leaves move the most. */
  {
    const vr = mulberry32(29);
    const EDGE_Z = -6.98, TOP = 4.92;
    const strands = [];
    for (const side of [-1, 1]) {
      // a few clumps along each planter, one to three strands in each
      const clumps = lite ? 3 : 5;
      for (let c = 0; c < clumps; c++) {
        const cx = side * 6.4 + ((c + 0.5) / clumps - 0.5) * 3.8 + (vr() - 0.5) * 0.6;
        const n = 1 + Math.floor(vr() * (lite ? 2 : 3));
        for (let i = 0; i < n; i++) {
          strands.push({
            x: cx + (vr() - 0.5) * 0.5,
            len: 0.35 + Math.pow(vr(), 1.6) * 2.3, // mostly short, a few long ones
            phase: vr() * 6.28, drift: (vr() - 0.5) * 0.5,
            wob: 0.02 + vr() * 0.04, out: 0.04 + vr() * 0.12,
          });
        }
      }
    }
    const path = (st) => {
      const out = [
        new THREE.Vector3(st.x - st.drift * 0.4, TOP, EDGE_Z - 0.45),
        new THREE.Vector3(st.x - st.drift * 0.1, TOP + 0.02, EDGE_Z - 0.06),
        new THREE.Vector3(st.x, TOP - 0.05, EDGE_Z + 0.05),
      ];
      for (let d = 0.09 + vr() * 0.04; d < st.len; d += 0.08 + vr() * 0.06) {
        const k = d / st.len;
        out.push(new THREE.Vector3(
          st.x + st.drift * k * k + Math.sin(d * 4 + st.phase) * st.wob,
          TOP - 0.05 - d,
          EDGE_Z + 0.07 + st.out * Math.sin(k * 2.4),
        ));
      }
      return out;
    };
    const paths = strands.map(path);
    const segCount = paths.reduce((n, pts) => n + pts.length - 1, 0);
    const leafCount = paths.reduce((n, pts) => n + pts.length - 2, 0);
    const vineStemGeo = new THREE.CylinderGeometry(0.006, 0.006, 1, 4, 1, true);
    vineStemGeo.translate(0, 0.5, 0);
    const vineStems = new THREE.InstancedMesh(vineStemGeo, stalkMat, segCount);
    const vineLeaves = new THREE.InstancedMesh(leafGeometry(), leafMat, leafCount);
    const stemAttr = new Float32Array(segCount * 2), leafAttr = new Float32Array(leafCount * 2);
    let si = 0, li = 0;
    const FACE = new THREE.Vector3(0, 0.35, 1).normalize(); // leaves turn out into the room
    paths.forEach((pts, n) => {
      const ph = strands[n].phase;
      for (let j = 0; j < pts.length - 1; j++) {
        dir.subVectors(pts[j + 1], pts[j]);
        const len = dir.length();
        q.setFromUnitVectors(UP, dir.normalize());
        m.compose(pts[j], q, sc.set(1, len, 1));
        vineStems.setMatrixAt(si, m);
        col.setHSL(0.22, 0.3, 0.1);
        vineStems.setColorAt(si, col);
        stemAttr.set([TOP, ph], si * 2);
        si++;
      }
      for (let j = 2; j < pts.length; j++) {
        // leaves turn every which way round the stem, smaller toward the tip;
        // some nodes are bare
        if (vr() < 0.22) continue;
        const k = (j - 2) / Math.max(1, pts.length - 3);
        const around = vr() * 6.28;
        Y.set(Math.cos(around) * 0.8, -0.35 - vr() * 0.6, 0.25 + Math.abs(Math.sin(around)) * 0.6).normalize();
        Z.copy(FACE).applyAxisAngle(UP, (vr() - 0.5) * 1.4);
        Z.addScaledVector(Y, -Z.dot(Y)).normalize();
        X.crossVectors(Y, Z).normalize();
        const s = (0.26 + vr() * 0.2) * (1 - k * 0.4);
        m.makeBasis(X.multiplyScalar(s), Y.multiplyScalar(s), Z.multiplyScalar(s)).setPosition(pts[j]);
        vineLeaves.setMatrixAt(li, m);
        col.setHSL(0.24 + vr() * 0.08, 0.3 + vr() * 0.2, 0.08 + vr() * 0.09);
        vineLeaves.setColorAt(li, col);
        leafAttr.set([TOP, ph], li * 2);
        li++;
      }
    });
    vineLeaves.count = li;
    vineStems.geometry.setAttribute('aPlant', new THREE.InstancedBufferAttribute(stemAttr, 2));
    vineLeaves.geometry.setAttribute('aPlant', new THREE.InstancedBufferAttribute(leafAttr, 2));
    vineStems.frustumCulled = vineLeaves.frustumCulled = false;
    vineLeaves.receiveShadow = !lite;
    scene.add(vineStems, vineLeaves);
  }

  /* The tree in the back-left planter, grown in Blender (blender/
     build_atrium.py): a bark mesh, and its leaves placed where Blender put
     them but drawn here with the same swaying leaf as the other plants. */
  const loadTree = () => download('tree').then(([gltf, data]) => {
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      o.material = new THREE.MeshStandardMaterial({ color: 0x3b332c, roughness: 0.85 });
      o.castShadow = o.receiveShadow = !lite;
    });
    scene.add(gltf.scene);
    const list = lite ? data.leaves.filter((_, i) => i % 2 === 0) : data.leaves;
    // (small and high up: a coarser blade than the potted plants have)
    const treeLeaves = new THREE.InstancedMesh(leafGeometry(false, 4), leafMat, list.length);
    const attr = new Float32Array(list.length * 2);
    const tm = new THREE.Matrix4(), tq = new THREE.Quaternion(), te = new THREE.Euler(), tp = new THREE.Vector3(), ts = new THREE.Vector3(), tc = new THREE.Color();
    const tr = mulberry32(61);
    list.forEach(([x, y, z, yaw, tilt, s], i) => {
      te.set(tilt - Math.PI / 2, yaw, 0, 'YXZ');
      tq.setFromEuler(te);
      tm.compose(tp.set(x, y, z), tq, ts.setScalar(s));
      treeLeaves.setMatrixAt(i, tm);
      // a big crown is mostly in its own shade: darker than the potted plants
      tc.setHSL(0.24 + tr() * 0.07, 0.3 + tr() * 0.18, 0.07 + tr() * 0.07);
      treeLeaves.setColorAt(i, tc);
      attr[i * 2] = y - 0.35; // sway from just below the leaf: a flutter, not a lean
      attr[i * 2 + 1] = tr() * 6.28;
    });
    treeLeaves.geometry.setAttribute('aPlant', new THREE.InstancedBufferAttribute(attr, 2));
    treeLeaves.frustumCulled = false;
    treeLeaves.castShadow = treeLeaves.receiveShadow = !lite;
    scene.add(treeLeaves);
    group.shadowsStale = fill.castShadow;
  }).catch((err) => console.warn('tree unavailable', err));
  // An upright phone never has the tree in view, and it is about half of what
  // the page downloads there, so it waits until the screen is wide enough.
  const treeInView = () => !lite || window.innerWidth >= 700;
  if (treeInView()) loadTree();
  else {
    const onTurn = () => { if (treeInView()) { window.removeEventListener('resize', onTurn); loadTree(); } };
    window.addEventListener('resize', onTurn);
  }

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

  // time for everything that only drifts (dust, light shafts, plants): it
  // stands still in "less motion"
  let drift = true, animT = 0, moteLast = 0;
  const prevUpdate = group.update;
  group.update = (t) => {
    prevUpdate(t);
    const dt = Math.min(0.05, Math.max(0, t - moteLast));
    moteLast = t;
    if (!drift) return;
    animT += dt;
    group.animTime = animT;
    shaftMat.uniforms.uTime.value = animT;
    const arr = moteGeo.attributes.position.array;
    const f = dt * 60; // the same speed on every screen
    for (let i = 0; i < motes; i++) {
      arr[i * 3 + 1] -= (0.0025 + (i % 7) * 0.0004) * f;
      arr[i * 3] += Math.sin(animT * 0.3 + i) * 0.0008 * f;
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
    const a = dr() * Math.PI * 2, rad = Math.sqrt(dr()) * canIn * 0.46; // only through the open collar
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
  // "Less motion": plants, pool, dust and light shafts hold still, the hatch snaps
  group.setCalm = (on) => {
    drift = !(on || reduced);
    hatchSnap = on || reduced;
    swayAmt.value = on || reduced ? 0 : 1;
    if (group.water) group.water.uWave.value = on || reduced ? 0 : 1;
  };

  const baseUpdate = group.update;
  group.update = (t) => {
    baseUpdate(t);
    const dt = Math.min(0.05, Math.max(0, t - lastT));
    lastT = t;
    plantTime.value = animT;
    // projector: dim at rest, brighter while a shape is being rebuilt
    projNow += (projTarget - projNow) * Math.min(1, dt * 4);
    if (group.baked) group.baked.uPlinth.value.setRGB(0.62, 0.72, 1.0).multiplyScalar(group.bakedGain.plinth * (0.35 + projNow * 2.2));
    const pk = 0.07 + projNow * 0.38;
    beamMat.uniforms.uStrength.value = pk;
    lensMat.color.setScalar(0.7 + projNow * 0.8);
    speckMat.opacity = 0.25 + projNow * 0.6;
    if (drift) for (let i = 0; i < specks; i++) {
      sp[i * 3 + 1] += dt * (0.12 + (i % 5) * 0.03) * (1 + projNow * 2);
      if (sp[i * 3 + 1] > 0.27 + beamH) sp[i * 3 + 1] = 0.27;
    }
    speckGeo.attributes.position.needsUpdate = true;
    if (group.water) {
      // skylight glints on the waves follow the shaft's colour and strength
      group.water.uGlint.value.copy(shaftMat.uniforms.uColor.value).multiplyScalar(shaftMat.uniforms.uStrength.value * 1.4);
    }
    // the hatch opens when rain starts (and closes after), and the rain only
    // comes in once the panes are most of the way open
    hatchTarget = rainTarget > 0.01 ? 1 : 0;
    if (hatchSnap) hatchOpen = hatchTarget;
    else hatchOpen += Math.sign(hatchTarget - hatchOpen) * Math.min(Math.abs(hatchTarget - hatchOpen), dt / 2.6);
    const swing = hatchOpen * hatchOpen * (3 - 2 * hatchOpen);
    for (const { pivot, k } of panes) pivot.rotation.z = -k * swing * 1.2; // up and outward
    const letIn = Math.min(1, Math.max(0, (hatchOpen - 0.6) / 0.4));
    rainNow += (rainTarget * letIn - rainNow) * Math.min(1, dt * 1.2);
    rainMat.opacity = rainNow * 0.32;
    rain.visible = rainNow > 0.01;
    moteMat.opacity = 0.55 * (1 - 0.8 * rainNow);
    if (group.water) group.water.uRain.value = rainNow;
    group.raining = rain.visible;
    group.moving = rain.visible || Math.abs(projTarget - projNow) > 0.002 || Math.abs(hatchTarget - hatchOpen) > 0.001;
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

  /* A few fallen leaves floating on the pool. They turn very slowly and ride
     each click ripple as it passes under them: up, over and back down,
     tipping with the slope of the wave. */
  {
    // (from the usual low viewpoints the front coping hides the water nearer than z ≈ 2.5)
    const spots = [[-3.6, 1.5], [-2.0, 1.9], [1.9, 1.7], [3.5, 0.6], [-3.9, -1.2], [1.4, -2.4], [3.9, -2.2], [-2.2, -2.6]];
    const fr = mulberry32(83);
    const floatMat = new THREE.MeshStandardMaterial({ map: leafTexture(), roughness: 0.45, side: THREE.DoubleSide });
    const floaters = new THREE.InstancedMesh(leafGeometry(true), floatMat, spots.length);
    const items = spots.map(([x, z]) => ({ x, z, r: Math.hypot(x, z), yaw: fr() * 6.28, s: 0.48 + fr() * 0.22, ph: fr() * 6.28, spin: (fr() - 0.5) * 0.04 }));
    const fc = new THREE.Color();
    items.forEach((_, i) => {
      // fallen leaves: from tired green to yellow-brown
      fc.setHSL(0.07 + fr() * 0.16, 0.4 + fr() * 0.2, 0.16 + fr() * 0.12);
      floaters.setColorAt(i, fc);
    });
    floaters.frustumCulled = false;
    floaters.receiveShadow = !lite;
    scene.add(floaters);
    // the height of the click ripples at distance r from the plinth: each is
    // a short wave train trailing just behind its bright leading ring
    const wave = (r) => {
      let h = 0;
      for (let i = 0; i < MAX_RIPPLES; i++) {
        const R = rippleVals[i].x, st = rippleVals[i].y;
        if (st < 0.001) continue;
        const g = 0.2 + 0.07 * R, d = r - R; // same spacing as rippleGap()
        if (d > 0.3 * g) continue;
        h += st * Math.sin(6.283 * d / g) * Math.exp(-((d + g) * (d + g)) / (2.4 * g * g));
      }
      return h;
    };
    const AMP = 0.045;
    const fm = new THREE.Matrix4(), fq = new THREE.Quaternion(), ft = new THREE.Quaternion(), fe = new THREE.Euler(), fp = new THREE.Vector3(), fs = new THREE.Vector3(), fa = new THREE.Vector3();
    let floatLast = 0;
    const floatPrev = group.update;
    group.update = (t) => {
      floatPrev(t);
      const dt = Math.min(0.05, Math.max(0, t - floatLast));
      floatLast = t;
      const live = swayAmt.value; // 0 in "less motion"
      items.forEach((it, i) => {
        it.yaw += it.spin * dt * live;
        const h = wave(it.r);
        const slope = (wave(it.r + 0.03) - wave(it.r - 0.03)) / 0.06;
        fp.set(it.x, 0.012 + AMP * h + Math.sin(t * 0.9 + it.ph) * 0.003 * live, it.z);
        fe.set(-Math.PI / 2, it.yaw, 0, 'YXZ');
        fq.setFromEuler(fe);
        // tip about the line across the wave front
        fa.set(-it.z / it.r, 0, it.x / it.r);
        ft.setFromAxisAngle(fa, -Math.atan(AMP * slope) * 1.6);
        fq.premultiply(ft);
        fm.compose(fp, fq, fs.setScalar(it.s));
        floaters.setMatrixAt(i, fm);
      });
      floaters.instanceMatrix.needsUpdate = true;
    };
  }

  // handles the sky code (sky.js) adjusts for time of day and weather
  /* shafts of moonlight in the haze, along the key light's direction */
  const hazeMat = new THREE.ShaderMaterial({
    vertexShader: shaftVert,
    fragmentShader: hazeFrag,
    uniforms: { uTime: plantTime, uStrength: { value: 0 }, uColor: { value: new THREE.Color() } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  {
    const toLight = fill.position.clone().sub(fill.target.position).normalize();
    const UPV = new THREE.Vector3(0, 1, 0);
    for (const [x, z, w, len] of [[-8.6, 3.5, 2.6, 17], [-7.2, -1.5, 3.4, 18], [-9.4, -6.5, 2.2, 15], [-4.8, 7.5, 1.8, 14]]) {
      const top = new THREE.Vector3(x, 14.5, z);
      const mid = top.clone().addScaledVector(toLight, -len / 2);
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, len), hazeMat);
      plane.quaternion.setFromUnitVectors(UPV, toLight);
      plane.rotateY(0.9); // turn the curtain broadly toward the viewer
      plane.position.copy(mid);
      plane.renderOrder = 1;
      scene.add(plane);
    }
  }
  group.haze = hazeMat.uniforms;

  /* mist on the water at night and in the rain (sky.js sets how much) */
  const mistMat = new THREE.ShaderMaterial({
    vertexShader: mistVert,
    fragmentShader: mistFrag,
    uniforms: { uTime: plantTime, uStrength: { value: 0 }, uColor: { value: new THREE.Color() } },
    transparent: true,
    depthWrite: false,
  });
  const mist = new THREE.Group();
  // (clear of the plinth, which stands at z -0.9 to 0.9)
  for (const z of lite ? [-2.6, 1.6, 3.2] : [-3.4, -2.3, -1.2, 1.3, 2.4, 3.5]) {
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(poolW - 0.1, 1.5), mistMat);
    sheet.position.set(0, 0.7, z);
    sheet.renderOrder = 3 + z * 0.1; // far to near
    sheet.layers.set(1); // the pool's mirror only sees layer 0, so it skips the mist
    mist.add(sheet);
  }
  scene.add(mist);
  group.setMist = (color, strength) => {
    mist.visible = strength > 0.01;
    mistMat.uniforms.uColor.value.copy(color);
    mistMat.uniforms.uStrength.value = strength;
  };

  group.lights = { hemi, fill, moon, stepLight, uplights: uplightList, washes, rain: rainMat, keyGain: 22, ambientGain: 0.5 };
  group.shadowLight = lite ? null : fill;

  // desktop: swap the concrete for the baked mesh when it arrives (the
  // boxes stay as they are if it can't load)
  // how bright each baked layer is on the page (matched by eye to the live-lit look)
  group.bakedGain = { sky: 3.0, lamps: 2.0, plinth: 1.5 };
  if (!lite && wantBaked) {
    download('concrete').then(([gltf, lightmap, info]) => {
      let src = null;
      gltf.scene.traverse((o) => { if (o.isMesh && !src) src = o; });
      const geo = src.geometry;
      geo.setAttribute('aLm', geo.getAttribute('uv1'));
      lightmap.flipY = false;
      lightmap.colorSpace = THREE.NoColorSpace;
      lightmap.anisotropy = 4;
      const albedo = tex.clone();
      albedo.needsUpdate = true;
      albedo.repeat.set(1, 1);
      const albedoFloor = floorTex.clone();
      albedoFloor.needsUpdate = true;
      const { mat, uniforms } = bakedMaterial(albedo, albedoFloor, lightmap, info.scale, objectLight);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.matrixAutoUpdate = false;
      scene.add(mesh);
      // (the roof slabs and beams aren't in the bake: they stay as they are)
      const isRoof = (b) => { const h = b.geometry.parameters.height, y = b.position.y; return (Math.abs(y - 11) < 0.01 && Math.abs(h - 0.9) < 0.01) || (Math.abs(y - 10.4) < 0.01 && Math.abs(h - 0.5) < 0.01); };
      for (const b of concreteBoxes) if (!isRoof(b)) b.visible = false;
      // The remaining live lights only reach plants, leaves and steel now, and
      // nothing blocks them, so keep each one where its light would really
      // fall: lamps below the mezzanine slab, skylight inside its shaft.
      uplightList.forEach((u, i) => { u.distance = i < 4 ? 4.2 : 2.4; }); // the last two sit right under the terrace plants
      stepLight.distance = 3.6;
      moon.angle = 0.18;
      moon.penumbra = 0.6;
      lens.position.y = 0.233; // down into the modelled plinth's lens well
      group.baked = uniforms;
      group.bakedMesh = mesh;
    }).catch((err) => { console.warn('baked lighting unavailable, using live lights', err); liveShadows(); });
  }
  return group;
}
